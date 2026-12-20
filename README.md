# FRIO CAFÉTÉRIA : carte QR

Carte en ligne : https://nasmo-elite.github.io/frio/ (dépôt `nasmo-elite/frio`)

Site statique en français, arabe et anglais. Le client choisit dans la carte, remplit un panier et montre l'écran au serveur : rien n'est envoyé. Les cartes QR imprimées ouvrent cette adresse, donc ne pas renommer le dépôt. L'ancienne adresse, https://elfatherdz.github.io/frio-menu/, garde l'ancienne carte.

## Prix et disponibilité : la page Admin

https://nasmo-elite.github.io/frio/admin.html (aucun lien depuis la carte). Le propriétaire y change les prix et Disponible / Épuisé. La page écrit dans `catalog.js` de ce dépôt avec l'API GitHub, et la carte suit en une à deux minutes.

- **Protection** : c'est GitHub qui refuse toute écriture sans clé valable. La clé est un « fine-grained token » du compte `nasmo-elite`, limité au dépôt `frio`, permission `Contents : Read and write`. Elle reste dans le téléphone du propriétaire : ne jamais l'écrire dans un fichier. Un mot de passe vérifié en JavaScript ne protégerait rien, le site est public.
- **Clé perdue, téléphone volé ou clé expirée** : la supprimer sur https://github.com/settings/personal-access-tokens puis en créer une autre, la page de connexion explique comment.
- **Grouper les changements** : GitHub Pages accepte environ dix mises en ligne par heure.
- **Publier depuis l'ordinateur** : `tools/publish.sh` garde les prix et la disponibilité du site, même si `catalog.js` est plus ancien ici. Pour un produit déjà en ligne, ces deux champs se changent donc seulement dans la page Admin.

## Modifier le reste de la carte

Toutes les données sont dans `catalog.js`, un produit par ligne (garder cette forme, la page Admin en dépend).

1. Modifier `name`, `description` (les trois langues, ou `null`) ou ajouter un produit avec son `priceDZD` (nombre entier) et `available`.
2. Dans `index.html` et `admin.html`, augmenter le numéro `?v=` des fichiers, pour que les téléphones chargent la nouvelle version.
3. Lancer `node tests/catalog-validation.mjs`.
4. Enregistrer un commit, puis lancer `sh tools/publish.sh` (`--essai` montre les fichiers sans rien envoyer).

Le test compare les noms à `docs/reference/catalogue-section-6.md`. Les prix de cette référence sont ceux de l'ouverture : un écart est signalé sans faire échouer le test.

- **Instagram et Facebook** : mettre l'adresse complète dans `social`, en haut de `catalog.js`. Tant que la valeur est `null`, le bouton n'apparaît pas.
- **Remplacer une photo** : nommer la nouvelle `<ID>.webp` (carrée, par exemple `MOJ-003.webp`), puis lancer `python tools/import_photos.py DOSSIER` (opencv-python requis). Le fond est assombri et la vignette refaite en même temps ; `--tel-quel` garde le fond.
- **Ajouter une catégorie préparée** (Boissons fraîches, FRIO Signature) : ajouter ses produits validés et un `cover`, passer `active` à `true` et adapter les nombres attendus dans le test.

## Fichiers

- `index.html`, `styles.css`, `app.js` : l'application (accueil, catégories, fiches, panier, favoris, Plus)
- `admin.html`, `admin.css`, `admin.js` : l'espace propriétaire
- `catalog.js` : noms, prix, catégories, photos et liens
- `assets/products`, `assets/thumbs` : photos des fiches et vignettes de la liste
- `tools/serve.mjs` : aperçu local
- `tools/import_photos.py` : import des photos et vignettes
- `tests/` : contrôles du catalogue, essai de la carte au navigateur, essai de l'Admin avec un faux GitHub
- `docs/reference` : référence des noms et des prix
- `tools/publish.sh` : mise en ligne
