/* Quote — catalog sources, editor, import/export and hosted sync.
   Loaded right after the page's inline script; uses its globals (appState, saveState, renderCatalog,
   normalizeCatalog, catState, catToast, renderTable, openCatalog, escapeHtml, GENERAL_CATALOG, LINE_CATALOGS)
   and t() from i18n.js.

   Where a catalog can come from:
     general · retina · pacs · infra   built in, read-only (editing one saves a copy as "My catalog")
     shop                              the Carino shop's catalog (shop.carino.systems/catalog.json): Carino's licences,
                                       plans, services and support hours at the shop's prices, each linking to its shop
                                       page. Read like a published one (on load, on focus, every 5 minutes; the last good
                                       copy is kept) but built in: nothing to connect, no question asked.
     mine                              the visitor's own, edited here, kept in this browser (localStorage)
     hosted                            a JSON file the visitor's organisation publishes at an https URL,
                                       the desk.carino.systems model: Quote only reads it, re-checks it on
                                       every load, on focus and every 5 minutes, and keeps the last good copy.
   The file format (export it here to get a valid one):
     { "appType": "carino_quote_catalog", "version": 1, "name": "…", "revision": "3",
       "defaults": { "currency": "MXN", "vatRate": 16 },   ← what a quote switches to with this catalog
       "hiddenCategories": ["…"], "disclaimer": "…",
       "items": [ { "category", "description", "provider", "price" (number, or null = quoted after a visit),
                    "currency" (ISO 4217), "vatIncluded" (bool), "note", "link" (https) } ] }
   A spreadsheet works too: CSV with the columns category, description, provider, price, currency,
   vat_included, note, link (Spanish headers are understood; "," ";" or tab as separator). */
