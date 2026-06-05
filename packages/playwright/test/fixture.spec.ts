/**
 * Playwright self-test для @mcp-pane/playwright.
 *
 * Этот тест — самое полное доказательство, что весь стек работает:
 *   1. Поднимается реальный MCP-сервер (section-dashboard из demo)
 *   2. Открывается реальная страница с iframe в Chromium
 *   3. UI рендерится, постмесседж-мост работает
 *   4. Bidirectional flow: клик в iframe → tool/call → результат назад
 *   5. Mocking подменяет ответы
 *   6. Recording фиксирует всё для отладки
 *
 * Если этот тест проходит — фреймворк готов к публикации.
 */

import { test, expect } from '../src/index.js';

const SERVER_PATH = '/home/claude/demo/section-dashboard/dist/server.js';

test.use({
  server: {
    command: 'node',
    args: [SERVER_PATH],
  },
});

test.describe('McpAppFixture against real section-dashboard', () => {
  test('opens dashboard and renders KPIs from initial tool result', async ({ mcpApp }) => {
    await mcpApp.open('show_dashboard', { quarter: 'Q1', region: 'ALL' });

    // Iframe должен показать KPI с данными от сервера.
    // Используем регистронезависимое сравнение, потому что в UI есть text-transform.
    const revenueRow = mcpApp.iframe.locator('text=/выручка/i').first();
    await expect(revenueRow).toBeVisible({ timeout: 10_000 });

    // И сумму, которая пришла от сервера.
    await expect(mcpApp.iframe.locator('text=/\\$[\\d,]+/').first()).toBeVisible();
  });

  test('bidirectional flow: click in iframe triggers tool/call back to server', async ({ mcpApp }) => {
    await mcpApp.open('show_dashboard', { quarter: 'Q1', region: 'ALL' });

    // Дожидаемся, пока UI отрисуется
    await expect(mcpApp.iframe.locator('text=Q1 ·')).toBeVisible();

    // Кликаем по кнопке Q3 в UI
    await mcpApp.iframe.locator('button:has-text("Q3")').click();

    // Через несколько миллисекунд UI пришлёт нам tool/call со своими параметрами,
    // мы это запишем в toolCalls. Используем poll, потому что postMessage асинхронен.
    await expect.poll(() => mcpApp.toolCalls.map((c) => ({ name: c.name, args: c.args })))
      .toContainEqual({
        name: 'show_dashboard',
        args: { quarter: 'Q3', region: 'ALL' },
      });

    // И UI должен обновиться новыми данными — подзаголовок сменится на Q3.
    await expect(mcpApp.iframe.locator('text=Q3 ·')).toBeVisible();
  });

  test('mockTool overrides server response in UI', async ({ mcpApp }) => {
    // Подменяем ответ ДО открытия. Когда UI потом кликнет на Q3,
    // получит наши mock-данные.
    await mcpApp.open('show_dashboard', { quarter: 'Q1' });

    mcpApp.mockTool('show_dashboard', () => ({
      quarter: 'Q1',
      region: 'MOCKED',
      totals: { revenue: 9_999_999_999, deals: 1, avg_deal: 1 },
      by_month: [],
      by_product: [],
    }));

    // Триггерим повторный tool call через UI
    await mcpApp.iframe.locator('button:has-text("Q2")').click();

    // UI должен показать mocked данные
    await expect(mcpApp.iframe.locator('text=MOCKED')).toBeVisible({ timeout: 10_000 });
  });

  test('recording captures full session', async ({ mcpApp }) => {
    await mcpApp.open('show_dashboard', { quarter: 'Q1' });
    await mcpApp.iframe.locator('button:has-text("Q3")').click();

    // Ждём, пока bidirectional flow завершится
    await expect.poll(() => mcpApp.toolCalls.length).toBeGreaterThan(0);

    const recording = await mcpApp.getRecording('pass');

    // Должны быть tool calls: один от open(), один от клика в UI
    expect(recording.toolCalls.length).toBeGreaterThanOrEqual(2);

    // Должны быть postMessage'ы: host → UI (initial data) и UI → host (tool/call)
    expect(recording.postMessages.length).toBeGreaterThan(0);

    const directions = recording.postMessages.map((m) => m.direction);
    expect(directions).toContain('ui-to-host');
  });

  test('handles tool errors gracefully', async ({ mcpApp }) => {
    // Мокаем tool, чтобы он бросал ошибку
    mcpApp.mockTool('show_dashboard', () => {
      throw new Error('Simulated server failure');
    });

    // Вызов через UI приведёт к ошибке на mock, но fixture не должна
    // упасть — она пушит ошибку в UI как tool/result с error.
    await mcpApp.open('show_dashboard', { quarter: 'Q1' }).catch(() => {
      // open() сам по себе бросит — потому что начальный tool call упал
    });

    // Recording всё равно должен зафиксировать попытку
    const recording = await mcpApp.getRecording('fail');
    expect(recording.toolCalls.length).toBeGreaterThan(0);
    expect(recording.toolCalls[0].outcome.type).toBe('error');
  });
});
