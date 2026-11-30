// Usage : npx tsx src/cli/time-left.ts <deadline ISO>   (deadline donnée par plan.ts)
//   « reste N min » et code 0, ou « temps écoulé » et code 1 : /postule ne commence alors plus de candidature.
import { minutesLeft } from '../run-time.js';

const deadline = process.argv[2];
if (!deadline) {
  console.log('Usage : npx tsx src/cli/time-left.ts <deadline ISO>');
  process.exit(1);
}
try {
  const m = minutesLeft(deadline);
  if (m <= 0) {
    console.log('temps écoulé');
    process.exit(1);
  }
  console.log(`reste ${m} min`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
