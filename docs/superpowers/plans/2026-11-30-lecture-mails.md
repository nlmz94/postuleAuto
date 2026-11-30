# Lecture des réponses par mail — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Commande `/mails` qui lit les mails non lus de `nael@naelmezdari.fr` (Proton Bridge, IMAP), les fait classer par Claude et met à jour uniquement la cellule « Statut » de la candidature dans le Sheet.

**Architecture:** Deux CLI Node (`mails.ts` pour l'IMAP, `sheet-find.ts` pour lister les candidatures du Sheet) plus une logique pure testée (progression des statuts, lettre de colonne, texte d'un mail). La commande Claude Code `.claude/commands/mails.md` orchestre : récupérer, rapprocher, classer, écrire via le navigateur, vérifier, marquer lu.

**Tech Stack:** TypeScript (tsx), zod, yaml, vitest ; nouvelles dépendances `imapflow` et `mailparser` (+ `@types/mailparser` en dev).

**Spec:** `docs/superpowers/specs/2026-11-30-lecture-mails-design.md`

## Global Constraints

- Seule modification de la boîte : le drapeau `\Seen`, posé par `mails.ts seen` ; la lecture utilise toujours un fetch qui ne marque rien (`markSeen: false` / `BODY.PEEK`).
- Seule cellule écrite dans le Sheet : la colonne dont `value` vaut `status`.
- Aucun corps de mail dans le dépôt ni dans `logs/` ; le fichier de mails récupérés va dans un chemin passé par `--out` (dossier temporaire de la session) et la commande le supprime à la fin.
- Identifiants lus dans `perso/mail.yaml` (`imap.host/port/security/user/password`) ; ne jamais afficher le mot de passe.
- Statuts (libellés par défaut, surchargeables dans `perso/config.yaml`) : `received: Accusé de réception`, `info: Demande d'infos`, `interview: Entretien`, `offer: Offre reçue`, `rejected: Refusée`, en plus de `sent: Envoyée`, `manual: À faire manuellement`.
- Progression : rang 0 `sent`/`manual` → 1 `received` → 2 `info` → 3 `interview` → 4 `offer` ; `rejected` remplace tout sauf `offer` ; aucun retour en arrière.
- Le Sheet n'est pas écrit par API : écriture par le navigateur comme `/postule`.

## Review Focus

- Mail HTML seul, sans partie texte → le texte doit être extrait du HTML (Task 2, test `htmlOnly`).
- Accents encodés (quoted-printable / base64, UTF-8 et ISO-8859-1) → texte lisible (Task 2, test `accents`).
- Bridge arrêté ou mot de passe faux → message clair en français, code 1, sans pile d'erreur ni mot de passe (Task 2, test `connectError`).
- Statut actuel inconnu (valeur saisie à la main) → ne pas écraser (Task 1, test `unknownCurrent`).
- Lignes vides intercalées dans le Sheet → numéros de ligne exacts (Task 3, test `blankRows`).

---

### Task 1: Statuts de réponse, progression et lettre de colonne

**Files:**
- Modify: `src/config.ts:52` (schéma `statuses`), `config/sheet.yaml` (`statuses`)
- Create: `src/mail-status.ts`
- Modify: `src/sheet-row.ts` (ajout de `columnLetter`)
- Test: `tests/mail-status.test.ts`

**Interfaces:**
- Produces:
  - `type StatusKey = 'sent'|'manual'|'received'|'info'|'interview'|'offer'|'rejected'`
  - `statusKeyOf(label: string, cfg: Config): StatusKey | null`
  - `canAdvance(currentLabel: string, next: StatusKey, cfg: Config): boolean`
  - `columnLetter(cfg: Config, value: SheetValue): string` (dans `src/sheet-row.ts`)

- [ ] **Step 1: Write the failing tests** (`tests/mail-status.test.ts`, config chargée avec `loadConfig` sur `config/` comme dans `tests/config.test.ts`)

