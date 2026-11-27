import { pickVariant, variantCv, type CvData, type CvDataFile } from './data.js';

/** Ce que Claude écrit pour adapter un CV à une offre. */
export interface CvOverride {
  lang: 'fr' | 'en';
  variant?: string; // clé de cv-data ; sinon pickVariant(offre)
  offerTitle: string;
  offerDescription: string;
  title?: string;
  summary?: string;
  skillsOrder?: string[]; // libellés existants, dans le nouvel ordre
}

/**
 * Technologies et rôles qu'un CV adapté ne peut citer que si les sources les contiennent.
 * Liste volontairement large : tout terme cité ici et absent des sources est signalé.
 */
export const TECH_TERMS = [
  'PHP', 'Symfony', 'Laravel', 'Drupal', 'WordPress', 'Magento', 'Doctrine', 'API Platform',
  'Java', 'Spring', 'Kotlin', 'Scala', 'C#', '.NET', 'C++', 'Rust', 'Go', 'Golang', 'Python', 'Django', 'Flask',
  'FastAPI', 'Ruby', 'Rails', 'Elixir', 'Node.js', 'NestJS', 'Express', 'Deno', 'Bun', 'TypeScript', 'JavaScript',
  'React', 'Next.js', 'Angular', 'AngularJS', 'Vue', 'Nuxt', 'Svelte', 'Vuetify', 'Tailwind', 'jQuery',
  'Swift', 'Flutter', 'React Native', 'Android', 'iOS',
  'MySQL', 'PostgreSQL', 'MariaDB', 'Oracle', 'SQL Server', 'MongoDB', 'Elasticsearch', 'OpenSearch', 'Redis',
  'Valkey', 'Cassandra', 'DynamoDB', 'Kafka', 'RabbitMQ', 'Mercure', 'GraphQL', 'gRPC',
  'Docker', 'Kubernetes', 'Helm', 'Terraform', 'Ansible', 'ArgoCD', 'Jenkins', 'GitLab CI', 'GitHub Actions',
  'AWS', 'Azure', 'GCP', 'GKE', 'Cloud SQL', 'Keycloak', 'Spark', 'Hadoop', 'Airflow',
  'PHPUnit', 'PHPStan', 'Vitest', 'Jest', 'Cypress', 'Playwright', 'Selenium',
  'CTO', 'VP', 'manager', 'directeur', 'director', 'head of', 'architecte', 'architect', 'principal', 'staff engineer',
];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const termRe = (t: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(t)}(?![\\p{L}\\p{N}+#])`, 'iu');
const mentions = (text: string) => TECH_TERMS.filter((t) => termRe(t).test(text));

function sourceTexts(source: CvDataFile) {
  const { skills, ...rest } = source.base;
  // Les mots-clés de variantes servent au choix de la variante : ce ne sont pas des affirmations du CV.
  const variantTexts = Object.values(source.variants).map(({ title, summary }) => ({ title, summary }));
  const strong = JSON.stringify(rest) + JSON.stringify(skills.filter((s) => !s.notion)) + JSON.stringify(variantTexts);
  const notions = JSON.stringify(skills.filter((s) => s.notion));
  return { strong, notions, all: strong + notions };
}

function yearsMention(source: CvDataFile): string | null {
  for (const v of Object.values(source.variants)) {
    const m = v.title.match(/\d+\+?\s*(ans|years?)/i);
    if (m) return m[0];
  }
  return null;
}

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** « notions de Go », « bases en Go », « basic Go » : la notion est présentée comme telle. */
function presentedAsNotion(text: string, term: string): boolean {
  return new RegExp(`(notions?|bases?|basics?|familiar|initiation)[^.;]{0,40}${escapeRe(term)}`, 'i').test(text);
}

/** Chiffres d'expérience ou d'équipe : « 8 ans », « 10 développeurs », « 3 juniors ». */
const QUANTITY = /(\d+)\s*\+?\s*(ans|annees|years?|personnes|people|developpeurs|developers|devs|juniors?|ingenieurs|engineers)\b/g;

function quantities(text: string): { n: string; unit: string; raw: string }[] {
  return [...fold(text).matchAll(QUANTITY)].map((m) => ({ n: m[1], unit: m[2], raw: m[0] }));
}

function quantityInSources(claim: { n: string; unit: string }, sources: string): boolean {
  const stem = claim.unit.slice(0, 3); // ans/ann/yea/per/peo/dev/jun/ing/eng
  return new RegExp(`(^|\\D)${claim.n}\\s*\\+?\\s*${stem}`).test(fold(sources));
}

const DEGREE = /\b(ingenieur|engineering degree|master|mba|doctorat|phd|bac\s*\+\s*\d|licence|bachelor|dut|bts|certifi\w*)\b/g;
const degrees = (text: string) => [...new Set([...fold(text).matchAll(DEGREE)].map((m) => m[0]))];

/** Problèmes empêchant d'utiliser cet override ; tableau vide = OK. */
export function checkOverride(o: CvOverride, source: CvDataFile): string[] {
  const problems: string[] = [];
  if (o.variant && !source.variants[o.variant]) {
    return [`Variante inconnue : ${o.variant} (disponibles : ${Object.keys(source.variants).join(', ')})`];
  }
  const { notions, all } = sourceTexts(source);

  if (o.title) {
    for (const t of mentions(o.title)) {
      if (!termRe(t).test(all)) problems.push(`Titre : « ${t} » absent des CV sources`);
      else if (termRe(t).test(notions)) problems.push(`Titre : « ${t} » n'est qu'une notion dans les CV sources`);
    }
    const years = yearsMention(source);
    if (years && !o.title.toLowerCase().includes(years.toLowerCase())) {
      problems.push(`Titre : la mention « ${years} » doit être conservée`);
    }
  }
  if (o.summary) {
    for (const t of mentions(o.summary)) {
      if (!termRe(t).test(all)) problems.push(`Accroche : « ${t} » absent des CV sources`);
      else if (termRe(t).test(notions) && !presentedAsNotion(o.summary, t)) {
        problems.push(`Accroche : « ${t} » n'est qu'une notion ; écrire « notions de ${t} » ou le retirer`);
      }
    }
  }
  for (const [where, text] of [['Titre', o.title], ['Accroche', o.summary]] as const) {
    if (!text) continue;
    for (const claim of quantities(text)) {
      if (!quantityInSources(claim, all)) problems.push(`${where} : « ${claim.raw} » absent des CV sources`);
    }
    for (const d of degrees(text)) {
      if (!fold(all).includes(d)) problems.push(`${where} : diplôme « ${d} » absent des CV sources`);
    }
  }
  if (o.skillsOrder) {
    const labels = source.base.skills.map((s) => s.label);
    const same =
      o.skillsOrder.length === labels.length &&
      new Set(o.skillsOrder).size === labels.length &&
      o.skillsOrder.every((l) => labels.includes(l));
    if (!same) problems.push(`Ordre des compétences : doit reprendre exactement ${labels.join(', ')}`);
  }
  return problems;
}

/** CV final : variante (choisie ou déduite de l'offre) + titre, accroche, ordre des compétences. */
export function applyOverride(o: CvOverride, source: CvDataFile): CvData {
  const key = o.variant ?? pickVariant(source, o.offerTitle, o.offerDescription);
  const cv = variantCv(source, key);
  if (o.title) cv.title = o.title;
  if (o.summary) cv.summary = o.summary;
  if (o.skillsOrder) {
    const byLabel = new Map(cv.skills.map((s) => [s.label, s]));
    cv.skills = o.skillsOrder.map((l) => byLabel.get(l)!).filter(Boolean);
  }
  return cv;
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9-]+/g, '_')
    .replace(/^_+|_+$/g, '');

/** CV_<Nom>_<Titre avant le premier « · »>.pdf */
export function cvFileName(name: string, title: string): string {
  return `CV_${slug(name)}_${slug(title.split('·')[0])}.pdf`;
}
