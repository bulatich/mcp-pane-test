/**
 * Playwright fixtures for MCP Apps.
 *
 * Использование:
 *
 *   import { test, expect } from '@mcp-pane/playwright';
 *
 *   test.use({ server: { command: 'node', args: ['./dist/server.js'] } });
 *
 *   test('dashboard renders', async ({ mcpApp }) => {
 *     await mcpApp.open('show_dashboard', { period: 'week' });
 *     await expect(mcpApp.iframe.locator('text=Revenue')).toBeVisible();
 *   });
 *
 * Fixture `server` пользователь задаёт через test.use(). Fixture `mcpApp`
 * автоматически поднимает harness, рендерит host-page, начинает polling.
 */

import { test as base, expect as baseExpect } from '@playwright/test';
import { McpAppFixture } from './fixture.js';
import type { ServerSpec } from '@mcp-pane/test';

export type McpFixtures = {
  /** Описание сервера, который надо запустить. Задаётся через test.use(). */
  server: ServerSpec;
  /** McpAppFixture — главный объект для теста. */
  mcpApp: McpAppFixture;
};

export const test = base.extend<McpFixtures>({
  // pollInterval можно настраивать через test.use({ server: ... }),
  // но базовое значение — undefined и попадёт в default.
  server: [
    // По умолчанию падаем с понятным сообщением, если пользователь
    // забыл задать `test.use({ server: ... })`.
    {
      command: '',
      args: [],
    },
    { option: true },
  ],

  mcpApp: async ({ page, server }, use, testInfo) => {
    if (!server.command) {
      throw new Error(
        '@mcp-pane/playwright: please configure `test.use({ server: { command, args } })` ' +
        'before using mcpApp fixture'
      );
    }

    const fixture = await McpAppFixture.create(page, {
      ...server,
      testName: testInfo.title,
    });

    try {
      await use(fixture);
    } finally {
      // Если тест упал — автоматически прикрепляем recording к отчёту.
      if (testInfo.status !== testInfo.expectedStatus) {
        try {
          const recording = await fixture.getRecording('fail');
          await testInfo.attach('mcp-recording.json', {
            body: JSON.stringify(recording, null, 2),
            contentType: 'application/json',
          });
        } catch {
          // Recording attach — best-effort, не должен ронять teardown.
        }
      }
      await fixture.close();
    }
  },
});

/**
 * Расширенный expect с MCP-specific матчерами для FrameLocator.
 * Можно использовать как обычный expect.
 */
export const expect = baseExpect;
export { McpAppFixture };
