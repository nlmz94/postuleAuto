---
description: Cherche des offres, postule aux meilleures et les inscrit dans le Google Sheet
argument-hint: "[test] [site=<id ou URL de recherche>]"
---

# /postule

Arguments : `$ARGUMENTS`.
- Mode : vide = lancement réel ; `test` = tout sauf le clic d'envoi final et l'écriture dans le Sheet, arrêt après `run.testTarget` offres.
- `site=<id>` ou `site=<URL>` (facultatif) : **un seul site** pour tout le lancement, même s'il est désactivé dans la config. Une URL (page de résultats ou recherche enregistrée) est parcourue telle quelle, à la place des recherches par mots-clés. Objectif, durée, seuils et plafond du site ne changent pas. Passe l'argument tel quel à `plan.ts`.

Tout ce qui dépend de la personne ou de la recherche (sites, mots-clés, zone, seuils, barème, colonnes du Sheet) vient de `config/*.yaml` surchargé par `perso/config.yaml`. N'écris aucune de ces valeurs de mémoire : lis-les dans le plan (étape 1).

Tu postules **au nom de l'utilisateur**, sans validation au cas par cas. Les règles ci-dessous sont strictes. Réponds en français, brièvement : une ligne par étape.

## Règles absolues

- **N'invente rien.** Le CV, la lettre et les réponses se fondent uniquement sur `perso/cv-data.<lang>.json` et `perso/profil.yaml`. En cas de doute, l'offre passe en « À faire manuellement ».
- **Domicile** : `search.home` ne sert qu'à estimer les trajets et comme départ d'un itinéraire Google Maps. Ne le saisis jamais dans un formulaire ni sur un site d'emploi ; pour une adresse demandée par un formulaire, utilise uniquement `perso/profil.yaml`.
- **Aucun identifiant.** Ne tape jamais de mot de passe. Ne résous jamais de captcha. Ne crée aucun compte.
- **Navigateur** : travaille uniquement dans la fenêtre ouverte à l'étape 1 (groupe d'onglets de l'extension). Ne ferme **jamais** de fenêtre ni d'onglet, même à la fin. Ne touche pas aux autres onglets.
- **Durée** : un lancement dure au plus `maxMinutes` (plan). Avant chaque recherche (étape 3) et avant chaque candidature (étape 5), lance `npx tsx src/cli/time-left.ts <deadline>`. S'il répond « temps écoulé » (code 1) : n'ouvre plus de recherche ni de nouvelle candidature ; termine seulement la candidature déjà commencée (envoi ou « À faire manuellement », journal, Sheet), puis passe directement au récapitulatif (étape 6). Si la recherche s'arrête ainsi, lance quand même `select.ts` sur les offres déjà collectées.
- **Rythme** : `npx tsx src/cli/pause.ts action` entre deux actions de navigation (chargement de page, clic de soumission), et `npx tsx src/cli/pause.ts between` entre deux candidatures. Seule exception : pour **lire** une série de fiches dans une liste de résultats, un script dans la page peut enchaîner les clics avec une attente aléatoire dans la plage `pacing.actionMs`. Jamais pour un formulaire de candidature.
- **Anti-robot** : ne lis pas les fiches par `fetch()` depuis la page. Une réponse vide, un code 202/403 ou une page de vérification signifie que le site te bloque : ne contourne pas, attends `pause.ts between`, puis reviens à une navigation normale.
- **Seuils** : uniquement ceux de la config, appliqués par `select.ts`. Ne les réinterprète pas.
- **Journal** : `npx tsx src/cli/log.ts <runId> <type> clé=valeur …` à chaque événement notable (offre trouvée, exclusion, estimation de salaire avec son raisonnement, candidature, erreur). Sous PowerShell 5.1, n'utilise pas de JSON en argument (les guillemets sont retirés) : utilise des paires `clé=valeur`, `--file <fichier.json>` pour une structure imbriquée, ou l'outil Bash.
- Interruption (déconnexion, captcha, page inattendue) : notification (outil PushNotification), mets ce site de côté, continue sur les autres.

## 1. Préparation

