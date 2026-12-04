// Usage :
//   npx tsx src/cli/sites.ts which <url>     chemin de la fiche du site (cache/sites/<id>.md), ou « aucune »
//   npx tsx src/cli/sites.ts check [dossier]  vérifie toutes les fiches (en-tête, 40 lignes max) ; code 1 si erreur
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { checkSiteFile, DEFAULT_SITES_DIR, whichSite } from '../memory/sites.js';

const [cmd, arg] = process.argv.slice(2);
if (cmd === 'which' && arg) {
  console.log(whichSite(arg) ?? 'aucune');
} else if (cmd === 'check') {
  const dir = arg ?? DEFAULT_SITES_DIR;
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.md')) : [];
  const errors = files.flatMap((f) => checkSiteFile(join(dir, f)));
  for (const e of errors) console.error(e);
  console.log(`${files.length} fiche(s), ${errors.length} erreur(s)`);
  process.exit(errors.length ? 1 : 0);
} else {
  console.log('Usage : sites.ts which <url> | check [dossier]');
  process.exit(1);
}
