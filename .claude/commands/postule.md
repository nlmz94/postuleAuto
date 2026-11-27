---
description: Cherche des offres, postule aux 20 meilleures et les inscrit dans le Google Sheet
argument-hint: "[test]"
---

# /postule

Mode : `$ARGUMENTS` (vide = lancement réel ; `test` = tout sauf le clic d'envoi final et l'écriture dans le Sheet, arrêt après 3 offres).

Tu postules **au nom de l'utilisateur**, sans validation au cas par cas. Les règles ci-dessous sont strictes. Réponds en français, brièvement : une ligne par étape.

## Règles absolues

- **N'invente rien.** Le CV, la lettre et les réponses se fondent uniquement sur `perso/cv-data.<lang>.json` et `perso/profil.yaml`. En cas de doute, l'offre passe en « À faire manuellement ».
- **Aucun identifiant.** Ne tape jamais de mot de passe. Ne résous jamais de captcha. Ne crée aucun compte.
- **Navigateur** : travaille uniquement dans la fenêtre ouverte à l'étape 1 (groupe d'onglets de l'extension). Ne ferme **jamais** de fenêtre ni d'onglet, même à la fin. Ne touche pas aux autres onglets.
- **Rythme** : `npx tsx src/cli/pause.ts action` entre deux actions de navigation (chargement de page, clic de soumission), et `npx tsx src/cli/pause.ts between` entre deux candidatures. Seule exception : pour **lire** une série de fiches dans une liste de résultats, un script dans la page peut enchaîner les clics avec une attente aléatoire dans la plage `pacing.actionMs`. Jamais pour un formulaire de candidature.
- **Anti-robot** : ne lis pas les fiches par `fetch()` depuis la page. Une réponse vide, un code 202/403 ou une page de vérification signifie que le site te bloque : ne contourne pas, attends `pause.ts between`, puis reviens à une navigation normale.
- **Seuils** : uniquement ceux de `config.yaml`, appliqués par `select.ts`. Ne les réinterprète pas.
- **Journal** : `npx tsx src/cli/log.ts <runId> <type> clé=valeur …` à chaque événement notable (offre trouvée, exclusion, estimation de salaire avec son raisonnement, candidature, erreur). Sous PowerShell 5.1, n'utilise pas de JSON en argument (les guillemets sont retirés) : utilise des paires `clé=valeur`, `--file <fichier.json>` pour une structure imbriquée, ou l'outil Bash.
- Interruption (déconnexion, captcha, page inattendue) : notification (outil PushNotification), mets ce site de côté, continue sur les autres.

## 1. Préparation

1. `runId` = date-heure `AAAAMMJJ-HHmm`. Dossier du jour : `candidatures/AAAA-MM-JJ/`.
2. Lis `config.yaml` et `perso/profil.yaml`. Si `perso/` manque, arrête-toi et renvoie au README.
3. **CV sources** : liste `perso/cv/*.pdf` et compare avec les champs `source` des variantes de `perso/cv-data.fr.json`. Si un PDF n'a pas de variante, ou si une variante pointe vers un PDF disparu, préviens l'utilisateur et propose de régénérer `cv-data` (fr et en) avant de continuer.
4. Charge les outils `mcp__claude-in-chrome__*` (un seul appel ToolSearch). Appelle `tabs_context_mcp` avec `createIfEmpty: true` : c'est la **nouvelle fenêtre** du lancement.

## 2. Connexions

Ouvre chacun de ces sites et vérifie qu'une session est ouverte (avatar, menu « Mon compte », pas de bouton « Se connecter ») :

| Site | URL |
|---|---|
| LinkedIn | https://www.linkedin.com/jobs/ |
| HelloWork | https://www.hellowork.com/fr-fr/ |
| Welcome to the Jungle | https://www.welcometothejungle.com/fr |
| WeLoveDevs | https://welovedevs.com/app/fr/jobs |
| Visiométiers | https://visiometiers.com |

Si un ou plusieurs sites sont déconnectés :
1. PushNotification : « postuleAuto : reconnecte-toi sur <sites> ».
2. Ouvre leurs pages de connexion dans **une autre fenêtre**.
3. Dis-le dans le terminal et **attends que l'utilisateur réponde « ok »**. Ne continue pas avant.
4. Revérifie. Un site toujours déconnecté est ignoré pour ce lancement, et tu le signales.

