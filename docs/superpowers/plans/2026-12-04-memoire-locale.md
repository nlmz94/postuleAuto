# Mémoire locale — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Donner à postuleAuto une mémoire locale (offres vues, réponses connues, fiches par site) qui évite le travail répété d'un lancement à l'autre.

**Architecture:** Trois modules purs dans `src/memory/` (lecture/écriture JSON ou Markdown dans `cache/`, logique testable avec un chemin de fichier injecté), trois petites commandes dans `src/cli/`, branchement dans `select.ts` et `log.ts`, consignes dans `.claude/commands/postule.md`. Exemples fictifs versionnés dans `cache.example/`.

**Tech Stack:** TypeScript (tsx), zod, vitest, Node `fs`/`crypto`. Aucune dépendance nouvelle.

**Spec:** `docs/superpowers/specs/2026-12-04-memoire-locale-design.md`

## Global Constraints

- Tous les fichiers de mémoire sous `cache/` (ignoré par git) : `cache/offres.json`, `cache/reponses.json`, `cache/sites/<id>.md`.
- Exemples fictifs versionnés dans `cache.example/` (mêmes noms), validés par un test.
- Arguments CLI compatibles PowerShell 5.1 : `clé=valeur` (via `parseDataArgs` de `src/cli-args.ts`) ou `--file <json>`, jamais de JSON en argument.
- Écritures atomiques : écrire `<fichier>.tmp` puis `renameSync`.
- Délai de revérification : `memoire.recheckDays` dans `config/criteres.yaml` et `config.example/criteres.yaml`, défaut `7`.
- Fiche de site : ≤ 40 lignes.
- Interdit dans `reponses.json` : mots de passe, identifiants, numéros d'identité, données bancaires, adresse du domicile.
- Pas de commit sans l'accord explicite de l'utilisateur (CLAUDE.md) : les étapes « Commit » deviennent « demander l'accord, puis commiter ».

## Review Focus

1. `cache/offres.json` absent ou vide au premier lancement → tout est `inconnue`, aucune erreur (Task 1).
2. Fichier JSON corrompu (édition à la main ratée) → erreur claire nommant le fichier, pas d'écrasement silencieux (Tasks 1 et 3).
3. Même offre vue sous deux URL (LinkedIn puis WTTJ) → reconnue par `offerKey` (Task 1).
4. `profil.yaml` ou `cv-data` modifié après apprentissage → réponse marquée `a_reverifier`, jamais `valide` (Task 3).
5. Hôte avec sous-domaine (`warren-walter.nicoka.com`) → trouve la fiche `hosts: [nicoka.com]` (Task 4).

---

### Task 1: Mémoire des offres (`src/memory/offres.ts` + CLI)

**Files:**
- Create: `src/memory/json-store.ts`, `src/memory/offres.ts`, `src/cli/offres.ts`
- Test: `tests/memory-offres.test.ts`

**Interfaces:**
- Consumes: `canonicalUrl(url)`, `offerKey(company, title, titleNoise)` de `src/dedup.ts`.
- Produces:
  - `readJson<T>(file: string, schema: z.ZodType<T>, empty: T): T` et `writeJsonAtomic(file: string, data: unknown): void` (json-store.ts) ; `readJson` lève `Error` contenant le chemin si le JSON ou le schéma est invalide.
  - `type Verdict = 'envoyee' | 'manuel' | 'exclue' | 'nulle'`
  - `interface OffreVue { url; aliases: string[]; key; company; title; site; verdict: Verdict; motif: string | null; postedAt: string | null; firstSeen; lastSeen; recheckAfter: string | null }` (+ `OffreVueSchema` zod)
  - `TEMPORARY_MOTIFS = ['contrat_vide', 'salaire_inconnu', 'trajet_inconnu', 'adresse_introuvable']`
  - `recordOffer(input: { url; company; title; site; verdict; motif?; postedAt? }, opts: { file?; today?: Date; recheckDays: number; titleNoise?: string[] }): OffreVue` — fusionne avec une entrée existante (même URL canonique ou même `key`), ajoute l'URL aux `aliases` si différente, met `recheckAfter = today + recheckDays` si motif temporaire sinon `null`, garde `firstSeen`.
  - `checkOffer(ref: string, opts: { file?; today?: Date; titleNoise?: string[] }): { status: 'inconnue' | 'a_revoir' | Verdict; motif: string | null }` — `ref` = URL, ou `société|intitulé`.
  - `addAlias(url: string, other: string, file?: string): void`
  - CLI : `offres.ts check <fichier-liste>` (une réf par ligne → `réf\tstatut\tmotif`), `offres.ts add --file <json> | clé=valeur…`, `offres.ts alias <url> <autre>`.

