import { describe, it, expect } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getCommute, setCommute } from '../src/commute-cache.js';

const file = () => join(mkdtempSync(join(tmpdir(), 'commute-')), 'commute.json');

describe('cache des trajets', () => {
  it('retrouve une adresse écrite différemment', () => {
    const f = file();
    setCommute('10 Rue de Rivoli, Paris', 32, 'estime', f);
    expect(getCommute('10 rue de rivoli,  paris', f)).toEqual({ minutes: 32, source: 'estime' });
  });
  it('ne remplace jamais une valeur Google Maps par une estimation', () => {
    const f = file();
    setCommute('La Défense', 41, 'maps', f);
    setCommute('la defense', 30, 'estime', f);
    expect(getCommute('La Défense', f)).toEqual({ minutes: 41, source: 'maps' });
  });
  it('inconnu → null, fichier absent compris', () => {
    expect(getCommute('Nulle part', file())).toBeNull();
  });
});
