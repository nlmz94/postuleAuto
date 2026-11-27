# postuleAuto — conception

Date : 2026-11-27 · Statut : validé par l'utilisateur le 2026-11-27

## Intention

L'utilisateur (développeur back-end PHP/Symfony, 5 ans, dont 2 ans de référent technique) cherche un CDI. Il veut un outil qui postule **à sa place, sans validation au cas par cas** : chercher les offres sur 5 sites dans son propre Chrome, choisir les 20 meilleures, envoyer les candidatures avec un CV adapté, et tout tracer dans son Google Sheet de suivi. But : du volume de qualité sans y passer ses journées.

## Objectifs

- Un lancement manuel (`/postule` dans Claude Code) = **20 candidatures envoyées** (ou moins s'il n'y a pas assez d'offres valides).
- Sites : LinkedIn, HelloWork, Welcome to the Jungle, WeLoveDevs, Visiométiers.
- Jamais deux candidatures à la même offre ; chaque lancement vise des offres nouvelles.
- Chaque candidature (envoyée ou à faire manuellement) est inscrite dans le Sheet.
- CV adapté à chaque offre, archivé avec ce qui a été envoyé.

## Non-objectifs

- Pas d'exécution planifiée/autonome : l'utilisateur lance, et reste joignable.
- Pas de création de compte sur des sites recruteurs (ATS).
- Pas de relances, pas de suivi des réponses/entretiens (colonnes laissées vides, remplies par l'utilisateur).
- Pas de stockage d'identifiants.
- Pas de contournement technique de détection (empreinte navigateur, etc.) : uniquement un rythme humain.

## Anti-objectifs (échec même si « ça marche »)

- Un CV ou une réponse qui invente une compétence, une expérience ou un diplôme absent des CV sources.
- Postuler deux fois au même poste.
- Postuler à une offre qui viole les critères minimum.
- Faire bannir le compte LinkedIn (cadence trop rapide).
- Une ligne de Sheet fausse ou manquante pour une candidature réellement envoyée.

## Contraintes

- Windows 11, Chrome de l'utilisateur avec l'extension Claude in Chrome (sessions déjà ouvertes).
- Exécution : une session Claude Code qui pilote Chrome via les outils `mcp__claude-in-chrome__*`.
- Sheet : `https://docs.google.com/spreadsheets/d/<sheet.id>` (onglet gid=0). Lisible par lien.
- Domicile : <domicile>.
- Dossier projet : `C:\dev\postuleAuto` (pas encore un dépôt git).

## Approches envisagées

1. **Claude pilote, scripts déterministes autour — retenue.** Claude Code navigue et remplit les formulaires via l'extension ; des scripts Node/TypeScript font le filtrage/score, le dédoublonnage (à partir du CSV du Sheet) et le rendu des CV. L'écriture dans le Sheet et la vérification des trajets passent aussi par le navigateur (voir plus bas). Choisie parce que la difficulté principale est la variété des formulaires (et des questions libres), que seul le pilotage par Claude absorbe sans code par site ; les règles restent exactes car codées.
2. **Script Playwright avec sélecteurs par site** (Chrome en mode debug, API Claude pour score/lettres). Rapide et peu coûteux par lancement, mais code par site et par ATS, cassant à chaque refonte, plus détectable. Écartée.

## Déroulé d'un lancement

1. **Vérification des connexions.** Ouvrir chacun des 5 sites, détecter si l'utilisateur est connecté. Pour les sites déconnectés : notification + ouverture d'une nouvelle fenêtre avec leurs pages de login. Attendre que l'utilisateur dise « ok », revérifier, continuer. (Pas de site ignoré sans son accord.)
2. **Lecture du Sheet** pour la liste des offres déjà traitées.
3. **Recherche large** sur chaque site (mots-clés : back-end PHP/Symfony, développeur back-end, full stack, référent technique / lead dev ; CDI ; Île-de-France, **plus** une recherche « télétravail complet » France entière, dont les offres ne passent que via l'exception 100 % télétravail ≥ 65 k€). Visiométiers (https://visiometiers.com, conseillé par France Travail) est parcouru à chaque lancement mais reste une source secondaire : aucune offre trouvée là n'est un problème. Collecter les offres (titre, société, lieu, contrat, salaire, mode de travail, date de parution, lien, mode de candidature).
4. **Filtrage** (règles dures) puis **score**, garder les 20 meilleures.
5. **Pour chacune** : générer le CV adapté, postuler, écrire la ligne dans le Sheet immédiatement après.
6. **Récapitulatif** en fin de lancement (envoyées, à faire manuellement, échecs, exclusions par motif) + journal JSON du lancement.

En cours de route, toute interruption (déconnexion, captcha, page inattendue) : notification à l'utilisateur, mise en pause de ce site, poursuite sur les autres quand c'est possible.

## Règles de sélection

Toutes les valeurs sont dans `config.yaml`.

### Exclusions dures
- Contrat autre que CDI.
- Trajet en transports > 50 min (calculé vers les locaux ; ignoré si 100 % télétravail).
- Salaire (affiché, sinon estimé) dont la fourchette haute < 45 k€.
- Déjà présente dans le Sheet (même lien, ou même société + même intitulé normalisé), quel que soit son statut.
- Mode de travail :
  - **Hybride** : OK.
  - **100 % sur site** : OK seulement si salaire ≥ 60 k€ **et** trajet ≤ 30 min.
  - **100 % télétravail** : OK seulement si salaire ≥ 65 k€.
  - Mode non précisé : traité comme hybride.

Une offre écartée (ou hors top 20) n'est **pas** notée : elle peut être retenue un autre jour si elle passe les règles.

### Quelle borne de salaire compte
*Choix de Claude :* minimum 45 k€ → borne **haute** de la fourchette ; exceptions 100 % sur site (60 k€) et 100 % télétravail (65 k€) → **milieu** de la fourchette. Un salaire estimé est un chiffre unique.

### Salaire non affiché
Claude estime le salaire à partir du poste (intitulé, séniorité, stack, type d'entreprise : ESN / cabinet / éditeur / startup, localisation). L'estimation sert au filtrage et au score. *Choix de Claude :* pour les exceptions 100 % sur site / 100 % télétravail, l'estimation doit dépasser le seuil d'au moins 5 k€ (prudence, car l'exception repose sur un salaire « attractif »).

### Score (sur 100)
- Poste (30) : back-end expérimenté > référent technique / lead > full stack.
- Stack (25) : PHP/Symfony en tête, puis TS/Node, Vue/Nuxt, Docker/K8s/GCP.
- Salaire (20) : ≥ 50 k€ au maximum, montant croissant ; estimé = légèrement décoté.
- Trajet / mode (15) : hybride préféré ; trajet court mieux noté.
- Fraîcheur (10) : offres récentes d'abord.

## Candidature

- **Sur la plateforme** (LinkedIn candidature simplifiée, Postuler WTTJ / HelloWork / WeLoveDevs / Visiométiers) : faire jusqu'au bout.
- **Redirection vers un site externe** : suivre et postuler si aucun compte n'est requis. Si création de compte requise → ligne Sheet avec Statut « À faire manuellement », sans postuler. Ces offres comptent-elles dans les 20 ? *Choix de Claude :* non, les 20 = candidatures réellement envoyées ; on pioche plus bas dans le classement.
- **Échec en cours de formulaire** (erreur, champ bloquant) : ne pas insister ; ligne Sheet Statut « À faire manuellement » avec la raison dans le journal.
- **Réponses aux formulaires** depuis `profil.yaml`, validé une fois par l'utilisateur : prétentions **50 k€**, disponibilité immédiate, autorisé à travailler en France, anglais bilingue, coordonnées, LinkedIn, etc.
- **Lettre de motivation** : uniquement si exigée. 5–8 lignes, vouvoiement, adaptée à l'offre, fondée uniquement sur les CV sources.
- **Questions libres imprévues** : réponse courte à partir des CV et de l'offre ; aucune invention.

### Rythme
Pauses aléatoires entre actions (ordre de quelques secondes) et entre candidatures (ordre de la minute). Plafonds par site et par lancement dans la config (ex. LinkedIn 15). Valeurs exactes laissées au constructeur.

## CV

- Recréer en HTML/CSS le modèle actuel (les deux PDF dans le dossier : même mise en page, photo, typographie, couleurs). Photo extraite du PDF.
- Données du CV dans un fichier structuré (contenu des deux versions).
- Par offre : partir de la version la plus proche (Back-End PHP/Symfony ou Full Stack/Référent technique), ajuster **titre, accroche, ordre des compétences** selon l'offre. Ne jamais ajouter de contenu absent des sources.
- *Choix de Claude :* le titre peut reprendre le vocabulaire de l'offre s'il est justifié par les sources (« Lead développeur » ou « Développeur back-end senior » OK grâce aux 2 ans de référent et 5 ans d'XP ; « Développeur Java » non, Java n'étant qu'une notion). L'accroche est réécrite librement mais chaque affirmation doit exister dans les CV sources ; un contrôle compare le CV généré aux sources avant envoi.
- **Offres en anglais** : CV, lettre et réponses libres en anglais (niveau élevé de l'utilisateur). Une version anglaise des données du CV est créée une fois par traduction fidèle des sources, puis adaptée par offre selon les mêmes règles. Langue choisie d'après la langue de l'offre.
- Rendu PDF (Chrome headless / Playwright). Nom : `CV_Prenom_Nom_<Intitulé>.pdf`.
- Archivage : `candidatures/AAAA-MM-JJ/<société>_<poste>/` avec le CV envoyé, la lettre éventuelle, et les réponses fournies.

## Google Sheet

Colonnes existantes (ordre conservé) et remplissage :

| Colonne | Valeur |
|---|---|
| Date de parution de l'offre | JJ/MM/AAAA si connue, sinon vide |
| Date d'envoi de la candidature | JJ/MM/AAAA du jour (vide si « À faire manuellement ») |
| Site de l'annonce | ex. `LinkedIn (candidature simplifiée)`, `LinkedIn (site Groupe Genious)`, `Welcome to the Jungle` |
| Poste proposé | intitulé exact de l'offre |
| Type de contrat | `CDI` |
| Nom de la société | `Société (précision, ville)` comme les lignes existantes |
| Réponse, Dates entretien 1-3, Relance | vides |
| Lien de l'offre | URL canonique de l'offre |
| Intitulé résumé | court, ex. `Dev Symfony`, `Fullstack PHP/React` |
| Statut | `Envoyée` ou `À faire manuellement` |
| Salaire affiché | ex. `45-55 k€`, ou `Non indiqué (estimé ~52 k€)` |

Accès, sans rien à installer :
- **Lecture** (dédoublonnage) : export CSV du Sheet par son lien (`/export?format=csv&gid=0`), lisible sans connexion.
- **Écriture** : via Claude in Chrome, dans le Sheet ouvert dans le navigateur de l'utilisateur. Une ligne entière est collée d'un coup en texte séparé par tabulations, dans la première cellule vide de la colonne A, puis Sheets répartit les valeurs. Après chaque ajout, Claude relit le CSV pour vérifier que la ligne est bien présente et alignée. Si ce n'est pas le cas : notification et pause.
- Les lignes sont toujours ajoutées en fin de tableau, jamais modifiées. Dates saisies au format texte JJ/MM/AAAA, comme les lignes existantes.

## Trajet

Pas d'API ni de clé. Deux niveaux :
1. **Estimation par Claude** du trajet en transports depuis le domicile (lignes proches du domicile) vers l'adresse des locaux. Elle suffit pour les cas évidents.
2. **Vérification sur Google Maps dans Chrome** (itinéraire transports, arrivée un jour de semaine à 9 h) quand l'estimation tombe entre 40 et 60 min, ou quand l'offre est 100 % sur site et que l'estimation est ≤ 40 min (pour la règle des 30 min). Le chiffre de Google Maps fait foi.

Si l'adresse précise est inconnue, utiliser la ville ou l'arrondissement. Résultats mis en cache par adresse ; la source (estimé / Google Maps) est notée dans le journal.

## Navigateur et fenêtre

- Le navigateur est **Brave**, avec l'extension Claude, qui pilote Brave comme Chrome. Dans ce document, « Chrome » désigne ce Brave.
- Au début de chaque lancement, le programme ouvre **une nouvelle fenêtre Brave** dédiée (groupe d'onglets de l'extension) et fait tout son travail dedans : vérification des connexions, recherches, candidatures, Sheet, Google Maps. Les pages de login à rouvrir après une déconnexion s'ouvrent dans une autre fenêtre.
- À la fin, la fenêtre **n'est jamais fermée** par le programme, et ses onglets non plus. l'utilisateur la ferme lui-même.
- Le programme ne touche pas aux autres fenêtres ni aux autres onglets de l'utilisateur.

## Connexions et identifiants

Aucun identifiant stocké ni transmis. Déconnexion = notification + pages de login ouvertes, l'utilisateur se connecte (gestionnaire de mots de passe Chrome), puis dit « ok ».

## Structure proposée

```
postuleAuto/
  .claude/commands/postule.md   # procédure du lancement pour Claude
  config.yaml                   # seuils, mots-clés, plafonds, rythme
  profil.yaml                   # réponses types aux formulaires
  cv/                           # modèle HTML/CSS, données, photo
  scripts/                      # TS : score, dedup (CSV du Sheet), rendu CV
  candidatures/                 # archives par jour
  logs/                         # journal JSON par lancement
  cache/                        # trajets déjà calculés par adresse
```

## Laissé au constructeur

- Détection « connecté / déconnecté » par site.
- Mots-clés et URLs de recherche exactes par site, nombre de pages parcourues.
- Valeurs précises de pauses et plafonds.
- Normalisation des intitulés pour le dédoublonnage.
- Mécanisme de notification (Windows / Claude Code).
- Méthode d'estimation du salaire (barème interne ou raisonnement Claude), tant qu'elle est notée dans le journal.