Visiométiers est une source secondaire : s'il n'a pas d'espace connecté ou aucune offre pertinente, continue simplement.

## 3. Recherche

Pour chaque site connecté :
- Recherches avec les mots-clés `search.keywords.fr`, puis `search.keywords.en`. Filtres : CDI, Île-de-France, offres récentes d'abord.
- Une passe supplémentaire « télétravail complet », France entière.
- Parcours assez de résultats pour obtenir au moins ~3 × `run.target` offres au total, tous sites confondus. En mode test aussi : la recherche est complète, seules les candidatures s'arrêtent à 3.

Particularités des sites :
- **LinkedIn** : les cartes de résultats n'ont pas de lien ; clique chaque carte et lis le panneau de droite. L'en-tête n'indique presque jamais le contrat (« Temps plein ») : cherche « CDI », « permanent », « durée indéterminée » dans **toute** la description avant de conclure. `url` = `https://www.linkedin.com/jobs/view/<currentJobId>/`. Ignore les cartes « Candidature envoyée » et les agrégateurs (EngRadar…) qui renvoient vers une offre déjà listée.
- **Welcome to the Jungle** : les paramètres d'URL de `/fr/jobs` sont ignorés. Tape les mots-clés dans le champ de recherche ; le bouton « Découvrir mes matchs » filtre selon les préférences du profil WTTJ, pas selon `config.yaml`. Contrat, télétravail et salaire figurent en tête de fiche ; l'adresse est dans le bloc « Le lieu de travail ».
- **HelloWork** : `https://www.hellowork.com/fr-fr/emploi/recherche.html?k=<mots-clés>&l=Île-de-France&c=CDI&st=date`. Ignore l'« Estimation Hellowork » (ce n'est pas le salaire de l'employeur). Les cartes « Suivi de candidature » sont déjà postulées.

Pour chaque fiche d'offre ouverte, remplis un objet `Offer` (voir `src/types.ts`) :
- `url` : URL de la fiche. `siteLabel` : comme dans le Sheet, par exemple `LinkedIn (candidature simplifiée)`, `LinkedIn (site <Société>)`, `Welcome to the Jungle`, `HelloWork`.
- `contract` : `"CDI"` si l'annonce dit CDI ou « permanent » ; sinon le texte exact du type de contrat (CDD, freelance, alternance…). Une annonce qui ne précise rien (« temps plein » seul) n'est pas un CDI.
- `salaryText` : texte exact du salaire affiché, sinon `null`.
- `salaryEstimate` : à fournir **dès que le texte affiché n'est pas une fourchette annuelle ou mensuelle claire** (absent, « selon profil », « attractif », taux journalier…). Estime d'après l'intitulé, la séniorité, la stack, le type d'entreprise (ESN, cabinet, éditeur, startup) et le lieu. Journalise ton raisonnement. Sinon `null`.
- `workMode` : `hybride` / `sur_site` / `teletravail` d'après l'annonce, `inconnu` si rien n'est dit.
- `location` : l'adresse la plus précise disponible (numéro et voie). Si l'annonce ne donne qu'une ville, cherche l'adresse sur la page entreprise du site (WTTJ : « Le lieu de travail »).
- `commuteMin` / `commuteSource` : `npx tsx src/cli/commute.ts get "<adresse>"`.
  - Réponse `inconnu` (adresse précise absente du cache) : estime le trajet en transports depuis `search.home` (lignes proches du domicile), enregistre-le avec `commute.ts set "<adresse>" <min> estime` et mets `commuteSource: "estime"`.
  - Réponse `imprecise` (ville seule) : estime à l'échelle de la ville **sans l'enregistrer** (le cache refuse), et mets `commuteSource: "estime"`.
  - Télétravail complet : `null`.
