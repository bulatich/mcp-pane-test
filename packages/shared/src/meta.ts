/**
 * Утилиты для работы с MCP Apps-specific метаданными.
 *
 * Спецификация MCP Apps кладёт UI resource URI в `_meta`. Мы видели
 * два варианта раскладки в реальных серверах (вспомни наше demo):
 *   - flat: `_meta['ui/resourceUri']`
 *   - nested: `_meta.ui.resourceUri`
 *
 * Эти функции дают единый интерфейс над обоими.
 */

import type { ToolUiMeta } from './types.js';

type RawMeta = Record<string, unknown> | undefined;

/**
 * Извлекает UI resource URI из `_meta` tool'а. Возвращает `undefined`,
 * если у tool'а нет UI metadata (это обычный tool, не MCP App).
 */
export function extractUiResourceUri(meta: RawMeta): string | undefined {
  if (!meta) return undefined;

  const flat = meta['ui/resourceUri'];
  if (typeof flat === 'string') return flat;

  const ui = meta.ui as { resourceUri?: unknown } | undefined;
  if (ui && typeof ui.resourceUri === 'string') return ui.resourceUri;

  return undefined;
}

/** Извлекает CSP из `_meta` resource'а. */
export function extractUiCsp(meta: RawMeta): Record<string, string[]> | undefined {
  if (!meta) return undefined;

  const flat = meta['ui/csp'];
  if (flat && typeof flat === 'object') return flat as Record<string, string[]>;

  const ui = meta.ui as { csp?: Record<string, string[]> } | undefined;
  return ui?.csp;
}

/** Извлекает все UI-related meta поля в нормализованном виде. */
export function parseUiMeta(meta: RawMeta): ToolUiMeta {
  return {
    resourceUri: extractUiResourceUri(meta),
    csp: extractUiCsp(meta),
  };
}

/**
 * Проверяет, является ли tool MCP App-tool'ом (то есть содержит UI metadata).
 * Это критерий, который мы используем во многих местах.
 */
export function isAppTool(tool: { _meta?: RawMeta }): boolean {
  return extractUiResourceUri(tool._meta) !== undefined;
}
