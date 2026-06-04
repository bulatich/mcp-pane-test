/**
 * Кастомные Vitest matchers для MCP Apps.
 *
 * Использование:
 *
 *   // vitest.config.ts или setupFiles:
 *   import '@mcp-pane/test/matchers';
 *
 *   // в тесте:
 *   expect(tool).toBeAppTool();
 *   expect(tool).toHaveUiResource('ui://dashboard/main');
 *   expect(html).toBeValidMcpAppHtml();
 *   expect(callPromise).rejects.toThrowMcpToolError(/already exists/);
 *
 * Matcher'ы возвращают { pass, message } — стандартный Vitest интерфейс.
 * Сообщения об ошибках максимально конкретные — это то, на что
 * пользователь смотрит при упавшем тесте.
 */

import { expect } from 'vitest';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { extractUiResourceUri, isAppTool, McpToolError } from '@mcp-pane/shared';

// ============================================================
// Type augmentation для Vitest
// ============================================================

interface CustomMatchers<R = unknown> {
  /** Tool имеет `_meta` с UI resourceUri (то есть является MCP App-tool'ом). */
  toBeAppTool(): R;
  /** Tool имеет UI resourceUri, равный указанному. */
  toHaveUiResource(expectedUri: string): R;
  /** HTML-строка выглядит как валидный MCP App UI (имеет doctype и закрытые теги). */
  toBeValidMcpAppHtml(): R;
  /** Promise отклоняется с McpToolError, опционально проверяя message. Используется через `.rejects`. */
  toThrowMcpToolError(messagePattern?: string | RegExp): R;
}

declare module 'vitest' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface Matchers<T = any> extends CustomMatchers<T> {}
}

// ============================================================
// Matchers
// ============================================================

expect.extend({
  toBeAppTool(received: Tool) {
    const pass = isAppTool(received);
    return {
      pass,
      message: () =>
        pass
          ? `expected tool "${received.name}" NOT to be an MCP App tool, but it has UI metadata`
          : `expected tool "${received.name}" to be an MCP App tool ` +
            `(have _meta["ui/resourceUri"]), but it does not`,
      actual: received._meta,
      expected: { 'ui/resourceUri': '<some-uri>' },
    };
  },

  toHaveUiResource(received: Tool, expectedUri: string) {
    const actual = extractUiResourceUri(received._meta);
    const pass = actual === expectedUri;
    return {
      pass,
      message: () =>
        pass
          ? `expected tool "${received.name}" NOT to have UI resource "${expectedUri}"`
          : `expected tool "${received.name}" to have UI resource "${expectedUri}", ` +
            `but got "${actual ?? '<none>'}"`,
      actual,
      expected: expectedUri,
    };
  },

  toBeValidMcpAppHtml(received: string) {
    if (typeof received !== 'string') {
      return {
        pass: false,
        message: () => `expected a string, got ${typeof received}`,
      };
    }

    const checks = {
      hasDoctype: /<!doctype/i.test(received),
      hasHtmlTag: /<html[\s>]/i.test(received),
      hasClosingHtml: /<\/html>/i.test(received),
      reasonableSize: received.length >= 100,
    };

    const failed = Object.entries(checks).filter(([, ok]) => !ok).map(([k]) => k);
    const pass = failed.length === 0;

    return {
      pass,
      message: () =>
        pass
          ? `expected HTML NOT to be a valid MCP App UI, but it is`
          : `expected HTML to be a valid MCP App UI, but failed checks: ${failed.join(', ')}`,
    };
  },

  /**
   * Matcher для McpToolError. Используется через `.rejects`:
   *
   *   await expect(mcp.callTool(...)).rejects.toThrowMcpToolError();
   *   await expect(mcp.callTool(...)).rejects.toThrowMcpToolError(/not allowed/);
   *
   * Когда вызывается через `.rejects`, Vitest сам ловит ошибку и передаёт
   * её сюда как `received`. Если используется без `.rejects` — `received`
   * должен сам быть ошибкой (или функцией, которая её бросает — редкий случай).
   */
  toThrowMcpToolError(received: unknown, messagePattern?: string | RegExp) {
    // Vitest .rejects уже передал нам caught error.
    // Если кто-то вызвал на не-ошибке — это явный bug в тесте.
    if (!(received instanceof McpToolError)) {
      const actualType =
        received instanceof Error ? received.constructor.name :
        received === undefined ? 'no error (Promise resolved)' :
        typeof received;
      const actualMsg =
        received instanceof Error ? received.message :
        received === undefined ? '' :
        String(received);
      return {
        pass: false,
        message: () =>
          `expected to reject with McpToolError, but got ${actualType}` +
          (actualMsg ? `: ${actualMsg}` : ''),
      };
    }

    if (messagePattern !== undefined) {
      const matches =
        typeof messagePattern === 'string'
          ? received.message.includes(messagePattern)
          : messagePattern.test(received.message);
      return {
        pass: matches,
        message: () =>
          matches
            ? `expected McpToolError message NOT to match ${messagePattern}, but got: ${received.message}`
            : `expected McpToolError message to match ${messagePattern}, got: ${received.message}`,
      };
    }

    return {
      pass: true,
      message: () => `expected NOT to throw McpToolError, but it did: ${received.message}`,
    };
  },
});