```ts
expect(canAdvance('Envoyée', 'received', cfg)).toBe(true);
expect(canAdvance('Entretien', 'received', cfg)).toBe(false);       // pas de retour arrière
expect(canAdvance('Entretien', 'rejected', cfg)).toBe(true);
expect(canAdvance('Offre reçue', 'rejected', cfg)).toBe(false);
expect(canAdvance('Refusée', 'interview', cfg)).toBe(false);        // refus final
expect(canAdvance('Accusé de réception', 'received', cfg)).toBe(false); // même statut : rien à écrire
expect(canAdvance('À faire manuellement', 'interview', cfg)).toBe(true);
// unknownCurrent
expect(canAdvance('Relancé le 02/12', 'interview', cfg)).toBe(false);
expect(statusKeyOf('Entretien', cfg)).toBe('interview');
expect(columnLetter(cfg, 'status')).toBe('N');   // 14e colonne de config/sheet.yaml
expect(columnLetter(cfg, 'postedAt')).toBe('A');
// config existante à deux statuts (tests/parametrage.test.ts) toujours valide : les nouveaux ont des valeurs par défaut
```

- [ ] **Step 2: Run** `npx vitest run tests/mail-status.test.ts` → FAIL (module absent)
- [ ] **Step 3: Implement.** Schéma : ajouter `received/info/interview/offer/rejected` en `z.string().default(<libellé>)` ; mêmes valeurs écrites dans `config/sheet.yaml`. `columnLetter` gère au-delà de Z (AA…) et lève une erreur si la `value` n'a pas de colonne.
- [ ] **Step 4: Run** `npx vitest run` → tout PASS (y compris `parametrage.test.ts`)
- [ ] **Step 5: Commit** (après accord de l'utilisateur) `feat: statuts de réponse et progression`

### Task 2: Accès IMAP (`src/mail.ts`) et CLI `mails.ts`

**Files:**
- Modify: `package.json` (`imapflow`, `mailparser`, `@types/mailparser`)
- Create: `src/mail.ts`, `src/cli/mails.ts`
- Create: `tests/fixtures/mails/{plain,htmlOnly,accents-qp,latin1-b64}.eml`
- Test: `tests/mail.test.ts`

**Interfaces:**
- Produces:
  - `interface MailItem { uid: number; date: string /*ISO*/; fromName: string; fromAddress: string; fromDomain: string; subject: string; text: string /*≤ 4000 car.*/ }`
  - `loadMailConfig(path = 'perso/mail.yaml'): MailConfig` (zod ; erreur claire si fichier absent ou `password` vaut `A_COMPLETER`)
  - `toMailItem(raw: Buffer, uid: number): Promise<MailItem>` (pure : `simpleParser`, texte = `text` sinon HTML converti, espaces normalisés, tronqué à 4000)
  - `fetchUnseen(cfg: MailConfig): Promise<MailItem[]>` (INBOX, `search({ seen: false })`, `fetch(..., { source: true })` sans marquer, tri par date)
  - `markSeen(cfg: MailConfig, uids: number[]): Promise<void>` (`messageFlagsAdd(uids, ['\\Seen'], { uid: true })`)
  - CLI : `npx tsx src/cli/mails.ts fetch --out <fichier.json>` → écrit `MailItem[]`, affiche `N mail(s) non lu(s)` ; `npx tsx src/cli/mails.ts seen <uid…>` → affiche `marqués lus : …`
- ImapFlow : `secure: false`, `doSTARTTLS: true`, `tls: { rejectUnauthorized: false }` (certificat local de Bridge), `logger: false`.

- [ ] **Step 1: Write the failing tests**

```ts
// plain
expect((await toMailItem(read('plain.eml'), 7)).subject).toBe('Votre candidature chez Acme');
expect(item.fromDomain).toBe('acme.com'); expect(item.uid).toBe(7);
// htmlOnly
expect(item.text).toContain('Nous ne donnerons pas suite'); expect(item.text).not.toMatch(/<\w+/);
// accents (qp UTF-8 et base64 ISO-8859-1)
expect(item.text).toContain('Nous avons bien reçu votre candidature');
// longueur
expect((await toMailItem(long, 1)).text.length).toBeLessThanOrEqual(4000);
// loadMailConfig
expect(() => loadMailConfig(fixturePath('mail-a-completer.yaml'))).toThrow(/mot de passe/);
// connectError : fetchUnseen sur un port fermé → rejette avec /Bridge/ et le message ne contient pas le mot de passe
```

- [ ] **Step 2: Run** `npx vitest run tests/mail.test.ts` → FAIL
- [ ] **Step 3: Install** `npm i imapflow mailparser && npm i -D @types/mailparser`, puis implémenter. Erreur de connexion → `Error("Connexion IMAP impossible : Proton Mail Bridge est-il lancé ? (<code>)")`.
- [ ] **Step 4: Run** `npx vitest run` → PASS ; puis essai réel en lecture : `npx tsx src/cli/mails.ts fetch --out "$TEMP/claude/mails.json"` → `N mail(s) non lu(s)`, le mail de test reste lu/non lu comme avant (vérifier avec un second `fetch`).
- [ ] **Step 5: Commit** (après accord) `feat: lecture IMAP des mails non lus via Proton Bridge`

### Task 3: CLI `sheet-find.ts` (candidatures du Sheet avec numéro de ligne)

**Files:**
- Modify: `src/sheet-row.ts` (ajout de `listApplications`)
- Create: `src/cli/sheet-find.ts`
- Test: `tests/sheet-find.test.ts`

**Interfaces:**
- Consumes: `parseCsv` (`src/dedup.ts`), `columnLetter` (Task 1)
- Produces:
  - `interface ApplicationRow { row: number /*1-based, en-tête = 1*/; company: string; title: string; shortTitle: string; siteLabel: string; url: string; status: string }`
  - `listApplications(csv: string, cfg: Config): ApplicationRow[]` (ignore les lignes vides **sans** décaler les numéros)
  - CLI : `npx tsx src/cli/sheet-find.ts [--json]` → tableau lisible (ou JSON) + ligne `Colonne Statut : N`

- [ ] **Step 1: Write the failing tests**

```ts
// blankRows : en-tête, ligne 2 remplie, ligne 3 vide, ligne 4 remplie
expect(listApplications(csv, cfg).map(a => a.row)).toEqual([2, 4]);
expect(listApplications(csv, cfg)[1]).toMatchObject({ company: 'Patrowl', status: 'Envoyée' });
```

- [ ] **Step 2: Run** `npx vitest run tests/sheet-find.test.ts` → FAIL
- [ ] **Step 3: Implement** (CSV via `fetchSheetCsv(sheetCsvUrl(cfg))` dans la CLI)
- [ ] **Step 4: Run** `npx vitest run` → PASS ; `npx tsx src/cli/sheet-find.ts` liste les lignes A7–A13 réelles avec `Colonne Statut : N`
- [ ] **Step 5: Commit** (après accord) `feat: liste des candidatures du Sheet avec numéro de ligne`

### Task 4: Commande `/mails`

**Files:**
- Create: `.claude/commands/mails.md`
- Modify: `README.md` (section courte : Bridge en mode adresses séparées, `perso/mail.yaml`, `/mails`)

**Interfaces:**
- Consumes: CLI des Tasks 2 et 3, `canAdvance`/`statusKeyOf` via une CLI d'aide ou en appliquant la règle écrite dans la commande, `log.ts`.

Contenu de la commande (en français, même style que `postule.md`) :
1. `runId` ; `mails.ts fetch --out <scratch>/mails-<runId>.json` ; 0 mail → le dire et s'arrêter.
2. `sheet-find.ts --json` ; ouvrir l'URL `sheet` du plan dans la fenêtre de l'extension (onglet réutilisé, jamais fermé).
3. Pour chaque mail : rapprochement (société, domaine expéditeur, poste, plateforme ATS). Ambigu ou aucun → rien d'écrit, mail laissé non lu, signalé. Sans rapport avec une candidature → `seen`, signalé « ignoré ».
4. Classement en une clé `received|info|interview|offer|rejected`. Écrire seulement si la progression l'autorise (règle des Global Constraints) ; sinon `seen` sans écriture.
5. Écriture : zone de nom → `<colonne Statut><ligne>` → taper le libellé → Entrée. Vérifier par `sheet-find.ts --json` (3 essais à 10 s). Puis `mails.ts seen <uid>` et `log.ts <runId> mail uid=… societe=… ligne=… avant=… apres=…` (jamais le contenu).
6. Supprimer le fichier de mails. Récapitulatif : statuts changés, non rapprochés (restés non lus), ignorés, erreurs.

- [ ] **Step 1: Write** `.claude/commands/mails.md` et la section README
- [ ] **Step 2: Verify** essai réel avec le mail de test (s'il est non lu, sinon en envoyer un depuis Gmail) : il est signalé « ignoré » ou non rapproché, aucune cellule écrite, journal sans contenu.
- [ ] **Step 3: Commit** (après accord) `feat: commande /mails`
