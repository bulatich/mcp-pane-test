/**
 * Специальный класс ошибки для tool-вызовов, которые сервер вернул
 * с `isError: true`. Содержит исходный текст из content[].
 *
 * Это нужно, чтобы в тестах можно было писать:
 *   await expect(mcp.callTool(...)).rejects.toThrow(McpToolError)
 *   await expect(mcp.callTool(...)).rejects.toThrow(/already exists/)
 */

export class McpToolError extends Error {
  override readonly name = 'McpToolError';

  constructor(
    message: string,
    public readonly toolName: string,
    public readonly content: unknown
  ) {
    super(message);
  }
}
