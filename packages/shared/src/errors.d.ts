/**
 * Специальный класс ошибки для tool-вызовов, которые сервер вернул
 * с `isError: true`. Содержит исходный текст из content[].
 *
 * Это нужно, чтобы в тестах можно было писать:
 *   await expect(mcp.callTool(...)).rejects.toThrow(McpToolError)
 *   await expect(mcp.callTool(...)).rejects.toThrow(/already exists/)
 */
export declare class McpToolError extends Error {
    readonly toolName: string;
    readonly content: unknown;
    readonly name = "McpToolError";
    constructor(message: string, toolName: string, content: unknown);
}
//# sourceMappingURL=errors.d.ts.map