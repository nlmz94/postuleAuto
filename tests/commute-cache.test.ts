import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  getCommute,
  ImpreciseAddressError,
  isPreciseAddress,
  purgeImprecise,
  setCommute,
} from '../src/commute-cache.js';

const file = () => join(mkdtempSync(join(tmpdir(), 'commute-')), 'commute.json');

describe('cache des trajets', () => {
  it('retrouve une adresse écrite différemment', () => {
    const f = file();
    setCommute('10 Rue de Rivoli, Paris', 32, 'estime', f);
    expect(getCommute('10 rue de rivoli,  paris', f)).toEqual({ minutes: 32, source: 'estime' });
  });
  it('ne remplace jamais une valeur Google Maps par une estimation', () => {
    const f = file();
    setCommute('1 Parvis de la Défense, 92800 Puteaux', 41, 'maps', f);
    setCommute('1 parvis de la defense, 92800 puteaux', 30, 'estime', f);
    expect(getCommute('1 Parvis de la Défense, 92800 Puteaux', f)).toEqual({ minutes: 41, source: 'maps' });
  });
  it('inconnu → null, fichier absent compris', () => {
    expect(getCommute('3 rue de Nulle Part, Paris', file())).toBeNull();
  });
  it('refuse une durée absurde', () => {
    expect(() => setCommute('10 Rue de Rivoli, Paris', 0, 'estime', file())).toThrow(/Durée invalide/);
  });
});

describe('adresses imprécises', () => {
  it.each([
    '55 Rue La Boétie, 75008 Paris',
    '1 All. des Tilleuls, 69003 Lyon',
    '91 Rue Réaumur, 75002 Paris',
    '15 bis avenue Jean Jaurès, Ivry',
    '4 bd Haussmann',
  ])('précise : %s', (a) => expect(isPreciseAddress(a)).toBe(true));

  it.each(['Paris', '75001 Paris', '93200 Saint-Denis', 'Bois-Colombes', 'Île-de-France', 'Paris 11e', 'Télétravail total'])(
    'imprécise : %s',
    (a) => expect(isPreciseAddress(a)).toBe(false),
  );

  it('set refuse une ville seule, même depuis Google Maps', () => {
    expect(() => setCommute('Paris', 40, 'estime', file())).toThrow(ImpreciseAddressError);
    expect(() => setCommute('75002 Paris', 40, 'maps', file())).toThrow(ImpreciseAddressError);
  });

  it('get ignore une entrée imprécise déjà présente', () => {
    const f = file();
    writeFileSync(f, JSON.stringify({ paris: { minutes: 40, source: 'estime' } }));
    expect(getCommute('Paris', f)).toBeNull();
  });

  it('purge retire seulement les entrées imprécises', () => {
    const f = file();
    writeFileSync(
      f,
      JSON.stringify({
        paris: { minutes: 40, source: 'estime' },
        '93200 saint-denis': { minutes: 45, source: 'estime' },
        '55 rue la boetie, 75008 paris': { minutes: 40, source: 'maps' },
      }),
    );
    expect(purgeImprecise(f).sort()).toEqual(['93200 saint-denis', 'paris']);
    expect(Object.keys(JSON.parse(readFileSync(f, 'utf8')))).toEqual(['55 rue la boetie, 75008 paris']);
  });
});
