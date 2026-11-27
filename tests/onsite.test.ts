import { describe, it, expect } from 'vitest';
import { onsiteDays, parseOnsiteDays } from '../src/onsite.js';
import { makeOffer } from './helpers.js';

describe('parseOnsiteDays', () => {
  it.each([
    ['Hybrid: 3 days in the office / 2 days remote work', 3],
    ['2 jours de télétravail par semaine.', 3],
    ['Télétravail : Jusqu’à 3 jours par semaine', 2],
    ['Présence de 4 jours au bureau par semaine', 4],
    ['1 jour de télétravail par semaine', 4],
    ['2 days remote, the rest on-site', 3],
  ])('%s → %i', (text, n) => expect(parseOnsiteDays(text)).toBe(n));

  it.each(['Télétravail fréquent', 'Hybride', '', 'Équipe de 7 développeurs'])('inconnu : %s', (t) =>
    expect(parseOnsiteDays(t)).toBeNull(),
  );
});

describe('onsiteDays', () => {
  it('le champ de l’offre l’emporte', () =>
    expect(onsiteDays(makeOffer({ onsiteDays: 4, description: '2 jours de télétravail' }))).toBe(4));
  it('sur site → 5, télétravail complet → 0', () => {
    expect(onsiteDays(makeOffer({ workMode: 'sur_site' }))).toBe(5);
    expect(onsiteDays(makeOffer({ workMode: 'teletravail' }))).toBe(0);
  });
  it('hybride : lu dans la description, sinon null', () => {
    expect(onsiteDays(makeOffer({ description: '2 jours de télétravail' }))).toBe(3);
    expect(onsiteDays(makeOffer({ description: '' }))).toBeNull();
  });
});
