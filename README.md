# postuleAuto

Candidatures automatiques pilotées par Claude Code dans votre propre navigateur.

Un lancement : vérifie que vous êtes connecté sur LinkedIn, HelloWork, Welcome to the Jungle, WeLoveDevs et Visiométiers,
cherche des offres, les filtre et les classe selon vos règles, postule aux 20 meilleures avec un CV adapté à chaque offre,
et inscrit chaque candidature dans votre Google Sheet de suivi.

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
- `perso/config.yaml` : adresse du domicile et identifiant du Google Sheet de suivi ; surcharge `config.yaml`

Après un ajout ou un changement de PDF, `/postule` le détecte et propose de régénérer `cv-data`.

## Lancer

Dans Claude Code, depuis ce dossier :

- `/postule` : lancement réel
- `/postule test` : tout sauf l'envoi final et l'écriture dans le Sheet, sur 3 offres

Une nouvelle fenêtre du navigateur s'ouvre ; elle n'est jamais fermée par le programme.

## Règles

Toutes dans `config.yaml` :

- CDI uniquement ; salaire ≥ 45 k€ (borne haute de la fourchette, ou estimation si non affiché)
- trajet ≤ 50 min en transports depuis le domicile
- 100 % sur site : milieu de fourchette ≥ 60 k€ et trajet ≤ 30 min
- 100 % télétravail : milieu de fourchette ≥ 65 k€
- expérience exigée ≤ 6 ans (`experience.maxRequired`)
- préférence (score) : au-delà de 3 jours au bureau, chaque jour doit valoir +5 k€ au-dessus de la cible, sinon l'offre est déclassée, d'autant plus que le trajet est long (`presence`)
- jamais deux candidatures à la même offre (vérifié contre le Sheet)

Les réponses aux questions de présélection des formulaires se trouvent dans `perso/profil.yaml`, section `questions`. Une valeur `A_COMPLETER` envoie l'offre en « À faire manuellement ».

## Développement

```bash
npm test
```

Conception : `docs/superpowers/specs/`, plan : `docs/superpowers/plans/`.
