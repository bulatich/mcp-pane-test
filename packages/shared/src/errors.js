/**
 * Специальный класс ошибки для tool-вызовов, которые сервер вернул
 * с `isError: true`. Содержит исходный текст из content[].
 *
 * Это нужно, чтобы в тестах можно было писать:
 *   await expect(mcp.callTool(...)).rejects.toThrow(McpToolError)
 *   await expect(mcp.callTool(...)).rejects.toThrow(/already exists/)
 */
export class McpToolError extends Error {
    toolName;
    content;
    name = 'McpToolError';
    constructor(message, toolName, content) {
        super(message);
        this.toolName = toolName;
        this.content = content;
    }
}
//# sourceMappingURL=errors.js.map