import { describe, it, expect } from 'vitest';
import { loadConfig } from '../src/config.js';
import { canAdvance, statusKeyOf } from '../src/mail-status.js';
import { columnLetter } from '../src/sheet-row.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');

describe('progression du statut', () => {
  it('avance depuis Envoyée ou À faire manuellement', () => {
    expect(canAdvance('Envoyée', 'received', cfg)).toBe(true);
    expect(canAdvance('À faire manuellement', 'interview', cfg)).toBe(true);
  });
  it('pas de retour en arrière', () => expect(canAdvance('Entretien', 'received', cfg)).toBe(false));
  it('même statut : rien à écrire', () => expect(canAdvance('Accusé de réception', 'received', cfg)).toBe(false));
  it('refus après entretien', () => expect(canAdvance('Entretien', 'rejected', cfg)).toBe(true));
  it('pas de refus après une offre', () => expect(canAdvance('Offre reçue', 'rejected', cfg)).toBe(false));
  it('refus final', () => expect(canAdvance('Refusée', 'interview', cfg)).toBe(false));
  it('statut saisi à la main : jamais écrasé', () => expect(canAdvance('Relancé le 02/12', 'interview', cfg)).toBe(false));
  it('libellé → clé', () => {
    expect(statusKeyOf('Entretien', cfg)).toBe('interview');
    expect(statusKeyOf(' Envoyée ', cfg)).toBe('sent');
    expect(statusKeyOf('autre', cfg)).toBeNull();
  });
});

describe('columnLetter', () => {
  it('Statut = 14e colonne', () => expect(columnLetter(cfg, 'status')).toBe('N'));
  it('Motif de refus = 16e colonne', () => expect(columnLetter(cfg, 'rejectReason')).toBe('P'));
  it('première colonne', () => expect(columnLetter(cfg, 'postedAt')).toBe('A'));
  it('au-delà de Z', () => {
    const wide = { ...cfg, sheet: { ...cfg.sheet, columns: [...Array.from({ length: 27 }, () => ({ header: 'x' })), { header: 'S', value: 'status' as const }, ...cfg.sheet.columns.filter((c) => c.value !== 'status')] } };
    expect(columnLetter(wide, 'status')).toBe('AB');
  });
  it('colonne absente → erreur', () => {
    const none = { ...cfg, sheet: { ...cfg.sheet, columns: cfg.sheet.columns.filter((c) => c.value !== 'salary') } };
    expect(() => columnLetter(none, 'salary')).toThrow(/salary/);
  });
});

describe('statuts « en attente » propres au Sheet', () => {
  const custom = { ...cfg, sheet: { ...cfg.sheet, statuses: { ...cfg.sheet.statuses, rejected: 'Refus', waiting: ['Relancée', 'Pas de réponse'] } } };
  it('Relancée remplacée par un entretien', () => expect(canAdvance('Relancée', 'interview', custom)).toBe(true));
  it('Pas de réponse remplacée par un refus', () => expect(canAdvance('Pas de réponse', 'rejected', custom)).toBe(true));
  it('libellé de refus personnalisé final', () => expect(canAdvance('Refus', 'offer', custom)).toBe(false));
  it('Relancée → clé waiting', () => expect(statusKeyOf('Relancée', custom)).toBe('waiting'));
  it('waiting vide par défaut', () => expect(cfg.sheet.statuses.waiting).toEqual([]));
});
