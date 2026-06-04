/**
 * Sample MCP App server — fixture for testing @mcp-pane/test
 * and @mcp-pane/playwright.
 *
 * Intentionally minimal — just enough to cover every scenario
 * our test packages need to exercise:
 *
 *   - get_counter()           — read-only tool, returns current state
 *   - increment_counter(by?)  — write tool, mutates and returns
 *   - reset_counter(value?)   — write tool, replaces state
 *   - validate_input(value)   — tool that throws on invalid input
 *                                (tests isError→throw conversion)
 *
 *   - ui://counter/main       — minimal vanilla-JS UI that:
 *       • renders current count
 *       • posts ui/ready and waits for tool/result
 *       • has a +1 button that posts tool/call (bidirectional)
 *
 * Used by:
 *   - packages/test/test/*.test.ts
 *   - packages/playwright/test/*.spec.ts
 *
 * Build: `pnpm --filter @mcp-pane/sample-server build`
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const UI_HTML = readFileSync(join(__dirname, 'ui', 'index.html'), 'utf-8');

// ============================================================
// State
// ============================================================

let counter = 0;

function snapshot() {
  return { counter, lastUpdated: new Date().toISOString() };
}

// ============================================================
// Server
// ============================================================

const server = new McpServer({ name: 'sample-server', version: '0.0.0' });

server.registerTool(
  'get_counter',
  {
    title: 'Get Counter',
    description: 'Opens the counter UI showing current value.',
    inputSchema: {},
    _meta: { 'ui/resourceUri': 'ui://counter/main' },
  },
  async () => ({
    structuredContent: snapshot(),
    content: [{ type: 'text', text: `Counter is ${counter}` }],
  })
);

server.registerTool(
  'increment_counter',
  {
    title: 'Increment Counter',
    description: 'Increments the counter by N (default 1).',
    inputSchema: {
      by: z.number().int().default(1),
    },
  },
  async ({ by }) => {
    counter += by;
    return {
      structuredContent: snapshot(),
      content: [{ type: 'text', text: `Counter is now ${counter}` }],
    };
  }
);

server.registerTool(
  'reset_counter',
  {
    title: 'Reset Counter',
    description: 'Sets the counter to a specific value (default 0).',
    inputSchema: {
      value: z.number().int().default(0),
    },
  },
  async ({ value }) => {
    counter = value;
    return {
      structuredContent: snapshot(),
      content: [{ type: 'text', text: `Counter reset to ${counter}` }],
    };
  }
);

server.registerTool(
  'validate_input',
  {
    title: 'Validate Input',
    description: 'Throws if value is empty or contains "bad". Used to test error handling.',
    inputSchema: {
      value: z.string(),
    },
  },
  async ({ value }) => {
    if (value.trim() === '') {
      throw new Error('Value cannot be empty');
    }
    if (value.includes('bad')) {
      throw new Error(`Value "${value}" is not allowed`);
    }
    return {
      structuredContent: { ok: true, value },
      content: [{ type: 'text', text: `Validated: ${value}` }],
    };
  }
);

// ============================================================
// UI resource
// ============================================================

server.registerResource(
  'counter-ui',
  'ui://counter/main',
  {
    title: 'Counter UI',
    description: 'Minimal counter UI for testing the postMessage bridge',
    mimeType: 'text/html',
    _meta: {
      'ui/csp': {
        'script-src': ["'self'", "'unsafe-inline'"],
        'style-src': ["'self'", "'unsafe-inline'"],
      },
    },
  },
  async (uri) => ({
    contents: [{ uri: uri.href, mimeType: 'text/html', text: UI_HTML }],
  })
);

// ============================================================
// Run
// ============================================================

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[sample-server] ready');
}

main().catch((err) => {
  console.error('[sample-server] fatal:', err);
  process.exit(1);
});
