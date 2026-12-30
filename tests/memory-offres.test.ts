import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { applyMemory, checkOffer, recordOffer, rememberLogged } from '../src/memory/offres.js';
import { makeOffer } from './helpers.js';

let file: string;
beforeEach(() => {
  file = join(mkdtempSync(join(tmpdir(), 'offres-')), 'offres.json');
});
const day = (d: string) => new Date(`${d}T12:00:00`);
const base = { company: 'Exemple SA', title: 'Développeur PHP Symfony', site: 'linkedin' };
const opts = (today = '2026-12-04') => ({ file, today: day(today), recheckDays: 7 });

describe('mémoire des offres', () => {
  it('fichier absent → inconnue', () =>
    expect(checkOffer('https://x.example/1', { file })).toEqual({ status: 'inconnue', motif: null }));

  it('offre exclue retrouvée par URL', () => {
    recordOffer({ ...base, url: 'https://jobs.example.com/1', verdict: 'exclue', motif: 'experience' }, opts());
    expect(checkOffer('https://jobs.example.com/1', { file })).toEqual({ status: 'exclue', motif: 'experience' });
  });

  it('URL LinkedIn avec paramètres = même offre que /jobs/view/<id>/', () => {
    recordOffer({ ...base, url: 'https://www.linkedin.com/jobs/view/4496697448/', verdict: 'nulle' }, opts());
    expect(checkOffer('https://www.linkedin.com/jobs/view/4496697448/?trackingId=abc', { file }).status).toBe('nulle');
  });

  it('même société + intitulé sous une autre URL → reconnue et ajoutée aux alias', () => {
    recordOffer({ ...base, url: 'https://a.example/1', verdict: 'envoyee' }, opts());
    expect(checkOffer('Exemple SA|Développeur PHP Symfony (H/F)', { file }).status).toBe('envoyee');
    const e = recordOffer({ ...base, url: 'https://b.example/2', verdict: 'envoyee' }, opts());
    expect(e.aliases).toContain('https://b.example/2');
    expect(checkOffer('https://b.example/2', { file }).status).toBe('envoyee');
  });

  it('deux offres WeLoveDevs ne s’écrasent pas', () => {
    const url = (id: string) => `https://welovedevs.com/app/jobs?jobId=${id}`;
    recordOffer({ company: 'Acme', title: 'Dev PHP', site: 'welovedevs', url: url('acme'), verdict: 'envoyee' }, opts());
    recordOffer({ company: 'Globex', title: 'Lead Dev', site: 'welovedevs', url: url('globex'), verdict: 'nulle' }, opts());
    expect(checkOffer(url('acme'), { file }).status).toBe('envoyee');
    expect(checkOffer(url('globex'), { file }).status).toBe('nulle');
    expect(checkOffer(url('initech'), { file }).status).toBe('inconnue');
  });

  it('motif temporaire : revérification après le délai', () => {
    recordOffer({ ...base, url: 'https://a.example/1', verdict: 'exclue', motif: 'contrat_vide' }, opts('2026-12-04'));
    expect(checkOffer('https://a.example/1', { file, today: day('2026-12-10') }).status).toBe('exclue');
    expect(checkOffer('https://a.example/1', { file, today: day('2026-12-12') }).status).toBe('a_revoir');
  });

  it('motif définitif → recheckAfter null', () =>
    expect(recordOffer({ ...base, url: 'https://a.example/1', verdict: 'exclue', motif: 'experience' }, opts()).recheckAfter).toBeNull());

  it('second enregistrement : firstSeen conservé, lastSeen mis à jour', () => {
    recordOffer({ ...base, url: 'https://a.example/1', verdict: 'exclue', motif: 'contrat_vide' }, opts('2026-12-01'));
    const e = recordOffer({ ...base, url: 'https://a.example/1', verdict: 'envoyee' }, opts('2026-12-04'));
    expect(e.firstSeen).toBe('2026-12-01');
    expect(e.lastSeen).toBe('2026-12-04');
    expect(e.verdict).toBe('envoyee');
  });

  it('applyMemory : verdict définitif exclu avec son motif, a_revoir conservé', () => {
    recordOffer({ ...base, url: 'https://a.example/1', verdict: 'exclue', motif: 'trop_ancienne' }, opts('2026-12-01'));
    recordOffer({ ...base, title: 'Lead Dev', url: 'https://a.example/2', verdict: 'exclue', motif: 'contrat_vide' }, opts('2026-12-01'));
    const o1 = makeOffer({ url: 'https://a.example/1', company: 'Autre', title: 'X' });
    const o2 = makeOffer({ url: 'https://a.example/2', company: 'Autre', title: 'Y' });
    const o3 = makeOffer({ url: 'https://a.example/3', company: 'Autre', title: 'Z' });
    const r = applyMemory([o1, o2, o3], { file, today: day('2026-12-20') });
    expect(r.excluded).toEqual([{ offer: o1, reason: 'trop_ancienne' }]);
    expect(r.kept).toEqual([o2, o3]);
  });

  it('applyMemory : offre envoyée sans motif → deja_vue', () => {
    recordOffer({ ...base, url: 'https://a.example/1', verdict: 'envoyee' }, opts());
    const o = makeOffer({ url: 'https://a.example/1' });
    expect(applyMemory([o], { file }).excluded).toEqual([{ offer: o, reason: 'deja_vue' }]);
  });

  it('JSON corrompu → erreur qui nomme le fichier', () => {
    writeFileSync(file, '{ pas du json');
    expect(() => checkOffer('https://a.example/1', { file })).toThrow(file);
  });
});

describe('revue finale', () => {
  it('exclusion liée aux critères (salaire_min) : pas exclue d’office, rescorée', () => {
    recordOffer({ ...base, url: 'https://a.example/1', verdict: 'exclue', motif: 'salaire_min' }, opts());
    const o = makeOffer({ url: 'https://a.example/1' });
    expect(applyMemory([o], { file }).kept).toEqual([o]);
  });

  it('fait stable (trop_ancienne) : exclue d’office', () => {
    recordOffer({ ...base, url: 'https://a.example/1', verdict: 'exclue', motif: 'trop_ancienne' }, opts());
    expect(applyMemory([makeOffer({ url: 'https://a.example/1' })], { file }).excluded).toHaveLength(1);
  });

  it('même société + intitulé, exclusion trajet : une autre URL reste inconnue', () => {
    recordOffer({ ...base, url: 'https://a.example/lyon', verdict: 'exclue', motif: 'trajet' }, opts());
    expect(checkOffer('https://a.example/paris', { file }).status).toBe('inconnue');
    expect(recordOffer({ ...base, url: 'https://a.example/paris', verdict: 'exclue', motif: 'salaire_min' }, opts()).url).toBe(
      'https://a.example/paris',
    );
  });

  it('rememberLogged : mémoire corrompue → avertissement, pas d’exception', () => {
    writeFileSync(file, '{ cassé');
    const w = rememberLogged('envoyee', { url: 'https://a.example/1' }, [], { file, recheckDays: 7 });
    expect(w).toMatch(file);
  });

  it('rememberLogged : enregistre envoyee avec société/intitulé de l’offre du journal', () => {
    const o = makeOffer({ url: 'https://a.example/1', company: 'Acme', title: 'Dev' });
    expect(rememberLogged('envoyee', { url: o.url }, [o], { file, recheckDays: 7 })).toBeNull();
    expect(checkOffer('Acme|Dev', { file }).status).toBe('envoyee');
  });
});
