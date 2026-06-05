/**
 * @mcp-pane/playwright — Playwright fixtures for testing MCP Apps.
 *
 * Quick start:
 *
 *   import { test, expect } from '@mcp-pane/playwright';
 *
 *   test.use({
 *     server: { command: 'node', args: ['./dist/server.js'] }
 *   });
 *
 *   test('dashboard works', async ({ mcpApp }) => {
 *     await mcpApp.open('show_dashboard', { period: 'week' });
 *     await expect(mcpApp.iframe.locator('text=Revenue')).toBeVisible();
 *
 *     await mcpApp.iframe.locator('button:has-text("month")').click();
 *     await expect.poll(() => mcpApp.toolCalls).toContainEqual({
 *       name: 'show_dashboard',
 *       args: { period: 'month' },
 *     });
 *   });
 */

export { test, expect, McpAppFixture, type McpFixtures } from './test.js';
export type { McpAppFixtureOptions } from './fixture.js';