- [ ] **Step 1: Tests qui échouent** (`tests/memory-offres.test.ts`, fichier temporaire via `mkdtempSync`)
  - `fichier absent → checkOffer renvoie { status: 'inconnue', motif: null }`
  - `recordOffer exclue/experience → check par URL renvoie 'exclue', 'experience'`
  - `URL LinkedIn avec query (?trackingId=…) → même entrée que /jobs/view/<id>/`
  - `même société+intitulé sous une autre URL → check renvoie le verdict existant et l'URL est ajoutée aux aliases`
  - `motif temporaire 'contrat_vide' le 2026-12-04, recheckDays 7 → check le 2026-12-10 = 'exclue', le 2026-12-12 = 'a_revoir'`
  - `motif définitif → recheckAfter null`
  - `second recordOffer garde firstSeen et met à jour lastSeen`
  - `JSON corrompu → readJson lève une erreur contenant le chemin du fichier`
- [ ] **Step 2:** `npx vitest run tests/memory-offres.test.ts` → FAIL (module absent).
- [ ] **Step 3:** Implémenter json-store.ts, offres.ts, puis la CLI (même style que `src/cli/log.ts`, `parseDataArgs` pour `add`).
- [ ] **Step 4:** `npx vitest run tests/memory-offres.test.ts` → PASS ; `npx tsc --noEmit` → aucune erreur.
- [ ] **Step 5:** Demander l'accord, puis commit `feat: mémoire des offres vues (cache/offres.json)`.

### Task 2: Branchement dans `select.ts`, `log.ts` et la config

**Files:**
- Modify: `src/config.ts` (schéma `memoire: z.object({ recheckDays: z.number().int().positive() })`), `config/criteres.yaml`, `config.example/criteres.yaml` (`memoire:\n  recheckDays: 7`)
- Modify: `src/filter.ts` (motif `contrat` sur contrat vide → `contrat_vide`), `src/cli/select.ts`, `src/cli/log.ts`
- Test: `tests/filter.test.ts`, `tests/memory-offres.test.ts`

**Interfaces:**
- Consumes: `recordOffer`, `checkOffer` (Task 1).
- Produces: `ExclusionReason` gagne `'contrat_vide'` ; `select.ts` (CLI) exclut d'office une offre dont `checkOffer` renvoie un verdict définitif (`reason` = motif mémorisé, ou `'deja_vue'` si absent ; ajouter `'deja_vue'` à `ExclusionReason`), puis appelle `recordOffer` pour chaque exclue ; `log.ts` appelle `recordOffer` quand `type` vaut `envoyee` (verdict `envoyee`) ou `manuel` (verdict `manuel`, `motif` = `data.motif`) et que `data.url` est présent (company/title/site lus dans `logs/<runId>-offers.json` si l'offre y est, sinon vides).

- [ ] **Step 1: Tests qui échouent**
  - `filter.test.ts` : `contrat vide → excluded('contrat_vide')` ; `contrat 'Freelance' → excluded('contrat')`.
  - `memory-offres.test.ts` : `applyMemory(offers, opts)` (exporté par `src/memory/offres.ts`, utilisé par la CLI select) sépare `{ kept, excluded }` : une offre `exclue/experience` mémorisée → dans `excluded` avec reason `experience` ; une offre `a_revoir` → dans `kept`.
