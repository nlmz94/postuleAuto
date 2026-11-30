// Usage :
//   npx tsx src/cli/mails.ts fetch --out <fichier.json>        mails non lus (INBOX) → fichier, sans les marquer lus
//   npx tsx src/cli/mails.ts seen <uid> [uid…]                  marque ces mails comme lus (seule modification de la boîte)
//   npx tsx src/cli/mails.ts can-advance "<statut actuel>" <clé> oui/non : le statut peut-il passer à <clé> ?
//        clés : received | info | interview | offer | rejected
import { writeFileSync } from 'node:fs';
import { loadConfig } from '../config.js';
import { fetchUnseen, loadMailConfig, markSeen } from '../mail.js';
import { canAdvance, RESPONSE_KEYS, type StatusKey } from '../mail-status.js';

const [cmd, ...args] = process.argv.slice(2);
const usage = () => {
  console.log('Usage : mails.ts fetch --out <fichier.json> | seen <uid…> | can-advance "<statut actuel>" <clé>');
  process.exit(1);
};

try {
  if (cmd === 'fetch') {
    const i = args.indexOf('--out');
    const out = i >= 0 ? args[i + 1] : undefined;
    if (!out) usage();
    const items = await fetchUnseen(loadMailConfig());
    writeFileSync(out!, JSON.stringify(items, null, 2));
    console.log(`${items.length} mail(s) non lu(s) → ${out}`);
  } else if (cmd === 'seen') {
    const uids = args.map(Number);
    if (!uids.length || uids.some((u) => !Number.isInteger(u) || u <= 0)) usage();
    await markSeen(loadMailConfig(), uids);
    console.log(`marqués lus : ${uids.join(' ')}`);
  } else if (cmd === 'can-advance') {
    const [current, key] = args;
    if (current === undefined || !(RESPONSE_KEYS as readonly string[]).includes(key)) usage();
    console.log(canAdvance(current, key as StatusKey, loadConfig()) ? 'oui' : 'non');
  } else usage();
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
