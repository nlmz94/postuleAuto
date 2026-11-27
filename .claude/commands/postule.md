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
- **Rythme** : `npx tsx src/cli/pause.ts action` entre deux actions de navigation (chargement de page, clic de soumission), et `npx tsx src/cli/pause.ts between` entre deux candidatures.
- **Seuils** : uniquement ceux de `config.yaml`, appliqués par `select.ts`. Ne les réinterprète pas.
- **Journal** : `npx tsx src/cli/log.ts <runId> <type> '<json>'` à chaque événement notable (offre trouvée, exclusion, estimation de salaire avec son raisonnement, candidature, erreur).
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
- Parcours assez de résultats pour obtenir au moins ~3 × `run.target` offres au total, tous sites confondus.

Pour chaque fiche d'offre ouverte, remplis un objet `Offer` (voir `src/types.ts`) :
- `url` : URL de la fiche. `siteLabel` : comme dans le Sheet, par exemple `LinkedIn (candidature simplifiée)`, `LinkedIn (site <Société>)`, `Welcome to the Jungle`, `HelloWork`.
- `contract` : `"CDI"` si l'annonce dit CDI ou « permanent » ; sinon le texte exact du type de contrat (CDD, freelance, alternance…). Une annonce qui ne précise rien (« temps plein » seul) n'est pas un CDI.
- `salaryText` : texte exact du salaire affiché, sinon `null`.
- `salaryEstimate` : à fournir **dès que le texte affiché n'est pas une fourchette annuelle ou mensuelle claire** (absent, « selon profil », « attractif », taux journalier…). Estime d'après l'intitulé, la séniorité, la stack, le type d'entreprise (ESN, cabinet, éditeur, startup) et le lieu. Journalise ton raisonnement. Sinon `null`.
- `workMode` : `hybride` / `sur_site` / `teletravail` d'après l'annonce, `inconnu` si rien n'est dit.
- `commuteMin` / `commuteSource` : `npx tsx src/cli/commute.ts get "<adresse>"`. Si l'adresse est inconnue du cache, estime le trajet en transports depuis `search.home` (lignes proches du domicile), enregistre-le avec `commute.ts set "<adresse>" <min> estime` et mets `commuteSource: "estime"`. Pour un télétravail complet, `null`.
- `applyMode` : `plateforme` (bouton de candidature sur le site), `externe` (formulaire recruteur sans compte), `externe_compte` (création de compte exigée).
- `language` : langue de l'annonce.
- `description` : texte de l'annonce, environ 1 500 caractères maximum.

Écris toutes les offres dans `logs/<runId>-offers.json`.

## 4. Sélection

`npx tsx src/cli/select.ts logs/<runId>-offers.json` produit `logs/<runId>-offers.ranked.json`, avec `ranked` (classé), `excluded` (avec motif) et `shortfall`. Affiche le résumé.

## 5. Candidatures

Parcours `ranked` dans l'ordre jusqu'à **`run.target` candidatures avec le statut « Envoyée »** (3 offres en mode test). Respecte `run.perSiteCap`. Pour chaque offre :

1. **Trajet à vérifier** (`needsCommuteCheck: true`) : sur Google Maps dans la fenêtre, demande un itinéraire en transports depuis `search.home` jusqu'à l'adresse, arrivée un jour de semaine à 9 h. Enregistre le résultat avec `commute.ts set … maps`, mets l'offre à jour dans `offers.json`, puis relance `select.ts`. Si l'offre est désormais exclue, passe à la suivante.
2. **Dossier** : `candidatures/AAAA-MM-JJ/<societe>_<poste>/` (sans accents ni espaces).
3. **CV** : écris `override.json` dans ce dossier, au format `CvOverride` de `src/cv/tailor.ts` :
   - `lang` = langue de l'offre, `offerTitle`, `offerDescription` ;
   - `variant` : laisse vide pour un choix automatique, ou impose une clé de `cv-data` ;
   - `title` : reprend le vocabulaire de l'offre **seulement s'il est justifié par le CV** ; garde « 5 ans » / « 5 years » ;
   - `summary` : accroche adaptée, chaque affirmation présente dans le CV ; `**gras**` autorisé ;
   - `skillsOrder` : tous les libellés existants, les plus pertinents en premier.

   Puis lance `npx tsx src/cli/cv-build.ts <dossier>/override.json <dossier>`. Si le garde-fou refuse, corrige selon le message, au maximum 2 fois. Ensuite, retire `title` et `summary` (variante de base).
4. **Postuler** :
   - `plateforme` ou `externe` : remplis le formulaire avec `perso/profil.yaml`. Envoie le PDF du dossier. Prétentions = `recherche.pretentions_annuelles_brut`.
   - **Lettre de motivation**, uniquement si elle est exigée : 5 à 8 lignes, vouvoiement, dans la langue de l'offre, sans formules creuses, fondée sur le CV et l'offre. Enregistre-la dans `lettre.txt`.
   - **Questions libres** : réponses courtes et factuelles, fondées sur le CV et l'offre. Enregistre-les dans `reponses.md`.
   - Champ obligatoire dont la réponse est `A_COMPLETER`, compte à créer (`externe_compte`), erreur bloquante, ou doute sérieux → statut **« À faire manuellement »**, sans envoyer.
   - **Mode test** : arrête-toi juste avant le clic d'envoi final, fais une capture et passe à la suite. Pas de Sheet.
   - Après l'envoi, vérifie la confirmation à l'écran (message ou page de succès). Sans confirmation, considère que ce n'est pas envoyé et passe en « À faire manuellement ».
   - **Dès la confirmation**, avant le Sheet : `npx tsx src/cli/log.ts <runId> envoyee '{"url":"<url de l offre>"}'`. Ce journal sert de filet : `select.ts` ne reproposera jamais cette offre, même si l'écriture dans le Sheet échoue.
5. **Sheet** (hors mode test) :
   - Écris `application.json` (format `Application` de `src/sheet-row.ts`) : `offer` (l'objet `Offer` complet, tel que dans `offers.json`), `sentAt` (ISO, maintenant, ou `null`), `status`, `shortTitle` (court, ex. `Dev Symfony`), `companyLabel` (ex. `Société (ville)`).
   - `npx tsx src/cli/sheet-row.ts <dossier>/application.json --out <dossier>/ligne.tsv` indique la **ligne cible** (ex. `A8`).
   - Copie la TSV dans le presse-papiers (PowerShell) : `Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 '<dossier>/ligne.tsv')`.
   - Dans la fenêtre, ouvre https://docs.google.com/spreadsheets/d/<sheet.id>/edit#gid=0 (une fois, puis garde l'onglet). Va sur la cellule cible via la zone de nom, en haut à gauche, puis colle avec Ctrl+V.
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
- sites ignorés (déconnexion, captcha).

Termine par : « La fenêtre reste ouverte. » Ne ferme rien.
