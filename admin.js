/*
 * FRÍO CAFÉTÉRIA : espace propriétaire. Change les prix et la disponibilité dans catalog.js, sur GitHub.
 * La protection, c'est GitHub : sans une clé qui a le droit d'écrire dans le dépôt, il refuse l'envoi.
 * La clé reste dans ce téléphone et ne part que vers api.github.com. Ne jamais en écrire une dans ces fichiers.
 */
(() => {
  'use strict';
  if (window.top !== window.self) return; // jamais dans le cadre d'un autre site

  const REPO = 'https://api.github.com/repos/nasmo-elite/frio';
  const FILE = 'catalog.js';
  const AUTHOR = { name: 'FRIO Admin', email: 'admin@frio.invalid' }; // sinon GitHub publie l'adresse du compte
  const KEY = 'frio-admin:key';
  const TEXT = {
    format: 'Cette clé n’est pas du bon type. Elle doit commencer par « github_pat_ » et être limitée au dépôt frio.',
    expired: 'GitHub refuse cette clé : elle est fausse, supprimée ou expirée. Créez-en une nouvelle.',
    denied: 'Cette clé ne permet pas de modifier la carte. Vérifiez le dépôt « nasmo-elite/frio » et la permission « Contents : Read and write ».',
    busy: 'GitHub demande d’attendre. Réessayez dans quelques minutes.',
    network: 'Pas de connexion. Vos changements sont gardés ici, réessayez.',
    file: 'Le fichier de la carte n’a pas la forme attendue. Rien n’a été publié.',
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;
  const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe').toLowerCase().trim();
  class Problem extends Error { constructor(code, text) { super(text || TEXT[code]); this.code = code; } }

  /* ---------- La clé ---------- */
  const places = ['localStorage', 'sessionStorage'];
  const each = (action) => places.map((place) => { try { return action(window[place]); } catch (e) { return null; } });
  let key = each((s) => s.getItem(KEY)).find(Boolean) || '';
  function forget() { key = ''; each((s) => s.removeItem(KEY)); }
  function remember(keep) { try { window[places[keep ? 0 : 1]].setItem(KEY, key); } catch (e) { /* valable jusqu'à la fermeture */ } }

  /* ---------- GitHub ---------- */
  async function api(method, path, body) {
    let res;
    try {
      res = await fetch(`${REPO}/${path}`, {
        method, cache: 'no-store', body: body && JSON.stringify(body),
        headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' },
      });
    } catch (e) { throw new Problem('network'); }
    if (res.ok) return res.json();
    if (res.status === 401) throw new Problem('expired');
    if (res.status === 409) throw new Problem('conflict', TEXT.busy);
    if (res.status === 429 || res.headers.get('retry-after') || res.headers.get('x-ratelimit-remaining') === '0') throw new Problem('busy');
    if (res.status === 403 || res.status === 404) throw new Problem('denied');
    throw new Problem('server', `GitHub a un problème (code ${res.status}). Réessayez dans un instant.`);
  }
  const decode = (base64) => new TextDecoder().decode(Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));
  const encode = (text) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(''));
  async function readFile() {
    const file = await api('GET', `contents/${FILE}`);
    return { sha: file.sha, text: decode(file.content) };
  }
  // Écrire un objet isolé ne change rien au site, mais GitHub le refuse si la clé n'a pas le droit de modifier le dépôt.
  const checkRights = () => api('POST', 'git/blobs', { content: 'FRIO', encoding: 'utf-8' });

  /* ---------- Le fichier de la carte : un produit par ligne ---------- */
  function parse(text) {
    try { return JSON.parse(text.split('window.FRIO_CATALOG =')[1].trim().replace(/;$/, '')); } catch (e) { throw new Problem('file'); }
  }
  function applyEdits(text, edits) {
    const wanted = parse(text);
    const lines = text.split('\n');
    edits.forEach(({ id, fields }) => {
      const product = wanted.products.find((p) => p.id === id);
      const i = lines.findIndex((line) => line.includes(`"id": "${id}"`));
      if (!product || i < 0) throw new Problem('file');
      Object.entries(fields).forEach(([field, value]) => {
        product[field] = value;
        lines[i] = lines[i].replace(new RegExp(`"${field}": \\w+`), `"${field}": ${value}`);
      });
    });
    const next = lines.join('\n');
    if (JSON.stringify(parse(next)) !== JSON.stringify(wanted)) throw new Problem('file'); // seuls les champs voulus ont changé
    return next;
  }

  /* ---------- Changements en attente ---------- */
  let catalog = null; // la carte telle qu'elle est sur GitHub
  let byId = new Map();
  const drafts = new Map(); // id -> { price: texte saisi, available }
  let sending = false;
  let message = '';

  const readPrice = (text) => {
    const digits = text.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/\s/g, '');
    return /^\d{1,5}$/.test(digits) && Number(digits) > 0 ? Number(digits) : null;
  };
  const current = (p) => drafts.get(p.id) || { price: String(p.priceDZD), available: p.available };
  const wrongPrices = () => [...drafts.values()].filter((d) => readPrice(d.price) === null).length;
  function edits() {
    return [...drafts].map(([id, d]) => {
      const p = byId.get(id);
      const fields = {};
      if (readPrice(d.price) !== p.priceDZD) fields.priceDZD = readPrice(d.price);
      if (d.available !== p.available) fields.available = d.available;
      return { id, fields, name: p.name.fr, was: p.priceDZD };
    }).filter((e) => Object.keys(e.fields).length);
  }
  const describe = ({ fields, was }) => [
    'priceDZD' in fields ? `${was} → ${fields.priceDZD} DA` : '',
    'available' in fields ? (fields.available ? 'Disponible' : 'Épuisé') : '',
  ].filter(Boolean).join(', ');

  /* ---------- Affichage ---------- */
  function show(view, error = '') {
    $('login').hidden = view !== 'login';
    $('board').hidden = view !== 'board';
    $('login-error').textContent = error;
    if (view === 'board') refreshBar(); else { $('bar').hidden = true; $('state').textContent = ''; }
  }
  function renderList() {
    const item = (p) => `<li class="item" data-id="${esc(p.id)}">
        ${p.image ? `<img src="${esc(p.image.replace('/products/', '/thumbs/'))}" alt="" width="60" height="76" loading="lazy" decoding="async">` : '<span></span>'}
        <p class="item-name"><strong>${esc(p.name.fr)}</strong><small hidden></small></p>
        <label class="amount"><span class="sr">Prix de ${esc(p.name.fr)}</span><input type="text" inputmode="numeric" maxlength="6" autocomplete="off" enterkeyhint="done">DA</label>
        <button type="button" class="switch" role="switch" aria-label="${esc(p.name.fr)} disponible"><span></span><i></i></button></li>`;
    $('list').innerHTML = catalog.categories.map((c) => [c, catalog.products.filter((p) => p.categoryId === c.id)]).filter(([, list]) => list.length)
      .map(([c, list]) => `<section><h2 class="title"><span>${esc(c.name.fr)}</span></h2><ul>${list.map(item).join('')}</ul></section>`).join('');
    catalog.products.forEach((p) => { refreshItem(p.id); rowOf(p.id).querySelector('input').value = current(p).price; });
    filter();
  }
  const rowOf = (id) => $('list').querySelector(`[data-id="${id}"]`);
  function refreshItem(id) {
    const p = byId.get(id);
    const { price, available } = current(p);
    const row = rowOf(id);
    const wrong = readPrice(price) === null;
    const before = row.querySelector('small');
    row.classList.toggle('changed', drafts.has(id));
    before.hidden = !drafts.has(id);
    before.textContent = wrong ? 'Écrivez un prix en chiffres' : `Avant : ${p.priceDZD} DA, ${p.available ? 'disponible' : 'épuisé'}`;
    row.querySelector('input').setAttribute('aria-invalid', wrong);
    row.querySelector('.switch').setAttribute('aria-checked', available);
    row.querySelector('.switch span').textContent = available ? 'Disponible' : 'Épuisé';
  }
  function refreshBar() {
    const count = drafts.size;
    const wrong = wrongPrices();
    $('state').textContent = message || (wrong ? `${wrong} prix à corriger` : count ? `${plural(count, 'produit')} à publier` : '');
    $('bar-actions').hidden = !count;
    $('publish').disabled = sending || wrong > 0;
    $('undo').disabled = sending;
    $('bar').hidden = !$('state').textContent;
    $('list').inert = sending;
    $('out-count').textContent = catalog.products.filter((p) => !current(p).available).length;
  }
  function say(text) { message = text; refreshBar(); }
  function filter() {
    const words = normalize($('find').value).split(' ');
    const onlyOut = $('only-out').getAttribute('aria-pressed') === 'true';
    let seen = 0;
    $('list').querySelectorAll('section').forEach((section) => {
      const group = normalize(section.querySelector('h2').textContent);
      let left = 0;
      section.querySelectorAll('.item').forEach((row) => {
        const p = byId.get(row.dataset.id);
        const text = `${normalize(`${p.name.fr} ${p.name.en}`)} ${p.name.ar} ${group}`;
        row.hidden = !words.every((w) => text.includes(w)) || (onlyOut && p.available && current(p).available);
        if (!row.hidden) left += 1;
      });
      section.hidden = !left;
      seen += left;
    });
    $('none').hidden = seen > 0;
  }
  function edit(id, change) {
    const p = byId.get(id);
    const d = { ...current(p), ...change };
    if (readPrice(d.price) === p.priceDZD && d.available === p.available) drafts.delete(id); else drafts.set(id, d);
    refreshItem(id);
    say('');
  }

  /* ---------- Connexion, publication ---------- */
  function setCatalog(next) {
    catalog = next;
    byId = new Map(next.products.map((p) => [p.id, p]));
    [...drafts.keys()].forEach((id) => { if (!byId.has(id)) drafts.delete(id); });
    renderList();
  }
  async function open() {
    setCatalog(parse((await readFile()).text));
    show('board');
  }
  function leave(error) {
    forget();
    watch += 1;
    message = '';
    show('login', error);
    $('login').querySelector('h1').focus();
  }
  async function send(list) {
    for (let attempt = 1; ; attempt += 1) {
      const file = await readFile(); // toujours repartir de la dernière version, l'autre téléphone a pu publier
      const next = applyEdits(file.text, list);
      if (next === file.text) return next; // déjà enregistré
      const lines = list.map((e) => `- ${e.name} : ${describe(e)}`).join('\n');
      try {
        await api('PUT', `contents/${FILE}`, {
          message: `Admin : ${plural(list.length, 'produit')}\n\n${lines}`, content: encode(next), sha: file.sha, branch: 'main', author: AUTHOR, committer: AUTHOR,
        });
        return next;
      } catch (e) { if (e.code !== 'conflict' || attempt === 3) throw e; }
    }
  }
  async function publish() {
    const list = edits();
    sending = true;
    say('Envoi à GitHub…');
    try {
      const next = await send(list);
      drafts.clear();
      setCatalog(parse(next));
      sending = false;
      waitOnline();
    } catch (e) {
      sending = false;
      if (e.code === 'expired') leave(e.message); else say(e.message || String(e));
    }
  }
  // GitHub met une minute ou deux à remettre le site en ligne : regarder la vraie carte avant de dire que c'est fait.
  let watch = 0;
  async function waitOnline() {
    watch += 1;
    const turn = watch;
    const state = (c) => c.products.map((p) => `${p.id} ${p.priceDZD} ${p.available}`).join();
    const tell = (text) => { if (!drafts.size) say(text); };
    tell('Enregistré. La carte des clients change dans 1 à 2 minutes…');
    for (const end = Date.now() + 10 * 60e3; Date.now() < end;) {
      await new Promise((resolve) => { setTimeout(resolve, 4000); });
      if (turn !== watch) return;
      try {
        if (state(parse(await (await fetch(FILE, { cache: 'no-store' })).text())) === state(catalog)) { tell('C’est en ligne. Les clients voient les changements.'); return; }
      } catch (e) { /* connexion coupée un instant : réessayer */ }
    }
    tell('C’est enregistré, mais la mise en ligne est plus longue que d’habitude. Regardez la carte dans quelques minutes.');
  }

  $('login-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = $('login-form').querySelector('.cta');
    key = $('key').value.trim();
    if (!/^github_pat_\w+$/.test(key)) { key = ''; $('login-error').textContent = TEXT.format; return; }
    button.disabled = true;
    button.textContent = 'Connexion…';
    $('login-error').textContent = '';
    try {
      await checkRights();
      await open();
      remember($('keep').checked);
      $('key').value = '';
      $('board').querySelector('h1').focus();
    } catch (e) {
      forget();
      show('login', e.code === 'network' ? 'Pas de connexion. Réessayez.' : e.message);
    }
    button.disabled = false;
    button.textContent = 'Se connecter';
  });
  $('logout').addEventListener('click', () => { drafts.clear(); leave(''); });
  $('list').addEventListener('input', (event) => edit(event.target.closest('.item').dataset.id, { price: event.target.value }));
  $('list').addEventListener('focusin', (event) => { if (event.target.matches('input')) event.target.select(); });
  $('list').addEventListener('keydown', (event) => { if (event.key === 'Enter' && event.target.matches('input')) event.target.blur(); });
  $('list').addEventListener('click', (event) => {
    const button = event.target.closest('.switch');
    if (button) { const id = button.closest('.item').dataset.id; edit(id, { available: !current(byId.get(id)).available }); }
  });
  $('find').addEventListener('input', filter);
  $('only-out').addEventListener('click', () => {
    $('only-out').setAttribute('aria-pressed', $('only-out').getAttribute('aria-pressed') !== 'true');
    filter();
  });
  $('undo').addEventListener('click', () => { drafts.clear(); renderList(); say(''); });
  $('publish').addEventListener('click', () => {
    $('summary').innerHTML = edits().map((e) => `<li><span>${esc(e.name)}</span><b>${esc(describe(e))}</b></li>`).join('');
    $('confirm').showModal();
  });
  $('confirm-no').addEventListener('click', () => $('confirm').close());
  $('confirm-yes').addEventListener('click', () => { $('confirm').close(); publish(); });
  window.addEventListener('beforeunload', (event) => { if (drafts.size) event.preventDefault(); });

  if (!key) { show('login'); return; }
  open().catch((e) => { if (e.code === 'expired') leave(e.message); else show('login', e.code === 'network' ? 'Pas de connexion. Rechargez la page.' : e.message); });
})();
