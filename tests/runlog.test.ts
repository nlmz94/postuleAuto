import { describe, it, expect } from 'vitest';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendEvent } from '../src/runlog.js';

describe('journal', () => {
  it('ajoute une ligne JSON par événement', () => {
    const dir = mkdtempSync(join(tmpdir(), 'logs-'));
    appendEvent('run1', 'envoyee', { url: 'https://x' }, dir);
    appendEvent('run1', 'exclue', { reason: 'trajet' }, dir);
    const lines = readFileSync(join(dir, 'run1.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatchObject({ type: 'envoyee', data: { url: 'https://x' } });
    expect(typeof lines[1].ts).toBe('string');
  });
});
