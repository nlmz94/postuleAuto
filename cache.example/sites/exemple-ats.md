---
id: exemple-ats
hosts: [exemple-ats.example]
verifie: 2026-12-01
---
# Exemple ATS (fictif)

Formulaire : `https://<societe>.exemple-ats.example/jobs/<id>/apply`, sans compte, pas de captcha.

Champs habituels :
- Prénom, Nom, E-mail, Téléphone (indicatif +33 déjà choisi).
- CV : champ fichier direct (`file_upload` sur l'input).
- Disponibilité : liste personnalisée ; cliquer le widget visible, pas le `<select>` caché.
- Prétentions : texte libre en K€.

Pièges :
- Une case « politique de confidentialité » obligatoire en bas de page.
- Le bouton d'envoi reste grisé tant que le CV n'est pas chargé.

Confirmation : bandeau vert « Candidature envoyée ».
Date de première publication : ligne « Publiée le » sous le titre.
