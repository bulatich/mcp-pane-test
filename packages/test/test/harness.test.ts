/**
 * Self-test for @mcp-pane/test against the in-repo sample-server.
 *
 * The sample-server lives at fixtures/sample-server and provides:
 *   - get_counter (read tool with UI metadata)
 *   - increment_counter (write tool)
 *   - reset_counter (write tool)
 *   - validate_input (tool that throws — tests isError→throw conversion)
 *   - ui://counter/main (vanilla-JS UI)
 *
 * This serves both as our test suite AND as living documentation
 * of how to use @mcp-pane/test.
 */

import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import {
  createMcpHarness,
  McpToolError,
  snapshotUi,
  formatRecording,
  type McpHarness,
} from '../src/index.js';

// Resolve path to the fixture server relative to this test file.
const __dirname = dirname(fileURLToPath(import.meta.url));
const SERVER_PATH = resolve(__dirname, '../../../fixtures/sample-server/dist/server.js');

describe('McpHarness against sample-server', () => {
  let mcp: McpHarness;

  beforeEach(async () => {
    mcp = await createMcpHarness({
      command: 'node',
      args: [SERVER_PATH],
      testName: expect.getState().currentTestName,
    });
    // Reset counter so tests are independent
    await mcp.callTool('reset_counter', { value: 0 });
    mcp.resetRecording();
  });

  afterEach(async () => {
    await mcp.close();
  });

  // ============================================================
  // tools/list
  // ============================================================

  test('lists tools and detects MCP App tools', async () => {
    const tools = await mcp.listTools();
    expect(tools.length).toBeGreaterThan(0);

    const counter = tools.find((t) => t.name === 'get_counter');
    expect(counter).toBeDefined();
    expect(counter!).toBeAppTool();
    expect(counter!).toHaveUiResource('ui://counter/main');

    // increment_counter has NO UI metadata — it's a plain tool
    const increment = tools.find((t) => t.name === 'increment_counter');
    expect(increment).toBeDefined();
    expect(increment!).not.toBeAppTool();
  });

  test('listAppTools filters out non-UI tools', async () => {
    const all = await mcp.listTools();
    const appOnly = await mcp.listAppTools();
    expect(appOnly.length).toBeLessThan(all.length);
    for (const t of appOnly) {
      expect(t).toBeAppTool();
    }
  });

  test('getToolUiMeta returns parsed metadata', async () => {
    const meta = await mcp.getToolUiMeta('get_counter');
    expect(meta).toBeDefined();
    expect(meta!.resourceUri).toBe('ui://counter/main');

    // Non-App tool returns undefined
    const none = await mcp.getToolUiMeta('increment_counter');
    expect(none).toBeUndefined();
  });

  // ============================================================
  // tools/call
  // ============================================================

  test('calls tool and gets typed structured data', async () => {
    const data = await mcp.callTool<{ counter: number; lastUpdated: string }>(
      'get_counter'
    );
    expect(data).toMatchObject({
      counter: expect.any(Number),
      lastUpdated: expect.any(String),
    });
  });

  test('write tool mutates state across calls', async () => {
    const initial = await mcp.callTool<{ counter: number }>('get_counter');
    expect(initial.counter).toBe(0);

    await mcp.callTool('increment_counter', { by: 5 });
    await mcp.callTool('increment_counter', { by: 3 });

    const final = await mcp.callTool<{ counter: number }>('get_counter');
    expect(final.counter).toBe(8);
  });

  test('recording captures all tool calls in order', async () => {
    await mcp.callTool('increment_counter', { by: 1 });
    await mcp.callTool('increment_counter', { by: 2 });
    await mcp.callTool('get_counter');

    const calls = mcp.getToolCalls();
    expect(calls).toHaveLength(3);
    expect(calls.map((c) => c.name)).toEqual([
      'increment_counter',
      'increment_counter',
      'get_counter',
    ]);
    // seq is monotonic
    expect(calls[0].seq).toBe(1);
    expect(calls[1].seq).toBe(2);
    expect(calls[2].seq).toBe(3);
    // Every call recorded as success
    for (const c of calls) {
      expect(c.outcome.type).toBe('success');
      expect(c.source).toBe('test');
    }
  });

  // ============================================================
  // Error handling
  // ============================================================

  test('throws McpToolError when server returns isError', async () => {
    await expect(
      mcp.callTool('validate_input', { value: '' })
    ).rejects.toThrowMcpToolError(/cannot be empty/);

    await expect(
      mcp.callTool('validate_input', { value: 'bad input' })
    ).rejects.toThrowMcpToolError(/not allowed/);
  });

  test('successful validate_input passes through', async () => {
    const r = await mcp.callTool<{ ok: boolean; value: string }>(
      'validate_input',
      { value: 'good' }
    );
    expect(r.ok).toBe(true);
    expect(r.value).toBe('good');
  });

  test('recording captures errors with isError flag', async () => {
    await mcp.callTool('validate_input', { value: 'good' }).catch(() => {});
    await mcp.callTool('validate_input', { value: '' }).catch(() => {});

    const calls = mcp.getToolCalls();
    expect(calls).toHaveLength(2);
    expect(calls[0].outcome.type).toBe('success');
    expect(calls[1].outcome.type).toBe('error');
  });

  // ============================================================
  // resources/read
  // ============================================================

  test('reads UI resource as HTML', async () => {
    const html = await mcp.readUiResource('ui://counter/main');
    expect(html).toBeValidMcpAppHtml();
    expect(html.length).toBeGreaterThan(500);
  });

  test('readUiForTool is a shortcut via tool name', async () => {
    const html = await mcp.readUiForTool('get_counter');
    expect(html).toBeValidMcpAppHtml();
  });

  test('readUiForTool throws for non-App tool', async () => {
    await expect(mcp.readUiForTool('increment_counter')).rejects.toThrow(
      /no UI resource/i
    );
  });

  // ============================================================
  // Snapshots
  // ============================================================

  test('snapshotUi produces stable normalized structure', async () => {
    const html = await mcp.readUiForTool('get_counter');
    const snapshot = snapshotUi(html);

    expect(snapshot.doctype).toBe(true);
    expect(snapshot.title).toBe('Counter');
    expect(snapshot.inline.scriptsCount).toBeGreaterThan(0);
    expect(snapshot.inline.stylesBytes).toBeGreaterThan(0);
  });

  test('snapshot is identical across reads (no random hashes leak through)', async () => {
    const html1 = await mcp.readUiForTool('get_counter');
    const html2 = await mcp.readUiForTool('get_counter');
    expect(snapshotUi(html1)).toEqual(snapshotUi(html2));
  });

  // ============================================================
  // Mocking
  // ============================================================

  test('mockTool overrides server response', async () => {
    mcp.mockTool('get_counter', () => ({
      counter: 9999,
      lastUpdated: 'mocked',
    }));

    const result = await mcp.callTool<{ counter: number; lastUpdated: string }>(
      'get_counter'
    );
    expect(result.counter).toBe(9999);
    expect(result.lastUpdated).toBe('mocked');

    const calls = mcp.getToolCalls();
    expect(calls[0].source).toBe('mock');
  });

  test('mockTool can also throw to simulate errors', async () => {
    mcp.mockTool('get_counter', () => {
      throw new Error('Simulated failure');
    });

    await expect(mcp.callTool('get_counter')).rejects.toThrow(/Simulated/);
    const calls = mcp.getToolCalls();
    expect(calls[0].outcome.type).toBe('error');
  });

  test('clearMocks restores normal behavior', async () => {
    mcp.mockTool('get_counter', () => ({ counter: 999, lastUpdated: 'x' }));
    const mocked = await mcp.callTool<{ counter: number }>('get_counter');
    expect(mocked.counter).toBe(999);

    mcp.clearMocks();
    const real = await mcp.callTool<{ counter: number }>('get_counter');
    expect(real.counter).toBe(0);
  });

  // ============================================================
  // Recording
  // ============================================================

  test('getRecording produces a complete session', async () => {
    await mcp.callTool('increment_counter', { by: 1 });
    await mcp.readUiResource('ui://counter/main');

    const rec = mcp.getRecording('pass');
    expect(rec.version).toBe(1);
    expect(rec.toolCalls).toHaveLength(1);
    expect(rec.meta.outcome).toBe('pass');
    expect(rec.server.command).toBe('node');

    const formatted = formatRecording(rec);
    expect(formatted).toContain('increment_counter');
    expect(formatted).toContain('OK');
  });

  test('resetRecording clears history', async () => {
    await mcp.callTool('get_counter');
    expect(mcp.getToolCalls()).toHaveLength(1);

    mcp.resetRecording();
    expect(mcp.getToolCalls()).toHaveLength(0);
  });
});
