import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkOffer, recordOffer, type Verdict } from './offres.js';

interface LoggedOffer {
  url: string;
  company?: string;
  title?: string;
  site?: string;
  contract?: string;
  postedAt?: string | null;
}
interface SeedOpts {
  file?: string;
  recheckDays: number;
  titleNoise?: string[];
}

/** « 20261201-1035 » → date locale du lancement. */
const runDate = (runId: string) => {
  const m = runId.match(/^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : new Date();
};
const readJsonFile = <T>(path: string): T | null => (existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as T) : null);

/**
 * Remplit la mémoire des offres depuis les journaux : lancement par lancement (ordre chronologique),
 * d'abord les exclusions de `select.ts`, puis les événements envoyee / manuel / exclusion.
 * Une offre envoyée ou mise en manuel n'est jamais rétrogradée en exclue.
 */
export function seedFromLogs(logsDir: string, opts: SeedOpts): { offres: number } {
  const runs = [...new Set(readdirSync(logsDir).map((f) => f.match(/^(\d{8}-\d{4})/)?.[1]).filter((r): r is string => !!r))].sort();
  const urls = new Set<string>();
  for (const runId of runs) {
    const today = runDate(runId);
    const offers = readJsonFile<LoggedOffer[]>(join(logsDir, `${runId}-offers.json`)) ?? [];
    const byUrl = new Map(offers.map((o) => [o.url, o]));
    const put = (o: LoggedOffer, verdict: Verdict, motif: string | null) => {
      if (verdict === 'exclue') {
        const co = { file: opts.file, today, titleNoise: opts.titleNoise };
        const refs = [o.url, ...(o.company && o.title ? [`${o.company}|${o.title}`] : [])];
        if (refs.some((r) => ['envoyee', 'manuel'].includes(checkOffer(r, co).status))) return;
      }
      recordOffer(
        { url: o.url, company: o.company ?? '', title: o.title ?? '', site: o.site ?? '', verdict, motif, postedAt: o.postedAt ?? null },
        { file: opts.file, today, recheckDays: opts.recheckDays, titleNoise: opts.titleNoise },
      );
      urls.add(o.url);
    };

    const ranked = readJsonFile<{ excluded?: { offer: LoggedOffer; reason: string }[] }>(join(logsDir, `${runId}-offers.ranked.json`));
    for (const { offer, reason } of ranked?.excluded ?? [])
      put(offer, 'exclue', reason === 'contrat' && !(offer.contract ?? '').trim() ? 'contrat_vide' : reason);

    const jsonl = join(logsDir, `${runId}.jsonl`);
    if (!existsSync(jsonl)) continue;
    for (const line of readFileSync(jsonl, 'utf8').split(/\r?\n/).filter(Boolean)) {
      let e: { type?: string; data?: { url?: unknown; motif?: unknown } };
      try {
        e = JSON.parse(line);
      } catch {
        continue;
      }
      const url = typeof e.data?.url === 'string' ? e.data.url : null;
      if (!url) continue;
      const o = byUrl.get(url) ?? { url };
      const motif = typeof e.data?.motif === 'string' ? e.data.motif : null;
      if (e.type === 'envoyee') put(o, 'envoyee', null);
      else if (e.type === 'manuel') put(o, 'manuel', motif);
      else if (e.type === 'exclusion') put(o, 'exclue', motif);
    }
  }
  return { offres: urls.size };
}
