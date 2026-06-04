# mcp-pane testing toolkit

Testing tools for **MCP Apps** — Model Context Protocol servers with interactive UIs.

[![CI](https://github.com/bulatich/mcp-pane-test/actions/workflows/ci.yml/badge.svg)](https://github.com/bulatich/mcp-pane-test/actions/workflows/ci.yml)

This monorepo contains two npm packages that work together but are useful independently:

## Packages

### [@mcp-pane/test](./packages/test/) — Vitest/Jest utilities

Protocol-level testing. Spin up your MCP server, call tools, read resources, assert MCP-specific properties.

- `McpHarness` with typed `callTool<T>()` and auto-`isError`-to-throw
- Custom matchers: `toBeAppTool()`, `toHaveUiResource()`, `toBeValidMcpAppHtml()`, `toThrowMcpToolError()`
- Mocking, recording, UI snapshots

### [@mcp-pane/playwright](./packages/playwright/) — Playwright fixtures

UI-level end-to-end testing. Render your UI in a real browser iframe with a real postMessage bridge.

- `mcpApp` fixture with `iframe` FrameLocator
- Bidirectional flow: observe tool calls from UI back to server
- Auto-attach session recordings to failed test reports

### Internal: `packages/shared`

Types and utilities shared between the two published packages. Not published.

### Internal: `fixtures/sample-server`

A minimal MCP App server used by both test suites — counter with +1 button. Vanilla JS UI, ~3 KB. Lives in the repo so tests are fully self-contained.

## Why two packages?

Different testing needs, different deps:

- **`@mcp-pane/test`** runs in any Node.js test runner. No browser. Fast (~50-100ms per call). Good for tools, resources, validation logic.
- **`@mcp-pane/playwright`** needs Playwright + a real browser. Slower (~500ms-1s per test). Catches what protocol tests can't — iframe rendering, UI state, postMessage timing.

Most projects will install both, but you can use either alone.

## Development

```bash
# Install
pnpm install

# Build everything (including the fixture server)
pnpm -r build

# Test packages
pnpm --filter @mcp-pane/test test          # 19 tests
pnpm --filter @mcp-pane/playwright test    # 5 tests

# Or all at once
pnpm -r test
```

## Status

`0.1.0` — initial release, APIs may change before `1.0`.

## License

MIT
