import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Ajoute un événement au journal du lancement : <dir>/<runId>.jsonl */
export function appendEvent(runId: string, type: string, data: unknown, dir = 'logs'): void {
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, `${runId}.jsonl`), JSON.stringify({ ts: new Date().toISOString(), type, data }) + '\n');
}

/** URLs des candidatures journalisées comme envoyées (événements « envoyee »), tous lancements confondus. */
export function loadSentUrls(dir = 'logs'): string[] {
  if (!existsSync(dir)) return [];
  const urls: string[] = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.jsonl'))) {
    for (const line of readFileSync(join(dir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const e = JSON.parse(line);
        if (e.type === 'envoyee' && typeof e.data?.url === 'string') urls.push(e.data.url);
      } catch {
        /* ligne corrompue ignorée */
      }
    }
  }
  return urls;
}
