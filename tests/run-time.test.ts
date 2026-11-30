import { describe, it, expect } from 'vitest';
import { loadConfig } from '../src/config.js';
import { deadlineFrom, minutesLeft } from '../src/run-time.js';

describe('durée maximale d\'un lancement', () => {
  const start = new Date('2026-11-30T10:00:00Z');
  it('échéance = début + maxMinutes', () => expect(deadlineFrom(start, 30)).toBe('2026-11-30T10:30:00.000Z'));
  it('minutes restantes arrondies vers le bas', () => expect(minutesLeft('2026-11-30T10:30:00Z', new Date('2026-11-30T10:12:40Z'))).toBe(17));
  it('échéance dépassée → négatif ou zéro', () => expect(minutesLeft('2026-11-30T10:30:00Z', new Date('2026-11-30T10:31:00Z'))).toBeLessThanOrEqual(0));
  it('échéance invalide → erreur', () => expect(() => minutesLeft('pas une date', start)).toThrow(/échéance/));
  it('maxMinutes = 30 par défaut', () => expect(loadConfig('config', 'tests/fixtures/perso-test.yaml').run.maxMinutes).toBe(30));
});
