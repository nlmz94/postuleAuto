# postuleAuto Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une commande `/postule` dans Claude Code qui, dans une fenêtre Brave pilotée par l'extension Claude, trouve des offres sur 5 sites, sélectionne les 20 meilleures selon les règles de l'utilisateur, y postule avec un CV adapté et inscrit chaque candidature dans son Google Sheet.

**Architecture:** Claude (via `.claude/commands/postule.md`) fait la navigation, la lecture des offres, l'estimation du salaire et du trajet, les formulaires, et le collage dans le Sheet. Tout ce qui doit être exact est confié à des CLI TypeScript appelés par Claude : sélection (filtre + score + dédoublonnage contre le CSV du Sheet), ligne de Sheet + vérification, génération et contrôle des CV, cache de trajets, pauses, journal.

**Tech Stack:** Node 26, TypeScript (ESM, exécuté avec `tsx`), Vitest, `yaml`, `zod`, Playwright (Chromium, uniquement pour le rendu PDF des CV), `pdfjs-dist` (extraction de la photo).

**Spec:** `docs/superpowers/specs/2026-11-27-postule-auto-design.md`

## Global Constraints

- Contrat : **CDI uniquement**.
- Salaire minimum : **45 000 €** sur la **borne haute** de la fourchette (sinon l'estimation).
- Trajet maximum : **50 min** en transports depuis <domicile> (ignoré si 100 % télétravail).
- 100 % sur site : milieu de fourchette **≥ 60 000 €** et trajet **≤ 30 min**.
- 100 % télétravail : milieu de fourchette **≥ 65 000 €**. Recherche aussi France entière pour ce cas.
- Salaire estimé : pour ces deux exceptions, l'estimation doit être ≥ seuil + **5 000 €**.
- Mode non précisé = hybride.
- **20** candidatures réellement envoyées par lancement. Les « À faire manuellement » ne comptent pas.
- Prétentions dans les formulaires : **50 000 €**. Disponibilité : immédiate.
- Aucun identifiant stocké. Aucun contenu inventé dans les CV, lettres ou réponses.
- Sheet : lecture `https://docs.google.com/spreadsheets/d/<sheet.id>/export?format=csv&gid=0`. Écriture uniquement par ajout de lignes en fin de tableau, jamais de modification.
- Navigateur : Brave via l'extension Claude. Une nouvelle fenêtre par lancement, **jamais fermée** par le programme.
- **Git : dépôt local initialisé dans la Task 1 (accord de l'utilisateur). Un commit local par tâche (« Checkpoint »). Jamais de push.**
- **Données personnelles dans `perso/` (ignoré par git)** : CV sources PDF (noms et nombre quelconques, dans `perso/cv/`), `perso/cv-data.fr.json`, `perso/cv-data.en.json`, `perso/photo.jpg`, `perso/profil.yaml`. Le dépôt contient seulement des `*.example` équivalents. **Aucun code ne dépend d'un nom de fichier CV ni d'une liste fixe de variantes.** Les tests utilisent des fixtures fictives, jamais `perso/`.

## Review Focus

1. Formats de salaire variés (« 45-55 k€ », « 45 000 € - 55 000 € », « €62K–€80K », « 3 500 € / mois », « Selon profil ») → parsés correctement ou `null`, jamais de crash ni de valeur ×1000 fausse. Test dans la Task 2.
2. Une même offre LinkedIn avec des URL différentes (`/jobs/view/123/?trk=…`, `/jobs/search/?currentJobId=123`) → considérée comme déjà vue. Test dans la Task 3.
3. Un CSV de Sheet avec virgules et sauts de ligne entre guillemets, lignes vides en fin → lu sans décalage de colonnes. Test dans la Task 3.
4. Une même offre publiée sur deux sites, avec des noms de société écrits différemment (« Parallel (Paris 2e) » contre « Parallel ») et un intitulé suffixé (« … - 75-90k », « (H/F) ») → doublon détecté. Test dans la Task 3.
5. Moins de 20 offres éligibles → tout est renvoyé dans l'ordre, sans crash, avec le manque signalé. Test dans la Task 5.

---

## File Structure

```
package.json, tsconfig.json, vitest.config.ts
config.yaml                     # seuils, plafonds, rythme, mots-clés
perso/                          # données personnelles (ignoré par git)
perso.example/                  # modèles vides de perso/
README.md
.claude/commands/postule.md     # procédure suivie par Claude
src/types.ts                    # types partagés
src/config.ts                   # chargement + validation config.yaml
src/salary.ts                   # parsing et salaire effectif
src/dedup.ts                    # CSV du Sheet, normalisation, index des offres vues
src/filter.ts                   # règles d'exclusion
src/score.ts                    # score sur 100
src/select.ts                   # classement
src/sheet-row.ts                # ligne Sheet (15 colonnes) + vérification
src/commute-cache.ts            # cache des trajets
src/runlog.ts                   # journal JSONL
src/cv/template.ts              # rendu HTML
src/cv/style.css
src/cv/paths.ts                 # chemins de perso/
src/cv/check.ts                 # garde-fou anti-invention
src/cv/pdf.ts                   # rendu PDF
src/cli/*.ts                    # points d'entrée appelés par Claude
tests/*.test.ts, tests/fixtures/
candidatures/, logs/, cache/    # créés à l'exécution
```

---

### Task 1: Socle, types et configuration

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `README.md`, `config.yaml`, `perso.example/`, `src/types.ts`, `src/config.ts`
- Test: `tests/config.test.ts`

**Interfaces:**
- Produces:
  - `type Site = 'linkedin' | 'hellowork' | 'wttj' | 'welovedevs' | 'visiometiers'`
  - `type WorkMode = 'hybride' | 'sur_site' | 'teletravail' | 'inconnu'`
  - `type ApplyMode = 'plateforme' | 'externe' | 'externe_compte'`
  - `interface Offer { url: string; site: Site; siteLabel: string; title: string; company: string; location: string; contract: string; salaryText: string | null; salaryEstimate: number | null; workMode: WorkMode; commuteMin: number | null; commuteSource: 'estime' | 'maps' | null; postedAt: string | null /* ISO */; applyMode: ApplyMode; language: 'fr' | 'en'; description: string }`
  - `interface Config` (miroir de `config.yaml`) et `loadConfig(path = 'config.yaml'): Config`, qui lève une erreur zod lisible si la config est invalide.
- `config.yaml` contient exactement : `salary.min: 45000`, `salary.target: 50000`, `salary.estimateMargin: 5000`, `commute.max: 50`, `commute.verifyFrom: 40`, `commute.verifyTo: 60`, `onsite.minSalary: 60000`, `onsite.maxCommute: 30`, `remote.minSalary: 65000`, `run.target: 20`, `run.perSiteCap: { linkedin: 15, hellowork: 20, wttj: 20, welovedevs: 20, visiometiers: 20 }`, `pacing.actionMs: [2000, 7000]`, `pacing.betweenApplicationsS: [45, 120]`, ainsi que `search.keywords` (fr et en) et `search.home: "<domicile>"`.
- `.gitignore` : `node_modules/`, `perso/`, `candidatures/`, `logs/`, `cache/`.
- `README.md` : but, prérequis (Node, Brave + extension Claude), installation, mise en place de `perso/` à partir de `perso.example/`, lancement `/postule` et `/postule test`, liste des règles et emplacement de la config. Court.

- [ ] **Step 0: Git et perso** : `git init`, créer `perso/cv/` et y déplacer les PDF présents à la racine.
- [ ] **Step 1: Initialiser le projet** : `npm init -y` avec `"type": "module"`, scripts `test: vitest run`. Dépendances : `yaml zod`. Dépendances de dev : `typescript tsx vitest @types/node`.
- [ ] **Step 2: Écrire le test qui doit échouer** : `tests/config.test.ts`
  - `loadConfig()` renvoie `salary.min === 45000`, `onsite.maxCommute === 30`, `remote.minSalary === 65000`, `run.target === 20`.
  - `loadConfig('tests/fixtures/bad-config.yaml')` (où `salary.min` vaut `"abc"`) lève une erreur dont le message contient `salary.min`.
- [ ] **Step 3: Lancer** `npx vitest run tests/config.test.ts`. Attendu : FAIL (module introuvable).
- [ ] **Step 4: Implémenter** `src/types.ts`, `src/config.ts` et `config.yaml`.
- [ ] **Step 5: Lancer** `npx vitest run tests/config.test.ts`. Attendu : PASS.
- [ ] **Step 6: Checkpoint** (pas de commit sans l'accord de l'utilisateur).

### Task 2: Salaire

**Files:**
- Create: `src/salary.ts`
- Test: `tests/salary.test.ts`

**Interfaces:**
- Consumes: `Offer`, `Config`
- Produces:
  - `parseSalary(text: string | null): { min: number; max: number } | null` (montants annuels en euros)
  - `salaryForMinimum(o: Offer): number | null` : borne haute si le salaire est affiché, sinon `salaryEstimate`
  - `salaryForException(o: Offer, cfg: Config): number | null` : milieu de la fourchette si affiché, sinon `salaryEstimate - cfg.salary.estimateMargin`. Comparer ensuite au seuil revient à exiger « estimation ≥ seuil + 5 k ».
  - `salaryForScore(o: Offer): number | null` : milieu si affiché, sinon `salaryEstimate * 0.9`

- [ ] **Step 1: Écrire les tests qui doivent échouer**
  - `parseSalary('45-55 k€')` → `{min:45000,max:55000}`
  - `parseSalary('45 000 € - 55 000 €')` → `{min:45000,max:55000}`
  - `parseSalary('€62K–€80K')` → `{min:62000,max:80000}`
  - `parseSalary('50K')` → `{min:50000,max:50000}`
  - `parseSalary('3 500 € / mois')` → `{min:42000,max:42000}`
  - `parseSalary('Selon profil')`, `parseSalary(null)`, `parseSalary('')` → `null`
  - `parseSalary('500 € / jour')` → `null` (un taux journalier n'est pas un salaire de CDI)
  - `salaryForMinimum` avec « 40-48 k€ » → 48000. Sans texte et avec `salaryEstimate: 52000` → 52000.
  - `salaryForException` avec « 55-65 k€ » → 60000. Sans texte et avec une estimation à 66000 → 61000.
- [ ] **Step 2: Lancer** `npx vitest run tests/salary.test.ts`. Attendu : FAIL.
- [ ] **Step 3: Implémenter** `src/salary.ts`. Règle : un nombre < 1000 suivi de `k`/`K` est multiplié par 1000. La mention `mois` multiplie par 12. La mention `jour`/`TJM` donne `null`. Tout résultat annuel hors de [20000, 300000] donne `null`.
- [ ] **Step 4: Lancer.** Attendu : PASS.
- [ ] **Step 5: Checkpoint.**

### Task 3: Lecture du Sheet et dédoublonnage

**Files:**
- Create: `src/dedup.ts`, `tests/fixtures/sheet.csv` (copie de l'export actuel, plus une ligne avec une virgule et un saut de ligne entre guillemets, plus deux lignes vides en fin)
- Test: `tests/dedup.test.ts`

**Interfaces:**
- Consumes: `Offer`
- Produces:
  - `SHEET_COLUMNS: readonly string[]` : les 15 en-têtes exacts du Sheet, dans l'ordre.
  - `parseSheetCsv(csv: string): SheetRow[]`, où `SheetRow = Record<(typeof SHEET_COLUMNS)[number], string>`. Les lignes entièrement vides sont ignorées.
  - `fetchSheetCsv(): Promise<string>` (fetch de l'URL d'export)
  - `canonicalUrl(url: string): string`
  - `normalizeCompany(s: string): string`, `normalizeTitle(s: string): string`
  - `buildSeenIndex(rows: SheetRow[]): SeenIndex` et `isSeen(o: Offer, idx: SeenIndex): boolean`

- [ ] **Step 1: Écrire les tests qui doivent échouer**
  - La fixture donne exactement N lignes (le nombre de lignes non vides). La ligne piégée a bien son `Lien de l'offre` dans la bonne colonne.
  - `canonicalUrl('https://www.linkedin.com/jobs/view/4494112052/?trk=abc')` et `canonicalUrl('https://www.linkedin.com/jobs/search/?currentJobId=4494112052&keywords=x')` → tous deux `linkedin:4494112052`.
  - Pour les autres sites : on retire query et fragment, on passe en minuscules et on retire le `/` final.
  - `normalizeCompany('Parallel (Paris 2e)') === normalizeCompany('PARALLEL')`. `normalizeCompany('Groupe GENIOUS (ESN, Bois-Colombes)') === normalizeCompany('Groupe Genious')`.
  - `normalizeTitle('Senior Software Engineer Fullstack - 75-90k') === normalizeTitle('Senior Software Engineer Fullstack (H/F)')`.
  - `isSeen` vaut true pour une offre WTTJ « Parallel / Senior Software Engineer Fullstack » dont l'URL est inconnue du Sheet (correspondance société + intitulé), et false pour « Parallel / Backend Engineer ».
  - Une ligne en « À faire manuellement » compte aussi comme vue.
- [ ] **Step 2: Lancer** `npx vitest run tests/dedup.test.ts`. Attendu : FAIL.
- [ ] **Step 3: Implémenter.** Le parser CSV est écrit à la main (RFC 4180 : guillemets, `""`, sauts de ligne). La normalisation retire accents, parenthèses, suffixes `H/F`/`F/H`, fourchettes `\d+-\d+k`, ponctuation et formes juridiques (`sas`, `sa`, `sarl`), puis réduit les espaces.
- [ ] **Step 4: Lancer.** Attendu : PASS.
- [ ] **Step 5: Checkpoint.**

### Task 4: Règles d'exclusion

**Files:**
- Create: `src/filter.ts`
- Test: `tests/filter.test.ts`

**Interfaces:**
- Consumes: `Offer`, `Config`, `SeenIndex`, `isSeen`, `salaryForMinimum`, `salaryForException`
- Produces:
  - `type Verdict = { status: 'eligible' } | { status: 'a_verifier'; reason: 'trajet_limite' } | { status: 'exclu'; reason: ExclusionReason }`
  - `type ExclusionReason = 'contrat' | 'deja_dans_sheet' | 'salaire_inconnu' | 'salaire_min' | 'trajet' | 'trajet_inconnu' | 'sur_site_conditions' | 'teletravail_salaire'`
  - `evaluate(o: Offer, cfg: Config, seen: SeenIndex): Verdict`

Ordre de vérification (le premier qui échoue l'emporte) : contrat ≠ CDI (insensible à la casse) → déjà vue → salaire minimum (`null` → `salaire_inconnu`, < 45000 → `salaire_min`) → règle du mode de travail → trajet. `inconnu` est traité comme `hybride`. Un trajet `estime` dans [40, 60], ou ≤ 40 pour du `sur_site`, donne `a_verifier` (même au-dessus de 50, puisque Maps peut corriger). Un trajet `maps` est définitif.

- [ ] **Step 1: Écrire les tests qui doivent échouer** (offre de base : CDI, hybride, « 50-55 k€ », trajet 25 `maps`) :
  - base → `eligible` ; `contract:'CDD'` → `exclu/contrat`
  - « 38-44 k€ » → `salaire_min` ; « 40-48 k€ » → `eligible`
  - sans salaire et sans estimation → `salaire_inconnu`
  - `teletravail` + « 55-65 k€ » → `teletravail_salaire` ; `teletravail` + « 60-70 k€ » → `eligible` avec trajet `null`
  - `teletravail`, sans texte, estimation 68000 → `teletravail_salaire` ; estimation 70000 → `eligible`
  - `sur_site` + « 55-65 k€ » + 25 `maps` → `eligible` ; même chose + 35 `maps` → `sur_site_conditions` ; `sur_site` + « 50-60 k€ » + 15 → `sur_site_conditions`
  - hybride + 55 `maps` → `trajet` ; hybride + 55 `estime` → `a_verifier` ; hybride + 65 `estime` → `trajet` ; hybride + 35 `estime` → `eligible`
  - `sur_site` + « 60-70 k€ » + 35 `estime` → `a_verifier`
  - `commuteMin: null` en hybride → `trajet_inconnu`
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter** `evaluate`.
- [ ] **Step 4: Lancer.** Attendu : PASS.
- [ ] **Step 5: Checkpoint.**

### Task 5: Score, classement et CLI `select`

**Files:**
- Create: `src/score.ts`, `src/select.ts`, `src/cli/select.ts`
- Test: `tests/score.test.ts`, `tests/select.test.ts`

**Interfaces:**
- Consumes: `evaluate`, `salaryForScore`, `fetchSheetCsv`, `parseSheetCsv`, `buildSeenIndex`
- Produces:
  - `score(o: Offer, cfg: Config, today: Date): { total: number; poste: number; stack: number; salaire: number; mode: number; fraicheur: number }`
  - `rank(offers: Offer[], cfg: Config, seen: SeenIndex, today: Date): { ranked: RankedOffer[]; excluded: { offer: Offer; reason: ExclusionReason }[]; shortfall: number }`, où `RankedOffer = Offer & { score: number; needsCommuteCheck: boolean }` et `shortfall = max(0, cfg.run.target - ranked.length)`
  - CLI : `npx tsx src/cli/select.ts <offers.json> [--out ranked.json]` lit les offres, télécharge le CSV du Sheet, écrit `{ranked, excluded, shortfall}` et affiche un résumé (nombre éligibles, à vérifier, exclusions par motif, manque).

Barème (choix de Claude, conforme aux poids de la spec) :
- **poste /30** : `back-end|backend` → 30 ; `lead|référent|referent|tech lead|architecte` → 24 ; `full ?stack` → 18 ; sinon 8. On garde le plus haut.
- **stack /25** (titre + description) : `php|symfony` → 17, sinon `node|typescript|nestjs` → 10 ; puis +4 si `vue|nuxt`, +4 si `docker|kubernetes|k8s|gcp` ; plafond 25.
- **salaire /20** sur `salaryForScore` : ≥ 50000 → 12 + min(8, (v − 50000) / 2500) ; entre 45000 et 50000 → linéaire de 0 à 12 ; `null` → 6.
- **mode /15** : télétravail → 10 ; hybride ou inconnu → 7 + 8 × (1 − trajet/50) ; sur site → 4 + 8 × (1 − trajet/50). Le résultat est borné à [0, 15].
- **fraîcheur /10** : ≤ 2 jours → 10, ≤ 7 → 7, ≤ 14 → 4, ≤ 30 → 2, plus ancien → 0, date inconnue → 4.
- Tri par total décroissant, puis par date de parution la plus récente. Les `a_verifier` sont classés avec `needsCommuteCheck: true`.

- [ ] **Step 1: Écrire les tests qui doivent échouer**
  - Offre « Développeur Back-End PHP Symfony », hybride, 20 min, « 55-60 k€ », publiée la veille : total ≥ 85 et `poste === 30`.
  - Offre « Développeur Fullstack React/Node », « 45-50 k€ » : total plus faible que la précédente.
  - `rank` sur 5 offres dont 2 exclues → `ranked.length === 3`, `shortfall === 17`, ordre décroissant, motifs d'exclusion renseignés.
  - `rank([])` → `{ranked:[], excluded:[], shortfall:20}`.
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter** `score`, `rank` et la CLI. La CLI valide `offers.json` avec un schéma zod de `Offer` et sort en code 1 avec la liste des champs fautifs si c'est invalide.
- [ ] **Step 4: Lancer** les tests, puis `npx tsx src/cli/select.ts tests/fixtures/offers.json`. Attendu : PASS, et un résumé affiché qui détecte comme déjà vues les 5 offres présentes dans le Sheet réel.
- [ ] **Step 5: Checkpoint.**

### Task 6: Ligne de Sheet et vérification

**Files:**
- Create: `src/sheet-row.ts`, `src/cli/sheet-row.ts`, `src/cli/sheet-verify.ts`
- Test: `tests/sheet-row.test.ts`

**Interfaces:**
- Consumes: `SHEET_COLUMNS`, `parseSheetCsv`, `fetchSheetCsv`, `canonicalUrl`, `Offer`, `parseSalary`
- Produces:
  - `interface Application { offer: Offer; sentAt: string | null /* ISO, null si manuel */; status: 'Envoyée' | 'À faire manuellement'; shortTitle: string; companyLabel: string /* ex. "Parallel (Paris 2e)" */ }`
  - `toSheetRow(a: Application): string[]` (15 valeurs dans l'ordre de `SHEET_COLUMNS`)
  - `toTsv(row: string[]): string` (tabulations, tabulations et sauts de ligne internes remplacés par des espaces)
  - `verifyRow(rows: SheetRow[], url: string): { ok: boolean; problem?: string }`
  - CLI `sheet-row.ts <application.json>` affiche la TSV. CLI `sheet-verify.ts <url>` sort en 0 si la ligne est bien présente, sinon en 1 avec le problème.

Valeurs : dates `JJ/MM/AAAA`. `Salaire affiché` vaut le texte normalisé `45-55 k€`, ou `Non indiqué (estimé ~52 k€)`. Les colonnes Réponse, Entretiens et Relance restent vides. `Type de contrat` vaut `CDI`. `Lien de l'offre` reprend l'URL d'origine.

- [ ] **Step 1: Écrire les tests qui doivent échouer**
  - Une candidature envoyée le 2026-11-27, issue d'une offre publiée le 2026-11-24 → colonne 1 `24/11/2026`, colonne 2 `27/11/2026`, colonne 5 `CDI`, colonne 14 `Envoyée`, longueur 15.
  - Statut manuel → colonne 2 vide.
  - Salaire `null` et estimation 52000 → `Non indiqué (estimé ~52 k€)`. « 45 000 € - 55 000 € » → `45-55 k€`.
  - `toTsv` d'un intitulé contenant `\t` et `\n` → exactement 14 tabulations.
  - `verifyRow` : URL présente avec `CDI` dans la bonne colonne → ok. URL absente → `problem` non vide. Ligne décalée (l'URL dans une autre colonne) → `problem` qui contient « décal ».
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Lancer.** Attendu : PASS.
- [ ] **Step 5: Checkpoint.**

### Task 7: Modèle de CV en HTML et rendu PDF

**Files:**
- Create: `src/cv/paths.ts`, `src/cv/template.ts`, `src/cv/style.css`, `src/cv/pdf.ts`, `src/cli/extract-photo.ts`, `perso.example/cv-data.fr.json`, `tests/fixtures/cv-data.fr.json` (fictif) ; puis `perso/cv-data.fr.json` et `perso/photo.jpg` (non versionnés)
- Test: `tests/cv-render.test.ts`

**Interfaces:**
- Produces:
  - `interface CvData { lang: 'fr' | 'en'; name: string; title: string; contact: string; summary: string /* gras en **…** */; skills: { label: string; value: string; notion?: boolean }[]; experience: …; education: …; languages: string }` (structure calquée sur les sections du PDF)
  - `cv-data.<lang>.json` = `{ base: CvData; variants: Record<string, { source: string /* nom du PDF d'origine, informatif */; title: string; summary: string; keywords: string[] /* pour choisir la variante */ }> }`. Les clés de variantes sont libres. **Une variante par PDF de `perso/cv/`**, construite par Claude en lisant les PDF ; texte **exact**.
  - `paths.ts` : `PERSO_DIR` (surchargeable par la variable d'environnement `POSTULE_PERSO`, ce qui permet aux tests de pointer sur les fixtures), `cvDataPath(lang)`, `photoPath()`, `listSourcePdfs(): string[]` (tous les `*.pdf` de `perso/cv/`, sans liste fixe)
  - `pickVariant(data, offerTitle: string, description: string): string` : variante dont les `keywords` matchent le plus, première variante en cas d'égalité
  - `renderCvHtml(cv: CvData): string`
  - `renderPdf(html: string, outPath: string): Promise<void>` (Playwright Chromium, A4, une seule page, fond imprimé)

- [ ] **Step 1: Extraire la photo** : `npx tsx src/cli/extract-photo.ts` (prend le premier PDF de `listSourcePdfs()`, écrit `photoPath()`). On garde la plus grande image du PDF, via `pdfjs-dist`. Si l'extraction échoue, demander la photo à l'utilisateur.
- [ ] **Step 2: Écrire les tests qui doivent échouer** (fixture fictive, `POSTULE_PERSO=tests/fixtures`)
  - `renderCvHtml` d'une variante de la fixture contient son titre, tous les libellés de compétences dans l'ordre, et le gras `**…**` rendu en `<strong>`.
  - `pickVariant` : une offre « Lead dev » choisit la variante qui a le keyword `lead` ; une offre sans match choisit la première.
  - `listSourcePdfs` sur un dossier temporaire contenant `a.pdf`, `b.PDF` et `c.txt` → 2 fichiers.
  - `renderPdf` produit un fichier qui commence par `%PDF` et qui a exactement 1 page (on compte `/Type /Page` hors `/Pages`).
- [ ] **Step 3: Lancer.** Attendu : FAIL.
- [ ] **Step 4: Construire `perso/cv-data.fr.json`** en lisant chaque PDF de `perso/cv/` (texte exact, une variante par PDF, keywords tirés du titre). **Implémenter** le reste. Fidélité visuelle au PDF : titre bleu marine, filet sous l'en-tête, titres de section en petites capitales espacées, tableau des compétences à deux colonnes, dates alignées à droite, photo ronde en haut à droite, ligne « Notions » en gris.
- [ ] **Step 5: Lancer les tests.** Attendu : PASS.
- [ ] **Step 6: Validation visuelle** : générer un aperçu par variante dans `candidatures/_apercu/`, puis les comparer à l'œil avec les originaux, côte à côte, en les lisant avec l'outil Read. Corriger jusqu'à ce que la mise en page soit équivalente. **Montrer les aperçus à l'utilisateur et attendre son OK.**
- [ ] **Step 7: Checkpoint.**

### Task 8: CV adapté, garde-fou et version anglaise

**Files:**
- Create: `perso/cv-data.en.json` (non versionné), `src/cv/check.ts`, `src/cv/tailor.ts`, `src/cli/cv-build.ts`
- Test: `tests/cv-check.test.ts`

**Interfaces:**
- Consumes: `CvData`, `renderCvHtml`, `renderPdf`
- Produces:
  - `interface CvOverride { lang: 'fr' | 'en'; variant?: string /* clé existante de cv-data ; sinon pickVariant(offre) */; offerTitle: string; offerDescription: string; title?: string; summary?: string; skillsOrder?: string[] /* libellés */ }`
  - `applyOverride(o: CvOverride): CvData`
  - `checkCv(cv: CvData, lang: 'fr' | 'en'): string[]` : liste des problèmes, vide si le CV est OK
  - CLI `cv-build.ts <override.json> <outDir>` : applique, vérifie (code 1 avec les problèmes si `checkCv` en trouve) puis écrit `<outDir>/CV_<Nom_slug>_<Titre_slug>.pdf` (nom tiré de `base.name`) et `<outDir>/cv.json`

Garde-fou : un dictionnaire `TECH_TERMS` (≈ 80 termes : langages, frameworks, bases, cloud, plus des rôles comme `manager`, `CTO`, `architecte`) est confronté à tout le texte de `cv-data.<lang>.json` (base + toutes les variantes). Tout terme de `TECH_TERMS` présent dans `title` ou `summary` mais absent des sources → problème. Un terme présent seulement dans une compétence `notion: true` ne peut pas apparaître dans `title` → problème. `skillsOrder` doit être une permutation exacte des libellés existants. Le titre doit garder la mention d'années présente dans le titre des variantes sources (ex. « 5 ans »).

- [ ] **Step 1: Écrire `perso/cv-data.en.json`** : traduction fidèle de `perso/cv-data.fr.json`, phrase par phrase, sans ajout.
- [ ] **Step 2: Écrire les tests qui doivent échouer**
  - Titre `Développeur back-end senior · Lead · 5 ans d'expérience` → aucun problème.
  - Titre `Développeur Java senior · 5 ans` → problème qui mentionne `Java`.
  - Accroche qui mentionne `React` → problème (React est absent des sources).
  - Titre sans « 5 ans » → problème.
  - `skillsOrder` avec un libellé en moins → problème.
  - Variante `en` : `Senior Back-End Developer · 5 years of experience` → aucun problème.
- [ ] **Step 3: Lancer.** Attendu : FAIL.
- [ ] **Step 4: Implémenter.**
- [ ] **Step 5: Lancer** les tests, puis `npx tsx src/cli/cv-build.ts tests/fixtures/override-ok.json candidatures/_apercu/`. Attendu : PASS, et le PDF généré.
- [ ] **Step 6: Checkpoint.**

### Task 9: Outils d'exécution (cache de trajets, pauses, journal)

**Files:**
- Create: `src/commute-cache.ts`, `src/runlog.ts`, `src/cli/commute.ts`, `src/cli/pause.ts`, `src/cli/log.ts`
- Test: `tests/commute-cache.test.ts`, `tests/runlog.test.ts`

**Interfaces:**
- Produces:
  - `getCommute(address: string, file?: string): { minutes: number; source: 'estime' | 'maps' } | null` et `setCommute(address, minutes, source, file?)`. La clé est l'adresse normalisée (minuscules, sans accents, espaces réduits). Une valeur `maps` n'est jamais écrasée par une valeur `estime`. Fichier par défaut : `cache/commute.json`.
  - CLI `commute.ts get <adresse>` et `commute.ts set <adresse> <min> <estime|maps>`
  - CLI `pause.ts action|between` : attend un temps aléatoire dans la plage `pacing` de la config, puis affiche la durée.
  - `appendEvent(runId: string, type: string, data: unknown, dir?: string): void` → `logs/<runId>.jsonl`, une ligne `{ts, type, data}`. CLI `log.ts <runId> <type> <json>`.

- [ ] **Step 1: Écrire les tests qui doivent échouer** : cache aller-retour avec une adresse écrite différemment (« 10 Rue de Rivoli, Paris » contre « 10 rue de rivoli,  paris ») ; `maps` non écrasé par `estime` ; `appendEvent` ajoute 2 lignes JSON valides (dossier temporaire).
- [ ] **Step 2: Lancer.** Attendu : FAIL.
- [ ] **Step 3: Implémenter.**
- [ ] **Step 4: Lancer.** Attendu : PASS. `npx tsx src/cli/pause.ts action` doit attendre entre 2 et 7 s.
- [ ] **Step 5: Checkpoint.**

### Task 10: Profil et procédure `/postule`

**Files:**
- Create: `perso.example/profil.yaml`, `perso/profil.yaml` (non versionné), `.claude/commands/postule.md`

**Interfaces:**
- Consumes: toutes les CLI ci-dessus (noms et arguments tels que définis dans leurs tâches).

`profil.yaml` : nom, e-mail, téléphone, LinkedIn, ville (<ville>), prétentions `50000`, disponibilité `immédiate`, autorisation de travail en France `oui`, langues (français courant, anglais bilingue, arabe bilingue), années d'expérience `5`, contrat recherché `CDI`. Toute réponse type que la spec ne fixe pas (permis B, véhicule, handicap/RQTH, préavis…) prend la valeur `A_COMPLETER`. Si un formulaire exige une valeur `A_COMPLETER`, l'offre passe en « À faire manuellement ».

`.claude/commands/postule.md` décrit, dans l'ordre, ce que Claude fait. Argument optionnel `test`.
1. **Préparation** : `runId` = horodatage. Charger `config.yaml` et `perso/profil.yaml` ; si `perso/cv/` contient un PDF absent des `source` de `cv-data`, prévenir l'utilisateur et proposer de régénérer `cv-data` avant de continuer. `tabs_context_mcp` avec `createIfEmpty: true` pour avoir une **nouvelle fenêtre**. Ne jamais fermer de fenêtre ni d'onglet, et ne jamais toucher aux onglets hors du groupe de l'extension.
2. **Connexions** : ouvrir les 5 sites et repérer s'il y a une session ouverte (avatar ou menu compte). Pour les sites déconnectés : `PushNotification`, ouverture de leurs pages de login dans une autre fenêtre, puis **attendre que l'utilisateur réponde « ok »**. Revérifier. Ne jamais saisir d'identifiant.
3. **Recherche** : par site, mots-clés de la config, CDI, Île-de-France, puis une passe « télétravail complet » France entière. Sur chaque fiche, lire les champs de `Offer`. Estimer `salaryEstimate` si aucun salaire n'est affiché, et noter le raisonnement dans le journal. Estimer le trajet (`commute.ts get` d'abord). Écrire `logs/<runId>-offers.json`. Un `pause.ts action` entre chaque page.
4. **Sélection** : `select.ts` sur ce fichier.
5. **Boucle** jusqu'à 20 `Envoyée` (ou fin de liste), en respectant `perSiteCap` :
   - si `needsCommuteCheck` : Google Maps dans la fenêtre (transports, arrivée un jour de semaine à 9 h), `commute.ts set … maps`, mise à jour de l'offre, nouveau `select.ts`, puis passer à la suivante si elle est exclue ;
   - écrire un `CvOverride` (langue de l'offre ; variante = `pickVariant` via `cv-build.ts` si l'override n'en donne pas ; titre et accroche adaptés ; ordre des compétences) → `cv-build.ts … candidatures/<date>/<société>_<poste>/`. Si le garde-fou échoue, corriger l'override, au maximum 2 fois, puis repasser à la variante de base sans modification ;
   - postuler : candidature sur la plateforme, ou formulaire externe sans compte. Remplir depuis `perso/profil.yaml`. Lettre (5–8 lignes, vouvoiement, fondée sur le CV) uniquement si elle est exigée. Questions libres : réponses courtes fondées sur le CV et l'offre. Sauvegarder lettre et réponses dans le dossier de la candidature. Création de compte exigée, échec, ou champ `A_COMPLETER` → statut « À faire manuellement » ;
   - **mode `test`** : tout faire sauf le clic d'envoi final et l'écriture dans le Sheet, et s'arrêter après 3 offres ;
   - Sheet : `sheet-row.ts`, puis collage de la TSV dans la première cellule vide de la colonne A du Sheet ouvert dans la fenêtre, puis `sheet-verify.ts <url>`. En cas d'échec : `PushNotification` et pause ;
   - `log.ts` pour chaque événement, puis `pause.ts between`.
6. **Captcha, page inattendue, déconnexion en cours de route** : `PushNotification`, mettre ce site de côté et continuer sur les autres. Ne jamais tenter de résoudre un captcha.
7. **Récapitulatif** dans le terminal : envoyées, à faire manuellement, échecs, exclusions par motif, manque. La fenêtre reste ouverte.

- [ ] **Step 1: Écrire `perso/profil.yaml`** (et son modèle vide dans `perso.example/`) et le **montrer à l'utilisateur** pour qu'il remplisse les `A_COMPLETER`.
- [ ] **Step 2: Écrire `.claude/commands/postule.md`.**
- [ ] **Step 3: Vérifier** : chaque commande citée dans `postule.md` existe et s'exécute avec `--help` ou des arguments factices sans erreur de module.
- [ ] **Step 4: Checkpoint.**

### Task 11: Essai réel avec l'utilisateur

- [ ] **Step 1:** `npm test`. Attendu : tous les tests passent.
- [ ] **Step 2:** l'utilisateur lance `/postule test`. Attendu : une nouvelle fenêtre Brave, la vérification des connexions, des recherches sur les 5 sites, un `offers.json` cohérent, un classement, et 3 candidatures préparées jusqu'avant l'envoi, avec leurs CV dans `candidatures/<date>/`. Aucune ligne n'est écrite dans le Sheet, et la fenêtre reste ouverte.
- [ ] **Step 3:** Relire avec l'utilisateur les 3 CV, les réponses préparées et les exclusions par motif. Ajuster la config ou la procédure.
- [ ] **Step 4:** Test d'écriture dans le Sheet sur une seule vraie candidature, avec l'accord de l'utilisateur, puis `sheet-verify`.
- [ ] **Step 5:** Premier lancement réel `/postule` par l'utilisateur.
