import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { patchOffer, readOffers, upsertOffers, writeOffers } from '../src/offers-file.js';
import { makeOffer } from './helpers.js';

describe('upsertOffers', () => {
  it('ajoute une offre seule ou un tableau', () => {
    const a = makeOffer({ url: 'https://a.fr/1' });
    const b = makeOffer({ url: 'https://a.fr/2' });
    expect(upsertOffers([], a)).toMatchObject({ added: 1, replaced: 0 });
    expect(upsertOffers([a], [b]).offers).toHaveLength(2);
  });
  it('remplace une offre de même URL canonique (LinkedIn currentJobId ↔ /jobs/view/)', () => {
    const old = makeOffer({ url: 'https://www.linkedin.com/jobs/view/4495583190/', title: 'Ancien' });
    const r = upsertOffers(
      [old],
      makeOffer({ url: 'https://www.linkedin.com/jobs/search-results/?currentJobId=4495583190', title: 'Nouveau' }),
    );
    expect(r).toMatchObject({ added: 0, replaced: 1 });
    expect(r.offers[0].title).toBe('Nouveau');
  });
  it('refuse une offre invalide en nommant le champ', () =>
    expect(() => upsertOffers([], { ...makeOffer(), workMode: 'partiel' })).toThrow(/offre\[0\]\.workMode/));
  it('tronque la description à 1 500 caractères', () =>
    expect(upsertOffers([], makeOffer({ description: 'x'.repeat(2000) })).offers[0].description).toHaveLength(1500));
});

describe('patchOffer', () => {
  const o = makeOffer({ url: 'https://a.fr/1', commuteMin: 45, commuteSource: 'estime' });
  it('met à jour le trajet', () =>
    expect(patchOffer([o], 'https://a.fr/1/', { commuteMin: 40, commuteSource: 'maps' })[0]).toMatchObject({
      commuteMin: 40,
      commuteSource: 'maps',
    }));
  it('URL inconnue', () => expect(() => patchOffer([o], 'https://b.fr', { commuteMin: 1 })).toThrow(/Aucune offre/));
  it('champ inconnu (faute de frappe)', () =>
    expect(() => patchOffer([o], o.url, { commutMin: 40 })).toThrow(/inconnu.*commutMin/));
  it('valeur invalide', () => expect(() => patchOffer([o], o.url, { commuteSource: 'waze' })).toThrow(/commuteSource/));
});

describe('fichier', () => {
  it('fichier absent → liste vide ; aller-retour', () => {
    const f = join(mkdtempSync(join(tmpdir(), 'offers-')), 'o.json');
    expect(readOffers(f)).toEqual([]);
    writeOffers(f, [makeOffer()]);
    expect(readOffers(f)).toHaveLength(1);
  });
});
