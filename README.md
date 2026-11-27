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
| `perso/config.yaml` | **obligatoire** : adresse du domicile (`search.home`) et identifiant du Sheet (`sheet.id`), plus tout paramètre à changer pour vous |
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

Une nouvelle fenêtre du navigateur s'ouvre ; elle n'est jamais fermée par le programme.

## Paramètres

### Où ils se trouvent

| Emplacement | Rôle | Versionné |
|---|---|---|
| `config/*.yaml` | valeurs par défaut (celles de l'auteur) | oui |
| `perso/config.yaml` | vos valeurs, superposées clé par clé à `config/` | non |
| `config.example/*.yaml` | modèles vides, toutes les clés commentées | oui |

Ordre de priorité : `perso/config.yaml` > `config/`. Les objets sont fusionnés, les listes remplacées en bloc.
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

| Clé | Rôle | Défaut |
|---|---|---|
| `contract.label` / `accept` / `reject` | contrat recherché, motifs acceptés / refusés dans l'annonce | CDI |
| `salary.min` | la borne haute de la fourchette (ou l'estimation) doit l'atteindre | 45 000 |
| `salary.target` | salaire visé (prétentions, score) | 50 000 |
| `commute.max` | trajet maximum en transports, en minutes | 50 |
| `onsite.minSalary` / `maxCommute` | 100 % sur site accepté seulement au-dessus de ce salaire et sous ce trajet | 60 000 / 30 |
| `remote.minSalary` | 100 % télétravail accepté seulement au-dessus de ce salaire | 65 000 |
| `experience.maxRequired` | années d'expérience exigées au-delà desquelles l'offre est exclue | 6 |
| `presence.comfortableDays` / `premiumPerExtraDay` | jours au bureau sans pénalité ; chaque jour en plus doit valoir ce supplément de salaire | 3 / 5 000 |
| `search.home` | domicile, départ des trajets | à renseigner |
| `search.region` | zone de recherche | Île-de-France |
| `search.keywords.fr` / `en` | recherches lancées sur chaque site | profil back-end PHP |
| `run.target` / `testTarget` | candidatures par lancement réel / test | 20 / 3 |
| `sites.<id>.enabled` / `cap` | site actif, candidatures maximum sur ce site | — |
| `sheet.id` / `gid` | Google Sheet de suivi | à renseigner |
| `sheet.columns` | colonnes du Sheet, dans l'ordre | 15 colonnes |

Les motifs (`contract.*`, `scoring.*.rules`) sont des expressions régulières appliquées au texte en minuscules
et sans accents.

Quelle que soit la config, l'application ne postule jamais deux fois à la même offre (vérification par le Sheet et
par le journal des envois).

### Exemples

Chercher à Lyon, sans Visiométiers, avec un autre salaire :

```yaml
# perso/config.yaml
search:
  home: "12 rue de la République, 69002 Lyon"
  region: Lyon
  titleNoise: [lyon]
sheet:
  id: "1AbC…"
salary:
  min: 40000
  target: 45000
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

Un autre métier : remplacer `scoring.poste.rules` et `scoring.stack.rules` (`score.yaml`) par les intitulés et
technologies recherchés.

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

## Développement

```bash
npm test
```

Les tests utilisent uniquement `config/` (jamais `perso/`). `tests/config-example.test.ts` vérifie que
`config.example/` garde les mêmes clés que `config/`.

Conception : `docs/superpowers/specs/`, plan : `docs/superpowers/plans/`.
