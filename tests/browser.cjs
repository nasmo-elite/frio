// Essaie la carte dans un vrai navigateur (Microsoft Edge), en local.
// Usage : NODE_PATH=<dossier contenant playwright-core> node tests/browser.cjs [--shots DOSSIER]   (Node 20 ou plus)
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const catalogText = readFileSync(path.join(root, 'catalog.js'), 'utf8');
const products = JSON.parse(catalogText.split('window.FRIO_CATALOG =')[1].trim().replace(/;$/, '')).products;
// Les noms viennent de la référence ; les prix de catalog.js, car le propriétaire les change.
const reference = [...readFileSync(path.join(root, 'docs/reference/catalogue-section-6.md'), 'utf8')
  .matchAll(/^\| ([A-Z]{3}-\d{3}) \| (.+?) \| (.+?) \| (.+?) \| \d+ \| .+? \|\r?$/gm)]
  .map(([, id, fr, en, ar]) => ({ id, fr, en, ar, price: String(products.find((p) => p.id === id).priceDZD) }));
const priceOf = (id) => Number(reference.find((r) => r.id === id).price);
const SIZES = [[320, 640], [390, 844], [768, 1024], [1366, 768]];

let failed = 0;
let passed = 0;
function check(label, ok, detail) {
  if (ok) { passed += 1; return; }
  failed += 1;
  console.log(`ECHEC ${label}${detail === undefined ? '' : ` : ${JSON.stringify(detail)}`}`);
}
// Dans la page : rien ne dépasse de l'écran, aucun texte coupé, aucune cible trop petite.
const layout = () => {
  const small = [...document.querySelectorAll('button, a, select')].filter((e) => {
    const b = e.getBoundingClientRect();
    return b.width && (b.width < 40 || b.height < 40);
  });
  const cut = [...document.querySelectorAll('h1, h2, strong, .cta, .pill, .card span, .dock a span, .perks li, .stock, .desc, .show, .ask')]
    .filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1);
  return {
    over: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
    small: small.map((e) => e.outerHTML.slice(0, 70)), cut: cut.map((e) => e.textContent.slice(0, 40)),
  };
};
const clean = (l) => !l.over && !l.small.length && !l.cut.length;

