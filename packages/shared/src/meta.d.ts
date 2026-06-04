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
export declare function extractUiResourceUri(meta: RawMeta): string | undefined;
/** Извлекает CSP из `_meta` resource'а. */
export declare function extractUiCsp(meta: RawMeta): Record<string, string[]> | undefined;
/** Извлекает все UI-related meta поля в нормализованном виде. */
export declare function parseUiMeta(meta: RawMeta): ToolUiMeta;
/**
 * Проверяет, является ли tool MCP App-tool'ом (то есть содержит UI metadata).
 * Это критерий, который мы используем во многих местах.
 */
export declare function isAppTool(tool: {
    _meta?: RawMeta;
}): boolean;
export {};
//# sourceMappingURL=meta.d.ts.map