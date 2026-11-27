import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { z } from 'zod';

const range = z.tuple([z.number(), z.number()]);
const site = z.enum(['linkedin', 'hellowork', 'wttj', 'welovedevs', 'visiometiers']);

export const ConfigSchema = z.object({
  salary: z.object({ min: z.number(), target: z.number(), estimateMargin: z.number() }),
  commute: z.object({ max: z.number(), verifyFrom: z.number(), verifyTo: z.number() }),
  onsite: z.object({ minSalary: z.number(), maxCommute: z.number() }),
  remote: z.object({ minSalary: z.number() }),
  experience: z.object({ maxRequired: z.number().int().positive() }).default({ maxRequired: 6 }),
  presence: z
    .object({ comfortableDays: z.number().int().min(0).max(5), premiumPerExtraDay: z.number().positive() })
    .default({ comfortableDays: 3, premiumPerExtraDay: 5000 }),
  run: z.object({ target: z.number().int().positive(), perSiteCap: z.record(site, z.number().int()) }),
  pacing: z.object({ actionMs: range, betweenApplicationsS: range }),
  search: z.object({
    home: z.string(),
    keywords: z.object({ fr: z.array(z.string()), en: z.array(z.string()) }),
  }),
});

export type Config = z.infer<typeof ConfigSchema>;

export function loadConfig(path = 'config.yaml'): Config {
  const result = ConfigSchema.safeParse(parse(readFileSync(path, 'utf8')));
  if (!result.success) {
    const details = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n');
    throw new Error(`Config invalide (${path}) :\n${details}`);
  }
  return result.data;
}
