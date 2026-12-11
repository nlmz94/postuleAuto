import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';
import { forceSite } from '../src/forced-site.js';

const cfg = loadConfig('config', 'tests/fixtures/perso-test.yaml');

describe('forceSite', () => {
  it('identifiant de la config, même désactivé', () => {
    const f = forceSite(cfg, 'francetravail');
    expect(f).toMatchObject({ id: 'francetravail', url: null, adHoc: false });
    expect(cfg.sites.francetravail.enabled).toBe(false);
  });
  it('URL rattachée au site de même domaine', () => {
    const url = 'https://candidat.francetravail.fr/offres/recherche/emploirecherche/140522947';
    expect(forceSite(cfg, url)).toMatchObject({ id: 'francetravail', url, adHoc: false });
    expect(forceSite(cfg, 'https://fr.linkedin.com/jobs/search/?keywords=php').id).toBe('linkedin');
  });
  it('URL d\'un domaine inconnu : site temporaire plafonné à run.target', () => {
    const f = forceSite(cfg, 'https://www.apec.fr/candidat/recherche-emploi.html');
    expect(f).toMatchObject({ id: 'apec', adHoc: true });
    expect(f.site).toMatchObject({ home: 'https://www.apec.fr/', label: 'apec.fr', cap: cfg.run.target });
  });
  it('identifiant inconnu ou URL invalide refusés', () => {
    expect(() => forceSite(cfg, 'indeed')).toThrow(/Site inconnu.*linkedin/);
    expect(() => forceSite(cfg, 'https://')).toThrow(/URL invalide/);
    expect(() => forceSite(cfg, ' ')).toThrow(/site=/);
  });
});
