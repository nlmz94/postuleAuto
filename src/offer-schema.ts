import { z } from 'zod';

export const OfferSchema = z.object({
  url: z.string().min(1),
  site: z.string().min(1), // clé de config/sites.yaml, contrôlée par select.ts
  siteLabel: z.string(),
  title: z.string().min(1),
  company: z.string().min(1),
  location: z.string(),
  contract: z.string(),
  salaryText: z.string().nullable(),
  salaryEstimate: z.number().nullable(),
  workMode: z.enum(['hybride', 'sur_site', 'teletravail', 'inconnu']),
  commuteMin: z.number().nullable(),
  commuteSource: z.enum(['estime', 'maps']).nullable(),
  postedAt: z.string().nullable(),
  applyMode: z.enum(['plateforme', 'externe', 'externe_compte']),
  language: z.enum(['fr', 'en']),
  description: z.string(),
  experienceMin: z.number().int().min(0).nullable().optional(),
  onsiteDays: z.number().int().min(0).max(5).nullable().optional(),
  junior: z.boolean().nullable().optional(),
});

/** Valide un fichier d'offres ; lève une erreur listant les champs fautifs. */
export function parseOffers(data: unknown) {
  const r = z.array(OfferSchema).safeParse(data);
  if (!r.success) {
    throw new Error(r.error.issues.map((i) => `offre[${i.path.join('.')}] : ${i.message}`).join('\n'));
  }
  return r.data;
}
