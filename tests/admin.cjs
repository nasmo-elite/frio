// Essaie admin.html dans un vrai navigateur (Microsoft Edge), avec un faux GitHub : aucune vraie clé, rien n'est envoyé.
// Usage : NODE_PATH=<dossier contenant playwright-core> node tests/admin.cjs [--shots DOSSIER]   (Node 20 ou plus)
const path = require('node:path');
const { readFileSync } = require('node:fs');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const catalogText = readFileSync(path.join(root, 'catalog.js'), 'utf8');
const parse = (text) => JSON.parse(text.split('window.FRIO_CATALOG =')[1].trim().replace(/;$/, ''));
const opening = (id) => parse(catalogText).products.find((p) => p.id === id);
const line = (text, id) => text.split('\n').find((l) => l.includes(`"id": "${id}"`));
const GOOD = 'github_pat_faux_pour_les_tests';

let failed = 0;
let passed = 0;
function check(label, ok, detail) {
  if (ok) { passed += 1; return; }
  failed += 1;
  console.log(`ECHEC ${label}${detail === undefined ? '' : ` : ${JSON.stringify(detail)}`}`);
}

// Le faux dépôt : mêmes réponses que l'API « contents » de GitHub, y compris le refus sans droit et le conflit de version.
function fakeGitHub() {
  const gh = { text: catalogText, version: 1, writes: [], foreign: [], rights: true, fail: null, beforeWrite: null };
  gh.handle = async (route) => {
    const request = route.request();
    const reply = (status, body, headers = {}) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', ...headers }, body: JSON.stringify(body) });
    if (request.method() === 'OPTIONS') return reply(204, {});
    if (gh.fail === 'network') return route.abort();
    if (gh.fail) return reply(gh.fail, {});
    if (request.headers().authorization !== `Bearer ${GOOD}`) return reply(401, { message: 'Bad credentials' });
    const what = `${request.method()} ${new URL(request.url()).pathname.replace('/repos/nasmo-elite/frio/', '')}`;
    if (what === 'GET contents/catalog.js') return reply(200, { sha: `v${gh.version}`, content: Buffer.from(gh.text).toString('base64').replace(/.{60}/g, '$&\n') });
    if (!gh.rights) return reply(403, { message: 'Resource not accessible by personal access token' });
    if (what === 'POST git/blobs') return reply(201, { sha: 'x' });
    if (what !== 'PUT contents/catalog.js') return reply(404, {});
    if (gh.beforeWrite) { const other = gh.beforeWrite; gh.beforeWrite = null; other(); }
    const body = request.postDataJSON();
    if (body.sha !== `v${gh.version}`) return reply(409, { message: 'does not match' });
    gh.text = Buffer.from(body.content, 'base64').toString('utf8');
    gh.version += 1;
    gh.writes.push(body);
    return reply(200, { content: { sha: `v${gh.version}` } });
  };
  return gh;
}