- `applyMode` : `plateforme` (bouton de candidature sur le site), `externe` (formulaire recruteur sans compte), `externe_compte` (création de compte exigée).
- `language` : langue de l'annonce.
- `description` : texte réel de l'annonce (missions, profil, stack), pas un résumé de ta main ; tronqué automatiquement à 1 500 caractères. Garde la phrase sur l'expérience exigée si elle existe.
- `onsiteDays` : jours au bureau par semaine si l'annonce le dit (« 2 jours de télétravail » → 3), sinon `null`. Plus il y en a au-delà de 3, plus le salaire doit suivre : sinon l'offre perd des points (`presence` dans `config.yaml`).
- `experienceMin` : nombre minimum d'années d'expérience exigé (« 10+ ans » → 10, « 3 à 5 ans » → 3), sinon `null`. Au-delà de `experience.maxRequired`, `select.ts` exclut l'offre.

Ajoute chaque offre avec `npx tsx src/cli/offer.ts add logs/<runId>-offers.json <offre.json>` (écris d'abord l'objet dans un fichier temporaire, ou un tableau de plusieurs offres). La commande valide chaque champ, remplace une offre de même URL et refuse un objet incomplet.

## 4. Sélection

`npx tsx src/cli/select.ts logs/<runId>-offers.json` produit `logs/<runId>-offers.ranked.json`, avec `ranked` (classé), `excluded` (avec motif) et `shortfall`. Affiche le résumé.

## 5. Candidatures

Parcours `ranked` dans l'ordre jusqu'à **`run.target` candidatures avec le statut « Envoyée »** (3 offres en mode test). Respecte `run.perSiteCap`. Pour chaque offre :

1. **Trajet à vérifier** (`needsCommuteCheck: true`) : sur Google Maps dans la fenêtre, demande un itinéraire en transports depuis `search.home` jusqu'à l'adresse, arrivée un jour de semaine à 9 h (`https://www.google.com/maps/dir/?api=1&origin=<home>&destination=<adresse>&travelmode=transit`, puis « Arriver à » 09:00 et un lundi). Si l'adresse est imprécise, cherche « <Société> <ville> » : l'adresse trouvée par Maps devient `location`. Retiens la durée la plus courte des trajets proposés. Enregistre-la avec `commute.ts set "<adresse précise>" <min> maps`, puis `npx tsx src/cli/offer.ts set logs/<runId>-offers.json "<url>" commuteMin=<min> commuteSource=maps "location=<adresse précise>"`, et relance `select.ts`. Si l'offre est désormais exclue, passe à la suivante. Sans adresse trouvable, mets l'offre de côté (journal, motif `adresse_introuvable`).
2. **Dossier** : `candidatures/AAAA-MM-JJ/<societe>_<poste>/` (sans accents ni espaces).
3. **CV** : écris `override.json` dans ce dossier, au format `CvOverride` de `src/cv/tailor.ts` :
   - `lang` = langue de l'offre, `offerTitle`, `offerDescription` ;
   - `variant` : laisse vide pour un choix automatique, ou impose une clé de `cv-data` ;
   - `title` : reprend le vocabulaire de l'offre **seulement s'il est justifié par le CV** ; garde « 5 ans » / « 5 years » ;
   - `summary` : accroche adaptée, chaque affirmation présente dans le CV ; `**gras**` autorisé ;
   - `skillsOrder` : tous les libellés existants, les plus pertinents en premier.

   Puis lance `npx tsx src/cli/cv-build.ts <dossier>/override.json <dossier>`. Si le garde-fou refuse, corrige selon le message, au maximum 2 fois. S'il refuse encore, retire `title` et `summary` (variante de base) et relance.
   N'écris jamais dans le titre ou l'accroche une technologie de l'offre absente du CV (ex. Laravel, PostgreSQL) : mets en avant ce qui s'en approche réellement.
