export type Site = 'linkedin' | 'hellowork' | 'wttj' | 'welovedevs' | 'visiometiers';
export type WorkMode = 'hybride' | 'sur_site' | 'teletravail' | 'inconnu';
export type ApplyMode = 'plateforme' | 'externe' | 'externe_compte';

export interface Offer {
  url: string;
  site: Site;
  siteLabel: string;
  title: string;
  company: string;
  location: string;
  contract: string;
  salaryText: string | null;
  salaryEstimate: number | null;
  workMode: WorkMode;
  commuteMin: number | null;
  commuteSource: 'estime' | 'maps' | null;
  postedAt: string | null; // ISO
  applyMode: ApplyMode;
  language: 'fr' | 'en';
  description: string;
  /** Années d'expérience minimum exigées par l'annonce ; absent → déduit de la description. */
  experienceMin?: number | null;
  /** Jours au bureau par semaine (0 à 5) ; absent → déduit du mode de travail ou de la description. */
  onsiteDays?: number | null;
}
