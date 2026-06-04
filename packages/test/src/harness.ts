/**
 * McpHarness — тестовый wrapper над MCP-клиентом.
 *
 * Зачем нужен поверх raw @modelcontextprotocol/sdk Client:
 *
 *  1. Удобный lifecycle: createMcpHarness() возвращает уже подключенный
 *     инстанс, без необходимости вручную connect()/close() в каждом тесте.
 *
 *  2. Запись истории: все tools/call, resources/read, ошибки фиксируются
 *     для time-travel debugging.
 *
 *  3. Mocking: можно подменить ответ tool'а из теста, не трогая сервер.
 *
 *  4. isError → throw: SDK по умолчанию возвращает ошибки tool-handler'а
 *     как успешный ответ с `isError: true` (это для LLM). В тестах хочется
 *     обычные rejected Promise'ы — мы конвертируем здесь. Тот же урок,
 *     что мы выучили в demo backend-host'е.
 *
 *  5. Лёгкое снятие snapshot'ов: getRecording() возвращает полную сессию
 *     для записи в файл / сравнения / отладки.
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Tool, CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import {
  type ServerSpec,
  type ToolCallRecord,
  type PostMessageRecord,
  type SessionRecording,
  type ToolUiMeta,
  parseUiMeta,
  isAppTool,
  extractUiResourceUri,
  McpToolError,
} from '@mcp-pane/shared';

/** Конфигурация для создания harness'а. */
export type HarnessOptions = ServerSpec & {
  /** Имя теста — попадёт в recording для отладки */
  testName?: string;
  /** Записывать ли историю (по умолчанию true). Можно отключить для экономии памяти в больших тестах. */
  record?: boolean;
};

/** Мок-функция, заменяющая ответ конкретного tool'а. */
export type ToolMock = (args: Record<string, unknown>) => unknown | Promise<unknown>;

export class McpHarness {
  private client: Client;
  private toolCalls: ToolCallRecord[] = [];
  private postMessages: PostMessageRecord[] = [];
  private mocks = new Map<string, ToolMock>();
  private startedAt: number;
  private endedAt?: number;
  private seq = 0;
  private cachedTools?: Tool[];

  private constructor(
    client: Client,
    private spec: ServerSpec,
    private options: { testName?: string; record: boolean }
  ) {
    this.client = client;
    this.startedAt = Date.now();
  }

  /**
   * Фабрика — поднимает сервер через stdio и возвращает готовый harness.
   */
  static async create(options: HarnessOptions): Promise<McpHarness> {
    const transport = new StdioClientTransport({
      command: options.command,
      args: options.args,
      cwd: options.cwd,
      env: options.env,
    });
    const client = new Client({ name: 'mcp-pane-test', version: '0.1.0' });
    await client.connect(transport);

    return new McpHarness(client, options, {
      testName: options.testName,
      record: options.record ?? true,
    });
  }

  // ============================================================
  // Tool calling — главный API
  // ============================================================

