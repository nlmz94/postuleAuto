// Usage :
//   npx tsx src/cli/offer.ts add <offers.json> <offre.json | ->   ajoute (ou remplace, même URL) une offre ou un tableau d'offres
//   npx tsx src/cli/offer.ts set <offers.json> <url> clé=valeur …  modifie une offre (ex. commuteMin=40 commuteSource=maps)
//   npx tsx src/cli/offer.ts check <offers.json>                   valide le fichier
// Chaque offre est validée (src/offer-schema.ts) ; la description est tronquée à 1 500 caractères.
import { readFileSync } from 'node:fs';
import { parseJsonArg, parsePairs } from '../cli-args.js';
import { patchOffer, readOffers, upsertOffers, writeOffers } from '../offers-file.js';

const USAGE =
  'Usage : offer.ts add <offers.json> <offre.json|-> | offer.ts set <offers.json> <url> clé=valeur … | offer.ts check <offers.json>';
const [cmd, file, ...rest] = process.argv.slice(2);

try {
  if (cmd === 'add' && file && rest[0]) {
    const text = rest[0] === '-' ? readFileSync(0, 'utf8') : readFileSync(rest[0], 'utf8');
    const r = upsertOffers(readOffers(file), parseJsonArg(text.replace(/^﻿/, '')));
    writeOffers(file, r.offers);
    console.log(`ajoutées : ${r.added}, remplacées : ${r.replaced}, total : ${r.offers.length}`);
  } else if (cmd === 'set' && file && rest[0] && rest.length > 1) {
    writeOffers(file, patchOffer(readOffers(file), rest[0], parsePairs(rest.slice(1))));
    console.log('ok');
  } else if (cmd === 'check' && file) {
    console.log(`${readOffers(file).length} offre(s) valide(s)`);
  } else {
    console.log(USAGE);
    process.exit(cmd === '--help' ? 0 : 1);
  }
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
