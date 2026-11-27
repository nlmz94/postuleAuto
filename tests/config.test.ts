import { describe, it, expect } from 'vitest';
import { loadConfig } from '../src/config.js';

describe('loadConfig', () => {
  it('lit les seuils de config.yaml', () => {
    const cfg = loadConfig();
    expect(cfg.salary.min).toBe(45000);
    expect(cfg.onsite.maxCommute).toBe(30);
    expect(cfg.remote.minSalary).toBe(65000);
    expect(cfg.run.target).toBe(20);
  });

  it('refuse une config invalide en nommant le champ fautif', () => {
    expect(() => loadConfig('tests/fixtures/bad-config.yaml')).toThrow(/salary\.min/);
  });
});
