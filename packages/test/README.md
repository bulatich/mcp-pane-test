# @mcp-pane/test

**Vitest/Jest utilities for testing MCP Apps at the protocol level.**

```bash
npm install --save-dev @mcp-pane/test
```

`@mcp-pane/test` is the protocol-testing companion in the `mcp-pane` toolkit. It spins up your MCP server through stdio, gives you a typed client, records every interaction for time-travel debugging, and adds MCP-specific matchers to your existing test runner.

Works with **Vitest** (first-class), **Jest**, and any runner that supports custom matchers. It does **not** replace your test runner — it sits on top.

## What it gives you

- **`McpHarness`** — typed wrapper over the official MCP client. `callTool()`, `readUiResource()`, `listAppTools()`, auto-`isError`-to-throw conversion
- **Custom matchers** — `toBeAppTool()`, `toHaveUiResource()`, `toBeValidMcpAppHtml()`, `toThrowMcpToolError()`
- **Recording** — every tool call and postMessage is captured, can be saved to disk for debugging failed CI runs
- **Mocking** — override any tool's response from your test without touching the server
- **UI snapshots** — `snapshotUi()` produces a normalized HTML signature that's stable across builds

## Quick start

```ts
import { describe, test, expect, beforeEach, afterEach } from 'vitest';
import { createMcpHarness, type McpHarness } from '@mcp-pane/test';
import '@mcp-pane/test/matchers';

describe('my MCP App', () => {
  let mcp: McpHarness;

  beforeEach(async () => {
    mcp = await createMcpHarness({
      command: 'node',
      args: ['./dist/server.js'],
    });
  });

  afterEach(() => mcp.close());

  test('dashboard tool is registered with UI metadata', async () => {
    const tools = await mcp.listTools();
    const dashboard = tools.find((t) => t.name === 'show_dashboard');
    expect(dashboard).toBeAppTool();
    expect(dashboard).toHaveUiResource('ui://dashboard/main');
  });

  test('dashboard returns valid structured data', async () => {
    const data = await mcp.callTool<DashboardData>('show_dashboard', {
      period: 'week',
    });
    expect(data.totals.revenue).toBeTypeOf('number');
  });

  test('UI is valid HTML', async () => {
    const html = await mcp.readUiForTool('show_dashboard');
    expect(html).toBeValidMcpAppHtml();
  });

  test('validation rejects bad input', async () => {
    await expect(
      mcp.callTool('update_row', { rowId: 'missing' })
    ).rejects.toThrowMcpToolError(/not found/);
  });
});
```

## Mocking server responses

```ts
mcp.mockTool('show_dashboard', () => ({
  totals: { revenue: 999_999_999, deals: 1 },  // extreme value
}));

const data = await mcp.callTool('show_dashboard', { period: 'week' });
expect(data.totals.revenue).toBe(999_999_999);
```

## Recording and time-travel debugging

```ts
import { saveRecording, formatRecording } from '@mcp-pane/test';

test('complex flow', async () => {
  try {
    // ... your test logic ...
  } catch (err) {
    const recording = mcp.getRecording('fail');
    console.log(formatRecording(recording));
    await saveRecording('./test-failures/complex-flow.json', recording);
    throw err;
  }
});
```

The recording captures every tool call (name, args, outcome, duration, source), making it trivial to inspect what happened in CI failures.

## UI snapshots

The raw HTML returned from `resources/read` includes build hashes and ordering that change between builds. `snapshotUi()` extracts a **stable structural signature**:

```ts
import { snapshotUi } from '@mcp-pane/test';

test('UI structure is stable', async () => {
  const html = await mcp.readUiForTool('show_dashboard');
  expect(snapshotUi(html)).toMatchSnapshot();
});
```

The snapshot includes doctype, title, meta tags, root element IDs, and asset sizes — but not the volatile bundle hashes.

## API

See [API.md](./API.md) for full reference (TODO before 1.0).

## Companion packages

- **[mcp-pane](https://github.com/YOUR/mcp-pane)** — scaffolder for new MCP Apps
- **[@mcp-pane/playwright](https://npmjs.com/@mcp-pane/playwright)** — Playwright fixtures for UI-level testing

Works with any MCP server — whether scaffolded by `mcp-pane`, written from scratch on the official SDK, or built with `mcp-use` / other frameworks.

## License

MIT
