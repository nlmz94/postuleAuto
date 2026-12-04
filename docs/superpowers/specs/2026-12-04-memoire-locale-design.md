# Mémoire locale de postuleAuto — conception

Date : 2026-12-04

## Intention

Plus l'outil sert, plus il doit être rapide et économe : ne plus rouvrir les offres déjà jugées, remplir les
formulaires avec des réponses déjà établies, et suivre directement la bonne marche à suivre sur chaque site de
recrutement au lieu de la redécouvrir. Le gain attendu est en temps de lancement et en tokens.

Constat du lancement du 2026-12-04 : une bonne part du coût venait de travail répété — relire des fiches déjà
jugées (Edflex, déjà postulée ; Uniprévoyance, contrat absent), redécouvrir le dépôt de CV sur LinkedIn
(champ fichier créé seulement au clic), découvrir la confirmation par e-mail de Taleez, les listes « chosen » de Nicoka.

## Objectifs

1. **Offres vues** : chaque offre jugée (envoyée, à faire manuellement, exclue, nulle) est retenue avec son motif ;
   elle n'est plus rouverte, sauf si son motif peut évoluer (revérification après un délai).
2. **Réponses connues** : chaque réponse donnée à une question de formulaire est retenue avec sa source, et
   réutilisée telle quelle la fois suivante.
