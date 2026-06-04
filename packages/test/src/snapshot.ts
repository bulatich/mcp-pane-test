/**
 * Snapshot тестирование UI-ресурсов.
 *
 * Проблема: сырой HTML из `resources/read` содержит много нестабильного:
 *   - hash'и в именах bundle'ов (`index-Dr0dvwDl.js` → меняется каждый билд)
 *   - комментарии Vite с временными метками
 *   - порядок CSS-объявлений может меняться
 *
 * Прямой `toMatchSnapshot(html)` будет ломаться при каждом изменении сборки.
 *
 * Решение: нормализуем HTML перед снимком. Извлекаем "структурную сигнатуру":
 *   - title, lang, meta-теги
 *   - размер инлайн скриптов (без содержимого)
 *   - список ID-элементов в #root
 *   - список classNames (для Tailwind-like классов)
 *   - размер CSS
 *
 * Этого достаточно, чтобы поймать реальные структурные изменения
 * (новая кнопка, переименованный элемент) и игнорировать стабильные
 * перестановки.
 */

export type UiSnapshot = {
  doctype: boolean;
  lang: string | undefined;
  title: string | undefined;
  metaTags: Array<{ name?: string; content?: string }>;
  /** Размеры инлайн ассетов — изменение размера = изменение содержимого */
  inline: {
    scriptsBytes: number;
    stylesBytes: number;
    scriptsCount: number;
    stylesCount: number;
  };
  /** Структура body — то, что видно до выполнения скриптов */
  bodyShell: {
    rootIds: string[];
    visibleTextSnippets: string[];
  };
};

export function snapshotUi(html: string): UiSnapshot {
  return {
    doctype: /<!doctype html>/i.test(html),
    lang: extractAttr(html, /<html[^>]*\blang="([^"]+)"/i),
    title: extractAttr(html, /<title>([^<]*)<\/title>/i),
    metaTags: extractMetaTags(html),
    inline: extractInlineSizes(html),
    bodyShell: extractBodyShell(html),
  };
}

function extractAttr(html: string, re: RegExp): string | undefined {
  const m = html.match(re);
  return m ? m[1] : undefined;
}

function extractMetaTags(html: string): Array<{ name?: string; content?: string }> {
  const metas: Array<{ name?: string; content?: string }> = [];
  const re = /<meta\s+([^>]*?)\/?>/gi;
  let m;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1];
    const name = attrs.match(/(?:name|charset|http-equiv|property)="([^"]+)"/i)?.[1];
    const content = attrs.match(/content="([^"]+)"/i)?.[1];
    metas.push({ name, content });
  }
  return metas;
}

function extractInlineSizes(html: string): UiSnapshot['inline'] {
  const scripts = matchAll(html, /<script[^>]*>([\s\S]*?)<\/script>/gi);
  const styles = matchAll(html, /<style[^>]*>([\s\S]*?)<\/style>/gi);
  return {
    scriptsCount: scripts.length,
    stylesCount: styles.length,
    scriptsBytes: scripts.reduce((s, m) => s + m[1].length, 0),
    stylesBytes: styles.reduce((s, m) => s + m[1].length, 0),
  };
}

function extractBodyShell(html: string): UiSnapshot['bodyShell'] {
  const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const body = bodyMatch ? bodyMatch[1] : '';

  const idRe = /\bid="([^"]+)"/gi;
  const ids: string[] = [];
  let m;
  while ((m = idRe.exec(body)) !== null) {
    ids.push(m[1]);
  }

  // Видимый текст — то, что между тегами, не считая script/style.
  // Это даёт минимальную проверку, что в body есть осмысленный контент.
  const noScripts = body.replace(/<script[\s\S]*?<\/script>/gi, '');
  const text = noScripts.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const snippets = text.length > 0
    ? text.split(/\s+/).slice(0, 10)
    : [];

  return { rootIds: ids, visibleTextSnippets: snippets };
}

function matchAll(html: string, re: RegExp): RegExpExecArray[] {
  const results: RegExpExecArray[] = [];
  let m;
  while ((m = re.exec(html)) !== null) {
    results.push(m);
  }
  return results;
}