- [ ] **Step 2:** `npx vitest run` → les nouveaux tests échouent.
- [ ] **Step 3:** Implémenter `applyMemory(offers: Offer[], opts: { file?; today?: Date; titleNoise?: string[] }): { kept: Offer[]; excluded: { offer: Offer; reason: string }[] }`, le motif `contrat_vide`, la clé de config, le branchement CLI (select : `applyMemory` avant `rank`, fusion des exclusions, `recordOffer` sur toutes les exclusions ; log : enregistrement `envoyee`/`manuel`).
- [ ] **Step 4:** `npx vitest run` → tout PASS (y compris `config-example.test.ts`) ; `npx tsc --noEmit` OK ; `npx tsx src/cli/select.ts logs/20261204-1306-offers.json` s'exécute et crée/complète `cache/offres.json`.
- [ ] **Step 5:** Demander l'accord, puis commit `feat: select et log alimentent la mémoire des offres`.

### Task 3: Mémoire des réponses (`src/memory/reponses.ts` + CLI)

**Files:**
- Create: `src/memory/reponses.ts`, `src/cli/reponses.ts`
- Test: `tests/memory-reponses.test.ts`

**Interfaces:**
- Consumes: `readJson`, `writeJsonAtomic` (Task 1).
- Produces:
  - `interface Reponse { question; key; answer; kind: 'fait' | 'preference'; condition: string | null; source: { from: 'profil' | 'cv' | 'config' | 'utilisateur'; file: string | null; excerpt: string }; sourceHash: string | null; learnedAt; lastUsed; uses: number }` (+ `ReponseSchema`)
  - `normalizeQuestion(q: string): string` — minuscules, sans accents ni ponctuation, mots vides français/anglais retirés (`le la les de des du un une vous votre vos avez etes est a the a an you your do have`), espaces simples.
  - `findAnswers(question: string, opts: { file?; hashOf?: (path: string) => string | null }): { entry: Reponse; score: number; state: 'valide' | 'a_reverifier' }[]` — 3 au plus, score = mots communs / mots de la question (0..1), seuil 0.5, triés par score ; `a_reverifier` si `source.from !== 'utilisateur'` et `hashOf(source.file) !== sourceHash`.
  - `addAnswer(input: Omit<Reponse, 'key' | 'sourceHash' | 'learnedAt' | 'lastUsed' | 'uses'>, opts: { file?; today?: Date; hashOf? }): Reponse` — remplace l'entrée de même `key` ; lève une erreur si question ou réponse correspond à `/mot de passe|password|iban|bic|carte bancaire|num[ée]ro de s[ée]curit[ée] sociale|passeport|domicile/i`.
  - `markUsed(key: string, opts: { file?; today?: Date }): void`
  - `fileHash(path: string): string | null` — `sha256:` + hex du contenu, `null` si absent.
  - CLI : `reponses.ts find "<question>"`, `reponses.ts add --file <json> | clé=valeur…`, `reponses.ts used <key>`.

- [ ] **Step 1: Tests qui échouent**
  - `find sur fichier absent → []`
  - `add puis find de la même question reformulée ("Combien d'années d'expérience avez-vous dans le secteur Services financiers ?" vs "Années d'expérience secteur services financiers") → 1 résultat, score ≥ 0.5, state 'valide'`
  - `hashOf renvoie une autre empreinte → state 'a_reverifier'`
  - `source.from 'utilisateur' + empreinte différente → 'valide'`
  - `add d'une question contenant "mot de passe" → lève une erreur`
  - `add deux fois la même key → une seule entrée, answer mise à jour`
  - `markUsed incrémente uses et met lastUsed`
