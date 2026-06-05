# @mcp-pane/playwright

**Playwright fixtures for end-to-end testing of MCP Apps in a real browser.**

```bash
npm install --save-dev @mcp-pane/playwright @playwright/test
```

`@mcp-pane/playwright` lets you test the **actual UI** of your MCP App — the iframe, the postMessage bridge, the bidirectional flow — in a real browser, the same way Claude Desktop or VS Code would render it.

This is the **only** testing tool for MCP Apps that exercises the iframe and the host↔UI postMessage protocol end-to-end. Protocol-level tests with `@mcp-pane/test` are great for tools and resources, but they can't catch UI regressions.

## What it gives you

- A `mcpApp` fixture that spins up your server, renders the UI in an iframe inside a real Chromium page, and bridges postMessage exactly like a real MCP host does
- `mcpApp.iframe` — Playwright `FrameLocator` for the UI inside the sandbox
- `mcpApp.toolCalls` — observable list of tool calls the UI made via postMessage
- `mcpApp.mockTool()` — override any tool's response, propagated to the UI
- `mcpApp.getRecording()` — full session capture (tool calls + postMessage) auto-attached to failed test reports

## Quick start

```ts
import { test, expect } from '@mcp-pane/playwright';

test.use({
  server: {
    command: 'node',
    args: ['./dist/server.js'],
  },
});

test('dashboard opens and renders KPIs', async ({ mcpApp }) => {
  await mcpApp.open('show_dashboard', { period: 'week' });

  await expect(mcpApp.iframe.locator('text=Revenue')).toBeVisible();
  await expect(mcpApp.iframe.locator('text=/\\$[\\d,]+/')).toBeVisible();
});

test('bidirectional: clicking in iframe triggers tool/call back to server', async ({ mcpApp }) => {
  await mcpApp.open('show_dashboard', { period: 'week' });

  // User clicks a button inside the iframe
  await mcpApp.iframe.locator('button:has-text("month")').click();

  // The UI posts a tool/call back through our host. We observe it.
  await expect.poll(() => mcpApp.toolCalls).toContainEqual(
    expect.objectContaining({
      name: 'show_dashboard',
      args: expect.objectContaining({ period: 'month' }),
    })
  );

  // And the UI re-renders with the new data.
  await expect(mcpApp.iframe.locator('text=monthly')).toBeVisible();
});

test('UI handles extreme values gracefully', async ({ mcpApp }) => {
  // Mock before open so the UI gets our crafted data
  mcpApp.mockTool('show_dashboard', () => ({
    totals: { revenue: 0, deals: 0 },  // edge case
  }));

  await mcpApp.open('show_dashboard', { period: 'week' });

  await expect(mcpApp.iframe.locator('text=$0')).toBeVisible();
});
```

## How it works under the hood

```
┌─────────────────────────────────────────────────────┐
│  Playwright (Chromium)                              │
│  ┌───────────────────────────────────────────────┐  │
│  │  Headless host page                           │  │
│  │  ┌─────────────────────────────────────────┐  │  │
│  │  │  <iframe sandbox="allow-scripts">       │  │  │
│  │  │     YOUR MCP APP UI                     │  │  │
│  │  │     (real, sandboxed, no same-origin)   │  │  │
│  │  └─────────────────────────────────────────┘  │  │
│  │              ↕ postMessage                    │  │
│  │  window.__mcpPane (host bridge)               │  │
│  └────────────────┬──────────────────────────────┘  │
└───────────────────┼─────────────────────────────────┘
                    ↕ Playwright evaluate
                    ↕ poll for new tool/calls
┌───────────────────┴─────────────────────────────────┐
│  McpAppFixture (Node.js test process)               │
│   ↕ McpHarness                                      │
│   ↕ stdio JSON-RPC                                  │
│  YOUR MCP SERVER (child process)                    │
└─────────────────────────────────────────────────────┘
```

The fixture spawns your MCP server through the same `McpHarness` from `@mcp-pane/test`, opens a Playwright page with a minimal "host shell" HTML, and polls `window.__mcpPane.getToolCalls()` to detect new tool calls from the UI. Each call is automatically proxied through the harness (or a mock you set), and the result is pushed back as a `tool/result` postMessage.

This is **exactly** the lifecycle a real MCP host implements. If your tests pass here, your UI works in Claude Desktop and VS Code.

## Auto-attached recordings on failure

When a test fails, the fixture automatically attaches a JSON recording of the session to the Playwright report:

- Every `tools/call` with args, result, duration
- Every `postMessage` between host and iframe, with direction
- Timing relative to test start

Open the HTML report, click the failed test, find `mcp-recording.json` in the attachments. This usually tells you immediately what went wrong.

## Browser support

Anything Playwright supports — Chromium, Firefox, WebKit. Defaults to Chromium since that's what Claude Desktop and VS Code use under the hood (Electron / Chromium-based).

## Companion packages

- **[@mcp-pane/test](https://npmjs.com/@mcp-pane/test)** — Vitest/Jest utilities for protocol-level tests (same `McpHarness` under the hood)
- **[mcp-pane](https://github.com/YOUR/mcp-pane)** — scaffolder for new MCP Apps

Works with any MCP server — official SDK, `mcp-use`, anything that speaks the standard MCP protocol with the Apps extension.

## License

MIT
