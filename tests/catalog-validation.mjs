// Compare catalog.js à la section 6 du cahier des charges (copie dans docs/reference).
// Usage : node tests/catalog-validation.mjs
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(path.join(root, f), 'utf8');
const json = read('catalog.js').split('window.FRIO_CATALOG =')[1].trim().replace(/;$/, '');
const catalog = JSON.parse(json);
const reference = [...read('docs/reference/catalogue-section-6.md')
  .matchAll(/^\| ([A-Z]{3}-\d{3}) \| (.+?) \| (.+?) \| (.+?) \| (\d+) \| (.+?) \|\r?$/gm)]
  .map(([, id, fr, en, ar, price, photo]) => ({ id, fr, en, ar, price: Number(price), photo }));

let failed = 0;
function check(label, problems) {
  const list = Array.isArray(problems) ? problems : problems ? [] : ['condition fausse'];
  console.log(`${list.length ? 'ECHEC' : 'OK   '} ${label}`);
  list.forEach((p) => console.log('      - ' + p));
  if (list.length) failed += 1;
}

const { products, categories } = catalog;
const byId = new Map(products.map((p) => [p.id, p]));
const expected = { gaufres: 5, crepes: 6, pancakes: 6, desserts: 12, mojitos: 6, milkshakes: 7, 'iced-tea': 2, matcha: 6, 'iced-coffee': 2, 'hot-drinks': 11, ready: 0, signature: 0 };
// Les cinq visuels ambigus ont été validés par le propriétaire le 20 décembre 2026.
const toConfirm = [];

check('référence section 6 : 63 lignes lues', reference.length === 63);
check('63 produits', products.length === 63);
check('63 identifiants uniques', byId.size === 63);
check('mêmes produits, dans le même ordre', reference.filter((r, i) => products[i]?.id !== r.id).map((r) => r.id));
// La section 6 donne les prix d'ouverture. Depuis, le propriétaire les change dans admin.html : un écart est signalé, pas refusé.
reference.filter((r) => byId.get(r.id)?.priceDZD !== r.price)
  .forEach((r) => console.log(`INFO  ${r.id} : ${byId.get(r.id)?.priceDZD} DA, ${r.price} DA à l'ouverture`));
check('un produit par ligne, prix puis disponibilité (admin.js et publish.sh en dépendent)', products.filter((p) => json.split('\n')
  .filter((l) => l.includes(`"id": "${p.id}"`) && l.includes(`"priceDZD": ${p.priceDZD},`) && l.includes(`"available": ${p.available},`)).length !== 1).map((p) => p.id));
check('noms FR / EN / AR identiques à la section 6', reference.filter((r) => {
  const n = byId.get(r.id)?.name;
  return !n || n.fr !== r.fr || n.en !== r.en || n.ar !== r.ar;
}).map((r) => r.id));
check('prix entiers et positifs', products.filter((p) => !Number.isInteger(p.priceDZD) || p.priceDZD <= 0).map((p) => p.id));
check('12 catégories, dont 10 actives', categories.length === 12 && categories.filter((c) => c.active).length === 10);
check('ready et signature : inactives et vides', ['ready', 'signature'].filter((id) =>
  categories.find((c) => c.id === id)?.active !== false || products.some((p) => p.categoryId === id)));
check('répartition 5+6+6+12+6+7+2+6+2+11', Object.entries(expected)
  .filter(([id, n]) => products.filter((p) => p.categoryId === id).length !== n).map(([id]) => id));
check('aucun produit hors catégorie', products.filter((p) => !(p.categoryId in expected)).map((p) => p.id));
check('seuls les produits non validés (aucun à ce jour) sont « à confirmer », sans photo', products
  .filter((p) => toConfirm.includes(p.id) !== (p.imageStatus === 'to-confirm' && p.needsReview && p.image === null)).map((p) => p.id));
check('photo présente si et seulement si statut « illustrative »', products
  .filter((p) => (p.image !== null) !== (p.imageStatus === 'illustrative')).map((p) => p.id));
check('photos : fichier local présent, nommé selon l’identifiant', products.filter((p) => p.image
  && (p.image !== `assets/products/${p.id.toLowerCase()}.webp` || !existsSync(path.join(root, p.image)))).map((p) => p.id));
check('vignette présente pour chaque photo', products.filter((p) => p.image
  && !existsSync(path.join(root, p.image.replace('/products/', '/thumbs/')))).map((p) => p.id));
check('photo de couverture : un produit de la catégorie', categories.filter((c) => c.active && byId.get(c.cover)?.categoryId !== c.id).map((c) => c.id));
check('liens sociaux : adresse https ou null', Object.entries(catalog.social).filter(([, v]) => v !== null && !/^https:\/\/\S+$/.test(v)).map(([k]) => k));
check('aucun ingrédient, allergène ou badge non validé', products
  .filter((p) => p.ingredients !== null || p.allergens !== null || p.tags.length).map((p) => p.id));
check('disponibilité : true ou false', products.filter((p) => typeof p.available !== 'boolean').map((p) => p.id));
check('description : absente, ou écrite dans les trois langues', products
  .filter((p) => p.description !== null && !['fr', 'ar', 'en'].every((l) => p.description?.[l]?.trim())).map((p) => p.id));

console.log(failed ? `\n${failed} contrôle(s) en échec` : '\nTous les contrôles du catalogue passent');
process.exit(failed ? 1 : 0);
