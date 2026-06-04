/**
 * Общие типы для MCP App testing.
 * Не публикуется отдельно, используется internally.
 */
export type ServerSpec = {
    /** Команда запуска MCP-сервера (как у Claude Desktop config) */
    command: string;
    /** Аргументы команды */
    args: string[];
    /** cwd для child process */
    cwd?: string;
    /** Переменные окружения */
    env?: Record<string, string>;
};
/** Раскладка _meta для MCP Apps-tool'а. Поддерживаем два формата:
 *  flat (`_meta['ui/resourceUri']`) и nested (`_meta.ui.resourceUri`).
 */
export type ToolUiMeta = {
    resourceUri?: string;
    csp?: Record<string, string[]>;
    permissions?: string[];
};
/** Запись об одном tool/call для time-travel recording. */
export type ToolCallRecord = {
    /** Хронологический порядковый номер в сессии */
    seq: number;
    /** Когда вызов был отправлен */
    at: number;
    /** Имя tool'а */
    name: string;
    /** Аргументы */
    args: Record<string, unknown>;
    /** Результат — либо value, либо ошибка */
    outcome: {
        type: 'success';
        result: unknown;
        durationMs: number;
    } | {
        type: 'error';
        message: string;
        durationMs: number;
    };
    /** Источник: тест (test/protocol), UI iframe (ui/postMessage), или mock */
    source: 'test' | 'ui' | 'mock';
};
/** Запись об одном postMessage между host и iframe. */
export type PostMessageRecord = {
    seq: number;
    at: number;
    direction: 'host-to-ui' | 'ui-to-host';
    data: unknown;
};
/** Полная запись сессии для time-travel debugging. */
export type SessionRecording = {
    version: 1;
    startedAt: number;
    endedAt: number;
    server: ServerSpec;
    toolCalls: ToolCallRecord[];
    postMessages: PostMessageRecord[];
    meta: {
        /** Тест, в рамках которого записана сессия */
        testName?: string;
        /** Результат теста */
        outcome?: 'pass' | 'fail' | 'unknown';
    };
};
//# sourceMappingURL=types.d.ts.map