4. **Postuler** — avant de remplir quoi que ce soit, ouvre le formulaire et fais deux contrôles :
   - **Captcha visible** : `!!document.querySelector('iframe[src*="recaptcha"][src*="anchor"]:not([src*="size=invisible"]), iframe[src*="hcaptcha.com"], iframe[src*="challenges.cloudflare.com"]')` (et la même chose dans un formulaire en iframe). S'il est présent → « À faire manuellement » (motif `captcha`), sans remplir.
   - **Questions obligatoires** : liste-les. Chacune doit trouver sa réponse dans `profil.yaml` (section `questions` comprise) ou dans le CV. Sinon, ou si la réponse vaut `A_COMPLETER` → « À faire manuellement », avec les questions dans `reponses.md`.

   Puis :
   - **Formulaire dans une iframe** (Welcome Kit, ATS divers) : ses champs sont inaccessibles, et le CV ne peut pas y être joint. Ouvre l'URL de l'iframe dans le même onglet (`location.href = iframe.src`) et remplis-la en pleine page.
   - `plateforme` ou `externe` : remplis le formulaire avec `perso/profil.yaml`. Envoie le PDF du dossier, pas le CV déjà enregistré sur le site. Corrige les champs pré-remplis par le site quand ils diffèrent du profil (ex. « Poste actuel » = `situation.dernier_poste`). Prétentions = `recherche.pretentions_annuelles_brut`.
   - **Lettre de motivation**, uniquement si elle est exigée : 5 à 8 lignes, vouvoiement, dans la langue de l'offre, sans formules creuses, fondée sur le CV et l'offre. Enregistre-la dans `lettre.txt`.
   - **Questions libres** : réponses courtes et factuelles, fondées sur le CV et l'offre. Enregistre-les dans `reponses.md`.
   - Champ obligatoire dont la réponse est `A_COMPLETER`, compte à créer (`externe_compte`), erreur bloquante, ou doute sérieux → statut **« À faire manuellement »**, sans envoyer.
   - **Mode test** : arrête-toi juste avant le clic d'envoi final, fais une capture (copiée dans le dossier, `test-avant-envoi.jpg`) et passe à la suite. Prépare quand même `application.json` et lance `sheet-row.ts … --out <dossier>/ligne.tsv` pour vérifier la ligne cible, mais ne colle rien dans le Sheet.
   - Après l'envoi, vérifie la confirmation à l'écran (message ou page de succès). Sans confirmation, considère que ce n'est pas envoyé et passe en « À faire manuellement ».
   - **Dès la confirmation**, avant le Sheet : `npx tsx src/cli/log.ts <runId> envoyee "url=<url de l'offre>"`. Ce journal sert de filet : `select.ts` ne reproposera jamais cette offre, même si l'écriture dans le Sheet échoue.
5. **Sheet** (hors mode test) :
   - Écris `application.json` (format `Application` de `src/sheet-row.ts`) : `offer` (l'objet `Offer` complet, tel que dans `offers.json`), `sentAt` (ISO, maintenant, ou `null`), `status`, `shortTitle` (court, ex. `Dev Symfony`), `companyLabel` (ex. `Société (ville)`).
   - `npx tsx src/cli/sheet-row.ts <dossier>/application.json --out <dossier>/ligne.tsv` indique la **ligne cible** (ex. `A8`).
   - Copie la TSV dans le presse-papiers (PowerShell) : `Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 '<dossier>/ligne.tsv')`.
   - Dans la fenêtre, ouvre `https://docs.google.com/spreadsheets/d/<sheet.id>/edit#gid=<sheet.gid>` (valeurs de `perso/config.yaml` ; une fois, puis garde l'onglet). Va sur la cellule cible via la zone de nom, en haut à gauche, puis colle avec Ctrl+V.
   - `npx tsx src/cli/sheet-verify.ts "<url de l'offre>"`. En cas d'échec, réessaie jusqu'à 3 fois à 10 s d'intervalle (l'export CSV peut avoir du retard). Si ça échoue toujours : PushNotification, puis pause et attente de l'utilisateur. N'écris plus rien dans le Sheet tant que ce n'est pas réglé.
6. `log.ts` (statut final), puis `pause.ts between`.

Les offres « À faire manuellement » sont aussi inscrites dans le Sheet, mais ne comptent pas dans les `run.target`.

## 6. Récapitulatif

Dans le terminal :
- nombre d'offres envoyées (société, poste, site) ;
- offres à faire manuellement, avec la raison ;
- échecs ;
- exclusions par motif ;
- manque éventuel par rapport à `run.target` ;
- sites ignorés (déconnexion, captcha, blocage anti-robot) ;
- CV ajoutés aux profils des sites (WTTJ les conserve dans « Mon espace ») ;
- questions de formulaire restées sans réponse, pour compléter `profil.yaml`.

Termine par : « La fenêtre reste ouverte. » Ne ferme rien.
