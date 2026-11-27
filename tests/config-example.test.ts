import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

/** Chemins des clés ; sous `sites` et dans les listes, seule la structure d'un élément compte. */
function keys(v: unknown, prefix = ''): string[] {
  if (Array.isArray(v) || v === null || typeof v !== 'object') return [prefix];
  const entries = Object.entries(v);
  if (prefix === 'sites') return ['sites.*', ...keys(Object.assign({}, ...entries.map(([, s]) => s)), 'sites.*').slice(1)];
  return entries.flatMap(([k, x]) => keys(x, prefix ? `${prefix}.${k}` : k));
}
const yamlFiles = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.yaml')).sort();

describe('config.example/', () => {
  it('mêmes fichiers que config/', () => expect(yamlFiles('config.example')).toEqual(yamlFiles('config')));
  it.each(yamlFiles('config'))('%s : mêmes clés', (f) => {
    const read = (dir: string) => keys(parse(readFileSync(join(dir, f), 'utf8'))).sort();
    expect(read('config.example')).toEqual(read('config'));
  });
});