1. `runId` = date-heure `AAAAMMJJ-HHmm`. Dossier du jour : `candidatures/AAAA-MM-JJ/`.
2. **Plan** : `npx tsx src/cli/plan.ts` (ou `plan.ts test`, suivi de `"site=…"` s'il est donné ; mets-le entre guillemets). Il donne l'objectif (`target`, `offersWanted`), la durée maximale (`maxMinutes`) et son échéance (`deadline`, à garder pour tout le lancement), le contrat recherché, la zone (`region`), le domicile (`home`), les statuts du Sheet, l'URL du Sheet et, pour chaque site actif : page d'accueil, recherches (URL prête, ou `null` = taper les mots-clés dans le champ du site), plafond (`cap`), libellés du Sheet et particularités (`notes`). Si `plan.ts` échoue (config incomplète ou invalide), arrête-toi, affiche son message et renvoie au README.
   Lis aussi `perso/profil.yaml`. Si `perso/` manque, arrête-toi et renvoie au README.
3. **CV sources** : liste `perso/cv/*.pdf` et compare avec les champs `source` des variantes de `perso/cv-data.fr.json`. Si un PDF n'a pas de variante, ou si une variante pointe vers un PDF disparu, préviens l'utilisateur et propose de régénérer `cv-data` (fr et en) avant de continuer.
4. Charge les outils `mcp__claude-in-chrome__*` (un seul appel ToolSearch). Appelle `tabs_context_mcp` avec `createIfEmpty: true` : c'est la **nouvelle fenêtre** du lancement.

## 2. Connexions

Ouvre la page `home` de chaque site du plan et vérifie qu'une session est ouverte (avatar, menu « Mon compte », pas de bouton « Se connecter »).

Si un ou plusieurs sites sont déconnectés :
1. PushNotification : « postuleAuto : reconnecte-toi sur <sites> ».
2. Ouvre leurs pages de connexion dans **une autre fenêtre**.
3. Dis-le dans le terminal et **attends que l'utilisateur réponde « ok »**. Ne continue pas avant.
4. Revérifie. Un site toujours déconnecté est ignoré pour ce lancement, et tu le signales.
5. Le temps d'attente de la reconnexion ne compte pas : après le « ok », relance `plan.ts` et utilise sa nouvelle `deadline`.

Un site `secondary: true` est une source d'appoint : s'il n'a pas d'espace connecté ou aucune offre pertinente, continue simplement, sans notification.

## 3. Recherche

Pour chaque site connecté, dans l'ordre du plan :
- **Site imposé avec URL** (`forcedSite.url`) : la seule recherche est cette URL. Garde ses filtres tels quels (n'ajoute ni mots-clés, ni zone, ni contrat) ; seul le tri par date peut être appliqué s'il ne change pas les critères. Parcours les pages suivantes de résultats si besoin. Si `forcedSite.adHoc` est vrai, le site n'est pas dans la config : `site` = `forcedSite.id`, `siteLabel` = son `label`.
- Lance chaque recherche de `searches` (mots-clés fr puis en) : ouvre `url`, ou, si elle vaut `null`, tape `keywords` dans le champ de recherche du site. Filtres du site quand ils existent : contrat `contract`, zone `region`, offres récentes d'abord.
- Si `fullRemotePass` : une passe supplémentaire « télétravail complet », pays entier.
- **Ancienneté** : si le plan donne `maxAgeDays`, n'ouvre pas une fiche dont la carte ou la liste indique une publication plus ancienne (« il y a 3 semaines », « il y a 1 mois »…) ; trie par date et arrête de parcourir une liste dès que les offres dépassent cette limite. Date inconnue sur la carte : ouvre la fiche, et `select.ts` tranchera sur `postedAt`.
  - `postedAt` est la date de **première** publication, jamais celle d'une republication. Une fiche « Republication il y a… » (LinkedIn) ou un id d'offre nettement plus ancien que ses voisins cache souvent une vieille offre : cherche la date d'origine (site de l'entreprise, « Publié le », page carrière) et prends **la plus ancienne** des dates trouvées.
  - Avant de postuler sur le site de l'entreprise, relis sa date de publication : si elle dépasse `maxAgeDays`, mets à jour `postedAt` (`offer.ts set`) et relance `select.ts`.
  - Date d'origine introuvable : `postedAt: null` ; `select.ts` l'exclut (motif `date_inconnue`). Ne devine jamais une date.
- **Mémoire des offres** : avant d'ouvrir des fiches, écris les URL de la page de résultats (une par ligne, ou `société|intitulé` quand l'URL manque) dans un fichier temporaire et lance `npx tsx src/cli/offres.ts check <fichier>`. N'ouvre que les offres `inconnue` ou `a_revoir` ; les autres sont déjà jugées. Une offre que tu écartes à la lecture sans la passer à `offer.ts` (stack hors profil, ESN de portage, doublon…) : `npx tsx src/cli/offres.ts add url=<url> "company=<société>" "title=<intitulé>" site=<id> verdict=nulle "motif=<raison courte>"`. Une même offre vue sous deux URL : `offres.ts alias <url connue> <autre url>`.
- Applique les `notes` du site (pièges connus, où trouver contrat, salaire, adresse).
- Parcours assez de résultats pour obtenir au moins `offersWanted` offres au total, tous sites confondus. En mode test aussi : la recherche est complète, seules les candidatures s'arrêtent.

