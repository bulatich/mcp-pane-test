/**
 * Headless test host — HTML, который рендерится в Playwright-странице
 * и предоставляет окружение для MCP App.
 *
 * Эта функция возвращает HTML-строку (с инлайн JS), которая:
 *  1. Создаёт iframe с переданным UI HTML
 *  2. Слушает все postMessage от iframe
 *  3. Экспортирует window.__mcpPane API для управления из теста:
 *       __mcpPane.openApp(uri, html, initialData)
 *       __mcpPane.pushToUi(payload)
 *       __mcpPane.getReceivedMessages()
 *
 * Playwright-fixture использует evaluate() / exposeFunction() поверх этого
 * API, чтобы дать тесту удобный TypeScript-интерфейс.
 */

export function buildHostPageHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>mcp-pane test host</title>
  <style>
    body { margin: 0; font-family: -apple-system, sans-serif; }
    #host-shell {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }
    #host-status {
      padding: 4px 12px;
      background: #f3f4f6;
      border-bottom: 1px solid #e5e7eb;
      font-size: 11px;
      font-family: ui-monospace, monospace;
      color: #666;
    }
    #host-frame-container {
      flex: 1;
      min-height: 0;
      display: flex;
    }
    iframe {
      flex: 1;
      border: none;
      width: 100%;
      background: #fff;
    }
  </style>
</head>
<body>
  <div id="host-shell">
    <div id="host-status">mcp-pane test host • no app loaded</div>
    <div id="host-frame-container"></div>
  </div>
  <script>
    (function () {
      // ============================================================
      // Internal state
      // ============================================================
      var iframe = null;
      var currentUri = null;
      var currentData = null;
      var receivedFromUi = [];
      var sentToUi = [];

      // ============================================================
      // Message handler — слушаем все сообщения от iframe
      // ============================================================
      window.addEventListener('message', function (event) {
        // Принимаем только от нашего iframe.
        if (!iframe || event.source !== iframe.contentWindow) return;

        receivedFromUi.push({
          at: Date.now(),
          data: event.data,
        });

        // ui/ready — пушим initial data, если есть.
        if (event.data && event.data.type === 'ui/ready' && currentData !== null) {
          pushToUi({ type: 'tool/result', payload: currentData });
        }

        // tool/call — Playwright фикстура подхватит это через
        // __mcpPane.getReceivedMessages() и решит, как обработать
        // (через реальный сервер, или через mock).
      });

      function pushToUi(payload) {
        if (!iframe || !iframe.contentWindow) return false;
        sentToUi.push({ at: Date.now(), data: payload });
        iframe.contentWindow.postMessage(payload, '*');
        return true;
      }

      // ============================================================
      // Public API на window
      // ============================================================
      window.__mcpPane = {
        // Открыть UI ресурс. html — srcdoc для iframe, initialData —
        // данные tool/result для broadcast после ui/ready.
        openApp: function (uri, html, initialData) {
          currentUri = uri;
          currentData = initialData;

          var container = document.getElementById('host-frame-container');
          container.innerHTML = '';

          iframe = document.createElement('iframe');
          iframe.srcdoc = html;
          iframe.sandbox = 'allow-scripts';
          iframe.setAttribute('data-mcp-uri', uri);
          container.appendChild(iframe);

          document.getElementById('host-status').textContent =
            'mcp-pane test host • loaded: ' + uri;

          return new Promise(function (resolve) {
            iframe.addEventListener('load', function () { resolve(); }, { once: true });
          });
        },

        // Push новой data в UI (например, после tool call с новыми параметрами).
        pushToUi: function (payload) {
          return pushToUi(payload);
        },

        // Полный список того, что UI прислал нам.
        getReceivedMessages: function () {
          return receivedFromUi.slice();
        },

        // Что мы отправили UI.
        getSentMessages: function () {
          return sentToUi.slice();
        },

        // Только tool/call'ы от UI — самая частая нужда в тестах.
        getToolCalls: function () {
          return receivedFromUi
            .filter(function (m) { return m.data && m.data.type === 'tool/call'; })
            .map(function (m) {
              return { name: m.data.name, args: m.data.args || {}, callId: m.data.callId };
            });
        },

        // Очистить историю — полезно при beforeEach.
        clearHistory: function () {
          receivedFromUi = [];
          sentToUi = [];
        },

        // Признак того, что хост готов. Используется ожиданием.
        ready: true,
      };
    })();
  </script>
</body>
</html>`;
}
