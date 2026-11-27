# postuleAuto

Candidatures automatiques pilotées par Claude Code dans votre propre navigateur.

Un lancement : vérifie que vous êtes connecté sur les sites d'emploi configurés (par défaut LinkedIn, HelloWork,
Welcome to the Jungle, WeLoveDevs et Visiométiers), cherche des offres, les filtre et les classe selon vos règles,
postule aux meilleures avec un CV adapté à chaque offre, et inscrit chaque candidature dans votre Google Sheet de suivi.

Tout ce qui dépend de la personne est paramétrable : sites, mots-clés, zone, contrat, seuils, barème, colonnes du Sheet.

## Prérequis

- Node.js 22+
- Claude Code
- Brave (ou Chrome) avec l'extension Claude, connecté à Claude Code
- Vos sessions ouvertes sur les sites d'emploi (aucun identifiant n'est stocké)

## Installation

```bash
npm install
npx playwright install chromium   # rendu PDF des CV
cp -r perso.example perso          # puis remplir perso/
```

`perso/` (ignoré par git) contient vos données personnelles :

- `perso/cv/*.pdf` : vos CV sources, noms libres ; un CV = une variante
- `perso/cv-data.fr.json`, `perso/cv-data.en.json` : contenu des CV, généré par Claude à partir des PDF
- `perso/photo.jpg` : photo du CV, extraite du PDF
- `perso/profil.yaml` : réponses types aux formulaires (prétentions, disponibilité…)
- `perso/config.yaml` : adresse du domicile, identifiant du Google Sheet, et toute valeur de `config/` à changer pour vous

Après un ajout ou un changement de PDF, `/postule` le détecte et propose de régénérer `cv-data`.

## Lancer

Dans Claude Code, depuis ce dossier :

- `/postule` : lancement réel
- `/postule test` : tout sauf l'envoi final et l'écriture dans le Sheet, sur `run.testTarget` offres

`npx tsx src/cli/plan.ts` affiche le déroulé qu'un lancement suivra (sites, recherches, objectif, Sheet), utile pour vérifier une config.

Une nouvelle fenêtre du navigateur s'ouvre ; elle n'est jamais fermée par le programme.

## Configuration

Valeurs par défaut dans `config/` (versionné), surchargées clé par clé par `perso/config.yaml` (ignoré par git) :

| Fichier | Contenu |
|---|---|
| `config/criteres.yaml` | contrat accepté, salaire minimum et visé, trajet maximum, exceptions 100 % sur site / télétravail, expérience exigée maximale, préférence de jours au bureau |
| `config/recherche.yaml` | domicile, zone, mots-clés fr / en, objectif par lancement, rythme des pauses |
| `config/sites.yaml` | sites d'emploi : activation, page d'accueil, URL de recherche, plafond, libellés du Sheet, particularités |
| `config/score.yaml` | barème du classement : motifs d'intitulé et de stack, points du salaire, du mode de travail, de la fraîcheur |
| `config/sheet.yaml` | Google Sheet : colonnes et leur ordre, format de date, libellés de statut |

La config est validée au chargement (types, expressions régulières, colonne `url` obligatoire…) : une erreur nomme la clé fautive.

Règles par défaut :

- CDI uniquement ; salaire ≥ 45 k€ (borne haute de la fourchette, ou estimation si non affiché)
- trajet ≤ 50 min en transports depuis le domicile
- 100 % sur site : milieu de fourchette ≥ 60 k€ et trajet ≤ 30 min
- 100 % télétravail : milieu de fourchette ≥ 65 k€
- expérience exigée ≤ 6 ans
- préférence (score) : au-delà de 3 jours au bureau, chaque jour doit valoir +5 k€ au-dessus de la cible, sinon l'offre est déclassée, d'autant plus que le trajet est long
- jamais deux candidatures à la même offre (vérifié contre le Sheet)

Les réponses aux questions de présélection des formulaires se trouvent dans `perso/profil.yaml`, section `questions`. Une valeur `A_COMPLETER` envoie l'offre en « À faire manuellement ».

## Développement

```bash
npm test
```

Conception : `docs/superpowers/specs/`, plan : `docs/superpowers/plans/`.
