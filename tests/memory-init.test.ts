import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { seedFromLogs } from '../src/memory/init.js';
import { checkOffer } from '../src/memory/offres.js';
import { makeOffer } from './helpers.js';

let logs: string;
let file: string;
const ev = (type: string, data: unknown, ts = '2026-12-01T10:00:00Z') => JSON.stringify({ ts, type, data });
beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), 'init-'));
  logs = join(root, 'logs');
  file = join(root, 'offres.json');
  mkdirSync(logs);
  const exp = makeOffer({ url: 'https://a.example/exp', company: 'Exp', title: 'Dev', experienceMin: 10 });
  const vide = makeOffer({ url: 'https://a.example/vide', company: 'Vide', title: 'Dev', contract: '' });
  const sent = makeOffer({ url: 'https://a.example/sent', company: 'Sent', title: 'Dev' });
  writeFileSync(join(logs, '20261201-1000-offers.json'), JSON.stringify([exp, vide, sent]));
  writeFileSync(
    join(logs, '20261201-1000-offers.ranked.json'),
    JSON.stringify({ ranked: [], shortfall: 0, excluded: [{ offer: exp, reason: 'experience' }, { offer: vide, reason: 'contrat' }] }),
  );
  writeFileSync(
    join(logs, '20261201-1000.jsonl'),
    [ev('envoyee', { url: sent.url }), ev('exclusion', { url: 'https://a.example/x', motif: 'deja_postulee' })].join('\n') + '\n',
  );
  // Lancement suivant : l'offre envoyée revient exclue « deja_dans_sheet » → reste envoyee.
  writeFileSync(join(logs, '20261202-1000-offers.ranked.json'), JSON.stringify({ ranked: [], shortfall: 0, excluded: [{ offer: sent, reason: 'deja_dans_sheet' }] }));
});
const opts = () => ({ file, recheckDays: 7 });

describe('amorçage depuis les journaux', () => {
  it('exclusions, envois et événements exclusion repris avec leur motif', () => {
    expect(seedFromLogs(logs, opts()).offres).toBe(4);
    const today = new Date('2026-12-02T12:00:00');
    expect(checkOffer('https://a.example/exp', { file, today })).toEqual({ status: 'exclue', motif: 'experience' });
    expect(checkOffer('https://a.example/sent', { file, today }).status).toBe('envoyee');
    expect(checkOffer('https://a.example/x', { file, today })).toEqual({ status: 'exclue', motif: 'deja_postulee' });
  });

  it('ancien motif contrat sur contrat vide → contrat_vide, daté du lancement', () => {
    seedFromLogs(logs, opts());
    const e = JSON.parse(readFileSync(file, 'utf8'))['https://a.example/vide'];
    expect(e.motif).toBe('contrat_vide');
    expect(e.firstSeen).toBe('2026-12-01');
    expect(e.recheckAfter).toBe('2026-12-08');
  });

  it('offre manuel revue sous une autre URL (même société + intitulé) : reste manuel', () => {
    const hw = makeOffer({ url: 'https://hw.example/1', company: 'Edflex', title: 'Dev PHP' });
    const li = makeOffer({ url: 'https://li.example/2', company: 'Edflex', title: 'Dev PHP' });
    writeFileSync(join(logs, '20261203-1000-offers.json'), JSON.stringify([hw, li]));
    writeFileSync(
      join(logs, '20261203-1000.jsonl'),
      [ev('manuel', { url: hw.url, motif: 'captcha' }), ev('exclusion', { url: li.url, motif: 'deja_postulee' })].join('\n') + '\n',
    );
    seedFromLogs(logs, opts());
    expect(checkOffer(hw.url, { file, today: new Date('2026-12-04T12:00:00') }).status).toBe('manuel');
  });

  it('relancer ne crée pas de doublon', () => {
    seedFromLogs(logs, opts());
    seedFromLogs(logs, opts());
    expect(Object.keys(JSON.parse(readFileSync(file, 'utf8')))).toHaveLength(4);
  });
});
