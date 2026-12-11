// Usage : npx tsx src/cli/plan.ts [test] [site=<id ou URL de recherche>]
//   Déroulé d'un lancement, tiré de config/ + perso/config.yaml : objectif, sites actifs (pages, recherches, plafonds,
//   libellés du Sheet, particularités) et URL du Sheet. Lu par /postule au lieu de valeurs écrites en dur.
//   site= impose un seul site pour ce lancement (même désactivé) ; une URL est parcourue telle quelle à la place
//   des recherches par mots-clés. Le reste (objectif, durée, seuils) ne change pas.
import { enabledSites, loadConfig, searchUrl, sheetEditUrl, type SiteConfig } from '../config.js';
import { forceSite } from '../forced-site.js';
import { deadlineFrom } from '../run-time.js';

const USAGE = 'Usage : npx tsx src/cli/plan.ts [test] [site=<id ou URL de recherche>]';
const args = process.argv.slice(2);
const siteArg = args.find((a) => a.startsWith('site='))?.slice('site='.length);
const rest = args.filter((a) => !a.startsWith('site='));
const mode = rest[0];
if (args.includes('--help') || rest.length > 1 || (mode && mode !== 'test')) {
  console.log(USAGE);
  process.exit(args.includes('--help') ? 0 : 1);
}
try {
  const cfg = loadConfig();
  const forced = siteArg === undefined ? null : forceSite(cfg, siteArg);
  const sites: [string, SiteConfig][] = forced ? [[forced.id, forced.site]] : enabledSites(cfg);
  const target = mode === 'test' ? cfg.run.testTarget : cfg.run.target;
  const keywords = [
    ...cfg.search.keywords.fr.map((k) => ({ lang: 'fr', keywords: k })),
    ...cfg.search.keywords.en.map((k) => ({ lang: 'en', keywords: k })),
  ];
  let sheet: string;
  try {
    sheet = sheetEditUrl(cfg);
  } catch (e) {
    sheet = `NON CONFIGURÉ : ${(e as Error).message}`;
  }
  const plan = {
    mode: mode === 'test' ? 'test' : 'reel',
    target,
    offersWanted: Math.ceil(target * cfg.run.offersPerTarget),
    maxMinutes: cfg.run.maxMinutes,
    deadline: deadlineFrom(new Date(), cfg.run.maxMinutes),
    contract: cfg.contract.label,
    maxAgeDays: cfg.freshness.maxAgeDays || null,
    region: cfg.search.region,
    home: cfg.search.home,
    fullRemotePass: forced?.url ? false : cfg.search.fullRemotePass,
    forcedSite: forced ? { id: forced.id, url: forced.url, adHoc: forced.adHoc } : null,
    statuses: cfg.sheet.statuses,
    sheet,
    sites: sites.map(([id, s]) => ({
      id,
      name: s.name,
      home: s.home,
      secondary: s.secondary,
      cap: s.cap,
      label: s.label,
      labelExternal: s.labelExternal ?? null,
      notes: s.notes,
      searches: forced?.url
        ? [{ lang: null, keywords: null, url: forced.url }]
        : keywords.map((k) => ({ ...k, url: searchUrl(s, k.keywords, cfg.search.region) })),
    })),
  };
  console.log(JSON.stringify(plan, null, 2));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
