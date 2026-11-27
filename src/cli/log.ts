// Usage : npx tsx src/cli/log.ts <runId> <type> '<json>'
import { appendEvent } from '../runlog.js';

const [runId, type, json] = process.argv.slice(2);
if (!runId || !type) {
  console.log("Usage : log.ts <runId> <type> '<json>'");
  process.exit(runId === '--help' ? 0 : 1);
}
appendEvent(runId, type, json ? JSON.parse(json) : null);