Pour chaque fiche d'offre ouverte, remplis un objet `Offer` (voir `src/types.ts`) :
- `site` : l'`id` du site dans le plan. `url` : URL de la fiche. `siteLabel` : le `label` du site, ou `labelExternal` (avec `{company}` remplacé) quand la candidature part sur le site de l'entreprise.
- `contract` : le texte exact du type de contrat lu dans l'annonce (« CDI », « Permanent », « CDD 12 mois », « Freelance »…). Une annonce qui ne précise rien (« temps plein » seul) : chaîne vide. `select.ts` décide avec `contract.accept` / `contract.reject`.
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
- `onsiteDays` : jours au bureau par semaine si l'annonce le dit (« 2 jours de télétravail » → 3), sinon `null`. Au-delà de `presence.comfortableDays`, le salaire doit suivre, sinon l'offre perd des points.
- `experienceMin` : nombre minimum d'années d'expérience exigé (« 10+ ans » → 10, « 3 à 5 ans » → 3), sinon `null`. Au-delà de `experience.maxRequired`, `select.ts` exclut l'offre.
- `junior` : `true` si l'annonce vise explicitement un profil junior ou débutant (« profil junior », « 0 à 2 ans », « débutant accepté »), `false` sinon ; mentionner l'encadrement de juniors ne compte pas. Absent : « junior » dans l'intitulé fait foi. N'écarte jamais toi-même une offre parce qu'elle est junior : `select.ts` l'accepte si le salaire atteint `junior.minSalary`.

Ajoute chaque offre avec `npx tsx src/cli/offer.ts add logs/<runId>-offers.json <offre.json>` (écris d'abord l'objet dans un fichier temporaire, ou un tableau de plusieurs offres). La commande valide chaque champ, remplace une offre de même URL et refuse un objet incomplet.

## 4. Sélection

`npx tsx src/cli/select.ts logs/<runId>-offers.json` produit `logs/<runId>-offers.ranked.json`, avec `ranked` (classé), `excluded` (avec motif) et `shortfall`. Affiche le résumé.

## 5. Candidatures

Parcours `ranked` dans l'ordre jusqu'à **`target` candidatures au statut `statuses.sent`** (le plan tient compte du mode test). Respecte le `cap` de chaque site. Pour chaque offre :

1. **Trajet à vérifier** (`needsCommuteCheck: true`) : sur Google Maps dans la fenêtre, demande un itinéraire en transports depuis `search.home` jusqu'à l'adresse, arrivée un jour de semaine à 9 h (`https://www.google.com/maps/dir/?api=1&origin=<home>&destination=<adresse>&travelmode=transit`, puis « Arriver à » 09:00 et un lundi). Si l'adresse est imprécise, cherche « <Société> <ville> » : l'adresse trouvée par Maps devient `location`. Retiens la durée la plus courte des trajets proposés. Enregistre-la avec `commute.ts set "<adresse précise>" <min> maps`, puis `npx tsx src/cli/offer.ts set logs/<runId>-offers.json "<url>" commuteMin=<min> commuteSource=maps "location=<adresse précise>"`, et relance `select.ts`. Si l'offre est désormais exclue, passe à la suivante. Sans adresse trouvable, mets l'offre de côté (journal, motif `adresse_introuvable`).
2. **Dossier** : `candidatures/AAAA-MM-JJ/<societe>_<poste>/` (sans accents ni espaces).
3. **CV** : écris `override.json` dans ce dossier, au format `CvOverride` de `src/cv/tailor.ts` :
   - `lang` = langue de l'offre, `offerTitle`, `offerDescription` ;
   - `variant` : laisse vide pour un choix automatique, ou impose une clé de `cv-data` ;
   - `title` : reprend le vocabulaire de l'offre **seulement s'il est justifié par le CV** ; garde le nombre d'années d'expérience écrit dans le CV ;
   - `summary` : accroche adaptée, chaque affirmation présente dans le CV ; `**gras**` autorisé ;
   - `skillsOrder` : tous les libellés existants, les plus pertinents en premier.

   Puis lance `npx tsx src/cli/cv-build.ts <dossier>/override.json <dossier>`. Si le garde-fou refuse, corrige selon le message, au maximum 2 fois. S'il refuse encore, retire `title` et `summary` (variante de base) et relance.
   N'écris jamais dans le titre ou l'accroche une technologie de l'offre absente du CV (ex. Laravel, PostgreSQL) : mets en avant ce qui s'en approche réellement.