  /**
   * Вызывает tool. Возвращает `structuredContent` (или `content`, если нет).
   * Бросает McpToolError, если сервер вернул `isError: true`.
   *
   * Если на этот tool настроен mock — вызывает mock вместо сервера.
   */
  async callTool<T = unknown>(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<T> {
    const startedAt = Date.now();
    const seq = ++this.seq;

    // Mock path: не идём на сервер вообще
    const mock = this.mocks.get(name);
    if (mock) {
      try {
        const result = await mock(args);
        this.recordCall({
          seq,
          at: startedAt,
          name,
          args,
          outcome: { type: 'success', result, durationMs: Date.now() - startedAt },
          source: 'mock',
        });
        return result as T;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        this.recordCall({
          seq,
          at: startedAt,
          name,
          args,
          outcome: { type: 'error', message, durationMs: Date.now() - startedAt },
          source: 'mock',
        });
        throw err;
      }
    }

    // Real call
    try {
      const rawResult = await this.client.callTool({ name, arguments: args });
      // SDK типизирует результат как union — convert to canonical CallToolResult.
      // Если это reduced-form { toolResult }, то это не наш случай (deprecated),
      // в новых серверах всегда content + isError.
      const result = rawResult as CallToolResult;

      if (result.isError) {
        const message = this.extractErrorMessage(result);
        this.recordCall({
          seq,
          at: startedAt,
          name,
          args,
          outcome: { type: 'error', message, durationMs: Date.now() - startedAt },
          source: 'test',
        });
        throw new McpToolError(message, name, result.content);
      }

      const value = (result.structuredContent ?? result.content) as T;
      this.recordCall({
        seq,
        at: startedAt,
        name,
        args,
        outcome: { type: 'success', result: value, durationMs: Date.now() - startedAt },
        source: 'test',
      });
      return value;
    } catch (err) {
      if (err instanceof McpToolError) throw err;
      // Transport-level error (server crashed, etc.)
      const message = err instanceof Error ? err.message : String(err);
      this.recordCall({
        seq,
        at: startedAt,
        name,
        args,
        outcome: { type: 'error', message, durationMs: Date.now() - startedAt },
        source: 'test',
      });
      throw err;
    }
  }

  /**
   * Низкоуровневый вызов — возвращает СЫРОЙ `CallToolResult` от сервера,
   * включая `isError: true`. Полезно, когда тест проверяет именно
   * raw-формат ответа (например, что MCP host правильно прочитает `content`).
   */
  async callToolRaw(
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<CallToolResult> {
    const result = await this.client.callTool({ name, arguments: args });
    return result as CallToolResult;
  }

  // ============================================================
  // Tools discovery
  // ============================================================

  /** Возвращает список всех tools сервера (кэширует). */
  async listTools(): Promise<Tool[]> {
    if (!this.cachedTools) {
      const { tools } = await this.client.listTools();
      this.cachedTools = tools;
    }
    return this.cachedTools;
  }

  /** Возвращает только tools, которые являются MCP App-tools (имеют UI metadata). */
  async listAppTools(): Promise<Tool[]> {
    const tools = await this.listTools();
    return tools.filter(isAppTool);
  }

  /** Возвращает UI metadata конкретного tool'а (или undefined, если не App-tool). */
  async getToolUiMeta(name: string): Promise<ToolUiMeta | undefined> {
    const tools = await this.listTools();
    const tool = tools.find((t) => t.name === name);
    if (!tool) return undefined;
    const parsed = parseUiMeta(tool._meta);
    return parsed.resourceUri ? parsed : undefined;
  }

  // ============================================================
  // Resources
  // ============================================================

  /** Читает UI ресурс. Возвращает HTML-строку. */
  async readUiResource(uri: string): Promise<string> {
    const res = await this.client.readResource({ uri });
    const first = res.contents[0];
    if (!first || !('text' in first)) {
      throw new Error(`Resource "${uri}" returned no text content`);
    }
    return first.text;
  }

  /**
   * Шорткат: находит UI ресурс по openTool'у и читает его.
   * Например: `await mcp.readUiForTool('show_dashboard')`.
   */
  async readUiForTool(toolName: string): Promise<string> {
    const meta = await this.getToolUiMeta(toolName);
    if (!meta?.resourceUri) {
      throw new Error(`Tool "${toolName}" has no UI resource (not an MCP App)`);
    }
    return this.readUiResource(meta.resourceUri);
  }

  // ============================================================
  // Mocking
  // ============================================================

  /**
   * Подменяет ответ tool'а. Все последующие вызовы `callTool(name, ...)`
   * вернут `mock(args)` вместо реального запроса к серверу.
   *
   * Полезно для тестирования UI с редкими/невозможными данными.
   */
  mockTool(name: string, mock: ToolMock): void {
    this.mocks.set(name, mock);
  }

  /** Снимает мок с tool'а. */
  unmockTool(name: string): void {
    this.mocks.delete(name);
  }

  /** Снимает все моки. */
  clearMocks(): void {
    this.mocks.clear();
  }

  // ============================================================
  // Recording / time-travel
  // ============================================================

  /** История tool/call'ов с начала harness'а. */
  getToolCalls(): readonly ToolCallRecord[] {
    return this.toolCalls;
  }

  /** Полная запись сессии — для сохранения в файл или сравнения. */
  getRecording(outcome: 'pass' | 'fail' | 'unknown' = 'unknown'): SessionRecording {
    return {
      version: 1,
      startedAt: this.startedAt,
      endedAt: this.endedAt ?? Date.now(),
      server: this.spec,
      toolCalls: this.toolCalls.slice(),
      postMessages: this.postMessages.slice(),
      meta: {
        testName: this.options.testName,
        outcome,
      },
    };
  }

  /**
   * Очищает запись. Полезно, если в beforeEach создаётся harness,
   * а каждый отдельный test хочет начать с чистой истории.
   */
  resetRecording(): void {
    this.toolCalls = [];
    this.postMessages = [];
    this.seq = 0;
  }

  /**
   * Используется @mcp-pane/playwright для записи postMessage между host и iframe.
   * В стандартном protocol-testing не используется.
   */
  recordPostMessage(msg: Omit<PostMessageRecord, 'seq' | 'at'>): void {
    if (!this.options.record) return;
    this.postMessages.push({
      ...msg,
      seq: ++this.seq,
      at: Date.now(),
    });
  }

  // ============================================================
  // Lifecycle
  // ============================================================

  /** Закрывает соединение и останавливает сервер. Должен вызываться в afterEach. */
  async close(): Promise<void> {
    this.endedAt = Date.now();
    await this.client.close();
  }

  // ============================================================
  // Internals
  // ============================================================

  private recordCall(record: ToolCallRecord): void {
    if (!this.options.record) return;
    this.toolCalls.push(record);
  }

  private extractErrorMessage(result: CallToolResult): string {
    if (!Array.isArray(result.content)) return 'Tool call failed';
    return result.content
      .filter((c): c is { type: 'text'; text: string } =>
        (c as { type?: string }).type === 'text'
      )
      .map((c) => c.text)
      .join('; ') || 'Tool call failed';
  }
}

/**
 * Удобная фабрика для тестов. Эквивалентно `McpHarness.create(opts)`.
 *
 * Пример:
 *   const mcp = await createMcpHarness({
 *     command: 'node',
 *     args: ['./dist/server.js'],
 *   });
 */
export const createMcpHarness = (opts: HarnessOptions) => McpHarness.create(opts);