3. **Marche à suivre par site** : une fiche courte par site ou ATS (champs, pièges, confirmation, où lire la date
   d'origine), lue seulement quand on postule sur ce site.

## Non-objectifs

- Pas de base de données ni de nouvelle dépendance.
- Pas de synchronisation entre machines : la mémoire est locale.
- Pas d'apprentissage du barème de score (les seuils restent dans la config).

## Anti-objectifs (échec même si « ça marche »)

- Une réponse inventée ou une réponse périmée réutilisée après un changement du CV ou du profil.
- Un mot de passe, un numéro d'identité, une donnée bancaire ou l'adresse du domicile stockés dans la mémoire.
- Une mémoire qu'il faut relire en entier à chaque lancement (le coût en tokens remonterait avec le temps).
- Une offre écartée à tort qui ne revient jamais alors que son motif a disparu (ex. contrat ajouté à l'annonce).

## Contraintes

- Tout est dans `cache/` (déjà ignoré par git), comme `cache/commute.json`.
- Des exemples avec des données fictives sont versionnés dans `cache.example/` (même convention que
  `perso.example/` et `config.example/`), et un test vérifie qu'ils restent valides.
- Commandes utilisables sous PowerShell 5.1 : paires `clé=valeur` ou `--file <json>`, jamais de JSON en argument.
- Règle « n'invente rien » inchangée.

## Approches envisagées

- **A. Fichiers JSON/Markdown dans `cache/` + petites commandes ciblées** — retenue par l'utilisateur.
  Même modèle que `commute.json`, lisible et corrigeable à la main, lecture ciblée (peu de tokens), aucune dépendance.
- B. SQLite : requêtes plus riches, mais dépendance et cache opaque ; surdimensionné.
- C. Un seul fichier de notes relu à chaque lancement : le plus simple, mais grossit et coûte de plus en plus cher.

## Conception

### 1. Offres vues — `cache/offres.json`

Objet indexé par URL canonique (`canonicalUrl` de `src/dedup.ts` ; LinkedIn → `/jobs/view/<id>/`). Entrée :

```json
{
  "url": "https://www.linkedin.com/jobs/view/4496697448/",
  "aliases": ["https://www.welcometothejungle.com/fr/companies/edflex/jobs/..."],
  "key": "edflex|developpeur backend senior php symfony",
  "company": "Edflex",
  "title": "Développeur·se Backend senior – PHP/Symfony",
  "site": "linkedin",
  "verdict": "exclue",
  "motif": "deja_postulee",
  "postedAt": "2026-11-27",
  "firstSeen": "2026-12-04",
  "lastSeen": "2026-12-04",
  "recheckAfter": null
}
```

- `verdict` : `envoyee` | `manuel` | `exclue` | `nulle` (« nulle » = hors profil jugé à l'œil : stack .NET, etc.).
- `key` : `offerKey` (société + intitulé normalisés, déjà dans `dedup.ts`) pour reconnaître la même offre sur
  un autre site.
- **Revérification** (`recheckAfter`) selon le motif :
  - définitifs (`null`) : `envoyee`, `manuel`, `deja_dans_sheet`, `deja_postulee`, `experience`, `trop_ancienne`,
    `date_inconnue`, `contrat` quand le contrat est explicitement refusé (Freelance, CDD…), `nulle` ;
  - temporaires (+7 jours) : `contrat` vide, `salaire_inconnu`, `trajet_inconnu`, `adresse_introuvable`.
  Le délai est réglable (`memoire.recheckDays`, défaut 7).
- Commandes `src/cli/offres.ts` :
  - `check <fichier>` : lit une liste d'URL ou de « société|intitulé » (une par ligne) et répond pour chacune
    `inconnue` / `a_revoir` / `<verdict> <motif>` — un seul appel pour toute une page de résultats ;
  - `add --file <entrée.json>` : ajoute ou met à jour une offre jugée à l'œil (`nulle`, `deja_postulee`…) ;
  - `alias <url> <autre url>` : rattache une autre URL à la même offre.
- `select.ts` enregistre automatiquement chaque offre exclue (avec son motif) et la consulte : une offre connue au
  verdict définitif est exclue d'office (motif d'origine conservé), sans être rescorée.
- `log.ts envoyee` et le passage en « À faire manuellement » mettent aussi à jour `offres.json`
  (`loadSentUrls` reste en place comme filet).

### 2. Réponses connues — `cache/reponses.json`

Tableau d'entrées :

```json
{
  "question": "Combien d'années d'expérience avez-vous dans le secteur Services financiers ?",
  "key": "annees experience secteur services financiers",
  "answer": "0",
  "kind": "fait",
  "condition": null,
  "source": { "from": "cv", "file": "perso/cv-data.fr.json", "excerpt": "ABC Salles : plateforme de location de salles ; M2DATA : dev web" },
  "sourceHash": "sha256:…",
  "learnedAt": "2026-12-04",
  "lastUsed": "2026-12-04",
  "uses": 1
}
```

- `kind` : `fait` (diplôme, années, technos, secteurs…) ou `preference` (jours sur site, contrat, salaire, freelance…).
- `condition` : pour une préférence conditionnelle, la règle en clair à appliquer à chaque offre
  (ex. « 4 jours sur site : oui si salaire proposé ≥ 55 k€, sinon non »). La réponse se recalcule par offre.
- `source.from` : `profil` | `cv` | `config` | `utilisateur`. `sourceHash` = empreinte du fichier source au moment
  de l'apprentissage. Si le fichier a changé, la réponse est **à revérifier** (relire la source, confirmer ou
  corriger), jamais réutilisée aveuglément. Une réponse `utilisateur` n'expire pas.
- **Ordre de recherche d'une réponse** dans un formulaire :
  1. `perso/profil.yaml` (champs explicites et section `questions`) ;
  2. `cache/reponses.json` (`reponses.ts find`) ;
  3. **déduction logique** depuis le CV, le profil et la config, faits **et** préférences
     (ex. « freelance ? » → non, le contrat recherché est CDI ; « salaire actuel ? » → ne souhaite pas répondre ;
     « 4 jours sur site ? » → selon la règle de `profil.yaml` et le salaire de l'offre). La déduction est enregistrée
     avec sa source ;
  4. sinon seulement : « À faire manuellement », question listée dans le récapitulatif ; la réponse de l'utilisateur
     est enregistrée avec `from: utilisateur`.
- Commandes `src/cli/reponses.ts` :
  - `find "<question>"` : normalise (accents, casse, ponctuation, mots vides) et renvoie les 3 entrées les plus
    proches (recouvrement de mots), avec un score et l'état `valide` / `a_reverifier` ; l'agent choisit ;
  - `add --file <entrée.json>` : ajoute ou remplace (même `key`), calcule `sourceHash` ;
  - `used <key>` : met à jour `lastUsed` / `uses`.
- Interdit dans ce fichier : mots de passe, identifiants de compte, numéros d'identité, données bancaires,
  adresse du domicile. `add` refuse une entrée dont la question ou la réponse ressemble à ces données.

### 3. Marche à suivre par site — `cache/sites/<id>.md`

Une fiche Markdown courte (≤ 40 lignes) par site ou ATS, avec un en-tête :

```markdown
---
id: taleez
hosts: [taleez.com]
verifie: 2026-12-04
---
```

Contenu : champs habituels et leur type (listes à cocher, sélecteurs personnalisés), dépôt du CV, pièges connus,
étape de confirmation (lien par e-mail…), où lire la date de première publication, ce qui fait passer en manuel.

- `src/cli/sites.ts which <url>` renvoie le chemin de la fiche dont un `hosts` correspond, ou `aucune`.
  L'agent ne lit que cette fiche.
- Après chaque candidature, si quelque chose de nouveau a été appris (piège, champ, contournement), la fiche est
  créée ou complétée, et `verifie` mis à jour. Une fiche qui se révèle fausse est corrigée, pas contournée.

### 4. Intégration dans `/postule`

- Étape 3 (recherche) : relever les URL d'une page de résultats, un appel `offres.ts check`, n'ouvrir que les
  `inconnue` et `a_revoir`. Les exclusions à l'œil passent par `offres.ts add`.
- Étape 5 (candidature) : `sites.ts which` puis lecture de la fiche avant d'ouvrir le formulaire ; chaque question
  passe par l'ordre de recherche ci-dessus ; mise à jour de la fiche du site en fin de candidature.
- Étape 6 (récapitulatif) : une ligne « mémoire » — offres ajoutées, réponses apprises ou à revérifier, fiches
  de site créées ou mises à jour.

### 5. Exemples versionnés — `cache.example/`

`offres.json`, `reponses.json` et `sites/exemple-ats.md` avec des données fictives (sociétés et URL inventées).
Un test (sur le modèle de `tests/config-example.test.ts`) valide ces fichiers avec les mêmes schémas zod que le code.
Le README mentionne le dossier.

### 6. Amorçage

Une commande ponctuelle (ou un script) remplit la mémoire à partir de l'existant :
- `offres.json` depuis `logs/*-offers.ranked.json` (exclues), les événements `envoyee` / `manuel` des journaux et
  les exclusions déjà connues (Informatis : `trop_ancienne`, date d'origine 2026-03-23 ; Edflex : `deja_postulee`) ;
- `reponses.json` depuis les `candidatures/*/reponses.md` ;
- fiches de site pour Teamtailor, Taleez, Nicoka, LinkedIn (candidature simplifiée), HelloWork (lien recruteur)
  et WTTJ, à partir de ce qui a été observé.

## Laissé au constructeur

- Détail de la normalisation et du score de `reponses.ts find` (le seuil d'affichage, les mots vides).
- Forme exacte des messages des commandes.
- Découpage en modules (`src/memory/…` ou à plat dans `src/`).
- Écritures atomiques des fichiers JSON (écrire un fichier temporaire puis renommer).
