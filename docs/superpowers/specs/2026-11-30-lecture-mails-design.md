# Lecture des réponses par mail et mise à jour du Statut

Date : 2026-11-30. Taille : petit chantier (conception courte).

## Intention

Les recruteurs répondent par mail (accusés de réception, refus, propositions d'entretien). Trier ces mails à la main prend du temps. On veut une commande, lancée dans Claude Code comme `/postule`, qui lit les **mails non lus** de `nael@naelmezdari.fr`, les classe et met à jour **uniquement la colonne « Statut »** de la candidature concernée dans le Google Sheet.

## Objectifs / non-objectifs / anti-objectifs

- Objectifs : lire les non lus (INBOX) via Proton Mail Bridge ; retrouver la ligne du Sheet ; classer avec le modèle (Claude, dans la session) ; écrire le nouveau statut ; marquer le mail comme lu une fois traité.
- Non-objectifs (pour l'instant) : calendrier (rendez-vous) ; colonnes « Réponse », « Date entretien 1/2/3 », « Date de relance » ; réponse aux mails ; lancement automatique planifié.
- Anti-objectifs : accès à autre chose que cette adresse ; envoi, suppression ou déplacement de mails ; écriture d'autres colonnes du Sheet ; statut écrit sur une mauvaise ligne ; corps des mails conservé dans le dépôt ou les journaux.

## Contraintes

- Accès IMAP en lecture via Bridge, mode adresses séparées, identifiants dans `perso/mail.yaml` (hors git). Bridge doit tourner.
- Le Sheet s'écrit par le navigateur (zone de nom + saisie), comme `/postule` ; il se relit par l'export CSV (`fetchSheetCsv`, `parseSheetCsv`).
- Seule modification autorisée dans la boîte : le drapeau « lu » (`\Seen`).

## Approches

- **A. Commande `/mails` dans Claude Code (choisie).** Un script récupère les non lus ; Claude classe et écrit le Statut via le navigateur. Aucune clé d'API ; réutilise l'existant. Lancement manuel.
- B. Script autonome (API Claude + API Google Sheets, compte de service). Planifiable, mais deux accès à créer et protéger. Écarté.
- Calendrier Proton : pas d'API ni de CalDAV ; reporté.

## Conception

1. **`src/cli/mails.ts fetch`** : connexion IMAP (STARTTLS, certificat local de Bridge accepté), `SEARCH UNSEEN` dans INBOX, lecture avec `BODY.PEEK` (ne marque rien comme lu). Sortie : fichier JSON temporaire dans le dossier de travail de la session, avec pour chaque mail `uid`, expéditeur (nom, adresse, domaine), date, objet, texte brut (HTML converti en texte, tronqué à ~4 000 caractères). Le fichier est supprimé en fin de commande.
2. **`src/cli/mails.ts seen <uid…>`** : pose `\Seen` sur ces UID, rien d'autre.
3. **`src/cli/sheet-find.ts`** : lit le Sheet (CSV) et liste les candidatures (ligne, société, poste, site, URL, statut actuel) pour permettre le rapprochement ; option `--json`.
4. **Skill `/mails`** (`.claude/commands/mails.md`) : pour chaque mail, Claude :
   - rapproche le mail d'une ligne (société, domaine de l'expéditeur, intitulé du poste, plateforme ATS) ; si aucune ligne sûre → ne rien écrire, laisser le mail **non lu**, le signaler ;
   - classe parmi les statuts (ci-dessous) ; mail sans rapport avec une candidature (publicité, alerte d'offres) → marqué lu, signalé « ignoré » ;
   - n'écrit que si le nouveau statut fait **avancer** la candidature (ordre ci-dessous) ; jamais de retour en arrière (ex. un accusé arrivé après un refus ne remplace pas « Refusée ») ;
   - écrit la cellule Statut via la zone de nom (lettre de colonne calculée depuis `sheet.columns`), vérifie par CSV, puis `mails.ts seen <uid>` ;
   - journalise (`log.ts`) : uid, société, ligne, ancien → nouveau statut, sans le contenu du mail.
   - Récapitulatif : mails traités, statuts changés, mails non rapprochés (restés non lus), ignorés.
5. **Statuts** ajoutés à `config/sheet.yaml` (`sheet.statuses`), dans l'ordre de progression :
   `Envoyée` / `À faire manuellement` → `Accusé de réception` → `Demande d'infos` → `Entretien` → `Offre reçue` ; `Refusée` est final (remplace tout sauf `Offre reçue`).

## Laissé au constructeur (mes choix, à vérifier)

- Bibliothèques : `imapflow` (IMAP) et `mailparser` (décodage MIME, HTML → texte) plutôt qu'un client IMAP écrit à la main.
- Tests vitest pour : choix de la lettre de colonne, règle de progression des statuts, extraction du texte d'un mail (fixtures), filtrage UNSEEN simulé.
- Libellés exacts des statuts modifiables dans `perso/config.yaml`.
