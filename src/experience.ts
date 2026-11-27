const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’`]/g, "'");

// Une phrase ne compte que si elle parle d'expérience (« Exp. 3 ans min. » sur HelloWork compris).
const EXPERIENCE_WORD = /\bexp(?:erience|erimente|\.|\b)|\bexperienced\b|\bsenior(?:ite)?\b/;
const UNIT = String.raw`(?:ans?|annees?|years?|yrs?)\b`;
const NUM = String.raw`(\d{1,2})`;

const PATTERNS: RegExp[] = [
  // « 3 à 5 ans », « 3-5 years », « entre 3 et 5 ans » → borne basse
  new RegExp(String.raw`(?:entre\s+)?${NUM}\s*(?:a|-|–|to|et)\s*\d{1,2}\s*\+?\s*${UNIT}`),
  // « 10+ ans », « 5 ans+ », « > 4 ans », « au moins 7 ans », « minimum 8 ans », « 6 ans minimum », « 8 years »
  new RegExp(String.raw`(?:>|≥|\bau moins|\bminimum|\bmin\.?|\bplus de|\bat least|\bover)?\s*${NUM}\s*\+?\s*${UNIT}`),
];

/**
 * Nombre d'années d'expérience minimum exigé par l'annonce, ou null si rien d'explicite.
 * Seules les phrases qui parlent d'expérience comptent : « fondée il y a 20 ans » est ignoré.
 * Première mention trouvée ; dans une fourchette, la borne basse.
 */
export function parseExperienceMin(text: string | null | undefined): number | null {
  if (!text) return null;
  // Fin de phrase, sauf après les abréviations « exp. » et « min. ».
  const sentences = norm(text).split(/\n|[;!?•|]|(?<!\bexp|\bmin)\.(?=\s|$)/);
  for (const s of sentences) {
    if (!EXPERIENCE_WORD.test(s)) continue;
    for (const re of PATTERNS) {
      const m = s.match(re);
      if (m) {
        const n = Number(m[1]);
        if (n >= 1 && n <= 25) return n;
      }
    }
  }
  return null;
}
