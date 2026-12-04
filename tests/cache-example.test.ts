import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { OffresFileSchema } from '../src/memory/offres.js';
import { ReponsesFileSchema } from '../src/memory/reponses.js';
import { checkSiteFile } from '../src/memory/sites.js';

const json = (f: string) => JSON.parse(readFileSync(join('cache.example', f), 'utf8'));

describe('cache.example/', () => {
  it('offres.json valide', () => expect(OffresFileSchema.safeParse(json('offres.json')).success).toBe(true));
  it('reponses.json valide', () => expect(ReponsesFileSchema.safeParse(json('reponses.json')).success).toBe(true));
  const fiches = readdirSync(join('cache.example', 'sites')).filter((f) => f.endsWith('.md'));
  it('au moins une fiche de site', () => expect(fiches.length).toBeGreaterThan(0));
  it.each(fiches)('sites/%s valide', (f) => expect(checkSiteFile(join('cache.example', 'sites', f))).toEqual([]));
});
