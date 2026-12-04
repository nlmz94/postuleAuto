import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { z } from 'zod';

/** Lit un fichier JSON validé par `schema` ; `empty` s'il n'existe pas. Erreur nommant le fichier sinon. */
export function readJson<T>(file: string, schema: z.ZodType<T>, empty: T): T {
  if (!existsSync(file)) return empty;
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${file} : JSON invalide (${(e as Error).message}). Corrige ou supprime le fichier.`);
  }
  const r = schema.safeParse(raw);
  if (!r.success) throw new Error(`${file} : contenu invalide (${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join(' ; ')})`);
  return r.data;
}

/** Écriture atomique : fichier temporaire puis renommage. */
export function writeJsonAtomic(file: string, data: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  renameSync(tmp, file);
}

/** Date locale AAAA-MM-JJ. */
export const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