(function () {
  'use strict';
  const LS_MINE = 'quoteMyCatalog', LS_SRC = 'quoteCatalogSource', LS_RAW = 'quoteCatalogRaw', LS_SHOP = 'quoteShopCatalog';
  const SYNC_EVERY = 5 * 60 * 1000, MAX_ITEMS = 2000;
  // Revision of the built-in catalogs: bump it whenever their items or prices change.
  const BUILTIN_REV = '2026-10-28';
  // Hidden unless the visitor shows them: PACS work is quoted after an on-site assessment.
  const DEFAULT_HIDDEN = { general: ['DICOM & Medical Imaging'] };
  const COLS = ['category', 'description', 'provider', 'price', 'currency', 'vat_included', 'note', 'link'];
  const ALIASES = {
    category: ['category', 'categoria', 'categoría', 'rubro'], description: ['description', 'descripcion', 'descripción', 'concepto', 'desc'],
    provider: ['provider', 'proveedor', 'marca'], price: ['price', 'precio', 'importe', 'precio unitario'], currency: ['currency', 'moneda', 'divisa'],
    vat_included: ['vat_included', 'vatincluded', 'vatstripped', 'iva_incluido', 'iva incluido', 'incluye iva', 'incl_vat'],
    note: ['note', 'notes', 'nota', 'notas'], link: ['link', 'url', 'enlace'],
  };

  const T = s => (typeof t === 'function' ? t(s) : s);
  const esc = s => escapeHtml(s == null ? '' : String(s));
  const lsGet = k => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  function lsSet(k, v) {
    try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); return true; }
    catch (e) { catToast(T('Could not save: browser storage is full'), 'err'); return false; }
  }

  /* ───────────── cleaning anything that comes in ───────────── */
  const str = (v, n) => (v == null ? '' : String(v)).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
  const safeLink = u => { u = str(u, 500); return /^https?:\/\/[^\s]+$/i.test(u) ? u : ''; };
  const truthy = v => v === true || /^(1|true|yes|y|si|sí|x)$/i.test(String(v == null ? '' : v).trim());
  function parsePrice(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    // The first number in the text, with what stands before it: 'S/. 1,500.00', 'Rs.1500' and 'M.N. 1500' carry a
    // currency's own dot, which is not a decimal point; '.50' and '$.50' do start with one.
    const m = /^(\D*)(\d[\d.,]*(?:[ \u00a0\u202f'’]\d{3}(?!\d)[\d.,]*)*)/.exec(String(v));
    if (!m) return null;
    let s = m[2].replace(/[^\d.,]/g, '').replace(/[.,]+$/, '');
    if (/(^|[^\p{L}.,/])[.,]$/u.test(m[1])) s = '.' + s;
    if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');   // 1.234.567
    if (m[1].includes('-')) s = '-' + s;
    if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    else if (s.includes(',')) s = /,\d{3}(?!\d)/.test(s) && !/,\d{1,2}$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    const n = parseFloat(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  }
  function cleanItem(raw, defCur) {
    if (!raw || typeof raw !== 'object') return null;
    const description = str(raw.description != null ? raw.description : raw.desc, 200);
    if (!description) return null;
    const cur = str(raw.currency, 3).toUpperCase();
    const vat = raw.vatIncluded != null ? raw.vatIncluded : raw.vatStripped != null ? raw.vatStripped : raw.vat_included;
    return {
      category: str(raw.category, 80) || 'General', description, provider: str(raw.provider, 80),
      price: parsePrice(raw.price), currency: /^[A-Z]{3}$/.test(cur) ? cur : defCur,
      note: str(raw.note != null ? raw.note : raw.notes, 400), vatStripped: truthy(vat), link: safeLink(raw.link || raw.url),
    };
  }
  function cleanCatalog(c, fallbackName) {
    const defCur = /^[A-Z]{3}$/.test(str(c.currency, 3).toUpperCase()) ? str(c.currency, 3).toUpperCase() : (appState.config.targetCurrency || 'USD');
    const items = (c.items || []).slice(0, MAX_ITEMS).map(x => cleanItem(x, defCur)).filter(Boolean);
    return {
      name: str(c.name, 80) || fallbackName || T('My catalog'), revision: str(c.revision != null ? c.revision : c.version, 40),
      items, hiddenCategories: Array.isArray(c.hiddenCategories) ? c.hiddenCategories.map(x => str(x, 80)).filter(Boolean) : null,
      disclaimer: str(c.disclaimer, 2000), defaults: cleanDefaults(c.defaults), dropped: (c.items || []).length - items.length,
    };
  }
  // A catalog's suggested quote settings: currency (ISO 4217) and VAT %; either may be absent.
  function cleanDefaults(d) {
    if (!d || typeof d !== 'object') return null;
    const cur = str(d.currency, 3).toUpperCase(), vat = d.vatRate == null || d.vatRate === '' ? NaN : parseFloat(d.vatRate);
    const out = {};
    if (/^[A-Z]{3}$/.test(cur)) out.currency = cur;
    if (isFinite(vat) && vat >= 0 && vat <= 100) out.vatRate = vat;
    return Object.keys(out).length ? out : null;
  }

  /* ───────────── formats ───────────── */
  // JSON: this format, a whole Quote config (its "catalog"), or a bare array of items.
  function fromJSON(json) {
    if (Array.isArray(json)) return { items: json };
    if (json && typeof json === 'object') {
      if (json.appType === 'carino_quote_catalog' || Array.isArray(json.items)) return json;
      if (Array.isArray(json.catalog)) return { name: json.organization && json.organization.name, items: json.catalog, disclaimer: json.disclaimer, defaults: json.defaults };
    }
    throw new Error(T('Not a Quote catalog'));
  }
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/, 1)[0] || '';
    const count = ch => first.split('"').filter((_, i) => i % 2 === 0).join('').split(ch).length - 1;
    const sep = [',', ';', '\t'].sort((a, b) => count(b) - count(a))[0];
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"' && f === '') q = true;   // a quote is special only at the start of a field
      else if (ch === sep) { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += ch;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    const live = rows.filter(r => r.some(c => c.trim() !== ''));
    if (live.length < 2) throw new Error(T('The CSV needs a header row and at least one item'));
    const fold = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
    const head = live[0].map(fold), idx = {};
    COLS.forEach(k => { idx[k] = head.findIndex(h => ALIASES[k].map(fold).includes(h)); });
    if (idx.description < 0) throw new Error(T('The CSV has no "description" column'));
    return { items: live.slice(1).map(r => Object.fromEntries(COLS.filter(k => idx[k] >= 0).map(k => [k, r[idx[k]]]))) };
  }
  function parseAny(text, nameHint) {
    const s = text.trim();
    const raw = /^[\[{]/.test(s) ? fromJSON(JSON.parse(s)) : parseCSV(text);
    return cleanCatalog(raw, nameHint);
  }
  function toJSON(cat) {
    return JSON.stringify({
      appType: 'carino_quote_catalog', version: 1, name: cat.name || '', revision: cat.revision || '', defaults: cat.defaults || undefined,
      hiddenCategories: cat.hiddenCategories || [], disclaimer: cat.disclaimer || undefined,
      items: cat.items.map(i => {
        const o = { category: i.category, description: i.description };
        if (i.provider) o.provider = i.provider;
        o.price = i.price == null ? null : i.price; o.currency = i.currency;
        if (i.vatStripped) o.vatIncluded = true;
        if (i.note) o.note = i.note;
        if (i.link) o.link = i.link;
        return o;
      }),
    }, null, 2);
  }
  function toCSV(items) {
    const cell = v => { const s = v == null ? '' : String(v); return /[",\n;\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [COLS.join(',')].concat(items.map(i =>
      [i.category, i.description, i.provider, i.price == null ? '' : i.price, i.currency, i.vatStripped ? 'yes' : '', i.note, i.link].map(cell).join(',')));
    return '﻿' + lines.join('\r\n') + '\r\n';   // BOM: Excel opens UTF-8 accents correctly
  }
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  const fileName = (cat, ext) => (str(cat.name, 60).replace(/[^\wÀ-ɏ-]+/g, '-').replace(/^-|-$/g, '') || 'catalog') + (cat.revision ? '-r' + cat.revision.replace(/[^\w.-]/g, '') : '') + '.' + ext;

  // A request that is given up after 15 s, or by stop(): a host that never answers must not hold up the next one.
  function timed() {
    const ctl = new AbortController(), kill = setTimeout(() => ctl.abort(new Error('timeout')), 15000);
    return { signal: ctl.signal, done: () => clearTimeout(kill), stop: () => { clearTimeout(kill); ctl.abort(); } };
  }

  /* ───────────── the Carino shop ───────────── */
  // Its address can be pointed at a test shop only on a local copy of Quote (localStorage quoteShopOrigin).
  const SHOP = (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) && localStorage.getItem('quoteShopOrigin')) || 'https://shop.carino.systems';
  function shopCatalog() {
    const s = lsGet(LS_SHOP);
    if (!s || typeof s.raw !== 'string') return null;
    try { return Object.assign(parseAny(s.raw, 'Carino'), { lastSync: s.lastSync }); } catch (e) { return null; }
  }
  let shopReading = null;   // the read under way: whoever asks meanwhile waits for the same one
  function syncShop() { return shopReading || (shopReading = readShop().finally(() => { shopReading = null; })); }
  async function readShop() {
    const run = timed();
    try {
      const res = await fetch(SHOP + '/catalog.json', { cache: 'no-store', credentials: 'omit', signal: run.signal });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      if (!parseAny(text, 'Carino').items.length) return;
      const prev = lsGet(LS_SHOP);
      lsSet(LS_SHOP, { raw: text, lastSync: Date.now() });
      // Items already on the quote are never touched by an update.
      if (!prev || prev.raw !== text) { if (appState.activeCatalog === 'shop') activate('shop', true); renderSwitch(); }
      else refreshOpen('shop');
    } catch (e) { /* offline, or the shop is down: the last good copy stays */ } finally { run.done(); }
  }
  // "Buy online": the quote's items that came from the shop (their link is a shop page), as a link that fills a cart
  // there with the same items and quantities. The shop prices them itself; a licence starts as one month, like the
  // catalog's monthly prices, and the customer can make it a year in the cart.
  const CART_MAX = 20;
  function shopCartLines(items) {
    const pre = SHOP.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/p/([a-z0-9-]{1,60})$', add = [];
    (items || []).forEach(i => {
      const m = new RegExp('^' + pre).exec(i.link || '');
      if (m) add.push(m[1] + ':' + Math.max(1, Math.min(500, Math.round(+i.qty || 1))));
    });
    return add;
  }
  function shopCartUrl(items) {
    const add = shopCartLines(items);
    return add.length ? SHOP + '/cart?add=' + add.slice(0, CART_MAX).join(',') + '&term=1' : null;
  }
  // How many of the quote's shop items that link leaves out.
  const shopCartLeftOut = items => Math.max(0, shopCartLines(items).length - CART_MAX);

  /* ───────────── sources ───────────── */
  const getMine = () => { const m = lsGet(LS_MINE); return m && Array.isArray(m.items) ? m : null; };
  const getSource = () => { const s = lsGet(LS_SRC); return s && typeof s.url === 'string' && s.url ? s : null; };
  function hosted() {
    const raw = localStorage.getItem(LS_RAW), src = getSource();
    if (!raw || !src) return null;
    try { return parseAny(raw, src.name || hostOf(src.url)); } catch (e) { return null; }
  }
  const hostOf = u => { try { return new URL(u).host; } catch (e) { return u; } };
  function sources() {
    const out = { general: { label: T('General'), items: GENERAL_CATALOG, builtin: true } };
    Object.entries(LINE_CATALOGS).forEach(([k, v]) => { out[k] = { label: v.label, items: v.items, builtin: true, defaults: v.defaults || { currency: 'MXN', vatRate: 16 } }; });
    const sh = shopCatalog();
    if (sh) out.shop = { label: T('Carino shop'), items: sh.items, hiddenCategories: sh.hiddenCategories, disclaimer: sh.disclaimer, revision: sh.revision,
      defaults: sh.defaults || { currency: 'MXN', vatRate: 16 }, shop: true, lastSync: sh.lastSync };
    const m = getMine(); if (m) out.mine = { label: m.name || T('My catalog'), items: m.items, hiddenCategories: m.hiddenCategories, disclaimer: m.disclaimer, revision: m.revision, defaults: cleanDefaults(m.defaults) };
    const h = hosted(); if (h) out.hosted = { label: h.name, items: h.items, hiddenCategories: h.hiddenCategories, disclaimer: h.disclaimer, revision: h.revision, defaults: h.defaults, remote: true };
    return out;
  }
  function activate(key, quiet, byUser) {
    const all = sources(), src = all[key] || all.general;
    if (appState.activeCatalog !== (all[key] ? key : 'general')) catState.cat = '__all';
    appState.activeCatalog = all[key] ? key : 'general';
    takeItems(src);
    // A catalog may carry a suggested disclaimer; it fills an empty one and never overwrites the visitor's.
    const d = appState.config.disclaimer || (appState.config.disclaimer = { on: false, text: '' });
    if (src.disclaimer && !d.text) {
      d.text = src.disclaimer;
      const box = document.getElementById('disc-text'); if (box) box.value = d.text;
    }
    saveState();
    if (!quiet) renderTable();   // the QR code on the quote may point at the catalog
    if (byUser) offerDefaults(src);
  }
  // The stored text a catalog is read from; null for the built-in ones.
  const rawOf = key => (key === 'shop' ? (lsGet(LS_SHOP) || {}).raw : key === 'hosted' ? localStorage.getItem(LS_RAW) : key === 'mine' ? localStorage.getItem(LS_MINE) : null) || null;
  let openRaw = null;   // the text appState.catalog came from
  function takeItems(src) {
    appState.catalog = src.items.map(i => Object.assign({}, i));
    openRaw = rawOf(appState.activeCatalog);
    normalizeCatalog();
    // The open browser's cards point into this list by number: they are drawn again whenever it changes.
    if (document.getElementById('cat-modal').classList.contains('open')) renderCatalog();
  }
  // The open catalog read again when its stored copy is newer, whoever stored it: this tab or another one.
  // Nothing is saved here, so a tab left in the background never writes its quote over the one being edited.
  function refreshOpen(key) {
    if (appState.activeCatalog !== key || rawOf(key) === openRaw) return;
    const src = sources()[key];
    if (src) takeItems(src);
  }
  const STORED = { [LS_SHOP]: 'shop', [LS_RAW]: 'hosted', [LS_MINE]: 'mine' };
  window.addEventListener('storage', e => { if (STORED[e.key]) refreshOpen(STORED[e.key]); });
  /* ───────────── per-catalog defaults ───────────── */
  // An empty quote takes the catalog's currency and VAT at once; a quote with items asks first.
  async function offerDefaults(src) {
    const d = src && src.defaults; if (!d) return;
    const cfg = appState.config, cur = d.currency && d.currency !== cfg.targetCurrency, vat = d.vatRate != null && +d.vatRate !== +cfg.vatRate;
    if (!cur && !vat) return;
    const what = [d.currency, d.vatRate != null ? d.vatRate + ' % ' + T('VAT') : ''].filter(Boolean).join(', ');
    if (appState.items.length && !(await ask(T('Use the catalog\'s defaults?'),
      esc(src.label + ': ' + what + '. ' + T('The items already on the quote are converted, not removed.')), T('Apply')))) return;
    applyDefaults(d);
    catToast('✓ ' + T('Quote set to') + ' ' + what);
  }
  function applyDefaults(d) {
    const cfg = appState.config;
    if (d.currency) {
      ensureCurrency(d.currency);
      cfg.targetCurrency = d.currency;
      const g = document.getElementById('global-currency'); if (g) g.value = d.currency;
    }
    if (d.vatRate != null) { cfg.vatRate = +d.vatRate; const v = document.getElementById('global-vat'); if (v) v.value = cfg.vatRate; }
    saveState();
    fetchRates().then(renderTable);
  }
  // The active catalog as a price list, without its hidden categories.
  function printActive() {
    const key = appState.activeCatalog || 'general', s = sources()[key] || sources().general, st = stamp();
    return exportCatalogPDF({ name: s.label, revision: st.rev || st.date, items: s.items, hidden: hiddenList(key),
      disclaimer: s.disclaimer || '', url: shareUrl() || '' });
  }
  // Which catalog an item came from, stamped on the item when it is added, and printed on the quote.
  function stamp() {
    const key = appState.activeCatalog || 'general', s = sources()[key] || sources().general;
    let rev = s.revision || '', date = '';
    if (s.builtin) { rev = BUILTIN_REV; }
    else if (key === 'mine') { const m = getMine(); date = m && m.saved ? localDay(m.saved) : ''; }
    else if (key === 'hosted') { const src = getSource() || {}; date = localDay(src.lastModified ? Date.parse(src.lastModified) : src.lastSync); }
    else if (key === 'shop') date = localDay(s.lastSync);
    return { key, label: s.label, rev, date };
  }
  // "Catalog: Infraestructura · rev. 2026-10-28", one entry per catalog the quote's items came from.
  function revisionLine(items) {
    const seen = new Map();
    (items || []).forEach(i => { const c = i.cat; if (c && c.label) seen.set(c.label + '|' + (c.rev || '') + '|' + (c.date || ''), c); });
    if (!seen.size) return '';
    return T('Catalog') + ': ' + [...seen.values()].map(c => c.label + (c.rev ? ' · ' + T('rev.') + ' ' + c.rev : '') + (c.date && c.date !== c.rev ? ' · ' + c.date : '')).join('; ');
  }

  // The link that reopens Quote on the active catalog (for the QR code), or null when it lives only in this browser.
  function shareUrl() {
    const base = /(^|\.)carino\.systems$/.test(location.hostname) ? location.origin + location.pathname : 'https://quote.carino.systems/';
    const key = appState.activeCatalog || 'general', src = getSource();
    if (key === 'mine') return null;
    if (key === 'hosted') return src ? base + '?catalog=' + encodeURIComponent(src.url) : null;
    return base + '?catalog=' + key;
  }
  const activeLabel = () => { const s = sources()[appState.activeCatalog]; return s ? s.label : T('General'); };

  /* ───────────── hidden categories ───────────── */
  function hiddenList(key) {
    key = key || appState.activeCatalog || 'general';
    const mine = appState.hiddenCats && appState.hiddenCats[key];
    if (Array.isArray(mine)) return mine;
    const s = sources()[key];
    return (s && s.hiddenCategories) || DEFAULT_HIDDEN[key] || [];
  }
  function toggleHidden(cat) {
    const key = appState.activeCatalog || 'general', list = hiddenList(key).slice(), i = list.indexOf(cat);
    if (i >= 0) list.splice(i, 1); else list.push(cat);
    appState.hiddenCats = Object.assign({}, appState.hiddenCats, { [key]: list });
    if (catState.cat === cat && i < 0) catState.cat = '__all';
    saveState(); renderCatalog();
  }
  const isHidden = cat => hiddenList().includes(cat);

  /* ───────────── hosted sync (desk.carino.systems model) ───────────── */
  function normalizeUrl(input) {
    const raw = (input || '').trim();
    if (!/^https?:\/\//i.test(raw)) return null;
    let u; try { u = new URL(raw); } catch (e) { return null; }
    if (location.protocol === 'https:' && u.protocol === 'http:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname)) return null;
    return u.href;
  }
  let syncing = null, lastError = '';   // syncing: the check under way, a timed()
  // Disconnecting or connecting another catalog ends the check under way; what it had read is not kept.
  function stopSync() { if (syncing) { syncing.stop(); syncing = null; } }
  async function sync(manual) {
    const src = getSource();
    if (!src || syncing) return 'unchanged';
    const run = syncing = timed();
    renderSourceBox();
    try {
      const conditional = !src.noConditional && !!(src.etag || src.lastModified);
      const go = cond => {
        const headers = {};
        if (cond) { if (src.etag) headers['If-None-Match'] = src.etag; if (src.lastModified) headers['If-Modified-Since'] = src.lastModified; }
        return fetch(src.url, { cache: 'no-store', credentials: 'omit', redirect: 'follow', headers, signal: run.signal });
      };
      let res;
      if (conditional) {
        // Conditional headers force a CORS preflight that many static hosts refuse; fall back to plain
        // requests for this source on the first sign of that, permanently.
        try { res = await go(true); } catch (e) { res = await go(false); src.noConditional = true; }
      } else res = await go(false);
      if (syncing !== run) return 'stopped';
      if (res.status === 304) { src.lastSync = Date.now(); lsSet(LS_SRC, src); lastError = ''; refreshOpen('hosted'); return 'unchanged'; }
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      if (syncing !== run) return 'stopped';
      const cat = parseAny(text, hostOf(src.url));
      if (!cat.items.length) throw new Error(T('The file has no items'));
      src.etag = res.headers.get('ETag') || ''; src.lastModified = res.headers.get('Last-Modified') || '';
      src.lastSync = Date.now(); src.name = cat.name; lastError = '';
      const changed = text !== localStorage.getItem(LS_RAW), prevRev = src.revision || '';
      src.revision = cat.revision;
      lsSet(LS_SRC, src);
      if (!changed) { refreshOpen('hosted'); return 'unchanged'; }
      lsSet(LS_RAW, text);
      if (appState.activeCatalog === 'hosted') activate('hosted', !manual);
      // Items already on the quote are never touched by a sync.
      catToast('⬇ ' + T('Catalog updated') + ': ' + cat.name + (cat.revision ? ` (${prevRev && prevRev !== cat.revision ? prevRev + ' → ' : ''}${cat.revision})` : ''));
      return 'updated';
    } catch (e) {
      if (syncing !== run) return 'stopped';
      lastError = e.message || String(e);
      if (manual) catToast(T('Could not read the catalog') + ': ' + lastError, 'err');
      return 'error';
    } finally { run.done(); if (syncing === run) syncing = null; renderSourceBox(); renderSwitch(); }
  }
  let before = null;   // what was connected before an attempt that has not finished: { src, raw }
  async function connect(url) {
    const u = normalizeUrl(url);
    if (!u) { catToast(T('Use an https:// address'), 'err'); return false; }
    stopSync();
    before = before || { src: getSource(), raw: localStorage.getItem(LS_RAW) };
    const prev = before.src, prevRaw = before.raw;
    lsSet(LS_SRC, { url: u });
    lsSet(LS_RAW, prev && prev.url === u ? prevRaw : null);
    const r = await sync(true);
    if (r === 'stopped') return false;   // disconnected, or another address given, meanwhile
    before = null;
    if (r === 'error' || !hosted()) { lsSet(LS_SRC, prev); if (prevRaw != null) lsSet(LS_RAW, prevRaw); renderSourceBox(); return false; }
    activate('hosted', false, true); startSync();
    return true;
  }
  function disconnect() {
    stopSync(); before = null;
    lsSet(LS_SRC, null); localStorage.removeItem(LS_RAW); lastError = '';
    if (appState.activeCatalog === 'hosted') activate('general');
    renderSourceBox(); renderSwitch();
  }
  let timer = null;
  function startSync() {
    if (timer || !getSource()) return;
    sync(false);
    timer = setInterval(() => { if (!document.hidden) sync(false); }, SYNC_EVERY);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sync(false); });
  }

  /* ───────────── a small confirm dialog (same look as Reset All) ───────────── */
  function ask(title, body, ok) {
    return new Promise(resolve => {
      const scrim = document.createElement('div');
      scrim.className = 'modal-scrim'; scrim.dataset.ask = '1'; scrim.tabIndex = -1;
      scrim.innerHTML = `<div class="modal" role="alertdialog" aria-modal="true"><div class="modal-head"><div class="modal-title">${esc(title)}</div></div>
        <div class="modal-body">${body}</div><div class="modal-foot"><button type="button" class="btn btn-ghost" data-r="0">${esc(T('Cancel'))}</button>
        <button type="button" class="btn btn-primary" data-r="1">${esc(ok)}</button></div></div>`;
      scrim.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b || e.target === scrim) { scrim.remove(); resolve(!!(b && b.dataset.r === '1')); } });
      // Escape is Cancel; stopped here so the catalog behind does not close too.
      scrim.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); scrim.remove(); resolve(false); } });
      document.body.append(scrim);
      scrim.querySelector('[data-r="1"]').focus();
    });
  }

  /* ───────────── catalog browser additions ───────────── */
  function renderSwitch() {
    const box = document.getElementById('cat-switch'); if (!box) return;
    const all = sources(), cur = appState.activeCatalog || 'general';
    box.innerHTML = Object.entries(all).map(([k, s]) =>
      `<button type="button" data-cat-src="${k}" class="${k === cur ? 'active' : ''}" title="${esc(s.shop ? T('Published by Carino (shop.carino.systems)') : s.remote ? T('Published by your organisation') : s.builtin ? T('Built in') : T('Saved in this browser'))}">${s.remote || s.shop ? '⇅ ' : ''}${esc(s.label)}</button>`).join('') +
      `<button type="button" class="cat-edit" data-cat-edit>✎ ${esc(T('Edit catalog'))}</button>` +
      `<button type="button" class="cat-edit" data-cat-print title="${esc(T('Print this catalog as a price list (hidden categories are left out)'))}">⎙ ${esc(T('Price list'))}</button>`;
  }
  document.addEventListener('click', e => {
    const s = e.target.closest('[data-cat-src]');
    if (s) { activate(s.dataset.catSrc, false, true); catState.cat = '__all'; renderCatalog(); return; }
    if (e.target.closest('[data-cat-edit]')) { openEditor(); return; }
    if (e.target.closest('[data-cat-print]')) { printActive(); return; }
    const h = e.target.closest('[data-cat-hide]');
    if (h) { e.stopPropagation(); toggleHidden(h.dataset.catHide); return; }
    if (e.target.closest('[data-cat-showhidden]')) {
      catState.showHidden = !catState.showHidden;
      if (!catState.showHidden && catState.cat !== '__all' && isHidden(catState.cat)) catState.cat = '__all';
      renderCatalog();
    }
  });

  /* ───────────── the catalog workspace ─────────────
     A full page under the navbar: the catalog's rail (which catalog, its name and revision, categories with
     their counts and visibility, the quote defaults, Import), the item list (search, category, price and VAT
     filters) and, once an item is picked, its editor. Edits go to a working copy (draft): Save changes in the
     item editor puts one item's edits into it, Cancel drops them; Save catalog (Save as my catalog for a
     built-in, shop or published one, whose source is never written) keeps the copy in this browser.
     Import and Share are views of their own (the bottom bar on a phone). */
  let draft = null, draftOrigin = '', draftDirty = false, edFilter = '', saveError = '';
  // What the list shows and which item is open; kept while the workspace is closed, for the same catalog.
  const ui = { origin: '', cat: '__all', price: '', vat: '', q: '', sel: null, scroll: 0, view: 'items' };
  let form = null, formDirty = false;   // the item editor's copy of the item being edited; sel 'new' for a new one
  const svg = id => `<svg class="ic" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const icon = c => { const k = typeof catIcon === 'function' ? catIcon(c) : ''; return `<span class="q-cat-ic${k ? '' : ' neutral'}">${svg('c-' + (k || 'box'))}</span>`; };
  const money2 = n => (+n).toFixed(2);
  const $ = id => document.getElementById(id);

  function buildEditor() {
    if ($('ced-modal')) return;
    const el = document.createElement('div');
    el.id = 'ced-modal'; el.className = 'cw'; el.setAttribute('translate', 'no');
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'ced-title');
    el.innerHTML = `
      <aside class="cw-rail" id="cw-rail" aria-label="${esc(T('Catalog'))}">
        <div class="cw-rail-h"><h2 id="ced-title">${esc(T('Catalog'))}</h2>
          <button type="button" class="q-icon-btn cw-only-narrow" data-ced="rail" aria-label="${esc(T('Close'))}">${svg('x')}</button></div>
        <div class="field"><label for="ced-src">${esc(T('Active catalog'))}</label><select class="select" id="ced-src"></select></div>
        <div class="cw-2"><div class="field"><label for="ced-name">${esc(T('Catalog name'))}</label><input class="input" id="ced-name" maxlength="80"></div>
          <div class="field"><label for="ced-rev">${esc(T('Revision'))}</label><input class="input" id="ced-rev" maxlength="40"></div></div>
        <p class="cw-stat num" id="ced-count"></p>
        <nav class="cw-cats" id="ced-cats-nav" aria-label="${esc(T('Categories'))}"></nav>
        <p class="q-hint">${esc(T('Hidden categories stay out of the catalog browser and the price list, for everyone you share the file with.'))}</p>
        <details class="cw-defs" open><summary>${esc(T('Quote defaults'))}</summary>
          <p class="q-hint">${esc(T('A quote switches to these when this catalog is picked'))}</p>
          <div class="cw-2"><div class="field"><label for="ced-dcur">${esc(T('Currency'))}</label><input class="input" id="ced-dcur" maxlength="3" list="ced-curs" autocomplete="off"></div>
          <div class="field"><label for="ced-dvat">${esc(T('VAT (%)'))}</label><input class="input" id="ced-dvat" inputmode="decimal"></div></div></details>
        <div class="cw-rail-acts">
          <button type="button" class="btn" data-ced-view="import">${svg('folder')}<span>${esc(T('Import catalog'))}</span></button>
          <button type="button" class="btn" data-ced-view="share">${svg('ext')}<span>${esc(T('Share'))}</span></button>
        </div>
      </aside>
      <section class="cw-main" id="ced-items" aria-label="${esc(T('Items'))}">
        <div class="cw-bar">
          <button type="button" class="btn cw-only-narrow" data-ced="rail">${svg('grid')}<span id="ced-railbtn">${esc(T('Catalog'))}</span></button>
          <h2 class="cw-title" id="ced-list-title"></h2>
          <button type="button" class="btn btn-primary" data-ced="add">${svg('plus')}<span>${esc(T('Add item'))}</span></button>
        </div>
        <div class="cw-filters">
          <div class="q-input-ic cw-search"><input class="input" id="ced-q" type="search" placeholder="${esc(T('Search description or provider'))}" aria-label="${esc(T('Search description or provider'))}" autocomplete="off"></div>
          <select class="select cw-only-mid" id="ced-fcat" aria-label="${esc(T('Category'))}"></select>
          <select class="select" id="ced-fprice" aria-label="${esc(T('Price'))}">
            <option value="">${esc(T('All prices'))}</option><option value="priced">${esc(T('With a price'))}</option>
            <option value="request">${esc(T('On request'))}</option><option value="free">${esc(T('No charge'))}</option></select>
          <select class="select" id="ced-fvat" aria-label="${esc(T('VAT'))}">
            <option value="">${esc(T('Any VAT basis'))}</option><option value="incl">${esc(T('Price includes VAT'))}</option><option value="net">${esc(T('Price before VAT'))}</option></select>
          <button type="button" class="q-link" data-ced="clearf" id="ced-clearf" hidden>${esc(T('Clear filters'))}</button>
        </div>
        <p class="cw-found num" id="ced-found" aria-live="polite"></p>
        <ul class="cw-list" id="ced-rows" role="listbox" aria-label="${esc(T('Items'))}"></ul>
        <datalist id="ced-cats"></datalist><datalist id="ced-curs"></datalist>
      </section>
      <section class="cw-ed" id="ced-ed" aria-labelledby="ced-ed-title" hidden>
        <div class="cw-ed-h">
          <button type="button" class="q-icon-btn cw-only-narrow" data-ced="edcancel" aria-label="${esc(T('Back'))}">${svg('chev')}</button>
          <h2 id="ced-ed-title">${esc(T('Edit item'))}</h2>
          <button type="button" class="q-icon-btn" data-ced="edmenu" aria-haspopup="true" aria-expanded="false" aria-label="${esc(T('More'))}">${svg('dots-v')}</button>
          <div class="cs-menu-panel cw-edmenu" id="ced-edmenu" role="menu" hidden>
            <button type="button" class="cs-menu-item" role="menuitem" data-ced="eddup">${svg('copy')} <span>${esc(T('Duplicate'))}</span></button>
            <button type="button" class="cs-menu-item danger" role="menuitem" data-ced="eddel">${svg('trash')} <span>${esc(T('Remove'))}</span></button>
          </div>
        </div>
        <form class="cw-ed-b" id="ced-form" novalidate>
          <div class="field"><label for="cf-description">${esc(T('Description'))}</label><textarea class="input" id="cf-description" rows="2" maxlength="200" aria-describedby="cf-description-err"></textarea><p class="q-field-err" id="cf-description-err" hidden></p></div>
          <div class="field"><label for="cf-category">${esc(T('Category'))}</label><input class="input" id="cf-category" list="ced-cats" maxlength="80" autocomplete="off"><p class="q-hint">${esc(T('Type a new name to add a category.'))}</p></div>
          <div class="field"><label for="cf-provider">${esc(T('Provider'))}</label><input class="input" id="cf-provider" maxlength="80"></div>
          <div class="cw-2"><div class="field"><label for="cf-price">${esc(T('Unit price'))}</label><input class="input num" id="cf-price" inputmode="decimal" placeholder="${esc(T('On request'))}" aria-describedby="cf-price-err"></div>
            <div class="field"><label for="cf-cur">${esc(T('Currency'))}</label><input class="input" id="cf-cur" maxlength="3" list="ced-curs" autocomplete="off" aria-describedby="cf-currency-err"></div></div>
          <p class="q-field-err" id="cf-price-err" hidden></p><p class="q-field-err" id="cf-currency-err" hidden></p>
          <p class="q-hint">${esc(T('Leave the price empty for items quoted after a visit; 0 means no charge.'))}</p>
          <div class="check-row"><input type="checkbox" id="cf-vatStripped"><label for="cf-vatStripped">${esc(T('The price includes VAT'))}</label></div>
          <div class="field"><label for="cf-note">${esc(T('Notes'))}</label><textarea class="input" id="cf-note" rows="3" maxlength="400"></textarea></div>
          <div class="field"><label for="cf-link">${esc(T('Link'))}</label><input class="input" id="cf-link" type="url" inputmode="url" maxlength="500" placeholder="https://" aria-describedby="cf-link-err"><p class="q-field-err" id="cf-link-err" hidden></p></div>
        </form>
        <div class="cw-ed-f"><button type="button" class="btn btn-ghost" data-ced="edcancel">${esc(T('Cancel'))}</button>
          <button type="button" class="btn btn-primary" data-ced="edsave">${esc(T('Save changes'))}</button></div>
      </section>
      <section class="cw-main cw-share" id="ced-share" hidden>
        <div class="cw-bar"><h2 class="cw-title" id="ced-share-title"></h2></div>
        <div class="cw-share-b">
        <section data-part="import"><h3>${esc(T('Start from'))}</h3><div class="ced-row" id="ced-from"></div></section>
        <section data-part="import"><h3>${esc(T('Import'))}</h3>
          <p>${esc(T('A .json exported from Quote, or a spreadsheet saved as .csv with the columns category, description, provider, price, currency, vat_included, note, link.'))}</p>
          <div class="ced-row"><label class="btn">${svg('folder')} ${esc(T('Choose a file…'))}<input type="file" id="ced-file" accept=".json,.csv,.txt,application/json,text/csv" hidden></label>
            <label class="ced-mode"><input type="checkbox" id="ced-append"> ${esc(T('Add to the current items instead of replacing them'))}</label></div>
          <textarea class="input ced-paste" id="ced-paste" rows="4" placeholder="${esc(T('…or paste JSON or CSV here'))}" aria-label="${esc(T('…or paste JSON or CSV here'))}"></textarea>
          <div class="ced-row"><button type="button" class="btn" data-ced="paste">${esc(T('Import pasted text'))}</button></div>
          <div id="ced-imp-msg" role="status"></div></section>
        <section data-part="share"><h3>${esc(T('Export'))}</h3>
          <div class="ced-row"><button type="button" class="btn" data-ced="json">${svg('download')} JSON</button><button type="button" class="btn" data-ced="csv">${svg('download')} CSV</button>
            <button type="button" class="btn btn-ghost" data-ced="tpl">${svg('download')} ${esc(T('CSV template'))}</button>
            <button type="button" class="btn" data-ced="print">${svg('printer')} ${esc(T('Price list'))} (PDF)</button></div>
          <p>${esc(T('Edit the CSV in Excel or Google Sheets, then import it back here.'))}</p></section>
        <section data-part="share"><h3>${esc(T('Publish for your team'))}</h3>
          <p>${esc(T('Host the exported JSON at an https address that allows cross-origin reads (GitHub Pages, S3, R2, any web server). Quote reads it, checks it for changes every time it opens and every 5 minutes, and keeps the last good copy if the host is down. Nothing passes through Carino.'))}</p>
          <p class="q-hint">${esc(T('Connecting means this browser fetches that address; your catalog edits and quotes stay in this browser and are never uploaded.'))}</p>
          <div class="ced-row"><input class="input" id="ced-url" placeholder="https://example.com/catalog.json" aria-label="${esc(T('Catalog address'))}"><button type="button" class="btn btn-primary" data-ced="connect">${esc(T('Connect'))}</button></div>
          <div id="ced-source"></div></section>
        </div>
      </section>
      <div class="cw-foot">
        <span class="cw-state" id="ced-state" role="status" aria-live="polite"></span>
        <span class="ced-note" id="ced-note"></span><span class="sp"></span>
        <button type="button" class="btn btn-ghost" data-ced="close">${esc(T('Close'))}</button>
        <button type="button" class="btn btn-primary" data-ced="save" id="ced-save">${esc(T('Save as my catalog'))}</button>
      </div>
      <nav class="cw-bnav" aria-label="${esc(T('Catalog views'))}">
        <button type="button" class="q-bnav-btn" data-ced-view="items">${svg('grid')}<span>${esc(T('Items'))}</span></button>
        <button type="button" class="q-bnav-btn" data-ced-view="import">${svg('folder')}<span>${esc(T('Import'))}</span></button>
        <button type="button" class="q-bnav-btn" data-ced-view="share">${svg('ext')}<span>${esc(T('Share'))}</span></button>
      </nav>`;
    document.body.append(el);
    el.addEventListener('click', onEditorClick);
    el.addEventListener('input', onEditorInput);
    el.addEventListener('change', onEditorChange);
    el.addEventListener('keydown', onEditorKey);
    const f = $('ced-form'); if (f && f.addEventListener) f.addEventListener('submit', e => { e.preventDefault(); saveForm(); });
  }

  // tab: 'items' (the default), 'share' or 'import'.
  let opener = null;
  function openEditor(tab) {
    buildEditor();
    const s = sources()[appState.activeCatalog] || sources().general;
    draftOrigin = appState.activeCatalog || 'general';
    draft = { name: draftOrigin === 'mine' ? s.label : (s.builtin ? T('My catalog') : s.label), revision: s.revision || '',
      items: s.items.map(i => Object.assign({}, i)), hiddenCategories: hiddenList(draftOrigin).slice(), disclaimer: s.disclaimer || '',
      defaults: Object.assign({}, s.defaults) };
    draftDirty = false; saveError = ''; form = null; formDirty = false;
    // Search, filters, selection and scroll come back for the same catalog; another one starts clean.
    if (ui.origin !== draftOrigin) Object.assign(ui, { origin: draftOrigin, cat: '__all', price: '', vat: '', q: '', sel: null, scroll: 0 });
    if (typeof ui.sel === 'number' && !draft.items[ui.sel]) ui.sel = null;
    edFilter = ui.q;
    $('ced-name').value = draft.name;
    $('ced-rev').value = draft.revision;
    $('ced-dcur').value = draft.defaults.currency || '';
    $('ced-dvat').value = draft.defaults.vatRate != null ? draft.defaults.vatRate : '';
    $('ced-q').value = ui.q; $('ced-fprice').value = ui.price; $('ced-fvat').value = ui.vat;
    renderSrc(); renderFrom(); renderSourceBox();
    $('ced-note').textContent = s.builtin || s.remote || s.shop
      ? T('Editing a copy. Saving keeps it as "My catalog" in this browser; the original is not changed.') : '';
    const m = $('ced-modal');
    if (!m.classList.contains('open')) opener = document.activeElement;
    m.classList.add('open');
    document.body.classList.add('cw-open');
    setTab(true);
    showTab(tab === 'share' || tab === 'import' ? tab : 'items');
    if (ui.sel != null) openItem(ui.sel, true);
    renderRows(); renderState();
    const list = $('ced-rows'); if (list) list.scrollTop = ui.scroll || 0;
    setTimeout(() => { const f = tab === 'share' ? $('ced-url') : $('ced-q'); if (f && f.focus && !ui.sel) f.focus(); }, 30);
  }
  // The header's Catalog tab shows where the person is.
  function setTab(on) {
    document.querySelectorAll('#qTabs .q-tab').forEach(a => {
      const isCat = a.dataset && a.dataset.action === 'editCatalog', act = on ? isCat : a.getAttribute('href') === './';
      if (a.classList) a.classList.toggle('active', act);
      if (act) a.setAttribute('aria-current', 'page'); else if (a.removeAttribute) a.removeAttribute('aria-current');
    });
  }
  function closeEditor() {
    const m = $('ced-modal');
    const list = $('ced-rows'); if (list && list.scrollTop != null) ui.scroll = list.scrollTop;
    if (m) m.classList.remove('open');
    if (document.body.classList) document.body.classList.remove('cw-open');
    setTab(false);
    draft = null; form = null; formDirty = false;
    if (opener && opener.focus && opener.isConnected) opener.focus();
  }
  async function requestClose() {
    if (formDirty && !(await ask(T('Discard changes?'), esc(T('This item has changes that are not saved.')), T('Discard')))) return;
    if (draftDirty && !(await ask(T('Discard changes?'), esc(T('The catalog has unsaved changes.')), T('Discard')))) return;
    closeEditor();
  }
  function showTab(k) {
    ui.view = k;
    const m = $('ced-modal');
    if (m && m.setAttribute) m.setAttribute('data-view', k);
    $('ced-items').hidden = k !== 'items';
    $('ced-share').hidden = k === 'items';
    if (k !== 'items') { const ed = $('ced-ed'); if (ed) ed.hidden = true; }
    else { const ed = $('ced-ed'); if (ed) ed.hidden = form == null; }
    const title = $('ced-share-title'); if (title) title.textContent = k === 'import' ? T('Import catalog') : T('Share');
    const sh = $('ced-share');
    if (sh && sh.querySelectorAll) sh.querySelectorAll('[data-part]').forEach(p => { p.hidden = p.dataset.part !== k; });
    if (m && m.querySelectorAll) m.querySelectorAll('[data-ced-view]').forEach(b => {
      if (b.dataset.cedView === k) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
  }
  const curOpts = () => (appState.availableCurrencies || []).map(c => `<option value="${esc(c)}">`).join('');
  function renderSrc() {
    const sel = $('ced-src'); if (!sel) return;
    const all = sources();
    sel.innerHTML = Object.entries(all).map(([k, s]) => `<option value="${esc(k)}"${k === draftOrigin ? ' selected' : ''}>${esc(s.label)}${s.builtin ? ' · ' + esc(T('Built in')) : s.remote || s.shop ? ' · ' + esc(T('Published')) : ''}</option>`).join('');
    sel.value = draftOrigin;
  }
  function matches(it) {
    if (ui.cat !== '__all' && it.category !== ui.cat) return false;
    if (ui.price === 'priced' && (it.price == null || +it.price === 0)) return false;
    if (ui.price === 'request' && it.price != null) return false;
    if (ui.price === 'free' && (it.price == null || +it.price !== 0)) return false;
    if (ui.vat === 'incl' && !it.vatStripped) return false;
    if (ui.vat === 'net' && it.vatStripped) return false;
    const q = edFilter.trim().toLowerCase();
    return !q || [it.description, it.provider].join(' ').toLowerCase().includes(q);
  }
  function renderRows() {
    if (!draft) return;
    const cats = [...new Set(draft.items.map(i => i.category))];
    const counts = cats.map(c => [c, draft.items.filter(i => i.category === c).length]);
    const hidden = draft.hiddenCategories || [];
    if (ui.cat !== '__all' && !cats.includes(ui.cat)) ui.cat = '__all';
    const nav = $('ced-cats-nav');
    if (nav) nav.innerHTML = `<button type="button" class="cw-cat${ui.cat === '__all' ? ' active' : ''}" data-ced-cat="__all"${ui.cat === '__all' ? ' aria-current="true"' : ''}>${svg('grid')}<span class="cw-cat-n">${esc(T('All items'))}</span><span class="cw-cat-c num">${draft.items.length}</span></button>` +
      counts.map(([c, n]) => {
        const hid = hidden.includes(c);
        return `<div class="cw-cat-row${hid ? ' is-hidden' : ''}"><button type="button" class="cw-cat${ui.cat === c ? ' active' : ''}" data-ced-cat="${esc(c)}"${ui.cat === c ? ' aria-current="true"' : ''}>${icon(c)}<span class="cw-cat-n">${esc(c)}</span><span class="cw-cat-c num">${n}</span></button>` +
          `<button type="button" class="q-icon-btn cw-eye" data-ced-hide="${esc(c)}" aria-pressed="${hid ? 'false' : 'true'}" aria-label="${esc((hid ? T('Show this category') : T('Hide this category')) + ': ' + c)}" title="${esc(hid ? T('Hidden: show this category') : T('Shown: hide this category'))}">${svg(hid ? 'eye-off' : 'eye')}</button></div>`;
      }).join('');
    const fc = $('ced-fcat');
    if (fc) { fc.innerHTML = `<option value="__all">${esc(T('All categories'))}</option>` + cats.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join(''); fc.value = ui.cat; }
    const vis = draft.items.map((it, i) => ({ it, i })).filter(({ it }) => matches(it));
    const list = $('ced-rows');
    if (list) {
      list.innerHTML = !draft.items.length
        ? `<li class="cw-empty"><b>${esc(T('This catalog has no items yet.'))}</b> ${esc(T('Add one, or import a file.'))}</li>`
        : !vis.length ? `<li class="cw-empty"><b>${esc(T('No items match.'))}</b> <button type="button" class="q-link" data-ced="clearf">${esc(T('Clear filters'))}</button></li>`
        : vis.map(({ it, i }) => {
          const on = ui.sel === i;
          return `<li class="cw-row${on ? ' sel' : ''}" data-i="${i}" role="option" aria-selected="${on}" tabindex="${on || (ui.sel == null && i === vis[0].i) ? 0 : -1}">
            ${icon(it.category)}
            <span class="cw-row-t">${esc(it.description || T('(no description)'))}</span>
            <span class="cw-row-s">${esc([it.provider, it.category].filter(Boolean).join(' · '))}</span>
            <span class="cw-row-p num${it.price == null ? ' req' : ''}">${esc(it.price == null ? T('On request') : +it.price === 0 ? T('No charge') : money2(it.price) + ' ' + it.currency)}<small>${esc(it.price == null ? '' : it.vatStripped ? T('incl. VAT') : T('before VAT'))}</small></span>
            <button type="button" class="q-icon-btn cw-row-m" data-ced="rowmenu" aria-haspopup="true" aria-label="${esc(T('Actions for') + ' ' + it.description)}">${svg('dots-v')}</button>
          </li>`;
        }).join('');
    }
    const any = ui.cat !== '__all' || ui.price || ui.vat || edFilter.trim();
    const cf = $('ced-clearf'); if (cf) cf.hidden = !any;
    const found = $('ced-found'); if (found) found.textContent = any ? `${vis.length} / ${draft.items.length} ${T('items')}` : '';
    $('ced-cats').innerHTML = cats.map(c => `<option value="${esc(c)}">`).join('');
    $('ced-curs').innerHTML = curOpts();
    $('ced-count').textContent = `${draft.items.length} ${T('items')} · ${cats.length} ${T('categories')}`;
    const lt = $('ced-list-title'); if (lt) lt.textContent = ui.cat === '__all' ? T('All items') : ui.cat;
    const rb = $('ced-railbtn'); if (rb) rb.textContent = draft.name || T('Catalog');
  }
  // What the footer says: nothing when all is kept; unsaved or failed when not (never a "saved" line).
  function renderState() {
    const st = $('ced-state'), btn = $('ced-save');
    if (btn) { btn.textContent = draftOrigin === 'mine' ? T('Save catalog') : T('Save as my catalog'); btn.disabled = draftOrigin === 'mine' && !draftDirty; }
    if (!st) return;
    st.className = 'cw-state' + (saveError ? ' err' : draftDirty ? ' warn' : '');
    st.textContent = saveError ? '✖ ' + saveError : draftDirty ? '● ' + T('Unsaved changes') : '';
  }
  function markDirty() { draftDirty = true; saveError = ''; renderState(); }

  /* the item editor */
  // The currency field is cf-cur: an id ending in -currency is a currency <select> elsewhere on the page.
  const cfId = f => 'cf-' + (f === 'currency' ? 'cur' : f);
  const FIELDS = ['description', 'category', 'provider', 'price', 'currency', 'vatStripped', 'note', 'link'];
  function openItem(i, quiet) {
    const it = i === 'new' ? { category: ui.cat !== '__all' ? ui.cat : ((draft.items[draft.items.length - 1] || {}).category || 'General'), description: '', provider: '', price: null,
      currency: (draft.defaults && draft.defaults.currency) || appState.config.targetCurrency || 'USD', note: '', vatStripped: false, link: '' } : draft.items[i];
    if (!it) return;
    ui.sel = i; form = Object.assign({}, it); formDirty = false;
    FIELDS.forEach(f => {
      const el = $(cfId(f)); if (!el) return;
      if (f === 'vatStripped') el.checked = !!form.vatStripped;
      else el.value = f === 'price' ? (form.price == null ? '' : form.price) : (form[f] || '');
      if (el.removeAttribute) el.removeAttribute('aria-invalid');
    });
    ['description', 'price', 'currency', 'link'].forEach(f => fErr(f, ''));
    const h = $('ced-ed-title'); if (h) h.textContent = i === 'new' ? T('New item') : T('Edit item');
    const ed = $('ced-ed'); if (ed) ed.hidden = false;
    const m = $('ced-modal'); if (m && m.classList) m.classList.add('cw-editing');
    if (!quiet) { renderRows(); setTimeout(() => { const d = $('cf-description'); if (d && d.focus) d.focus(); }, 30); }
  }
  function closeItem() {
    const back = ui.sel;
    ui.sel = null; form = null; formDirty = false;
    const ed = $('ced-ed'); if (ed) ed.hidden = true;
    const m = $('ced-modal'); if (m && m.classList) m.classList.remove('cw-editing');
    renderRows();
    const row = typeof back === 'number' && document.querySelector('#ced-rows [data-i="' + back + '"]');
    if (row && row.focus) row.focus();
  }
  function fErr(f, msg) {
    const e = $('cf-' + f + '-err'), inp = $(cfId(f));
    if (e) { e.textContent = msg; e.hidden = !msg; }
    if (inp && inp.setAttribute) { if (msg) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); }
  }
  // Save changes: this item's edits into the working copy, after checking them. Returns false when a field is wrong.
  function saveForm() {
    if (!form) return false;
    const v = f => { const el = $(cfId(f)); return el ? (f === 'vatStripped' ? !!el.checked : String(el.value == null ? '' : el.value)) : form[f]; };
    const desc = str(v('description'), 200), priceRaw = String(v('price')).trim(), cur = String(v('currency')).trim().toUpperCase(), link = String(v('link')).trim();
    const price = priceRaw === '' ? null : parsePrice(priceRaw);
    let ok = true;
    fErr('description', desc ? '' : T('Type a description.')); ok = ok && !!desc;
    const badPrice = priceRaw !== '' && (price == null || price < 0);
    fErr('price', badPrice ? T('Type a price of 0 or more, or leave it empty for On request.') : ''); ok = ok && !badPrice;
    const badCur = !/^[A-Z]{3}$/.test(cur);
    fErr('currency', badCur ? T('Type a three-letter currency code, such as USD or MXN.') : ''); ok = ok && !badCur;
    const badLink = link !== '' && !safeLink(link);
    fErr('link', badLink ? T('Type a web address that starts with https://') : ''); ok = ok && !badLink;
    if (!ok) { const f = ['description', 'price', 'currency', 'link'].find(k => { const e = $('cf-' + k + '-err'); return e && !e.hidden; }); const el = f && $(cfId(f)); if (el && el.focus) el.focus(); return false; }
    const item = { category: str(v('category'), 80) || 'General', description: desc, provider: str(v('provider'), 80), price,
      currency: cur, note: str(v('note'), 400), vatStripped: v('vatStripped'), link: safeLink(link) };
    if (ui.sel === 'new') { draft.items.push(item); ui.sel = draft.items.length - 1; }
    else draft.items[ui.sel] = item;
    form = Object.assign({}, item); formDirty = false;
    markDirty();
    // Saved into the copy: the editor closes on a narrow screen, stays on a wide one.
    if (window.matchMedia && window.matchMedia('(max-width: 1199px)').matches) closeItem(); else renderRows();
    catToast('✓ ' + T('Item updated'));
    return true;
  }
  async function pickItem(i) {
    if (ui.sel === i) return;
    if (formDirty && !(await ask(T('Discard changes?'), esc(T('This item has changes that are not saved.')), T('Discard')))) return;
    openItem(i);
  }
  let lastDel = null;
  function removeItem(i) {
    const [it] = draft.items.splice(i, 1);
    lastDel = { it, i };
    if (ui.sel === i) { ui.sel = null; form = null; formDirty = false; const ed = $('ced-ed'); if (ed) ed.hidden = true; }
    else if (typeof ui.sel === 'number' && ui.sel > i) ui.sel--;
    markDirty(); renderRows();
    catToast(T('Removed') + ': ' + it.description + ' — ' + T('Undo') + ': Ctrl+Z', 'info');
  }
  function undoRemove() {
    if (!lastDel || !draft) return;
    draft.items.splice(Math.min(lastDel.i, draft.items.length), 0, lastDel.it); lastDel = null;
    markDirty(); renderRows();
  }
  function dupItem(i) {
    draft.items.splice(i + 1, 0, Object.assign({}, draft.items[i]));
    markDirty(); openItem(i + 1);
  }
  // A row's ⋮: a small menu, reusing the quote's row menu look.
  function rowMenu(btn, i) {
    let m = $('ced-rowmenu');
    if (!m) {
      m = document.createElement('div'); m.id = 'ced-rowmenu'; m.className = 'cs-menu-panel q-rowmenu'; m.setAttribute('role', 'menu');
      m.innerHTML = `<button type="button" class="cs-menu-item" role="menuitem" data-rm="edit">${svg('pencil')} <span>${esc(T('Edit'))}</span></button>
        <button type="button" class="cs-menu-item" role="menuitem" data-rm="dup">${svg('copy')} <span>${esc(T('Duplicate'))}</span></button>
        <div class="cs-menu-div"></div><button type="button" class="cs-menu-item danger" role="menuitem" data-rm="del">${svg('trash')} <span>${esc(T('Remove'))}</span></button>`;
      $('ced-modal').append(m);
      m.addEventListener('click', async e => {
        const b = e.target.closest('[data-rm]'); if (!b) return;
        const k = +m.dataset.i; m.hidden = true;
        if (b.dataset.rm === 'edit') pickItem(k);
        else if (b.dataset.rm === 'dup') dupItem(k);
        else if (await ask(T('Remove this item?'), esc(draft.items[k].description), T('Remove'))) removeItem(k);
      });
      document.addEventListener('click', e => { if (!m.hidden && !m.contains(e.target) && !e.target.closest('[data-ced="rowmenu"]')) m.hidden = true; });
    }
    m.dataset.i = i; m.hidden = false;
    const r = btn.getBoundingClientRect(), mh = m.offsetHeight, mw = m.offsetWidth;
    m.style.top = (r.bottom + mh + 8 > innerHeight ? Math.max(8, r.top - mh - 4) : r.bottom + 4) + 'px';
    m.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw)) + 'px';
    const f = m.querySelector('.cs-menu-item'); if (f) f.focus();
  }

  function renderFrom() {
    const all = sources();
    $('ced-from').innerHTML = Object.entries(all).map(([k, s]) =>
      `<button type="button" class="btn" data-ced-from="${k}">${esc(s.label)} <span class="ced-n">${s.items.length}</span></button>`).join('');
  }
  function renderSourceBox() {
    const box = $('ced-source'); if (!box) return;
    const src = getSource();
    if (!src) { box.innerHTML = ''; return; }
    const when = src.lastSync ? new Date(src.lastSync).toLocaleString() : '—';
    const share = location.origin + location.pathname + '?catalog=' + encodeURIComponent(src.url);
    box.innerHTML = `<div class="ced-src">
      <div><b>${esc(T('Connected'))}:</b> <code>${esc(src.url)}</code></div>
      <div>${esc(T('Last checked'))}: ${esc(when)}${src.revision ? ' · ' + esc(T('Revision')) + ' ' + esc(src.revision) : ''}${syncing ? ' · ' + esc(T('checking…')) : ''}</div>
      ${lastError ? `<div class="ced-err">${esc(T('Last check failed'))}: ${esc(lastError)}. ${esc(T('Using the last good copy.'))}</div>` : ''}
      <div class="ced-row"><button type="button" class="btn" data-ced="syncnow">↻ ${esc(T('Check now'))}</button>
        <button type="button" class="btn" data-ced="copylink">${esc(T('Copy link for your team'))}</button>
        <button type="button" class="btn btn-ghost" data-ced="disconnect">${esc(T('Disconnect'))}</button></div>
      <p class="ced-hint">${esc(T('The link opens Quote with this catalog; each person confirms it once.'))} <code>${esc(share)}</code></p></div>`;
  }
  function onEditorInput(e) {
    const id = e.target.id;
    if (id === 'ced-q') { edFilter = ui.q = e.target.value; renderRows(); return; }
    if (id === 'ced-name') { draft.name = e.target.value; markDirty(); return; }
    if (id === 'ced-rev') { draft.revision = e.target.value; markDirty(); return; }
    if (id === 'ced-dcur') { draft.defaults.currency = e.target.value.toUpperCase(); markDirty(); return; }
    if (id === 'ced-dvat') { draft.defaults.vatRate = e.target.value; markDirty(); return; }
    if (/^cf-/.test(id || '')) formDirty = true;
  }
  async function onEditorChange(e) {
    const id = e.target.id;
    if (id === 'ced-file') { const file = e.target.files[0]; e.target.value = ''; if (file) file.text().then(txt => importText(txt, file.name)); return; }
    if (id === 'ced-fprice') { ui.price = e.target.value; renderRows(); return; }
    if (id === 'ced-fvat') { ui.vat = e.target.value; renderRows(); return; }
    if (id === 'ced-fcat') { ui.cat = e.target.value; renderRows(); return; }
    if (id === 'cf-vatStripped') { formDirty = true; return; }
    if (id === 'ced-src') {
      const key = e.target.value;
      if ((draftDirty || formDirty) && !(await ask(T('Discard changes?'), esc(T('The catalog has unsaved changes.')), T('Discard')))) { e.target.value = draftOrigin; return; }
      activate(key, false, true); openEditor(ui.view);
    }
  }
  function onEditorKey(e) {
    const row = e.target.closest && e.target.closest('.cw-row');
    if (row && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      const rows = [...document.querySelectorAll('#ced-rows .cw-row')], i = rows.indexOf(row), n = rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
      if (n) { rows.forEach(r => { r.tabIndex = -1; }); n.tabIndex = 0; n.focus(); }
      return;
    }
    if (row && (e.key === 'Enter' || e.key === ' ') && e.target === row) { e.preventDefault(); pickItem(+row.dataset.i); return; }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z' && lastDel && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); undoRemove(); }
    if (e.key === 'Enter' && e.target.closest && e.target.closest('#ced-form') && e.target.tagName === 'INPUT') { e.preventDefault(); saveForm(); }
  }
  // Import: checked first; the editor's items change only when the file is good, and it says how many.
  function importText(text, name) {
    let cat;
    const msg = (m, bad) => { const b = $('ced-imp-msg'); if (b) { b.className = 'alert ' + (bad ? 'err' : 'ok') + ' shape'; b.textContent = m; } };
    try { cat = parseAny(text, (name || '').replace(/\.[^.]+$/, '')); }
    catch (err) { catToast(T('Import failed') + ': ' + err.message, 'err'); msg(T('Import failed') + ': ' + err.message + ' ' + T('Nothing was changed.'), true); return false; }
    if (!cat.items.length) { catToast(T('Import failed') + ': ' + T('The file has no items'), 'err'); msg(T('Import failed') + ': ' + T('The file has no items') + ' ' + T('Nothing was changed.'), true); return false; }
    const append = $('ced-append').checked;
    draft.items = append ? draft.items.concat(cat.items) : cat.items;
    if (!append) {
      if (cat.name) { draft.name = cat.name; $('ced-name').value = cat.name; }
      draft.revision = cat.revision; $('ced-rev').value = cat.revision;
      if (cat.hiddenCategories) draft.hiddenCategories = cat.hiddenCategories;
      if (cat.disclaimer) draft.disclaimer = cat.disclaimer;
      if (cat.defaults) {
        draft.defaults = Object.assign({}, cat.defaults);
        $('ced-dcur').value = draft.defaults.currency || '';
        $('ced-dvat').value = draft.defaults.vatRate != null ? draft.defaults.vatRate : '';
      }
    }
    ui.sel = null; form = null; formDirty = false;
    markDirty(); showTab('items'); renderRows();
    const line = `✓ ${cat.items.length} ${T('items imported')}` + (cat.dropped ? ` · ${cat.dropped} ${T('skipped (no description)')}` : '');
    catToast(line); msg(line + '. ' + T('Review them, then save the catalog.'));
    return true;
  }
  function cleanDraft() {
    return cleanCatalog({ name: draft.name, revision: draft.revision, items: draft.items, hiddenCategories: draft.hiddenCategories, disclaimer: draft.disclaimer, defaults: draft.defaults }, T('My catalog'));
  }
  async function onEditorClick(e) {
    const v = e.target.closest('[data-ced-view]');
    if (v) { showTab(v.dataset.cedView); document.querySelector('#ced-modal').classList.remove('cw-rail-open'); return; }
    const c = e.target.closest('[data-ced-cat]');
    if (c) { ui.cat = c.dataset.cedCat; renderRows(); document.querySelector('#ced-modal').classList.remove('cw-rail-open'); return; }
    const h = e.target.closest('[data-ced-hide]');
    if (h) {
      const name = h.dataset.cedHide, list = draft.hiddenCategories = (draft.hiddenCategories || []).slice(), k = list.indexOf(name);
      if (k >= 0) list.splice(k, 1); else list.push(name);
      markDirty(); renderRows(); return;
    }
    const row = e.target.closest('.cw-row');
    if (row && !e.target.closest('[data-ced]')) { pickItem(+row.dataset.i); return; }
    const from = e.target.closest('[data-ced-from]');
    if (from) {
      const s = sources()[from.dataset.cedFrom];
      if (draft.items.length && !(await ask(T('Replace the items?'), esc(T('The items in the editor are replaced with a copy of') + ' ' + s.label + '.'), T('Replace')))) return;
      draft.items = s.items.map(i => Object.assign({}, i)); draft.hiddenCategories = hiddenList(from.dataset.cedFrom).slice();
      draft.defaults = Object.assign({}, s.defaults);
      $('ced-dcur').value = draft.defaults.currency || '';
      $('ced-dvat').value = draft.defaults.vatRate != null ? draft.defaults.vatRate : '';
      ui.sel = null; form = null;
      markDirty(); renderRows(); showTab('items'); return;
    }
    const b = e.target.closest('[data-ced]'); if (!b) return;
    const act = b.dataset.ced;
    if (act === 'close') return requestClose();
    if (act === 'rail') { const m = $('ced-modal'); m.classList.toggle('cw-rail-open'); return; }
    if (act === 'clearf') { ui.cat = '__all'; ui.price = ui.vat = ''; edFilter = ui.q = ''; $('ced-q').value = ''; $('ced-fprice').value = ''; $('ced-fvat').value = ''; renderRows(); return; }
    if (act === 'add') {
      if (formDirty && !(await ask(T('Discard changes?'), esc(T('This item has changes that are not saved.')), T('Discard')))) return;
      showTab('items'); openItem('new'); return;
    }
    if (act === 'rowmenu') { const r = b.closest('.cw-row'); if (r) rowMenu(b, +r.dataset.i); return; }
    if (act === 'edsave') return saveForm();
    if (act === 'edcancel') {
      // Cancel: this item's edits go; the catalog's other changes stay.
      if (formDirty && !(await ask(T('Discard changes?'), esc(T('This item has changes that are not saved.')), T('Discard')))) return;
      closeItem(); return;
    }
    if (act === 'edmenu') { const m = $('ced-edmenu'); m.hidden = !m.hidden; b.setAttribute('aria-expanded', String(!m.hidden)); return; }
    if (act === 'eddup' || act === 'eddel') {
      $('ced-edmenu').hidden = true;
      if (ui.sel === 'new' || ui.sel == null) { closeItem(); return; }
      if (act === 'eddup') return dupItem(ui.sel);
      if (await ask(T('Remove this item?'), esc(draft.items[ui.sel].description), T('Remove'))) removeItem(ui.sel);
      return;
    }
    // The older item-table actions (dup/del on a row) still work for any caller that uses them.
    const tr = b.closest('[data-i]');
    if (act === 'dup' && tr) return dupItem(+tr.dataset.i);
    if (act === 'del' && tr) return removeItem(+tr.dataset.i);
    if (act === 'paste') { const pv = $('ced-paste').value; if (pv.trim() && importText(pv, '')) $('ced-paste').value = ''; return; }
    if (act === 'json') { const c = cleanDraft(); return download(fileName(c, 'json'), toJSON(c), 'application/json'); }
    if (act === 'csv') { const c = cleanDraft(); return download(fileName(c, 'csv'), toCSV(c.items), 'text/csv;charset=utf-8'); }
    if (act === 'tpl') return download('quote-catalog-template.csv', toCSV([{ category: 'Servicios', description: 'Ejemplo: instalación', provider: '', price: 1500, currency: 'MXN', vatStripped: false, note: '', link: '' }]), 'text/csv;charset=utf-8');
    if (act === 'print') {
      const c = cleanDraft();
      // The QR points at the live catalog only when the draft is that catalog, unchanged.
      // It may be gone by now: a published catalog can be disconnected while its copy is open here.
      const origin = draftOrigin !== 'mine' && sources()[draftOrigin];
      const pristine = !draftDirty && origin && origin.builtin;
      return exportCatalogPDF({ name: pristine ? origin.label : c.name, revision: c.revision || (origin && origin.builtin ? BUILTIN_REV : ''),
        items: c.items, hidden: draft.hiddenCategories || [], disclaimer: c.disclaimer, url: !draftDirty && origin ? shareUrl() : '' });
    }
    if (act === 'connect') { const u = $('ced-url').value; if (await connect(u)) { catToast('✓ ' + T('Connected')); closeEditor(); openCatalog(); } return; }
    if (act === 'syncnow') return sync(true);
    if (act === 'disconnect') { if (await ask(T('Disconnect the published catalog?'), esc(T('Quote stops checking it. Items already on your quote stay.')), T('Disconnect'))) disconnect(); return; }
    if (act === 'copylink') {
      const src = getSource(); if (!src) return;
      const link = location.origin + location.pathname + '?catalog=' + encodeURIComponent(src.url);
      try { await navigator.clipboard.writeText(link); catToast('✓ ' + T('Link copied')); } catch (err) { prompt(T('Copy link for your team'), link); }
      return;
    }
    if (act === 'save') {
      if (formDirty && !(await ask(T('Discard changes?'), esc(T('This item has changes that are not saved.')), T('Discard')))) return;
      const c = cleanDraft();
      if (!c.items.length) { catToast(T('Add at least one item with a description'), 'err'); return; }
      if (getMine() && draftOrigin !== 'mine' && !(await askReplaceMine())) return;
      if (!lsSet(LS_MINE, { name: c.name, revision: c.revision, items: c.items, hiddenCategories: c.hiddenCategories || [], disclaimer: c.disclaimer, defaults: c.defaults, saved: new Date().toISOString() })) {
        saveError = T('Not saved: this browser refused to store the catalog. Export it as JSON so nothing is lost.'); renderState(); return;
      }
      appState.hiddenCats = Object.assign({}, appState.hiddenCats, { mine: c.hiddenCategories || [] });
      const keepSel = ui.sel, keepUi = Object.assign({}, ui);
      activate('mine', false, true); draftDirty = false; formDirty = false;
      catToast(`✓ ${T('Saved')}: ${c.name} · ${c.items.length} ${T('items')}` + (c.dropped ? ` · ${c.dropped} ${T('skipped (no description)')}` : ''));
      // Stay in the workspace, now on My catalog, where the person was.
      Object.assign(ui, keepUi, { origin: 'mine', sel: typeof keepSel === 'number' ? keepSel : null });
      openEditor(ui.view);
      if ($('cat-modal').classList.contains('open')) renderCatalog();
    }
  }
  // The header's Quote tab (and the phone's More › Quote) goes back to the quote, asking first about unsaved edits.
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href="./"]'), m = $('ced-modal');
    if (!a || !m || !m.classList.contains('open') || m.contains(a)) return;
    e.preventDefault(); requestClose();
  });
  // Leaving the page with unsaved catalog edits asks the browser's own question.
  window.addEventListener('beforeunload', e => { if (draft && (draftDirty || formDirty)) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('keydown', e => {
    const m = $('ced-modal');
    // An open ask() takes the Escape itself (its Cancel), instead of stacking a second one.
    if (e.key !== 'Escape' || !m || !m.classList.contains('open') || document.querySelector('.modal-scrim[data-ask]')) return;
    e.stopImmediatePropagation();
    const rm = $('ced-rowmenu'), em = $('ced-edmenu');
    if (rm && !rm.hidden) { rm.hidden = true; return; }
    if (em && !em.hidden) { em.hidden = true; return; }
    if (m.classList.contains('cw-rail-open')) { m.classList.remove('cw-rail-open'); return; }
    if (form) { onEditorClick({ target: { closest: s => (s === '[data-ced]' ? { dataset: { ced: 'edcancel' }, closest: () => null } : null) } }); return; }
    requestClose();
  }, true);

  const askReplaceMine = () => ask(T('Replace My catalog?'), esc(T('You already have a catalog saved in this browser. Saving replaces it. Export it first if you want to keep it.')), T('Replace'));

  /* ───────────── boot ───────────── */
  // Runs after loadState(). Returns what the page should do once its UI is up.
  function boot() {
    if (!appState.activeCatalog) {
      // First run of this version: a catalog that came in through "Load config…" becomes My catalog, so nothing is lost.
      const saved = appState.catalog || [], gen = GENERAL_CATALOG;
      const custom = saved.length && (saved.length !== gen.length || saved.some((x, i) => x.description !== gen[i].description));
      if (custom && !getMine()) lsSet(LS_MINE, { name: appState.config.orgName || T('My catalog'), items: cleanCatalog({ items: saved }).items, saved: new Date().toISOString() });
      appState.activeCatalog = custom ? 'mine' : 'general';
    }
    let open = false, pendingUrl = null, wantShop = false;
    const p = new URLSearchParams(location.search).get('catalog');
    if (p && (LINE_CATALOGS[p] || p === 'general' || p === 'mine')) { appState.activeCatalog = p; open = true; }
    else if (p === 'shop') { wantShop = true; if (shopCatalog()) { appState.activeCatalog = 'shop'; open = true; } }
    else if (p && /^https?:\/\//i.test(p)) pendingUrl = p;
    activate(appState.activeCatalog, true);
    return { open, pendingUrl, wantShop };
  }
  async function afterBoot(info) {
    startSync();
    // The shop's catalog: read now and kept fresh like a published one; ?catalog=shop on a first visit opens it once read.
    const shopFirst = info.wantShop && !info.open;
    const shopRead = syncShop().then(() => {
      if (shopFirst && sources().shop) { activate('shop', false, true); openCatalog(); }
    });
    setInterval(() => { if (!document.hidden) syncShop(); }, SYNC_EVERY);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) syncShop(); });
    if (shopFirst) await shopRead;
    if (info.pendingUrl) {
      const u = normalizeUrl(info.pendingUrl), src = getSource();
      history.replaceState(null, '', location.pathname + location.hash);
      if (!u) { catToast(T('Use an https:// address'), 'err'); return; }
      if (src && src.url === u) { activate('hosted'); openCatalog(); return; }
      const ok = await ask(T('Use a published catalog?'),
        `${esc(T('This link connects Quote to a catalog published at'))} <b>${esc(hostOf(u))}</b>. ${esc(T('Quote will read it and check it for updates each time it opens. Your current quote is not changed.'))}<br><code style="word-break:break-all">${esc(u)}</code>`,
        T('Use this catalog'));
      if (ok && await connect(u)) { startSync(); openCatalog(); }
      return;
    }
    if (info.open) { openCatalog(); offerDefaults(sources()[appState.activeCatalog]); }
  }

  // A config or catalog file loaded from the Export menu (or dropped) becomes My catalog, after asking when it
  // would replace another one. False when it did not: the catalog that was open stays.
  async function adopt(json) {
    let c = null; try { c = cleanCatalog(fromJSON(json), json.organization && json.organization.name); } catch (e) { /* no catalog in it */ }
    const mine = getMine();
    if (!c || !c.items.length || (mine && JSON.stringify(mine.items) !== JSON.stringify(c.items) && !(await askReplaceMine()))) {
      activate(appState.activeCatalog || 'general', true);
      return false;
    }
    lsSet(LS_MINE, { name: c.name, revision: c.revision, items: c.items, hiddenCategories: c.hiddenCategories || [], disclaimer: c.disclaimer, defaults: c.defaults, saved: new Date().toISOString() });
    if (c.hiddenCategories) appState.hiddenCats = Object.assign({}, appState.hiddenCats, { mine: c.hiddenCategories });
    activate('mine', true);
    return true;
  }
  // The start screen: the Carino shop's catalog becomes the active one, read first when this browser has no copy
  // yet (offline or the shop down: the catalog that is active stays); browse: then open the catalog browser.
  async function useShop(browse) {
    if (!sources().shop) await syncShop();
    if (sources().shop) activate('shop', false, true);
    if (browse !== false) openCatalog();
  }
  // A dropped .csv: open the editor on the current catalog and import into it, for review before saving.
  function importInEditor(text, name) { openEditor('import'); importText(text, name); }

  window.QuoteCatalog = { printActive, stamp, revisionLine, shareUrl, shopCartUrl, shopCartLeftOut, boot, adopt, importInEditor, afterBoot, renderSwitch, isHidden, hiddenList, activeLabel, openEditor, useShop, safeLink, parseAny, toCSV, toJSON };
})();