- [ ] **Step 2:** `npx vitest run tests/memory-reponses.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter module et CLI.
- [ ] **Step 4:** Tests PASS ; `tsc` OK.
- [ ] **Step 5:** Demander l'accord, puis commit `feat: mémoire des réponses de formulaires`.

### Task 4: Fiches par site (`src/memory/sites.ts` + CLI)

**Files:**
- Create: `src/memory/sites.ts`, `src/cli/sites.ts`
- Test: `tests/memory-sites.test.ts`

**Interfaces:**
- Produces:
  - `parseFrontMatter(md: string): { id: string; hosts: string[]; verifie: string | null }` — en-tête `---` YAML (`yaml` déjà en dépendance).
  - `whichSite(url: string, dir?: string): string | null` — chemin de la fiche dont un `hosts` est égal à l'hôte de l'URL ou en est un suffixe de domaine (`nicoka.com` couvre `warren-walter.nicoka.com`) ; `dir` défaut `cache/sites`.
  - `checkSiteFile(path: string): string[]` — liste d'erreurs : en-tête manquant/invalide, plus de 40 lignes.
  - CLI : `sites.ts which <url>` (chemin ou `aucune`), `sites.ts check` (vérifie toutes les fiches, code 1 si erreur).

- [ ] **Step 1: Tests qui échouent**
  - `which https://warren-walter.nicoka.com/public/jobs/1/apply → fiche hosts [nicoka.com]`
  - `which https://evilnicoka.com/x → null` (suffixe de domaine, pas de chaîne)
  - `dossier absent → null`
  - `fiche de 41 lignes → checkSiteFile signale la longueur`
- [ ] **Step 2:** FAIL. **Step 3:** implémenter. **Step 4:** PASS + `tsc` OK.
- [ ] **Step 5:** Demander l'accord, puis commit `feat: fiches de marche à suivre par site`.

### Task 5: Exemples `cache.example/` + README

**Files:**
- Create: `cache.example/offres.json`, `cache.example/reponses.json`, `cache.example/sites/exemple-ats.md`
- Create: `tests/cache-example.test.ts`
- Modify: `README.md` (section « Mémoire locale » : les trois fichiers, les trois commandes, `cache.example/`)

**Interfaces:**
- Consumes: `OffreVueSchema`, `ReponseSchema`, `checkSiteFile`.

