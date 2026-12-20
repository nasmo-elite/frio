/* FRÍO CAFÉTÉRIA : carte, favoris et panier à montrer au serveur. Rien n'est envoyé : tout reste sur le téléphone. */
(() => {
  'use strict';

  const UI = {
    fr: {
      hero: ['Good Vibes', 'Great Drinks'], find: 'Rechercher un produit…', search: 'Rechercher', clear: 'Effacer la recherche', categories: 'Nos Catégories',
      home: 'Accueil', menu: 'Menu', cart: 'Panier', favorites: 'Favoris', more: 'Plus', back: 'Retour', language: 'Langue', nav: 'Navigation',
      count: (n) => `${n} ${n > 1 ? 'produits' : 'produit'}`, none: 'Aucun produit trouvé', noneHelp: 'Essayez un autre mot.',
      yes: 'Disponible', no: 'Épuisé', add: 'Ajouter au panier', added: 'Ajouté au panier', less: 'Retirer un', plus: 'Ajouter un', quantity: 'Quantité',
      like: 'Ajouter aux favoris', unlike: 'Retirer des favoris', share: 'Partager', copied: 'Lien copié',
      perks: ['Fraîcheur garantie', 'Goût unique', 'Coup de cœur'], ask: 'Allergies ? Demandez la composition à notre équipe.',
      total: 'Total', show: 'Montrez cet écran au serveur pour commander.', empty: 'Vider le panier', cartNone: 'Votre panier est vide', cartHelp: 'Touchez + sur un produit, puis montrez votre liste au serveur.',
      favNone: 'Aucun favori', favHelp: 'Touchez le cœur d’un produit pour le retrouver ici.', see: 'Voir le menu', next: 'Catégorie suivante',
      follow: 'Suivez-nous', city: 'Béchar, Algérie', note: 'Prix en dinars algériens (DA). Photos d’illustration, la présentation peut varier.', currency: 'DA',
    },
    ar: {
      hero: ['مذاق رائع', 'في كل لحظة'], find: 'ابحث عن منتج…', search: 'ابحث', clear: 'مسح البحث', categories: 'أقسامنا',
      home: 'الرئيسية', menu: 'القائمة', cart: 'السلة', favorites: 'المفضلة', more: 'المزيد', back: 'رجوع', language: 'اللغة', nav: 'التنقل',
      count: (n) => (n === 1 ? 'منتج واحد' : n === 2 ? 'منتجان' : n % 100 >= 3 && n % 100 <= 10 ? `${n} منتجات` : `${n} منتجًا`), none: 'لا توجد نتائج', noneHelp: 'جرّب كلمة أخرى.',
      yes: 'متوفر', no: 'نفد', add: 'أضف إلى السلة', added: 'أضيف إلى السلة', less: 'إنقاص واحد', plus: 'زيادة واحد', quantity: 'الكمية',
      like: 'أضف إلى المفضلة', unlike: 'أزل من المفضلة', share: 'مشاركة', copied: 'تم نسخ الرابط',
      perks: ['طزاجة مضمونة', 'مذاق فريد', 'الأكثر حبًا'], ask: 'لديك حساسية؟ اسأل فريقنا عن المكونات.',
      total: 'المجموع', show: 'أظهر هذه الشاشة للنادل لتقديم طلبك.', empty: 'إفراغ السلة', cartNone: 'سلتك فارغة', cartHelp: 'اضغط + على أي منتج ثم أظهر قائمتك للنادل.',
      favNone: 'لا توجد مفضلات', favHelp: 'اضغط على القلب في أي منتج لتجده هنا.', see: 'عرض القائمة', next: 'القسم التالي',
      follow: 'تابعونا', city: 'بشار، الجزائر', note: 'الأسعار بالدينار الجزائري (دج). الصور توضيحية وقد يختلف التقديم.', currency: 'دج',
    },
    en: {
      hero: ['Good Vibes', 'Great Drinks'], find: 'Search for an item…', search: 'Search', clear: 'Clear search', categories: 'Our Categories',
      home: 'Home', menu: 'Menu', cart: 'Cart', favorites: 'Favourites', more: 'More', back: 'Back', language: 'Language', nav: 'Navigation',
      count: (n) => `${n} ${n === 1 ? 'item' : 'items'}`, none: 'Nothing found', noneHelp: 'Try another word.',
      yes: 'Available', no: 'Sold out', add: 'Add to cart', added: 'Added to cart', less: 'Remove one', plus: 'Add one', quantity: 'Quantity',
      like: 'Add to favourites', unlike: 'Remove from favourites', share: 'Share', copied: 'Link copied',
      perks: ['Guaranteed fresh', 'Unique taste', 'Crowd favourite'], ask: 'Allergies? Ask our team what is in it.',
      total: 'Total', show: 'Show this screen to your waiter to order.', empty: 'Empty the cart', cartNone: 'Your cart is empty', cartHelp: 'Tap + on an item, then show your list to the waiter.',
      favNone: 'No favourites yet', favHelp: 'Tap the heart on an item to find it here.', see: 'See the menu', next: 'Next category',
      follow: 'Follow us', city: 'Béchar, Algeria', note: 'Prices in Algerian dinars (DA). Images are illustrative, presentation may vary.', currency: 'DA',
    },
  };
  const HERO = { fr: 'MOJ-003', en: 'MOJ-003', ar: 'GAU-003' };
  const LANGS = { fr: 'Français', ar: 'العربية', en: 'English' };
  const CART_HOURS = 4; // une liste oubliée ne revient pas à la visite suivante

  const catalog = window.FRIO_CATALOG;
  const categories = catalog.categories.filter((c) => c.active && catalog.products.some((p) => p.categoryId === c.id));
  const inCategory = (id) => catalog.products.filter((p) => p.categoryId === id);
  const products = categories.flatMap((c) => inCategory(c.id));
  const byId = new Map(products.map((p) => [p.id, p]));

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const icon = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const thumb = (p) => esc(p.image.replace('/products/', '/thumbs/'));

  /* ---------- Mémoire du téléphone (peut être bloquée en navigation privée) ---------- */
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(`frio-menu:${key}`)); } catch (e) { return null; } },
    set(key, value) { try { localStorage.setItem(`frio-menu:${key}`, JSON.stringify(value)); } catch (e) { /* mémoire seule */ } },
  };
  function readCart() {
    const saved = store.get('cart');
    if (!saved || !(Date.now() - saved.at < CART_HOURS * 3600e3) || !Array.isArray(saved.items)) return new Map();
    return new Map(saved.items.filter(([id, n]) => byId.has(id) && byId.get(id).available !== false && Number.isInteger(n) && n > 0));
  }
  const savedFavorites = store.get('favorites');
  const favorites = new Set(Array.isArray(savedFavorites) ? savedFavorites.filter((id) => byId.has(id)) : []);
  const cart = readCart();
  let lang = UI[store.get('lang')] ? store.get('lang') : 'fr';
  let query = '';
  let quantity = 1; // sur la fiche produit

  const t = () => UI[lang];
  const name = (item) => esc(item.name[lang]);
  const money = (n) => `<span class="price"><bdi>${n}</bdi> ${t().currency}</span>`;
  const cartCount = () => [...cart.values()].reduce((a, b) => a + b, 0);
  const cartTotal = () => [...cart].reduce((sum, [id, n]) => sum + byId.get(id).priceDZD * n, 0);

  /* ---------- Recherche, dans les trois langues à la fois ---------- */
  const normalize = (s) => s.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '').toLowerCase()
    .replace(/œ/g, 'oe').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const buildIndex = () => products.map((p) => {
    const names = Object.values(p.name).map(normalize);
    const group = Object.values(categories.find((c) => c.id === p.categoryId).name).map(normalize);
    return {
      p, names, words: [...names, ...group, String(p.priceDZD), 'da dzd دج'].join(' ').split(' '),
      details: Object.values(p.description || {}).map(normalize).join(' ').split(' ').filter(Boolean),
    };
  });
  let index = buildIndex();
  // Un nombre complet (« 400 », « 1 ») vise ce nombre ; un mot latin, le début des mots ; un mot arabe, n'importe où (préfixes ال et ب).
  function matches(words, token) {
    const prefix = () => words.some((w) => w.startsWith(token));
    if (/^\d+$/.test(token)) return index.some((e) => e.words.includes(token)) ? words.includes(token) : prefix();
    return /[\u0600-\u06ff]/.test(token) ? words.some((w) => w.includes(token)) : prefix();
  }
  function search(text) {
    const needle = normalize(text);
    const tokens = needle.split(' ');
    const rank = (e) => (e.names.includes(needle) ? 0 : tokens.every((k) => matches(e.words, k)) ? 1 : 2); // la description passe après le nom
    return index.filter((e) => tokens.every((k) => matches(e.words, k) || matches(e.details, k)))
      .sort((a, b) => rank(a) - rank(b)).map((e) => e.p);
  }

  /* ---------- Éléments communs ---------- */
  const logo = () => `<span class="logo"><svg role="img" aria-label="FRÍO Cafétéria"><use href="#i-logo"/></svg><span class="logo-sub" dir="ltr" aria-hidden="true">CAFÉTÉRIA</span></span>`;
  const badge = () => `<b class="badge" data-cart-count>${cartCount()}</b>`;
  const backButton = () => `<button type="button" class="tool" data-back aria-label="${t().back}">${icon('back')}</button>`;
  const cartLink = () => `<a class="tool" href="#/panier" aria-label="${t().cart}">${icon('cart')}${badge()}</a>`;
  const title = (text) => `<h2 class="title"><span>${esc(text)}</span></h2>`;
  const header = (text, end = cartLink()) => `<header class="head">${backButton()}<h1 tabindex="-1">${esc(text)}</h1>${end || '<span class="tool"></span>'}</header>`;
  function stock(p, withIcon) {
    if (p.available === null) return '';
    return `<span class="stock${p.available ? '' : ' out'}">${withIcon && p.available ? icon('check') : '<i></i>'}${p.available ? t().yes : t().no}</span>`;
  }
  function addButton(p) {
    const n = cart.get(p.id) || 0;
    return `<button type="button" class="add" data-add="${p.id}" aria-label="${t().add} : ${name(p)}${n ? ` (${n})` : ''}"${p.available === false ? ' disabled' : ''}>${n || icon('plus')}</button>`;
  }
  const row = (p) => `<li class="row${cart.has(p.id) ? ' in' : ''}" data-row="${p.id}">
      <a href="#/p/${p.id}"><img src="${thumb(p)}" alt="" width="92" height="100" loading="lazy" decoding="async">
      <span class="row-text"><strong>${name(p)}</strong>${p.description ? `<span class="desc">${esc(p.description[lang])}</span>` : ''}${money(p.priceDZD)}${stock(p)}</span></a>${addButton(p)}</li>`;
  const rows = (list) => `<ul class="rows">${list.map(row).join('')}</ul>`;
  const blank = (id, heading, help, action) => `<div class="blank">${icon(id)}<h2>${heading}</h2><p>${help}</p>${action}</div>`;
  const seeMenu = () => `<a class="cta" href="#/menu">${t().see}</a>`;

  /* ---------- Pages ---------- */
  function results() {
    if (!normalize(query)) {
      return `${title(t().categories)}<ul class="cards">${categories.map((c) => `<li><a class="card" href="#/c/${c.id}"><img src="${thumb(byId.get(c.cover))}" alt="" width="112" height="96"><span>${name(c)}</span>${icon('next')}</a></li>`).join('')}</ul>`;
    }
    const list = search(query);
    if (!list.length) return blank('search', t().none, t().noneHelp, '');
    return `<p class="found">${t().count(list.length)}</p>${rows(list)}`;
  }
  const PAGES = {
    home: () => {
      const photo = esc(byId.get(HERO[lang]).image);
      return `<header class="head head-home"><a class="tool" href="#/plus" aria-label="${t().more}">${icon('menu')}</a><h1 tabindex="-1">${logo()}</h1>
          <label class="lang"><span class="sr">${t().language}</span><b aria-hidden="true">${lang.toUpperCase()}</b>${icon('down')}<select data-lang-select>${Object.keys(LANGS).map((l) => `<option value="${l}" lang="${l}"${l === lang ? ' selected' : ''}>${LANGS[l]}</option>`).join('')}</select></label></header>
        <div class="hero"><img class="hero-back" src="${photo}" alt=""><img class="hero-photo" src="${photo}" alt="" width="414" height="414">
          <p lang="${lang === 'ar' ? 'ar' : 'en'}">${t().hero[0]}<br>${t().hero[1]} ${icon('heart')}</p></div>
        <div class="wrap"><form class="search" role="search">${icon('search')}<label class="sr" for="search">${t().search}</label>
          <input id="search" type="search" autocomplete="off" enterkeyhint="search" maxlength="60" placeholder="${t().find}" value="${esc(query)}">
          <button type="button" data-clear aria-label="${t().clear}"${query ? '' : ' hidden'}>${icon('close')}</button></form>
          <div id="results">${results()}</div></div>`;
    },
    menu: () => `${header(t().menu)}<nav class="chips" aria-label="${t().categories}">${categories.map((c) => `<a href="#/c/${c.id}">${name(c)}</a>`).join('')}</nav>
      <div class="wrap">${categories.map((c) => `<section>${title(c.name[lang])}${rows(inCategory(c.id))}</section>`).join('')}</div>`,
    category: (id) => {
      const i = categories.findIndex((c) => c.id === id);
      const next = categories[(i + 1) % categories.length];
      return `${header(categories[i].name[lang])}<div class="wrap">${rows(inCategory(id))}
        <a class="next" href="#/c/${next.id}"><span><small>${t().next}</small>${name(next)}</span>${icon('next')}</a></div>`;
    },
    product: (id) => {
      const p = byId.get(id);
      const on = favorites.has(id);
      return `<article class="product"><header class="head head-over">${backButton()}${logo()}<span class="tools">
          <button type="button" class="tool" data-fav="${id}" aria-pressed="${on}" aria-label="${on ? t().unlike : t().like}">${icon('heart')}</button>
          <button type="button" class="tool" data-share aria-label="${t().share}">${icon('share')}</button></span></header>
        <div class="stage"><img src="${esc(p.image)}" alt="" width="414" height="414"></div>
        <div class="product-text"><h1 class="script" tabindex="-1"><span>${name(p)}</span></h1>${p.description ? `<p>${esc(p.description[lang])}</p>` : ''}
          <p class="pill">${money(p.priceDZD)}</p>${stock(p, true)}</div>
        <div class="buy"><div class="stepper" role="group" aria-label="${t().quantity}"><button type="button" data-quantity="-1" aria-label="${t().less}">${icon('minus')}</button>
          <output id="quantity">${quantity}</output><button type="button" data-quantity="1" aria-label="${t().plus}">${icon('plus')}</button></div>
          <button type="button" class="cta" data-buy="${id}"${p.available === false ? ' disabled' : ''}>${icon('cart')}<span>${p.available === false ? t().no : t().add}</span></button></div>
        <ul class="perks">${['leaf', 'star', 'heart'].map((k, i) => `<li>${icon(k)}${t().perks[i]}</li>`).join('')}</ul><p class="ask">${t().ask}</p></article>`;
    },
    cart: () => {
      if (!cart.size) return `${header(t().cart, '')}<div class="wrap">${blank('cart', t().cartNone, t().cartHelp, seeMenu())}</div>`;
      const line = ([id, n]) => {
        const p = byId.get(id);
        return `<li><a href="#/p/${id}"><img src="${thumb(p)}" alt="" width="60" height="60"><strong>${name(p)}</strong></a>
          <div class="stepper" role="group" aria-label="${t().quantity} : ${name(p)}"><button type="button" data-line="${id}" data-by="-1" aria-label="${t().less}">${icon('minus')}</button><output>${n}</output><button type="button" data-line="${id}" data-by="1" aria-label="${t().plus}">${icon('plus')}</button></div>
          ${money(p.priceDZD * n)}</li>`;
      };
      return `${header(t().cart, '')}<div class="wrap narrow"><p class="show">${t().show}</p><ul class="lines">${[...cart].map(line).join('')}</ul>
        <p class="total"><span>${t().total}</span>${money(cartTotal())}</p><button type="button" class="ghost" data-empty>${t().empty}</button></div>`;
    },
    favorites: () => {
      const list = products.filter((p) => favorites.has(p.id));
      return `${header(t().favorites)}<div class="wrap">${list.length ? rows(list) : blank('heart', t().favNone, t().favHelp, seeMenu())}</div>`;
    },
    more: () => {
      const social = [['instagram', 'Instagram'], ['facebook', 'Facebook']].filter(([key]) => /^https:\/\//.test(catalog.social[key] || ''));
      return `${header(t().more)}<div class="wrap narrow more">${title(t().language)}
        <div class="langs">${Object.keys(LANGS).map((l) => `<button type="button" data-lang="${l}" lang="${l}" aria-pressed="${l === lang}">${LANGS[l]}</button>`).join('')}</div>
        ${social.length ? `${title(t().follow)}<div class="langs">${social.map(([key, label]) => `<a href="${esc(catalog.social[key])}" target="_blank" rel="noopener">${icon(key)}${label}</a>`).join('')}</div>` : ''}
        <img src="assets/logo.webp" width="112" height="112" alt="FRIO, Love people, love coffee"><p>${t().city}</p><p class="ask">${t().note}</p><p class="ask">${t().ask}</p></div>`;
    },
  };
  function dock(view) {
    const item = (href, id, label, on) => `<a href="${href}"${on ? ' aria-current="page"' : ''}>${icon(id)}<span>${label}</span></a>`;
    $('dock').setAttribute('aria-label', t().nav);
    $('dock').innerHTML = item('#/', 'home', t().home, view === 'home') + item('#/menu', 'grid', t().menu, view === 'menu' || view === 'category')
      + `<a href="#/panier" class="dock-cart" aria-label="${t().cart}"${view === 'cart' ? ' aria-current="page"' : ''}><span>${icon('cart')}${badge()}</span></a>`
      + item('#/favoris', 'heart', t().favorites, view === 'favorites') + item('#/plus', 'more', t().more, view === 'more');
  }

  /* ---------- Navigation : chaque page a son adresse, et le bouton Retour du téléphone marche ---------- */
  const scrolls = new Map();
  let here = null;
  let depth = 0;
  function parse(hash) {
    const [, section, id] = hash.split('/');
    if (section === 'p' && byId.has(id)) return ['product', id];
    if (section === 'c' && categories.some((c) => c.id === id)) return ['category', id];
    return [{ menu: 'menu', panier: 'cart', favoris: 'favorites', plus: 'more' }[section] || 'home'];
  }
  function render() {
    const [view, id] = parse(location.hash);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.body.dataset.view = view;
    $('view').innerHTML = PAGES[view](id);
    dock(view);
    const label = view === 'product' ? byId.get(id).name[lang] : view === 'category' ? categories.find((c) => c.id === id).name[lang] : view === 'home' ? '' : t()[view];
    document.title = `${label ? `${label} | ` : ''}FRÍO CAFÉTÉRIA`;
  }
  function show(restore) {
    const left = here;
    here = location.hash || '#/';
    quantity = 1;
    render();
    window.scrollTo(0, restore ? scrolls.get(here) || 0 : 0);
    const target = (restore && left && $('view').querySelector(`a[href="${left}"]`)) || $('view').querySelector('h1');
    if (left && target) target.focus({ preventScroll: true });
  }
  function go(hash, replace) {
    if (hash === here) { window.scrollTo(0, 0); return; }
    scrolls.set(here, window.scrollY);
    if (!replace) depth += 1;
    history[replace ? 'replaceState' : 'pushState']({ depth }, '', hash);
    show(false);
  }
  function back() {
    if (depth > 0) { history.back(); return; }
    const [view, id] = parse(here);
    go(view === 'product' ? `#/c/${byId.get(id).categoryId}` : '#/', true);
  }
  window.addEventListener('popstate', (event) => {
    if ((location.hash || '#/') === here) return;
    scrolls.set(here, window.scrollY);
    depth = (event.state && event.state.depth) || 0;
    show(true);
  });

  /* ---------- Actions ---------- */
  let timer;
  function toast(text) {
    $('toast').textContent = text;
    $('toast').classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(() => $('toast').classList.remove('on'), 1800);
  }
  function saveCart() {
    store.set('cart', { at: Date.now(), items: [...cart] });
    document.querySelectorAll('[data-cart-count]').forEach((el) => { el.textContent = cartCount(); });
  }
  function setCart(id, n) {
    if (n > 0) cart.set(id, Math.min(n, 99)); else cart.delete(id);
    saveCart();
  }
  function refreshRow(id) {
    const el = $('view').querySelector(`[data-row="${id}"]`);
    el.classList.toggle('in', cart.has(id));
    el.querySelector('.add').outerHTML = addButton(byId.get(id));
    el.querySelector('.add').focus({ preventScroll: true });
  }
  function setLang(next) {
    lang = next;
    store.set('lang', lang);
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }
  function setQuery(value) {
    query = value;
    $('results').innerHTML = results();
    $('view').querySelector('[data-clear]').hidden = !query;
  }
  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: document.title, url: location.href });
      else { await navigator.clipboard.writeText(location.href); toast(t().copied); }
    } catch (e) { /* partage annulé */ }
  }

  document.addEventListener('click', (event) => {
    const el = event.target.closest('a[href^="#/"], button');
    if (!el || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const d = el.dataset;
    if (el.tagName === 'A') { event.preventDefault(); go(el.getAttribute('href')); }
    else if ('back' in d) back();
    else if (d.add) { setCart(d.add, (cart.get(d.add) || 0) + 1); refreshRow(d.add); toast(t().added); }
    else if (d.buy) { setCart(d.buy, (cart.get(d.buy) || 0) + quantity); toast(t().added); }
    else if (d.quantity) { quantity = Math.min(99, Math.max(1, quantity + Number(d.quantity))); $('quantity').textContent = quantity; }
    else if (d.line) {
      setCart(d.line, cart.get(d.line) + Number(d.by));
      render();
      ($('view').querySelector(`[data-line="${d.line}"][data-by="${d.by}"]`) || $('view').querySelector('h1')).focus({ preventScroll: true });
    } else if ('empty' in d) { cart.clear(); saveCart(); render(); $('view').querySelector('h1').focus(); }
    else if (d.fav) {
      if (!favorites.delete(d.fav)) favorites.add(d.fav);
      store.set('favorites', [...favorites]);
      const on = favorites.has(d.fav);
      el.setAttribute('aria-pressed', on);
      el.setAttribute('aria-label', on ? t().unlike : t().like);
    } else if ('share' in d) share();
    else if (d.lang) { setLang(d.lang); $('view').querySelector(`[data-lang="${lang}"]`).focus({ preventScroll: true }); }
    else if ('clear' in d) { $('search').value = ''; setQuery(''); $('search').focus(); }
  });
  document.addEventListener('change', (event) => {
    if (!event.target.matches('[data-lang-select]')) return;
    setLang(event.target.value);
    $('view').querySelector('[data-lang-select]').focus({ preventScroll: true });
  });
  document.addEventListener('input', (event) => { if (event.target.id === 'search') setQuery(event.target.value); });
  document.addEventListener('submit', (event) => { event.preventDefault(); $('search').blur(); });

  /* ---------- Prix du moment : le téléphone peut garder l'ancien catalog.js dix minutes, donc on le redemande au site ---------- */
  async function refresh() {
    let fresh;
    try {
      const text = await (await fetch(document.querySelector('script[src^="catalog.js"]').src, { cache: 'no-cache' })).text();
      fresh = JSON.parse(text.split('window.FRIO_CATALOG =')[1].trim().replace(/;$/, '')).products;
    } catch (e) { return; } // pas de réseau : la carte déjà chargée reste affichée
    const changed = fresh.filter(({ id, priceDZD, available }) => byId.has(id) && (byId.get(id).priceDZD !== priceDZD || byId.get(id).available !== available));
    if (!changed.length) return;
    changed.forEach(({ id, priceDZD, available }) => Object.assign(byId.get(id), { priceDZD, available }));
    index = buildIndex();
    const gone = changed.filter((p) => p.available === false && cart.delete(p.id));
    if (gone.length) { saveCart(); toast(`${byId.get(gone[0].id).name[lang]} : ${t().no}`); }
    if (document.body.dataset.view === 'home') { $('results').innerHTML = results(); return; } // sans fermer le clavier
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  }

  history.scrollRestoration = 'manual';
  depth = (history.state && history.state.depth) || 0;
  show(false);
  if (location.protocol !== 'file:') {
    refresh();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  }
})();