4. **Postuler** — ouvre le formulaire, puis `npx tsx src/cli/sites.ts which <url du formulaire>` : si une fiche existe, lis-la d'abord (pièges et marche à suivre connus) au lieu de redécouvrir le site. Avant de remplir quoi que ce soit, fais deux contrôles :
   - **Captcha visible** : `!!document.querySelector('iframe[src*="recaptcha"][src*="anchor"]:not([src*="size=invisible"]), iframe[src*="hcaptcha.com"], iframe[src*="challenges.cloudflare.com"]')` (et la même chose dans un formulaire en iframe). S'il est présent → « À faire manuellement » (motif `captcha`), sans remplir.
   - **Questions obligatoires** : liste-les et cherche chaque réponse dans cet ordre :
     1. `perso/profil.yaml` (section `questions` comprise) ;
     2. `npx tsx src/cli/reponses.ts find "<question>"` : une réponse `valide` s'utilise telle quelle (puis `reponses.ts used <clé>`) ; une préférence avec `condition` se réévalue pour l'offre (ex. 4 jours sur site : oui seulement si le salaire proposé suit) ; `a_reverifier` → relis la source citée avant de l'utiliser, puis réenregistre-la ;
     3. **déduction logique** depuis le CV, le profil et la config, pour les faits (années sur une techno, diplôme) comme pour les préférences (CDI recherché → freelance : non ; salaire actuel → « je préfère ne pas le communiquer » si le profil le dit). Enregistre chaque déduction : `npx tsx src/cli/reponses.ts add "question=<question>" "answer=<réponse>" kind=fait|preference from=cv|profil|config file=<fichier source> "excerpt=<extrait qui justifie>"` (+ `"condition=<règle>"` pour une préférence conditionnelle) ;
     4. sinon → « À faire manuellement », avec les questions dans `reponses.md`. Même chose si la réponse vaut `A_COMPLETER`.
     Jamais dans la mémoire : mot de passe, identifiant, numéro d'identité, donnée bancaire, adresse du domicile (la commande refuse).

   Puis :
   - **Formulaire dans une iframe** (Welcome Kit, ATS divers) : ses champs sont inaccessibles, et le CV ne peut pas y être joint. Ouvre l'URL de l'iframe dans le même onglet (`location.href = iframe.src`) et remplis-la en pleine page.
   - `plateforme` ou `externe` : remplis le formulaire avec `perso/profil.yaml`. Envoie le PDF du dossier, pas le CV déjà enregistré sur le site. Corrige les champs pré-remplis par le site quand ils diffèrent du profil (ex. « Poste actuel » = `situation.dernier_poste`). Prétentions = `recherche.pretentions_annuelles_brut`.
   - **Lettre de motivation**, uniquement si elle est exigée : 5 à 8 lignes, vouvoiement, dans la langue de l'offre, sans formules creuses, fondée sur le CV et l'offre. Enregistre-la dans `lettre.txt`.
   - **Questions libres** : réponses courtes et factuelles, fondées sur le CV et l'offre. Enregistre-les dans `reponses.md`.
   - Champ obligatoire dont la réponse est `A_COMPLETER`, compte à créer (`externe_compte`), erreur bloquante, ou doute sérieux → statut **`statuses.manual`** (« À faire manuellement »), sans envoyer.
   - **Mode test** : arrête-toi juste avant le clic d'envoi final, fais une capture (copiée dans le dossier, `test-avant-envoi.jpg`) et passe à la suite. Prépare quand même `application.json` et lance `sheet-row.ts … --out <dossier>/ligne.tsv` pour vérifier la ligne cible, mais ne colle rien dans le Sheet.
   - Après l'envoi, vérifie la confirmation à l'écran (message ou page de succès). Sans confirmation, considère que ce n'est pas envoyé et passe en « À faire manuellement ».
   - **Dès la confirmation**, avant le Sheet : `npx tsx src/cli/log.ts <runId> envoyee "url=<url de l'offre>"`. Ce journal sert de filet : `select.ts` ne reproposera jamais cette offre, même si l'écriture dans le Sheet échoue.
