import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

export const DEFAULT_SITES_DIR = 'cache/sites';
export const MAX_LINES = 40;

export interface SiteHeader {
  id: string;
  hosts: string[];
  verifie: string | null;
}

/** En-tête YAML entre deux lignes `---` en tête de fiche. Erreur si absent ou incomplet. */
export function parseFrontMatter(md: string): SiteHeader {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) throw new Error('en-tête --- manquant');
  const h = parse(m[1]) as Record<string, unknown> | null;
  const hosts = Array.isArray(h?.hosts) ? h.hosts.map(String) : [];
  if (!h || typeof h.id !== 'string' || !hosts.length) throw new Error('en-tête incomplet : id et hosts requis');
  return { id: h.id, hosts, verifie: h.verifie == null ? null : String(h.verifie) };
}

const hostMatches = (host: string, pattern: string) => host === pattern || host.endsWith(`.${pattern}`);

/** Chemin de la fiche couvrant l'hôte de `url` (domaine exact ou sous-domaine), sinon null. */
export function whichSite(url: string, dir = DEFAULT_SITES_DIR): string | null {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return null;
  }
  if (!existsSync(dir)) return null;
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.md')).sort()) {
    const path = join(dir, f);
    try {
      if (parseFrontMatter(readFileSync(path, 'utf8')).hosts.some((p) => hostMatches(host, p.toLowerCase().replace(/^www\./, ''))))
        return path;
    } catch {
      /* fiche invalide : signalée par checkSiteFile */
    }
  }
  return null;
}

/** Erreurs d'une fiche : en-tête, longueur. */
export function checkSiteFile(path: string): string[] {
  const md = readFileSync(path, 'utf8');
  const errors: string[] = [];
  try {
    parseFrontMatter(md);
  } catch (e) {
    errors.push(`${path} : ${(e as Error).message}`);
  }
  const lines = md.replace(/\r?\n$/, '').split(/\r?\n/).length;
  if (lines > MAX_LINES) errors.push(`${path} : ${lines} lignes (maximum ${MAX_LINES} lignes)`);
  return errors;
}
