# postuleAuto

Candidatures automatiques pilotées par Claude Code dans votre propre navigateur.

Un lancement vérifie que vous êtes connecté aux sites d'emploi choisis, cherche des offres, les filtre et les classe
selon vos critères, postule aux meilleures avec un CV adapté à chaque offre, et inscrit chaque candidature dans votre
Google Sheet de suivi.

Rien n'est propre à une personne dans le code : sites, mots-clés, zone, type de contrat, salaire, trajet, barème et
colonnes du Sheet sont des **paramètres** (voir [Paramètres](#paramètres)).

## Prérequis

- Node.js 22+
- Claude Code
- Brave (ou Chrome) avec l'extension Claude, connecté à Claude Code
- Vos sessions ouvertes sur les sites d'emploi (aucun identifiant n'est stocké)
- Un Google Sheet de suivi, lisible par lien

## Installation

```bash
npm install
npx playwright install chromium   # rendu PDF des CV
cp -r perso.example perso          # puis remplir perso/
```

`perso/` (ignoré par git) contient vos données personnelles :

| Fichier | Contenu |
|---|---|
| `perso/config.yaml` | **obligatoire** : point de départ des trajets, zone, mots-clés, salaire, identifiant du Sheet ; plus vos critères et votre barème |
| `perso/cv/*.pdf` | vos CV sources, noms libres ; un CV = une variante |
| `perso/cv-data.fr.json`, `perso/cv-data.en.json` | contenu des CV, généré par Claude à partir des PDF |
| `perso/photo.jpg` | photo du CV, extraite du PDF |
| `perso/profil.yaml` | réponses types aux formulaires (prétentions, disponibilité, questions de présélection…) |

Après un ajout ou un changement de PDF, `/postule` le détecte et propose de régénérer `cv-data`.

Vérifiez ensuite la config avec `npx tsx src/cli/plan.ts` (voir [Vérifier une config](#vérifier-une-config)).

## Lancer

Dans Claude Code, depuis ce dossier :

- `/postule` : lancement réel
- `/postule test` : tout sauf l'envoi final et l'écriture dans le Sheet, sur `run.testTarget` offres
- `/postule site=francetravail` : un seul site pour ce lancement (même désactivé dans `sites.yaml`)
- `/postule site=<URL>` : un seul site, en parcourant cette page de résultats telle quelle (ex. une recherche
  enregistrée France Travail) au lieu des mots-clés. Un domaine absent de `sites.yaml` est accepté (plafond
  `run.target`). Se combine avec `test` : `/postule test site=<URL>`.

Une nouvelle fenêtre du navigateur s'ouvre ; elle n'est jamais fermée par le programme.

### Réponses par mail (`/mails`)

`/mails` lit les mails **non lus** de l'adresse de candidature, les rapproche des lignes du Sheet et met à jour **uniquement la colonne Statut** (accusé de réception, demande d'infos, entretien, offre, refus ; jamais de retour en arrière), plus la colonne **Motif de refus** (`value: rejectReason`, facultative) pour un refus, avec un motif court reformulé. Un mail traité est marqué comme lu ; un mail impossible à rattacher reste non lu.

Prérequis :
1. Proton Mail Bridge installé et lancé, en **mode adresses séparées**, pour ne donner accès qu'à l'adresse de candidature.
2. `perso/mail.yaml` (hors git) avec les paramètres IMAP que Bridge affiche pour cette adresse :
   ```yaml
   imap:
     host: 127.0.0.1
     port: 1143
     security: starttls
     user: <adresse>
     password: <mot de passe Bridge, pas celui du compte>
   ```
3. Libellés de la colonne Statut dans `sheet.statuses` (voir `config/sheet.yaml`) ; ils doivent figurer dans la liste déroulante du Sheet s'il y en a une. `sheet.statuses.waiting` liste les statuts saisis à la main équivalents à « envoyée » (ex. `[Relancée]`).

Outils : `npx tsx src/cli/mails.ts fetch --out <fichier>` (lecture sans marquer lu), `mails.ts seen <uid…>`, `mails.ts can-advance "<statut>" <clé>`, `npx tsx src/cli/sheet-find.ts [--json]`.

## Paramètres

### Où ils se trouvent

| Emplacement | Rôle | Versionné |
|---|---|---|
| `config/*.yaml` | valeurs par défaut **neutres** : aucune restriction, aucun barème métier | oui |
| `perso/config.yaml` | vos valeurs, superposées clé par clé à `config/` | non |
| `config.example/*.yaml` | modèles vides, toutes les clés commentées | oui |

Ordre de priorité : `perso/config.yaml` > `config/`. Les clés `A_COMPLETER` de `config/` doivent être renseignées
dans `perso/config.yaml` ; sinon le chargement liste celles qui manquent. Les objets sont fusionnés, les listes remplacées en bloc.
Pour changer une valeur, il suffit de la réécrire dans `perso/config.yaml`, sans recopier le reste.
Pour tout redéfinir, copiez `config.example/` dans `config/` et remplissez-le.

### Fichiers

| Fichier | Ce qu'il règle |
|---|---|
| `criteres.yaml` | ce qui **exclut** une offre : contrat, salaire, trajet, exceptions sur site / télétravail, expérience exigée ; et la préférence de jours au bureau |
| `recherche.yaml` | domicile, zone, mots-clés fr / en, nombre de candidatures par lancement, pauses |
| `sites.yaml` | les sites d'emploi parcourus |
| `score.yaml` | le **classement** des offres retenues |
| `sheet.yaml` | le Google Sheet : colonnes, format de date, libellés de statut |

### Principaux paramètres

| Clé | Rôle | Défaut neutre |
|---|---|---|
| `search.home` | point de départ des trajets (une adresse proche suffit) | **à renseigner** |
| `search.region` | zone de recherche | **à renseigner** |
| `search.keywords.fr` / `en` | recherches lancées sur chaque site | **à renseigner** |
| `salary.min` | la borne haute de la fourchette (ou l'estimation) doit l'atteindre | **à renseigner** |
| `salary.target` | salaire visé (prétentions, score) | **à renseigner** |
| `sheet.id` / `gid` | Google Sheet de suivi | **à renseigner** / 0 |
| `contract.label` / `accept` / `reject` | contrat recherché, motifs acceptés / refusés dans l'annonce | CDI |
| `commute.max` | trajet maximum en transports, en minutes | 60 |
| `onsite.minSalary` / `maxCommute` | 100 % sur site accepté seulement au-dessus de ce salaire et sous ce trajet | aucune condition |
| `remote.minSalary` | 100 % télétravail accepté seulement au-dessus de ce salaire | aucune condition |
| `experience.maxRequired` | années d'expérience exigées au-delà desquelles l'offre est exclue | aucune limite (99) |
| `freshness.maxAgeDays` | offres publiées il y a plus de N jours : exclues, et pas même ouvertes | aucune limite (0) |
| `presence.comfortableDays` / `premiumPerExtraDay` | jours au bureau sans pénalité ; chaque jour en plus doit valoir ce supplément de salaire | 5 (désactivé) / 5 000 |
| `scoring.poste.rules` / `stack.rules` | intitulés et technologies qui font monter une offre | aucune |
| `run.target` / `testTarget` | candidatures par lancement réel / test | 20 / 3 |
| `run.maxMinutes` | durée maximale d'un lancement de `/postule` (plus de nouvelle candidature après) | 30 |
| `sites.<id>.enabled` / `cap` | site actif, candidatures maximum sur ce site | 5 sites français |
| `sheet.columns` | colonnes du Sheet, dans l'ordre | 15 colonnes |

`search.home` n'est jamais envoyé aux sites d'emploi : il sert à estimer les trajets et de point de départ aux
itinéraires Google Maps.

Les motifs (`contract.*`, `scoring.*.rules`) sont des expressions régulières appliquées au texte en minuscules
et sans accents.

Quelle que soit la config, l'application ne postule jamais deux fois à la même offre (vérification par le Sheet et
par le journal des envois).

### Exemples

Une config personnelle complète, à Lyon, pour un profil data, sans Visiométiers :

```yaml
# perso/config.yaml
search:
  home: "Place Bellecour, 69002 Lyon"
  region: Lyon
  keywords:
    fr: [développeur Python, data engineer]
    en: [python developer]
  titleNoise: [lyon]
salary:
  min: 40000
  target: 45000
sheet:
  id: "1AbC…"
commute:
  max: 45
  verifyFrom: 35
  verifyTo: 55
experience:
  maxRequired: 5
scoring:
  poste:
    rules:
      - { pattern: 'data engineer', points: 30 }
      - { pattern: 'python', points: 25 }
  stack:
    rules:
      - { group: langage, pattern: 'python', points: 15 }
      - { group: outils, pattern: 'airflow|spark|dbt', points: 10 }
sites:
  visiometiers:
    enabled: false
```

Ajouter un site d'emploi :

```yaml
sites:
  indeed:
    name: Indeed
    cap: 10
    home: https://fr.indeed.com/
    search: "https://fr.indeed.com/jobs?q={keywords}&l={region}"   # ou rien : l'agent tape dans le champ du site
    label: Indeed
    notes: ["Ignorer les offres sponsorisées en double."]
```

Chercher des missions freelance :

```yaml
contract:
  label: Freelance
  accept: ['freelance', 'independant', 'portage']
  reject: ['\bcdi\b', '\bcdd\b', 'alternance']
```


### Vérifier une config

```bash
npx tsx src/cli/plan.ts        # ou : plan.ts test
```

Affiche le déroulé qu'un lancement suivra : objectif, sites actifs, URL de recherche, URL du Sheet. La config est
validée au chargement (types, expressions régulières, colonne `url` obligatoire…) et une erreur nomme la clé fautive :

```
Config invalide (config + perso/config.yaml) :
sites.indeed.cap: Invalid input: expected number, received undefined
```

### Réponses aux formulaires

Elles se trouvent dans `perso/profil.yaml`, section `questions`. Une valeur `A_COMPLETER` envoie l'offre en
« À faire manuellement ».

## Mémoire locale

À chaque lancement, `/postule` enrichit `cache/` (non versionné) pour ne pas refaire le même travail :

| Fichier | Contenu | Commande |
|---|---|---|
| `cache/offres.json` | offres déjà vues : verdict (`envoyee`, `manuel`, `exclue`, `nulle`) et motif | `npx tsx src/cli/offres.ts check <liste.txt>` · `add clé=valeur …` · `alias <url> <autre url>` |
| `cache/reponses.json` | réponses de formulaire apprises, avec leur source (CV, profil, config ou vous) | `npx tsx src/cli/reponses.ts find "<question>"` · `add …` · `used <clé>` |
| `cache/sites/<id>.md` | marche à suivre par site ou ATS (40 lignes au plus) | `npx tsx src/cli/sites.ts which <url>` · `check` |

- Une offre écartée pour un motif provisoire (contrat non indiqué, salaire ou trajet inconnu) est revue après
  `memoire.recheckDays` jours (`config/criteres.yaml`). Les autres ne sont plus jamais rouvertes.
- Une réponse tirée d'un fichier (CV, profil) est marquée `a_reverifier` dès que ce fichier change. Vos propres réponses
  n'expirent pas.
- Jamais stockés : mots de passe, identifiants, numéros d'identité, données bancaires, adresse du domicile.
- `cache.example/` montre le format avec des données fictives. Pour repartir de zéro, supprimez `cache/offres.json`,
  `cache/reponses.json` ou `cache/sites/`.
- Amorçage depuis les journaux existants : `npx tsx src/cli/memoire-init.ts`.

## Développement

```bash
npm test
```

Les tests utilisent `config/` et une personne fictive (`tests/fixtures/perso-test.yaml`), jamais `perso/`. `tests/config-example.test.ts` vérifie que
`config.example/` garde les mêmes clés que `config/`.

Conception : `docs/superpowers/specs/`, plan : `docs/superpowers/plans/`.