5. **Sheet** (hors mode test) :
   - Écris `application.json` (format `Application` de `src/sheet-row.ts`) : `offer` (l'objet `Offer` complet, tel que dans `offers.json`), `sentAt` (ISO, maintenant, ou `null`), `status` (`statuses.sent` ou `statuses.manual`), `shortTitle` (court, ex. `Dev Symfony`), `companyLabel` (ex. `Société (ville)`).
   - `npx tsx src/cli/sheet-row.ts <dossier>/application.json --out <dossier>/ligne.tsv` indique la **ligne cible** (ex. `A8`).
   - Dans la fenêtre, ouvre l'URL `sheet` du plan (une fois, puis garde l'onglet). Va sur la cellule cible via la zone de nom, en haut à gauche, et vérifie par une capture que la ligne est vide. Puis écris la ligne, selon le système :
     - **Windows** : copie la TSV avec PowerShell, `Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 '<dossier>/ligne.tsv')`, puis colle avec Ctrl+V.
     - **Linux** : saisis la ligne au clavier, sans presse-papiers (`wl-copy` réussit, mais Ctrl+V colle une cellule vide dans le navigateur). Dans un seul `browser_batch` : `type` pour chaque valeur de `ligne.tsv`, dans l'ordre, et une touche `Tab` par tabulation du fichier. Une colonne vide se saute donc avec un `Tab` de plus, sans rien taper. Termine par `Return`.
   - Après une saisie au clavier, compare la ligne à l'écran avec `ligne.tsv`, y compris les colonnes de droite (fais défiler) : le Sheet peut compléter une valeur d'après les lignes du dessus, et `sheet-verify.ts` ne contrôle que le lien et le contrat. Corrige toute cellule différente.
   - Attends que l'écriture soit terminée avant de lancer la vérification, jamais les deux en parallèle.
   - `npx tsx src/cli/sheet-verify.ts "<url de l'offre>"`. En cas d'échec, réessaie jusqu'à 3 fois à 10 s d'intervalle (l'export CSV peut avoir du retard). Si ça échoue toujours : PushNotification, puis pause et attente de l'utilisateur. N'écris plus rien dans le Sheet tant que ce n'est pas réglé.
6. `log.ts` (statut final ; `envoyee` et `manuel` alimentent aussi `cache/offres.json`), puis `pause.ts between`.
7. **Fiche du site** : si tu as appris quelque chose sur ce site ou cet ATS (piège, champ inhabituel, étape de confirmation), crée ou complète `cache/sites/<id>.md` (en-tête `---` avec `id`, `hosts: [domaine]`, `verifie: <date du jour>`, puis 40 lignes au plus, sans donnée personnelle) et lance `npx tsx src/cli/sites.ts check`.

Les offres « À faire manuellement » sont aussi inscrites dans le Sheet, mais ne comptent pas dans `target`.

## 6. Récapitulatif

Dans le terminal :
- nombre d'offres envoyées (société, poste, site) ;
- offres à faire manuellement, avec la raison ;
- échecs ;
- exclusions par motif ;
- manque éventuel par rapport à `target`, et arrêt pour durée dépassée le cas échéant (temps écoulé, étape atteinte) ;
- sites ignorés (déconnexion, captcha, blocage anti-robot) ;
- CV ajoutés aux profils des sites (WTTJ les conserve dans « Mon espace ») ;
- questions de formulaire restées sans réponse ; quand l'utilisateur y répond, enregistre chaque réponse avec `reponses.ts add … from=utilisateur` (elle n'expire pas) ;
- **Mémoire** : offres ajoutées à `cache/offres.json`, réponses apprises ou à revérifier, fiches de site créées ou mises à jour.

Termine par : « La fenêtre reste ouverte. » Ne ferme rien.
