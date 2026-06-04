/**
 * @mcp-pane/test — Vitest/Jest utilities for testing MCP Apps.
 *
 * Quick start:
 *
 *   import { createMcpHarness } from '@mcp-pane/test';
 *   import '@mcp-pane/test/matchers'; // optional: custom matchers
 *
 *   test('dashboard tool returns valid structure', async () => {
 *     const mcp = await createMcpHarness({
 *       command: 'node',
 *       args: ['./dist/server.js'],
 *     });
 *     try {
 *       const data = await mcp.callTool('show_dashboard', { period: 'week' });
 *       expect(data).toMatchObject({ totals: { revenue: expect.any(Number) } });
 *     } finally {
 *       await mcp.close();
 *     }
 *   });
 */

export { McpHarness, createMcpHarness } from './harness.js';
export type { HarnessOptions, ToolMock } from './harness.js';

export { snapshotUi } from './snapshot.js';
export type { UiSnapshot } from './snapshot.js';

export { saveRecording, loadRecording, formatRecording } from './recording.js';

// Re-export shared types so users don't need to install @mcp-pane/shared.
export type {
  ServerSpec,
  ToolUiMeta,
  ToolCallRecord,
  PostMessageRecord,
  SessionRecording,
} from '@mcp-pane/shared';
export { McpToolError, extractUiResourceUri, isAppTool } from '@mcp-pane/shared';
