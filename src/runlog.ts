import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

/** Ajoute un événement au journal du lancement : <dir>/<runId>.jsonl */
export function appendEvent(runId: string, type: string, data: unknown, dir = 'logs'): void {
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, `${runId}.jsonl`), JSON.stringify({ ts: new Date().toISOString(), type, data }) + '\n');
}