- [ ] **Step 1:** Test : `cache.example/offres.json` valide `z.record(OffreVueSchema)` ; `reponses.json` valide `z.array(ReponseSchema)` ; chaque `.md` de `cache.example/sites` → `checkSiteFile` renvoie `[]`.
- [ ] **Step 2:** FAIL (fichiers absents).
- [ ] **Step 3:** Écrire les exemples avec des données fictives (sociétés « Exemple SA », URL `https://jobs.example.com/...`, une réponse `fait` tirée du CV, une `preference` avec `condition`, une fiche d'ATS fictif « exemple-ats.example »). Section README.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Demander l'accord, puis commit `docs: exemples de mémoire locale et README`.

### Task 6: Consignes du skill `/postule`

**Files:**
- Modify: `.claude/commands/postule.md`

- [ ] **Step 1:** Ajouter :
  - Étape 3 : avant d'ouvrir des fiches, écrire les URL de la page de résultats dans un fichier et lancer `offres.ts check` ; n'ouvrir que `inconnue` / `a_revoir` ; toute offre écartée à l'œil → `offres.ts add` (verdict `nulle` ou motif précis).
  - Étape 5 : `sites.ts which <url du formulaire>` puis lire la fiche ; pour chaque question : `profil.yaml` → `reponses.ts find` (réponse `valide` utilisée telle quelle, `reponses.ts used` ; `a_reverifier` → relire la source) → déduction logique depuis CV/profil/config, faits et préférences (enregistrer avec `reponses.ts add`, source et extrait) → sinon « À faire manuellement ». Après la candidature, créer ou compléter la fiche du site (≤ 40 lignes, `verifie` = date du jour), puis `sites.ts check`.
  - Étape 6 : ligne « Mémoire » du récapitulatif (offres ajoutées, réponses apprises / à revérifier, fiches créées ou mises à jour) ; les réponses de l'utilisateur aux questions restées ouvertes sont enregistrées avec `from: utilisateur`.
- [ ] **Step 2:** Relire le fichier : chaque commande citée existe (Tasks 1, 3, 4) avec la même syntaxe.
- [ ] **Step 3:** Demander l'accord, puis commit `docs(postule): utiliser la mémoire locale`.

### Task 7: Amorçage de la mémoire

**Files:**
- Create: `src/cli/memoire-init.ts`
- Test: `tests/memory-init.test.ts`
- Write (non versionné) : `cache/offres.json`, `cache/reponses.json`, `cache/sites/{teamtailor,taleez,nicoka,linkedin,hellowork,wttj}.md`

**Interfaces:**
- Consumes: `recordOffer`, `addAnswer`, `checkSiteFile`.
- Produces: `seedFromLogs(logsDir: string, opts): { offres: number }` — lit `*-offers.ranked.json` (exclusions → `exclue` + motif ; contrat vide → `contrat_vide`) et les événements `envoyee` / `manuel` / `exclusion` des `*.jsonl`.

- [ ] **Step 1:** Test sur un dossier temporaire contenant un `ranked.json` (1 exclue `experience`) et un `.jsonl` (1 `envoyee`) → `cache` contient 2 offres avec les bons verdicts ; relancer ne crée pas de doublon.
- [ ] **Step 2:** FAIL. **Step 3:** Implémenter `seedFromLogs` et la CLI `memoire-init.ts [--logs logs]`.
- [ ] **Step 4:** PASS ; lancer `npx tsx src/cli/memoire-init.ts` sur les vrais journaux.
- [ ] **Step 5:** Ajouter à la main (CLI) : Informatis `exclue/trop_ancienne` (postedAt 2026-03-23), Edflex `exclue/deja_postulee`, Xpollens et MyUnisoft `nulle`, iliad `exclue/trop_ancienne`, Fortuneo `exclue/experience`, KatchMe `exclue/experience`.
- [ ] **Step 6:** Réponses : saisir via `reponses.ts add` les réponses des `candidatures/2026-12-04/*/reponses.md` (Symfony depuis 2021-11, certification Symfony non, services financiers 0, Master oui, disponibilité immédiate, contrat CDI, freelance non, prétentions 50 k€, autorisation de travail oui, 4 jours sur site avec condition salaire ≥ 55 k€ selon `profil.yaml`).
- [ ] **Step 7:** Fiches de site (≤ 40 lignes chacune) à partir des observations du 2026-12-04 :
  - teamtailor : formulaire `/applications/new`, champs date et radios, case confidentialité requise, CV via champ fichier direct, page « Merci pour votre candidature » ;
  - taleez : listes personnalisées multi-choix (Fonctions, Technologies), salaire en tranches, **confirmation obligatoire par lien e-mail** (`mails.ts fetch`, lien `taleez.com/apply/confirm/…`) ;
  - nicoka : selects « chosen » (cliquer le widget visible, pas le select caché), contrat en multi-sélection, prétentions en K€, succès = bandeau vert ;
  - linkedin : modale Candidature simplifiée en 4 pages, e-mail limité à celui du compte, **champ CV créé au clic** (intercepter `HTMLInputElement.prototype.click`, puis `file_upload`, puis restaurer), date d'origine : « Republication » = ancienne ;
  - hellowork : « Postuler sur le site du recruteur » ouvre un nouvel onglet, la date HelloWork peut être une republication (vérifier « Publié le » chez le recruteur) ;
  - wttj : bouton « Postuler » à icône externe = ATS du recruteur, en-tête de fiche donne contrat/salaire/télétravail, « Envoyée » grisé = déjà postulée.
- [ ] **Step 8:** `npx tsx src/cli/sites.ts check` → aucune erreur ; `npx vitest run` → tout PASS.
- [ ] **Step 9:** Demander l'accord, puis commit `feat: amorçage de la mémoire locale` (code et test seulement ; `cache/` n'est pas versionné).
