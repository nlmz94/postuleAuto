// Usage : npx tsx src/cli/commute.ts get <adresse>
//         npx tsx src/cli/commute.ts set <adresse> <minutes> <estime|maps>
//         npx tsx src/cli/commute.ts purge     (retire les adresses imprécises du cache)
import { getCommute, isPreciseAddress, purgeImprecise, setCommute } from '../commute-cache.js';

const USAGE =
  'Usage : commute.ts get <adresse> | commute.ts set <adresse> <minutes> <estime|maps> | commute.ts purge';
const [cmd, address, minutes, source] = process.argv.slice(2);

try {
  if (cmd === 'get' && address) {
    if (!isPreciseAddress(address)) {
      console.log('imprecise');
    } else {
      const e = getCommute(address);
      console.log(e ? JSON.stringify(e) : 'inconnu');
    }
  } else if (cmd === 'set' && address && minutes && (source === 'estime' || source === 'maps')) {
    setCommute(address, Number(minutes), source);
    console.log('ok');
  } else if (cmd === 'purge') {
    const removed = purgeImprecise();
    console.log(removed.length ? `retirées : ${removed.join(' ; ')}` : 'rien à retirer');
  } else {
    console.log(USAGE);
    process.exit(cmd === '--help' ? 0 : 1);
  }
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