(async () => {
  const { serve } = await import(pathToFileURL(path.join(root, 'tools/serve.mjs')));
  const server = await serve(4199);
  const url = 'http://localhost:4199/frio-menu/';
  const browser = await chromium.launch({ channel: 'msedge' });

  // Une page par taille d'écran, en parallèle : elles ne partagent rien.
  const sizes = SIZES.map(async ([width, height]) => {
    const at = (label) => `${width}x${height} ${label}`;
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: width < 800, reducedMotion: 'reduce', deviceScaleFactor: 2 });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const page = await context.newPage();
    const problems = [];
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) problems.push(m.text()); });
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('requestfailed', (r) => problems.push(`échec ${r.url()}`));
    page.on('request', (r) => { if (!r.url().startsWith(url)) problems.push(`externe ${r.url()}`); });
    page.on('response', (r) => { if (r.status() >= 400) problems.push(`${r.status()} ${r.url()}`); });
    const shot = async (name) => {
      if (!shots) return;
      await page.waitForFunction(() => [...document.images].every((i) => i.complete || i.loading === 'lazy'));
      await page.screenshot({ path: path.join(shots, `${name}-${width}.png`) });
    };
    const go = async (hash) => { await page.evaluate((h) => { location.hash = h; }, hash); await page.waitForTimeout(40); };
    const hash = () => page.evaluate(() => location.hash || '#/');
    const ids = () => page.$$eval('[data-row]', (els) => els.map((e) => e.dataset.row));
    const badge = () => page.evaluate(() => [...new Set([...document.querySelectorAll('[data-cart-count]')].map((e) => e.textContent))].join());
    const find = async (text) => { await page.fill('#search', text); return ids(); };

    // Les trois langues : noms, prix, sens de lecture, mise en page de chaque page
    await page.goto(url);
    for (const lang of ['fr', 'ar', 'en']) {
      await go('#/');
      await page.selectOption('[data-lang-select]', lang);
      const doc = await page.evaluate(() => [document.documentElement.lang, document.documentElement.dir].join());
      check(at(`${lang} : sens de lecture`), doc === `${lang},${lang === 'ar' ? 'rtl' : 'ltr'}`, doc);
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot(`accueil-${lang}`);
      for (const view of ['#/', '#/menu', '#/c/mojitos', '#/p/CRE-006', '#/panier', '#/favoris', '#/plus']) {
        await go(view);
        const l = await page.evaluate(layout);
        check(at(`${lang} : mise en page ${view}`), clean(l), l);
      }
      await go('#/menu');
      const rows = await page.$$eval('[data-row]', (els) => els.map((e) => ({
        id: e.dataset.row, name: e.querySelector('strong').textContent, price: e.querySelector('.price bdi').textContent, currency: e.querySelector('.price').textContent.split(' ')[1],
      })));
      check(at(`${lang} : 63 produits`), rows.length === 63, rows.length);
      const wrong = reference.filter((r) => { const x = rows.find((y) => y.id === r.id); return !x || x.name !== r[lang] || x.price !== r.price || x.currency !== (lang === 'ar' ? 'دج' : 'DA'); });
      check(at(`${lang} : noms et prix affichés`), !wrong.length, wrong);
      // Les 63 fiches
      const pages = await page.evaluate(async ([list, source]) => {
        const measure = new Function(`return (${source})()`);
        const out = [];
        for (const id of list) {
          await new Promise((ok) => { addEventListener('popstate', () => ok(), { once: true }); location.hash = `#/p/${id}`; });
          out.push([id, `${document.querySelector('h1').textContent}|${document.querySelector('.pill bdi').textContent}`, measure()]);
        }
        return out;
      }, [reference.map((r) => r.id), layout.toString()]);
      const bad = pages.filter(([, text, l], i) => text !== `${reference[i][lang]}|${reference[i].price}` || !clean(l));
      check(at(`${lang} : 63 fiches`), pages.length === 63 && !bad.length, bad.slice(0, 3));
    }
    await page.reload();
    check(at('langue retenue'), await page.evaluate(() => document.documentElement.lang) === 'en');
    await go('#/plus');
    check(at('pas de bouton réseau social sans adresse'), !(await page.$('.more a')));
    await page.click('[data-lang="fr"]');
    check(at('langue depuis la page Plus'), await page.evaluate(() => document.documentElement.lang) === 'fr');
    await shot('plus');

    // Catégories, flèche de retour et catégorie suivante
    await page.goto('about:blank');
    await page.goto(url);
    const cats = await page.$$eval('.card', (els) => els.map((e) => e.getAttribute('href')));
    check(at('10 catégories'), cats.length === 10, cats.length);
    let seen = [];
    for (const href of cats) {
      await page.click(`.card[href="${href}"]`);
      const list = await ids();
      seen = seen.concat(list);
      check(at(`${href} : ouverte en haut de page`), list.length > 0 && await hash() === href && await page.evaluate(() => scrollY === 0));
      await page.click('[data-back]');
      await page.waitForFunction(() => document.body.dataset.view === 'home');
      check(at(`${href} : retour, catégorie retrouvée`), await page.evaluate(() => document.activeElement.getAttribute('href')) === href);
    }
    check(at('chaque produit dans une seule catégorie'), seen.length === 63 && new Set(seen).size === 63, seen.length);
    await page.click(`.card[href="${cats[9]}"]`);
    await page.click('.next');
    check(at('la dernière catégorie mène à la première'), await hash() === cats[0], await hash());

    // Toutes les photos se chargent
    await go('#/menu');
    await page.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 20)); } });
    await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 8000 }).catch(() => {});
    const broken = await page.$$eval('img', (els) => els.filter((i) => !i.naturalWidth).map((i) => i.src));
    check(at('photos chargées'), !broken.length, broken);

    // Retour du téléphone : même endroit dans la liste
    await page.locator('[data-row="MAT-003"] a').scrollIntoViewIfNeeded();
    const before = await page.evaluate(() => scrollY);
    await page.click('[data-row="MAT-003"] a');
    check(at('fiche ouverte'), await hash() === '#/p/MAT-003' && before > 0);
    await page.goBack();
    await page.waitForTimeout(60);
    const after = await page.evaluate(() => scrollY);
    check(at('Retour du téléphone : même endroit'), await hash() === '#/menu' && Math.abs(after - before) < 3, [before, after]);

    // Recherche
    await go('#/');
    let r = await find('Mojito fraise');
    check(at('recherche « Mojito fraise »'), r[0] === 'MOJ-003', r);
    r = await find('CREPE speciale');
    check(at('recherche sans accent'), r[0] === 'CRE-006', r);
    r = await find('فراولة');
    check(at('recherche en arabe'), ['MOJ-003', 'MAT-003', 'MIL-002'].every((id) => r.includes(id)), r);
    const { price } = reference[0];
    r = await find(price);
    check(at('recherche par prix'), r.slice().sort().join() === reference.filter((x) => x.price === price).map((x) => x.id).sort().join(), r);
    await find('matcha');
    await shot('recherche');
    await page.click('[data-row="MAT-003"] a');
    await page.click('[data-back]');
    await page.waitForFunction(() => document.body.dataset.view === 'home');
    check(at('la recherche est gardée au retour'), await page.inputValue('#search') === 'matcha' && (await ids()).includes('MAT-003'));
    r = await find('<b>pizza');
    check(at('recherche sans résultat'), !r.length && await page.isVisible('.blank') && !(await page.$('.blank b')), r);
    await page.click('[data-clear]');
    check(at('recherche effacée'), (await page.$$('.card')).length === 10 && !(await page.isVisible('[data-clear]')));

    // Panier
    await go('#/panier');
    check(at('panier vide'), await page.isVisible('.blank') && await badge() === '0');
    await shot('panier-vide');
    await go('#/c/mojitos');
    await page.click('[data-add="MOJ-003"]');
    await page.click('[data-add="MOJ-003"]');
    check(at('+ dans la liste'), await badge() === '2' && await page.innerText('[data-add="MOJ-003"]') === '2' && await page.$('[data-row="MOJ-003"].in') !== null);
    await shot('liste');
    await go('#/p/GAU-003');
    await page.click('[data-quantity="-1"]');
    check(at('quantité minimale 1'), await page.innerText('#quantity') === '1');
    await page.click('[data-quantity="1"]');
    await page.click('[data-quantity="1"]');
    await page.click('[data-buy]');
    await shot('fiche');
    await go('#/panier');
    const total = async () => Number(await page.innerText('.total bdi'));
    check(at('total du panier'), await total() === 2 * priceOf('MOJ-003') + 3 * priceOf('GAU-003') && await badge() === '5', await total());
    await page.reload();
    check(at('panier gardé après rechargement'), await badge() === '5');
    await shot('panier');
    await page.click('[data-line="MOJ-003"][data-by="-1"]');
    check(at('retirer un'), await total() === priceOf('MOJ-003') + 3 * priceOf('GAU-003'), await total());
    await page.click('[data-line="MOJ-003"][data-by="-1"]');
    check(at('à zéro, la ligne disparaît'), (await page.$$('.lines li')).length === 1);
    await page.click('[data-empty]');
    check(at('panier vidé'), await page.isVisible('.blank') && await badge() === '0');
    await page.evaluate(() => localStorage.setItem('frio-menu:cart', JSON.stringify({ at: Date.now() - 5 * 3600e3, items: [['MOJ-003', 2]] })));
    await page.reload();
    check(at('panier de la veille oublié'), await badge() === '0', await badge());

    // Favoris et partage
    await go('#/p/MAT-003');
    await page.click('[data-fav]');
    await page.click('[data-share]');
    await page.waitForTimeout(80);
    const copied = await page.evaluate(() => (navigator.share ? null : navigator.clipboard.readText()));
    check(at('partage : lien du produit'), copied === null || copied === `${url}#/p/MAT-003`, copied);
    await page.reload();
    check(at('favori gardé'), await page.getAttribute('[data-fav]', 'aria-pressed') === 'true');
    await go('#/favoris');
    check(at('page Favoris'), (await ids()).join() === 'MAT-003', await ids());
    await go('#/p/MAT-003');
    await page.click('[data-fav]');
    await go('#/favoris');
    check(at('favori retiré'), !(await ids()).length && await page.isVisible('.blank'));

    // Liens directs, adresse inconnue, clavier
    await page.goto('about:blank');
    await page.goto(`${url}#/p/GAU-001`);
    await page.click('[data-back]');
    check(at('lien direct : la flèche mène à la catégorie'), await hash() === '#/c/gaufres', await hash());
    await page.goto('about:blank');
    await page.goto(`${url}#/p/INCONNU`);
    check(at('produit inconnu : accueil'), (await page.$$('.card')).length === 10);
    await page.focus('.card[href="#/c/gaufres"]');
    await page.keyboard.press('Enter');
    check(at('au clavier'), await hash() === '#/c/gaufres' && await page.evaluate(() => document.activeElement.tagName) === 'H1');
    check(at('console et réseau'), !problems.length, problems);
    await context.close();
  });

  const change = (id, from, to, text = catalogText) => text.split('\n').map((l) => (l.includes(`"id": "${id}"`) ? l.replace(from, to) : l)).join('\n');

  // Le téléphone a gardé l'ancien catalog.js : la carte reprend les prix du site, sans rechargement. Sans réseau, elle reste ouverte.
  const refreshed = [true, false].map(async (online) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const fresh = change('MOJ-003', /"available": true/, '"available": false', change('MOJ-002', /"priceDZD": \d+/, '"priceDZD": 12345'));
    let now = catalogText;
    await page.route('**/catalog.js*', (route) => {
      if (route.request().resourceType() === 'script') return route.fulfill({ contentType: 'text/javascript', body: catalogText });
      return online ? route.fulfill({ contentType: 'text/javascript', body: now }) : route.abort();
    });
    await page.addInitScript(() => localStorage.setItem('frio-menu:cart', JSON.stringify({ at: Date.now(), items: [['MOJ-002', 2], ['MOJ-003', 1]] })));
    await page.goto(`${url}#/panier`);
    const before = await page.innerText('.total bdi');
    check(`prix du moment (réseau ${online}) : au départ, ceux du téléphone`, before === String(2 * priceOf('MOJ-002') + priceOf('MOJ-003')), before);
    now = fresh;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(300);
    const after = await page.innerText('.total bdi');
    check(`prix du moment (réseau ${online}) : total`, after === (online ? '24690' : before), after);
    await page.evaluate(() => { location.hash = '#/'; });
    await page.fill('#search', '12345');
    const found = await page.$$eval('[data-row]', (els) => els.map((e) => e.dataset.row).join());
    check(`prix du moment (réseau ${online}) : recherche`, found === (online ? 'MOJ-002' : ''), found);
    await page.close();
  });

  // Un produit épuisé : impossible à ajouter, retiré d'un panier déjà rempli.
  const soldOut = (async () => {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.route('**/catalog.js*', async (route) => {
      await route.fulfill({ contentType: 'text/javascript', body: change('MOJ-001', '"available": true', '"available": false') });
    });
    await page.addInitScript(() => localStorage.setItem('frio-menu:cart', JSON.stringify({ at: Date.now(), items: [['MOJ-001', 1], ['MOJ-002', 1]] })));
    await page.goto(`${url}#/c/mojitos`);
    check('épuisé : dans la liste', await page.innerText('[data-row="MOJ-001"] .stock') === 'Épuisé' && await page.isDisabled('[data-add="MOJ-001"]'));
    check('épuisé : retiré du panier', await page.innerText('.dock [data-cart-count]') === '1');
    await page.click('[data-row="MOJ-001"] a');
    check('épuisé : sur la fiche', await page.isDisabled('[data-buy]'));
    await page.close();
  })();

  // Stockage bloqué, puis ouverture directe du fichier
  const degraded = [['stockage bloqué', url], ['fichier ouvert sans serveur', pathToFileURL(path.join(root, 'index.html')).href]].map(async ([label, target]) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new Error('bloqué'); } }));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(target);
    await page.selectOption('[data-lang-select]', 'ar');
    await page.click('.card[href="#/c/gaufres"]');
    await page.click('[data-add="GAU-002"]');
    await page.click('[data-row="GAU-002"] a');
    await page.click('[data-back]');
    await page.waitForFunction(() => document.body.dataset.view === 'category', null, { timeout: 3000 }).catch(() => {});
    check(label, await page.evaluate(() => location.hash) === '#/c/gaufres' && await page.innerText('.dock [data-cart-count]') === '1' && !errors.length, errors);
    await context.close();
  });

  await Promise.all([...sizes, soldOut, ...refreshed, ...degraded]);
  await browser.close();
  server.close();
  console.log(`${passed} contrôles réussis, ${failed} en échec`);
  process.exit(failed ? 1 : 0);
})();