(async () => {
  const { serve } = await import(pathToFileURL(path.join(root, 'tools/serve.mjs')));
  const server = await serve(4198);
  const url = 'http://localhost:4198/frio-menu/';
  const browser = await chromium.launch({ channel: 'msedge' });

  async function start(width = 320, height = 640) {
    const gh = fakeGitHub();
    const context = await browser.newContext({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const problems = [];
    page.on('pageerror', (e) => problems.push(String(e)));
    page.on('console', (m) => { if (/Content.Security.Policy/i.test(m.text())) problems.push(m.text()); });
    page.on('request', (r) => { if (!r.url().startsWith(url) && !r.url().startsWith('https://api.github.com/repos/nasmo-elite/frio/')) gh.foreign.push(r.url()); });
    await context.route('https://api.github.com/**', gh.handle);
    await context.route(`${url}catalog.js*`, (route) => route.fulfill({ contentType: 'text/javascript', body: gh.site ?? catalogText }));
    const login = async (key = GOOD) => { await page.fill('#key', key); await page.click('#login-form .cta'); await page.waitForFunction(() => !document.querySelector('#login-form .cta').disabled); };
    const row = (id) => page.locator(`.item[data-id="${id}"]`);
    const price = (id, value) => row(id).locator('input').fill(value);
    const send = async () => { await page.click('#publish'); await page.click('#confirm-yes'); await page.waitForFunction(() => !/Envoi/.test(document.querySelector('#state').textContent)); };
    const state = () => page.innerText('#state');
    const shot = async (name) => { if (shots) { await page.waitForTimeout(250); await page.screenshot({ path: path.join(shots, `${name}-${width}.png`) }); } };
    await page.goto(`${url}admin.html`);
    return { gh, context, page, problems, login, row, price, send, state, shot };
  }
  const layout = () => {
    const targets = [...document.querySelectorAll('button, input:not(.sr), summary, .keep, .ghost')].filter((e) => e.getBoundingClientRect().width && e.type !== 'checkbox');
    return {
      over: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      small: targets.filter((e) => { const b = e.getBoundingClientRect(); return b.height < 44 || b.width < 44; }).map((e) => e.outerHTML.slice(0, 80)),
      cut: [...document.querySelectorAll('h1, h2, strong, button, small, #state, #summary li, .amount')].filter((e) => { const b = e.getBoundingClientRect(); return b.width && (e.scrollWidth > e.clientWidth + 1 || b.right > innerWidth + 1 || b.left < -1); }).map((e) => e.textContent.slice(0, 40)),
    };
  };
  const clean = (l) => l.over <= 0 && !l.small.length && !l.cut.length;

  const scenarios = [
    // Mise en page de chaque écran, du plus petit téléphone à l'ordinateur
    ...[[320, 640], [390, 844], [1280, 800]].map(([width, height]) => async () => {
      const { page, context, login, row, price, shot, problems, gh } = await start(width, height);
      const at = (label) => `${width} px, ${label}`;
      let l = await page.evaluate(layout);
      check(at('connexion'), clean(l) && await page.isHidden('#board'), l);
      await shot('connexion');
      await page.click('summary');
      l = await page.evaluate(layout);
      check(at('aide ouverte'), clean(l), l);
      await shot('aide');
      await login();
      check(at('63 produits'), await page.locator('.item').count() === 63);
      l = await page.evaluate(layout);
      check(at('liste'), clean(l), l);
      await shot('liste');
      await price('MOJ-001', '350');
      await row('MOJ-002').locator('.switch').click();
      await price('MOJ-003', '');
      l = await page.evaluate(layout);
      check(at('changements'), clean(l), l);
      check(at('prix vide : envoi bloqué'), await page.isDisabled('#publish') && /corriger/.test(await page.innerText('#state')));
      await shot('changements');
      await price('MOJ-003', String(opening('MOJ-003').priceDZD));
      await page.click('#publish');
      l = await page.evaluate(layout);
      check(at('confirmation'), clean(l), l);
      await shot('confirmation');
      check(at('aucune erreur, aucun autre site contacté'), !problems.length && !gh.foreign.length, [problems, gh.foreign]);
      await context.close();
    }),

    // Le chemin complet : un prix, une disponibilité, puis la carte des clients
    async () => {
      const { gh, page, context, login, row, price, send, state, problems } = await start();
      await login();
      const was = opening('MOJ-001').priceDZD;
      await price('MOJ-001', String(was + 50));
      await row('MOJ-002').locator('.switch').click();
      check('compte des changements', await state() === '2 produits à publier', await state());
      await page.click('#publish');
      const summary = await page.innerText('#summary');
      check('récapitulatif avant l’envoi', summary.includes(`${was} → ${was + 50} DA`) && summary.includes('Épuisé'), summary);
      await page.click('#confirm-no');
      check('Retour : rien n’est envoyé', gh.writes.length === 0 && await state() === '2 produits à publier');
      await send();
      check('un seul envoi', gh.writes.length === 1, gh.writes.length);
      const expected = catalogText.split('\n').map((l) => (l === line(catalogText, 'MOJ-001') ? l.replace(`"priceDZD": ${was}`, `"priceDZD": ${was + 50}`) : l === line(catalogText, 'MOJ-002') ? l.replace('"available": true', '"available": false') : l)).join('\n');
      check('le fichier ne change que sur ces deux champs', gh.text === expected);
      const body = gh.writes[0];
      check('auteur neutre, sans adresse personnelle', body.author.email === 'admin@frio.invalid' && body.committer.email === 'admin@frio.invalid' && body.branch === 'main');
      check('attente de la mise en ligne', /1 à 2 minutes/.test(await state()), await state());
      gh.site = gh.text;
      await page.waitForFunction(() => /en ligne\./.test(document.querySelector('#state').textContent), null, { timeout: 9000 }).catch(() => {});
      check('mise en ligne confirmée en relisant la carte', /C’est en ligne/.test(await state()), await state());
      check('compteur Épuisés', await page.innerText('#out-count') === '1');
      await page.click('#only-out');
      check('filtre Épuisés', await page.locator('.item:visible').count() === 1);
      const menu = await context.newPage();
      await menu.goto(`${url}#/c/mojitos`);
      check('carte des clients : nouveau prix', await menu.innerText('[data-row="MOJ-001"] .price bdi') === String(was + 50));
      check('carte des clients : épuisé', await menu.innerText('[data-row="MOJ-002"] .stock') === 'Épuisé' && await menu.isDisabled('[data-add="MOJ-002"]'));
      check('aucun lien de la carte vers l’Admin', !(await menu.content()).includes('admin') && !readFileSync(path.join(root, 'app.js'), 'utf8').includes('admin.html'));
      check('aucune erreur', !problems.length && !gh.foreign.length, [problems, gh.foreign]);
      await context.close();
    },

    // Sans la bonne clé, rien ne change
    async () => {
      const { gh, page, context, login } = await start();
      const refused = async (label, key, pattern) => {
        await login(key);
        check(label, pattern.test(await page.innerText('#login-error')) && await page.isHidden('#board') && await page.evaluate(() => !localStorage.length && !sessionStorage.length), await page.innerText('#login-error'));
      };
      await refused('clé vide', '', /github_pat_/);
      await refused('mot de passe quelconque', 'frio2026', /github_pat_/);
      await refused('clé classique, ouverte à tous les dépôts', 'ghp_abcdef', /github_pat_/);
      await refused('clé inventée', 'github_pat_inventee', /fausse, supprimée ou expirée/);
      gh.rights = false;
      await refused('clé sans droit d’écriture', GOOD, /ne permet pas de modifier/);
      gh.rights = true;
      gh.fail = 'network';
      await refused('sans réseau', GOOD, /Pas de connexion/);
      gh.fail = null;
      await page.evaluate(() => localStorage.setItem('frio-admin:key', 'github_pat_inventee'));
      await page.reload();
      await page.waitForFunction(() => document.querySelector('#login-error').textContent);
      check('clé gardée mais refusée : effacée', await page.isHidden('#board') && await page.evaluate(() => !localStorage.length));
      check('aucune écriture', gh.writes.length === 0 && gh.text === catalogText);
      await context.close();
    },

    // Rester connecté, se déconnecter
    async () => {
      const { page, context, login } = await start();
      await login();
      check('le champ de la clé est vidé', await page.inputValue('#key') === '');
      await page.reload();
      await page.waitForSelector('#board:not([hidden])');
      await page.click('#logout');
      check('déconnexion : clé effacée', await page.isVisible('#login') && await page.evaluate(() => !localStorage.length && !sessionStorage.length));
      await page.uncheck('#keep');
      await login();
      check('sans « Rester connecté » : seulement cet onglet', await page.evaluate(() => !localStorage.length && sessionStorage.length === 1));
      await context.close();
    },

    // Deux téléphones en même temps, puis pannes pendant l'envoi
    async () => {
      const { gh, page, context, login, price, send, state, row } = await start();
      await login();
      const was = opening('GAU-001').priceDZD;
      gh.beforeWrite = () => { gh.text = gh.text.split('\n').map((l) => (l.includes('"id": "GAU-002"') ? l.replace(/"priceDZD": \d+/, '"priceDZD": 777') : l)).join('\n'); gh.version += 1; };
      await price('GAU-001', String(was + 10));
      await send();
      const now = parse(gh.text).products;
      check('conflit : les deux changements sont gardés', now.find((p) => p.id === 'GAU-001').priceDZD === was + 10 && now.find((p) => p.id === 'GAU-002').priceDZD === 777);
      check('conflit : le prix de l’autre téléphone s’affiche', await row('GAU-002').locator('input').inputValue() === '777');
      const count = gh.writes.length;
      for (const [fail, pattern] of [['network', /Pas de connexion/], [500, /code 500/], [429, /attendre/]]) {
        await price('GAU-003', '999');
        gh.fail = fail;
        await send();
        check(`panne ${fail} : message, et le changement reste à publier`, pattern.test(await state()) && await row('GAU-003').locator('input').inputValue() === '999' && await page.isVisible('#publish'), await state());
      }
      gh.fail = 401;
      await send();
      await page.waitForSelector('#login:not([hidden])');
      gh.fail = null;
      await login();
      check('clé expirée pendant l’envoi : le changement est retrouvé', await row('GAU-003').locator('input').inputValue() === '999' && await state() === '1 produit à publier', await state());
      await page.click('#undo');
      check('Annuler', await row('GAU-003').locator('input').inputValue() === String(opening('GAU-003').priceDZD) && await page.isHidden('#publish'));
      check('rien écrit pendant les pannes', gh.writes.length === count);
      await context.close();
    },

    // Saisie et recherche
    async () => {
      const { page, context, login, price } = await start();
      await login();
      const blocked = async (value) => { await price('CRE-001', value); return page.isDisabled('#publish'); };
      for (const value of ['0', '-5', '12.5', 'abc', '']) check(`prix refusé « ${value} »`, await blocked(value));
      for (const value of ['1234', '1 234', '١٢٣٤']) {
        check(`prix accepté « ${value} »`, !(await blocked(value)));
        await page.click('#publish');
        check(`prix lu « ${value} »`, (await page.innerText('#summary')).includes('→ 1234 DA'));
        await page.click('#confirm-no');
      }
      await page.fill('#find', 'crepe');
      const found = await page.$$eval('.item', (els) => els.filter((e) => e.offsetParent).map((e) => e.dataset.id));
      check('recherche sans accent', found.length >= 6 && found.includes('CRE-001'), found);
      await page.fill('#find', 'pizza');
      check('recherche sans résultat', await page.isVisible('#none') && await page.locator('.item:visible').count() === 0);
      await context.close();
    },

    // Placée dans le cadre d'un autre site, la page reste inerte
    async () => {
      const { page, context } = await start();
      await page.setContent(`<iframe src="${url}admin.html" width="320" height="600"></iframe>`);
      const frame = page.frames()[1] ?? await page.waitForEvent('frameattached');
      await frame.waitForLoadState();
      check('dans un cadre : ni connexion ni liste', await frame.locator('#login').isHidden() && await frame.locator('#board').isHidden());
      await context.close();
    },
  ];
  await Promise.all(scenarios.map((run) => run().catch((e) => check('scénario interrompu', false, e.message.split('\n').slice(0, 4).join(' ')))));
  check('aucune clé dans les fichiers publiés', !['admin.html', 'admin.js', 'app.js', 'catalog.js', 'index.html'].some((f) => /(github_pat|ghp)_\w{10,}/.test(readFileSync(path.join(root, f), 'utf8'))));
  await browser.close();
  server.close();
  console.log(`Admin : ${passed} contrôles réussis, ${failed} en échec`);
  process.exit(failed ? 1 : 0);
})();
