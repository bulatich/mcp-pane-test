/**
 * Сохранение и загрузка recording'ов сессии.
 *
 * Use case 1: Запись на disk упавших тестов в CI.
 *   const rec = mcp.getRecording('fail');
 *   await saveRecording('./test-failures/login-flow.json', rec);
 *
 * Use case 2: Загрузка готовой записи для replay в дебагере или анализа.
 *   const rec = await loadRecording('./test-failures/login-flow.json');
 *
 * Файлы — JSON с pretty-print. Размер обычно несколько КБ.
 * Идемпотентно, безопасно для git.
 */

import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { SessionRecording } from '@mcp-pane/shared';

export async function saveRecording(
  path: string,
  recording: SessionRecording
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(recording, null, 2), 'utf-8');
}

export async function loadRecording(path: string): Promise<SessionRecording> {
  const text = await readFile(path, 'utf-8');
  const parsed = JSON.parse(text) as SessionRecording;
  if (parsed.version !== 1) {
    throw new Error(`Unsupported recording version: ${parsed.version}`);
  }
  return parsed;
}

/**
 * Печатает recording в человекочитаемом виде. Полезно в `console.log`
 * при отладке или в строках сообщений тестов.
 */
export function formatRecording(rec: SessionRecording): string {
  const lines: string[] = [];
  lines.push(`MCP Session Recording`);
  lines.push(`  test:    ${rec.meta.testName ?? '<unnamed>'}`);
  lines.push(`  outcome: ${rec.meta.outcome ?? 'unknown'}`);
  lines.push(`  duration: ${rec.endedAt - rec.startedAt}ms`);
  lines.push(`  server:  ${rec.server.command} ${rec.server.args.join(' ')}`);
  lines.push('');
  lines.push(`Tool calls (${rec.toolCalls.length}):`);
  for (const c of rec.toolCalls) {
    const tag = c.outcome.type === 'success' ? 'OK ' : 'ERR';
    const dur = `${c.outcome.durationMs}ms`.padStart(6);
    lines.push(`  #${c.seq} [${tag}] ${dur} [${c.source}] ${c.name}(${JSON.stringify(c.args)})`);
    if (c.outcome.type === 'error') {
      lines.push(`           ↳ ${c.outcome.message}`);
    }
  }
  if (rec.postMessages.length) {
    lines.push('');
    lines.push(`Post messages (${rec.postMessages.length}):`);
    for (const m of rec.postMessages) {
      const arrow = m.direction === 'host-to-ui' ? '↓' : '↑';
      lines.push(`  #${m.seq} ${arrow} ${truncate(JSON.stringify(m.data), 80)}`);
    }
  }
  return lines.join('\n');
}

function truncate(s: string, max: number): string {
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
