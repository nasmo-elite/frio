# FRIO CAFÉTÉRIA : carte QR

Carte en ligne : https://nasmo-elite.github.io/frio/ (dépôt `nasmo-elite/frio`)

Site statique en français, arabe et anglais. Le client choisit dans la carte, remplit un panier et montre l'écran au serveur : rien n'est envoyé. Les cartes QR imprimées ouvrent cette adresse, donc ne pas renommer le dépôt. L'ancienne adresse, https://elfatherdz.github.io/frio-menu/, garde l'ancienne carte.

## Modifier la carte

Toutes les données sont dans `catalog.js`, un produit par ligne.

1. Modifier `priceDZD` (nombre entier), `name`, `description` (les trois langues, ou `null`) ou `available` (`false` affiche « Épuisé » et bloque l'ajout au panier).
2. Dans `index.html`, augmenter le numéro `?v=` des trois fichiers, pour que les téléphones chargent la nouvelle version.
3. Lancer `node tests/catalog-validation.mjs`.
4. Enregistrer un commit, puis lancer `sh tools/publish.sh` (`--essai` montre les fichiers sans rien envoyer).

Le test compare la carte à `docs/reference/catalogue-section-6.md`. Pour un changement de prix voulu, modifier aussi cette référence.

- **Instagram et Facebook** : mettre l'adresse complète dans `social`, en haut de `catalog.js`. Tant que la valeur est `null`, le bouton n'apparaît pas.
- **Remplacer une photo** : nommer la nouvelle `<ID>.webp` (carrée, par exemple `MOJ-003.webp`), puis lancer `python tools/import_photos.py DOSSIER` (opencv-python requis). Le fond est assombri et la vignette refaite en même temps ; `--tel-quel` garde le fond.
- **Ajouter une catégorie préparée** (Boissons fraîches, FRIO Signature) : ajouter ses produits validés et un `cover`, passer `active` à `true` et adapter les nombres attendus dans le test.

## Fichiers

- `index.html`, `styles.css`, `app.js` : l'application (accueil, catégories, fiches, panier, favoris, Plus)
- `catalog.js` : noms, prix, catégories, photos et liens
- `assets/products`, `assets/thumbs` : photos des fiches et vignettes de la liste
- `tools/serve.mjs` : aperçu local
- `tools/import_photos.py` : import des photos et vignettes
- `tests/` : contrôles du catalogue et essai au navigateur
- `docs/reference` : référence des noms et des prix
- `tools/publish.sh` : mise en ligne
