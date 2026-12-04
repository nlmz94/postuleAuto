// Usage : npx tsx src/cli/select.ts <offers.json> [--out ranked.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { loadConfig, sheetCsvUrl } from '../config.js';
import { addUrls, buildSeenIndex, fetchSheetCsv, parseSheetCsv } from '../dedup.js';
import { loadSentUrls } from '../runlog.js';
import { parseOffers } from '../offer-schema.js';
import { rank } from '../select.js';
import { applyMemory, recordOffer } from '../memory/offres.js';

const [input, flag, outArg] = process.argv.slice(2);
if (!input || input === '--help') {
  console.log('Usage : npx tsx src/cli/select.ts <offers.json> [--out ranked.json]');
  process.exit(input ? 0 : 1);
}
const out = flag === '--out' && outArg ? outArg : input.replace(/\.json$/, '') + '.ranked.json';

try {
  const offers = parseOffers(JSON.parse(readFileSync(input, 'utf8')));
  const cfg = loadConfig();
  const unknown = [...new Set(offers.map((o) => o.site).filter((s) => !cfg.sites[s]))];
  if (unknown.length) throw new Error(`Site(s) inconnu(s) : ${unknown.join(', ')} (config/sites.yaml : ${Object.keys(cfg.sites).join(', ')})`);
  const seen = buildSeenIndex(parseSheetCsv(await fetchSheetCsv(sheetCsvUrl(cfg)), cfg.sheet.columns), cfg.search.titleNoise);
  addUrls(seen, loadSentUrls()); // filet : candidatures journalisées même si absentes du Sheet
  // Mémoire locale : offres déjà jugées définitivement → exclues d'office, sans être rescorées.
  const mem = applyMemory(offers, { titleNoise: cfg.search.titleNoise });
  const result = rank(mem.kept, cfg, seen, new Date());
  for (const { offer: o, reason } of result.excluded)
    recordOffer(
      { url: o.url, company: o.company, title: o.title, site: o.site, verdict: 'exclue', motif: reason, postedAt: o.postedAt },
      { recheckDays: cfg.memoire.recheckDays, titleNoise: cfg.search.titleNoise },
    );
  result.excluded.unshift(...(mem.excluded as typeof result.excluded));
  writeFileSync(out, JSON.stringify(result, null, 2));

  const byReason: Record<string, number> = {};
  for (const e of result.excluded) byReason[e.reason] = (byReason[e.reason] ?? 0) + 1;
  console.log(`Offres lues : ${offers.length}`);
  console.log(`Éligibles : ${result.ranked.length} (dont ${result.ranked.filter((o) => o.needsCommuteCheck).length} trajet à vérifier)`);
  console.log(`Exclues : ${result.excluded.length} ${JSON.stringify(byReason)}`);
  if (result.shortfall > 0) console.log(`Manque : ${result.shortfall} offre(s) pour atteindre ${cfg.run.target}`);
  console.log(`→ ${out}`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
