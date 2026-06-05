/**
 * McpAppFixture — то, что тест получает через Playwright fixture.
 *
 * Объединяет McpHarness (наш test-пакет) и Playwright Page.
 * Жизненный цикл:
 *  1. Playwright создаёт fixture: поднимает MCP-сервер через Harness,
 *     открывает страницу с host-page HTML.
 *  2. Тест вызывает `mcpApp.open('show_dashboard', {...})`:
 *       - harness.callTool('show_dashboard', args) — данные
 *       - harness.readUiForTool('show_dashboard') — HTML
 *       - page.evaluate(__mcpPane.openApp(...)) — рендерим в iframe
 *  3. Тест взаимодействует с iframe через `mcpApp.iframe` (Playwright FrameLocator).
 *  4. После теста — fixture closes harness и context.
 *
 * Bidirectional flow: UI внутри iframe шлёт postMessage `tool/call`,
 * host-page их собирает. Fixture регулярно опрашивает через
 * `getToolCalls()` и автоматически проксирует на реальный сервер через
 * harness (или применяет mock'и).
 */

import type { Page, FrameLocator } from '@playwright/test';
import { McpHarness, type HarnessOptions } from '@mcp-pane/test';
import type { ToolMock } from '@mcp-pane/test';
import type { PostMessageRecord } from '@mcp-pane/test';
import { buildHostPageHtml } from './host-page.js';

export type McpAppFixtureOptions = HarnessOptions & {
  /** Интервал опроса postMessage от UI в миллисекундах (по умолчанию 50ms). */
  pollInterval?: number;
};

type ToolCallFromUi = {
  name: string;
  args: Record<string, unknown>;
  callId?: string;
};

export class McpAppFixture {
  private harness: McpHarness;
  private polling = false;
  private pollTimer?: ReturnType<typeof setTimeout>;
  private processedSeq = 0;
  private toolCallHistory: ToolCallFromUi[] = [];
  private pollInterval: number;

  private constructor(
    public readonly page: Page,
    harness: McpHarness,
    opts: McpAppFixtureOptions
  ) {
    this.harness = harness;
    this.pollInterval = opts.pollInterval ?? 50;
  }

  /**
   * Фабрика. Подключает MCP-сервер, открывает host-page, начинает polling.
   * Должна вызываться внутри Playwright fixture'а.
   */
  static async create(
    page: Page,
    opts: McpAppFixtureOptions
  ): Promise<McpAppFixture> {
    const harness = await McpHarness.create(opts);

    // Грузим host-page как data URL — не нужен веб-сервер.
    const html = buildHostPageHtml();
    await page.setContent(html, { waitUntil: 'load' });

    // Ждём, пока __mcpPane появится на window (наша guarantee).
    await page.waitForFunction(() => (window as any).__mcpPane?.ready === true);

    const fixture = new McpAppFixture(page, harness, opts);
    fixture.startPolling();
    return fixture;
  }

  // ============================================================
  // Открытие приложения
  // ============================================================

  /**
   * Вызвать tool сервера и отрендерить его UI в iframe.
   *
   * После вызова `mcpApp.iframe` указывает на свежемонтированный iframe.
   */
  async open(toolName: string, args: Record<string, unknown> = {}): Promise<void> {
    // 1. Узнаём URI UI-ресурса
    const meta = await this.harness.getToolUiMeta(toolName);
    if (!meta?.resourceUri) {
      throw new Error(`Tool "${toolName}" has no UI metadata — not an MCP App tool`);
    }

    // 2. Вызываем tool и читаем HTML параллельно
    const [data, html] = await Promise.all([
      this.harness.callTool<unknown>(toolName, args),
      this.harness.readUiResource(meta.resourceUri),
    ]);

    // 3. Просим host-page смонтировать iframe
    await this.page.evaluate(
      ({ uri, html, data }) => (window as any).__mcpPane.openApp(uri, html, data),
      { uri: meta.resourceUri, html, data }
    );

    // 4. Сбрасываем processedSeq — это новый iframe, история начинается с 0
    this.processedSeq = 0;
  }

  // ============================================================
  // Доступ к UI
  // ============================================================

