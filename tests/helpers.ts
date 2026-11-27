import type { Offer } from '../src/types.js';

export function makeOffer(overrides: Partial<Offer> = {}): Offer {
  return {
    url: 'https://www.welcometothejungle.com/fr/companies/acme/jobs/dev-back',
    site: 'wttj',
    siteLabel: 'Welcome to the Jungle',
    title: 'Développeur Back-End PHP Symfony',
    company: 'Acme',
    location: 'Paris 11e',
    contract: 'CDI',
    salaryText: '50-55 k€',
    salaryEstimate: null,
    workMode: 'hybride',
    commuteMin: 25,
    commuteSource: 'maps',
    postedAt: '2026-11-26',
    applyMode: 'plateforme',
    language: 'fr',
    description: '',
    ...overrides,
  };
}
