// Usage : npx tsx src/cli/commute.ts get <adresse>
//         npx tsx src/cli/commute.ts set <adresse> <minutes> <estime|maps>
import { getCommute, setCommute } from '../commute-cache.js';

const [cmd, address, minutes, source] = process.argv.slice(2);
if (cmd === 'get' && address) {
  const e = getCommute(address);
  console.log(e ? JSON.stringify(e) : 'inconnu');
} else if (cmd === 'set' && address && minutes && (source === 'estime' || source === 'maps')) {
  setCommute(address, Number(minutes), source);
  console.log('ok');
} else {
  console.log('Usage : commute.ts get <adresse> | commute.ts set <adresse> <minutes> <estime|maps>');
  process.exit(cmd === '--help' ? 0 : 1);
}