  /** Playwright FrameLocator для iframe с загруженным UI. */
  get iframe(): FrameLocator {
    return this.page.frameLocator('iframe[data-mcp-uri]');
  }

  // ============================================================
  // Tool calls от UI
  // ============================================================

  /**
   * Все tool/call сообщения, которые UI прислал из iframe с момента
   * открытия (или последнего clearHistory). Каждый вызов в этом
   * списке означает, что UI в iframe попросил host'а вызвать tool.
   */
  get toolCalls(): readonly ToolCallFromUi[] {
    return this.toolCallHistory;
  }

  /** Очистить историю tool/call'ов от UI. */
  clearToolCalls(): void {
    this.toolCallHistory = [];
  }

  // ============================================================
  // Mocking
  // ============================================================

  /** Делегируем в harness. */
  mockTool(name: string, mock: ToolMock): void {
    this.harness.mockTool(name, mock);
  }

  unmockTool(name: string): void {
    this.harness.unmockTool(name);
  }

  clearMocks(): void {
    this.harness.clearMocks();
  }

  // ============================================================
  // Recording
  // ============================================================

  /**
   * Возвращает полную запись сессии, включая postMessage'ы между
   * host'ом и iframe (для time-travel debugging).
   */
  async getRecording(outcome: 'pass' | 'fail' | 'unknown' = 'unknown') {
    // Подтягиваем последние postMessages из браузерного контекста.
    const [received, sent] = await Promise.all([
      this.page.evaluate(() => (window as any).__mcpPane.getReceivedMessages()),
      this.page.evaluate(() => (window as any).__mcpPane.getSentMessages()),
    ]);

    // Аккумулируем postMessages в harness recording.
    for (const m of received as Array<{ at: number; data: unknown }>) {
      this.harness.recordPostMessage({ direction: 'ui-to-host', data: m.data });
    }
    for (const m of sent as Array<{ at: number; data: unknown }>) {
      this.harness.recordPostMessage({ direction: 'host-to-ui', data: m.data });
    }

    return this.harness.getRecording(outcome);
  }

  // ============================================================
  // Lifecycle
  // ============================================================

  async close(): Promise<void> {
    this.stopPolling();
    await this.harness.close();
  }

  // ============================================================
  // Internal: polling postMessage от UI
  // ============================================================

  private startPolling(): void {
    this.polling = true;
    this.scheduleNextPoll();
  }

  private stopPolling(): void {
    this.polling = false;
    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = undefined;
    }
  }

  private scheduleNextPoll(): void {
    if (!this.polling) return;
    this.pollTimer = setTimeout(() => this.poll(), this.pollInterval);
  }

  private async poll(): Promise<void> {
    if (!this.polling) return;
    try {
      const calls = await this.page.evaluate(() =>
        (window as any).__mcpPane.getToolCalls()
      );

      // Берём только новые (после processedSeq).
      const newCalls = (calls as ToolCallFromUi[]).slice(this.processedSeq);
      this.processedSeq = calls.length;

      // Проксируем каждый tool call через harness (он сам решит — реальный или mock).
      for (const call of newCalls) {
        this.toolCallHistory.push(call);
        this.proxyToolCall(call).catch((err) => {
          // Логируем, но не падаем — тест сам решит, как реагировать.
          console.error('[mcp-pane/playwright] tool/call failed:', err);
        });
      }
    } catch (err) {
      // Page might be navigating or closed — skip this tick.
    } finally {
      this.scheduleNextPoll();
    }
  }

  private async proxyToolCall(call: ToolCallFromUi): Promise<void> {
    try {
      const result = await this.harness.callTool(call.name, call.args);
      await this.page.evaluate(
        ({ result, callId }) =>
          (window as any).__mcpPane.pushToUi({
            type: 'tool/result',
            callId,
            payload: result,
          }),
        { result, callId: call.callId }
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.page.evaluate(
        ({ message, callId }) =>
          (window as any).__mcpPane.pushToUi({
            type: 'tool/result',
            callId,
            error: message,
          }),
        { message, callId: call.callId }
      );
    }
  }
}
