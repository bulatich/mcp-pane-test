# Changelog

All notable changes to `@mcp-pane/test` and `@mcp-pane/playwright` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] — 2026-06-03

### Added — @mcp-pane/test

- `McpHarness` class with `createMcpHarness()` factory
- Typed `callTool<T>()` with automatic `isError` → throw conversion via `McpToolError`
- `callToolRaw()` returns unmodified `CallToolResult`
- Tool discovery: `listTools()`, `listAppTools()`, `getToolUiMeta()`
- Resource reading: `readUiResource()`, `readUiForTool()`
- Mocking: `mockTool()`, `unmockTool()`, `clearMocks()`
- Session recording: `getToolCalls()`, `getRecording()`, `resetRecording()`
- Vitest custom matchers: `toBeAppTool()`, `toHaveUiResource()`, `toBeValidMcpAppHtml()`, `toThrowMcpToolError()`
- UI snapshot normalisation: `snapshotUi()`
- Persistence helpers: `saveRecording()`, `loadRecording()`, `formatRecording()`

### Added — @mcp-pane/playwright

- `test` and `expect` fixtures via `test.extend<McpFixtures>`
- `mcpApp` fixture with auto-managed lifecycle
- `mcpApp.open(toolName, args)` — opens UI in real iframe
- `mcpApp.iframe` — Playwright FrameLocator inside the sandbox
- `mcpApp.toolCalls` — observable list of UI-initiated tool calls
- `mcpApp.mockTool()` — propagates mocks through harness
- `mcpApp.getRecording()` — auto-attached to failed Playwright reports
- Headless host page with sandboxed iframe and postMessage bridge
