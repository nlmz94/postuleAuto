import type { Config, SiteConfig } from './config.js';

/** Site imposé pour un lancement : `site=<id>` ou `site=<url de recherche>`. */
export interface ForcedSite {
  id: string;
  site: SiteConfig;
  /** URL de résultats à parcourir telle quelle (remplace les recherches par mots-clés), ou null. */
  url: string | null;
  /** true si le site ne vient pas de la config (URL d'un domaine inconnu). */
  adHoc: boolean;
}

const hostOf = (u: string | null | undefined): string | null => {
  if (!u) return null;
  try {
    return new URL(u.replaceAll(/\{\w+\}/g, 'x')).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
};

/** Domaine « racine » (francetravail.fr pour candidat.francetravail.fr). */
const rootOf = (host: string) => host.split('.').slice(-2).join('.');

/**
 * Résout l'argument `site=` : identifiant de la config (même désactivé), ou URL.
 * Une URL est rattachée au site de la config qui a le même domaine (home ou search) ; sinon un site
 * temporaire est créé pour ce lancement, avec pour plafond `run.target`.
 */
export function forceSite(cfg: Config, arg: string): ForcedSite {
  const value = arg.trim();
  if (!value) throw new Error('site= attend un identifiant de site ou une URL');

  if (!/^https?:\/\//i.test(value)) {
    const site = cfg.sites[value];
    if (!site) {
      throw new Error(`Site inconnu : « ${value} ». Sites de la config : ${Object.keys(cfg.sites).join(', ')}`);
    }
    return { id: value, site, url: null, adHoc: false };
  }

  const host = hostOf(value);
  if (!host) throw new Error(`URL invalide : « ${value} »`);
  const root = rootOf(host);
  const match = Object.entries(cfg.sites).find(([, s]) =>
    [hostOf(s.home), hostOf(s.search)].some((h) => h !== null && rootOf(h) === root),
  );
  if (match) return { id: match[0], site: match[1], url: value, adHoc: false };

  const id = root.split('.')[0].toLowerCase().replaceAll(/[^a-z0-9_-]/g, '-');
  return {
    id,
    url: value,
    adHoc: true,
    site: {
      name: root,
      enabled: true,
      secondary: false,
      cap: cfg.run.target,
      home: new URL(value).origin + '/',
      search: null,
      label: root,
      notes: ['Site absent de config/sites.yaml : découvrir la page (connexion, liste, fiche) avant de lire les offres.'],
    },
  };
}
