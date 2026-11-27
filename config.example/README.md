# Modèles de configuration

Les mêmes fichiers que `config/`, avec toutes les clés et des valeurs vides. Ils ne sont **pas chargés** par l'application.

Deux usages :

- **Partir de zéro** : copier ces fichiers dans `config/` (à la place des valeurs par défaut) et tout remplir.
- **Changer quelques valeurs** : copier seulement les blocs voulus dans `perso/config.yaml`. Le reste vient de `config/`.

`npx tsx src/cli/plan.ts` valide la config et nomme la clé fautive s'il y a une erreur.
