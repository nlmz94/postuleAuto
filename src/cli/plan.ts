// Usage : npx tsx src/cli/plan.ts [test]
//   Déroulé d'un lancement, tiré de config/ + perso/config.yaml : objectif, sites actifs (pages, recherches, plafonds,
//   libellés du Sheet, particularités) et URL du Sheet. Lu par /postule au lieu de valeurs écrites en dur.
import { enabledSites, loadConfig, searchUrl, sheetEditUrl } from '../config.js';
import { deadlineFrom } from '../run-time.js';

const mode = process.argv[2];
if (mode === '--help' || (mode && mode !== 'test')) {
  console.log('Usage : npx tsx src/cli/plan.ts [test]');
  process.exit(mode === '--help' ? 0 : 1);
}
try {
  const cfg = loadConfig();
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
    fullRemotePass: cfg.search.fullRemotePass,
    statuses: cfg.sheet.statuses,
    sheet,
    sites: enabledSites(cfg).map(([id, s]) => ({
      id,
      name: s.name,
      home: s.home,
      secondary: s.secondary,
      cap: s.cap,
      label: s.label,
      labelExternal: s.labelExternal ?? null,
      notes: s.notes,
      searches: keywords.map((k) => ({ ...k, url: searchUrl(s, k.keywords, cfg.search.region) })),
    })),
  };
  console.log(JSON.stringify(plan, null, 2));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
