// node --test tests/   (no browser): catalog.js, on tests/page-stub.js: prices, imports and the synced catalogs.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadPage, tick } = require('./page-stub.js');

const cat = (items, over) => JSON.stringify(Object.assign({ appType: 'carino_quote_catalog', version: 1, name: 'C', items: items.map(([d, price]) => ({ category: 'A', description: d, price, currency: 'MXN' })) }, over));
const ok = (text) => ({ ok: true, status: 200, text: async () => text, headers: { get: () => '' } });
// A host whose answers the test gives: calls[n].reply(text). It gives up when it is told to, like fetch().
function host() {
  const calls = [];
  const fetch = (url, init) => new Promise((resolve, reject) => {
    calls.push({ url, reply: (text) => resolve(ok(text)) });
    if (init.signal) init.signal.addEventListener('abort', () => reject(init.signal.reason));
  });
  return { calls, fetch };
}
const names = (p) => p.json('appState.catalog.map((i) => i.description)');
const HOSTED = 'https://a.example/catalog.json';
const hostedStore = (raw) => ({ quoteCatalogSource: JSON.stringify({ url: HOSTED }), quoteCatalogRaw: raw });

test('prices are read with a currency\'s own dot, thousands and decimals either way', () => {
  const p = loadPage();
  const price = (v) => p.run(`QuoteCatalog.parseAny('description;price\\nx;' + ${JSON.stringify(v)}).items[0].price`);
  for (const [text, want] of [['S/. 1,500.00', 1500], ['Rs. 1500', 1500], ['Rs.1500', 1500], ['S/.1500', 1500], ['Bs. 1500', 1500], ['M.N. 1,500.00', 1500], ['1.234.567', 1234567],
    ['1,500.00', 1500], ['1.500,00', 1500], ['$1,500', 1500], ['1 500,50 €', 1500.5], ['1,5', 1.5], ['12.5', 12.5], ['$.50', 0.5], ['.50', 0.5], ['-20', -20], ['1,500.00 M.N.', 1500],
    ['1.500,00 M.N.', 1500], ['1500.-', 1500], ['MXN 1,234,567.89', 1234567.89], ['0', 0], ['a convenir', null], ['Desde 500 hasta 1,500', 500], ['', null]])
    assert.strictEqual(price(text), want, text);
});

test('an update redraws the open catalog browser, so a card adds the item it shows', async () => {
  const h = host(), p = loadPage({ fetch: h.fetch, storage: { quoteShopCatalog: JSON.stringify({ raw: cat([['One', 1]]), lastSync: 1 }) } });
  p.run('QuoteCatalog.useShop()');
  await tick();
  assert.match(p.el('cat-grid').innerHTML, /data-idx="0"[\s\S]*One/);
  p.run('QuoteCatalog.afterBoot({})');
  h.calls[0].reply(cat([['Zero', 0], ['One', 1]]));
  await tick();
  assert.deepStrictEqual(names(p), ['Zero', 'One']);
  assert.match(p.el('cat-grid').innerHTML, /data-idx="0"[\s\S]*Zero[\s\S]*data-idx="1"[\s\S]*One/);
});

test('a catalog another tab stored is read by this one, without saving this tab\'s quote', async () => {
  const raw = (rev, price) => cat([['One', price]], { revision: rev });
  for (const [key, id, wrap] of [['shop', 'quoteShopCatalog', (r) => JSON.stringify({ raw: r, lastSync: 1 })], ['hosted', 'quoteCatalogRaw', (r) => r]]) {
    const p = loadPage({ storage: Object.assign(hostedStore(raw('1', 10)), { quoteShopCatalog: JSON.stringify({ raw: raw('1', 10), lastSync: 1 }) }) });
    p.run(`appState.activeCatalog = "${key}"; QuoteCatalog.boot()`);
    assert.strictEqual(p.state.catalog[0].price, 10);
    p.store[id] = wrap(raw('2', 20));
    delete p.store.quoteConfig;
    p.listeners.storage.forEach((f) => f({ key: id }));
    p.run('quickAddCatalog(0)');
    assert.strictEqual(p.state.items[0].price, 20, key);
    assert.strictEqual(p.state.items[0].cat.rev, '2', key);
    const q = loadPage({ storage: Object.assign({}, p.store) });
    q.store[id] = wrap(raw('3', 30)); delete q.store.quoteConfig;
    q.listeners.storage.forEach((f) => f({ key: id }));
    assert.ok(!('quoteConfig' in q.store), 'a background tab writes nothing');
  }
});

test('the start screen waits for the shop catalog that is already being read', async () => {
  const h = host(), p = loadPage({ fetch: h.fetch });
  p.run('QuoteCatalog.afterBoot({})');
  p.run('QuoteCatalog.useShop()');
  assert.strictEqual(h.calls.length, 1, 'one request');
  h.calls[0].reply(cat([['One', 1]]));
  await tick();
  assert.strictEqual(p.state.activeCatalog, 'shop');
  assert.ok(p.el('cat-modal').classList.contains('open'));
});

// The editor's own buttons, as its click listener gets them.
const press = async (p, act) => {
  const modal = p.document.body.children.find((c) => c.id === 'ced-modal');
  modal.fire('click', { target: { closest: (s) => (s === '[data-ced]' ? { dataset: { ced: act }, closest: () => null } : null) } });
  await tick();
};

test('disconnecting while a check is running stays disconnected', async () => {
  const h = host(), p = loadPage({ fetch: h.fetch, editor: true, storage: hostedStore(cat([['One', 1]])) });
  p.run('QuoteCatalog.openEditor("share")');
  await press(p, 'syncnow');
  assert.strictEqual(h.calls.length, 1);
  await press(p, 'disconnect');
  assert.ok(await p.answer(true));
  h.calls[0].reply(cat([['Two', 2]]));
  await tick();
  assert.ok(!('quoteCatalogSource' in p.store) && !('quoteCatalogRaw' in p.store));
});

test('connecting another catalog does not wait for a host that hangs, and a failure restores the first one', async () => {
  const h = host(), raw = cat([['One', 1]]), p = loadPage({ fetch: h.fetch, editor: true, storage: hostedStore(raw) });
  p.run('QuoteCatalog.openEditor("share")');
  await press(p, 'syncnow');
  p.el('ced-url').value = 'https://b.example/c.json';
  await press(p, 'connect');
  p.el('ced-url').value = 'https://c.example/c.json';
  await press(p, 'connect');
  assert.deepStrictEqual(h.calls.map((c) => c.url), [HOSTED, 'https://b.example/c.json', 'https://c.example/c.json']);
  h.calls[2].reply('not a catalog');
  await tick();
  assert.strictEqual(JSON.parse(p.store.quoteCatalogSource).url, HOSTED);
  assert.strictEqual(p.store.quoteCatalogRaw, raw);
  await press(p, 'connect');
  h.calls[3].reply(cat([['Two', 2]]));
  await tick();
  assert.strictEqual(p.state.activeCatalog, 'hosted');
  assert.deepStrictEqual(names(p), ['Two']);
});

test('the price list of a catalog that was disconnected meanwhile still prints', async () => {
  const p = loadPage({ editor: true, storage: hostedStore(cat([['One', 1]])) });
  p.run('appState.activeCatalog = "hosted"; QuoteCatalog.boot(); QuoteCatalog.openEditor(); globalThis.printed = null; exportCatalogPDF = (c) => { printed = c; }');
  await press(p, 'disconnect');
  await p.answer(true);
  await press(p, 'print');
  assert.strictEqual(p.run('printed && printed.items.length'), 1);
  assert.strictEqual(p.run('printed.url'), '', 'no QR: the catalog it came from is not connected any more');
});

test('a loaded catalog file asks before it replaces My catalog', async () => {
  const mine = JSON.stringify({ name: 'Mine', items: [{ category: 'A', description: 'Own', price: 5, currency: 'MXN' }] });
  const file = JSON.parse(cat([['Theirs', 1]]));
  const p = loadPage({ storage: { quoteMyCatalog: mine } });
  await p.load(file);
  assert.ok(await p.answer(false));
  assert.strictEqual(p.store.quoteMyCatalog, mine);
  await p.load(Object.assign({ organization: { name: 'Acme' }, catalog: file.items }));
  assert.ok(await p.answer(false));
  assert.strictEqual(p.state.config.orgName, 'Acme', 'the rest of the config is applied');
  assert.ok(!names(p).includes('Theirs'), 'the open catalog stays');
  await p.load(file);
  assert.ok(await p.answer(true));
  assert.match(p.store.quoteMyCatalog, /Theirs/);
  await p.load(file);
  assert.strictEqual(await p.answer(true), false, 'the same catalog again needs no question');
});

test('the "Buy online" hint says how many items the cart link leaves out', () => {
  const p = loadPage();
  p.state.config.qr = p.run('({ on: true, target: "shop" })');
  p.run('qrcode = () => ({ addData() {}, make() {}, getModuleCount: () => 0 }); globalThis.fill = (n) => { appState.items = Array.from({ length: n }, (_, i) => ({ id: i, desc: "x", price: 1, qty: 1, currency: "USD", link: "https://shop.carino.systems/p/item-" + i })); renderQrHint({ url: QuoteCatalog.shopCartUrl(appState.items) }); }');
  p.run('fill(20)');
  assert.ok(!p.el('qr-hint').textContent.includes('⚠'));
  p.run('fill(25)');
  assert.match(p.el('qr-hint').textContent, /⚠ The cart link holds 20 items: 5 more/);
  for (const l of ['es', 'pt-BR', 'ja', 'ru']) for (const k of ['The cart link holds 20 items: {n} more on this quote are not in it.', 'Description and a price of 0 or more are required'])
    assert.ok(p.run(`I18N[${JSON.stringify(l)}][${JSON.stringify(k)}]`), `${l}: ${k}`);
});

// ---- The catalog workspace ----
const modalOf = (p) => p.document.body.children.find((c) => c.id === 'ced-modal');
const row = async (p, i) => { modalOf(p).fire('click', { target: { closest: (s) => (s === '.cw-row' ? { dataset: { i: String(i) } } : null) } }); await tick(); };
const change = async (p, id, value) => { modalOf(p).fire('change', { target: { id, value } }); await tick(); };
const form = (p, o) => Object.entries(o).forEach(([k, v]) => { if (k === 'vatStripped') p.el('cf-' + k).checked = v; else p.el(k === 'currency' ? 'cf-cur' : 'cf-' + k).value = v; });
const mine = (p) => JSON.parse(p.store.quoteMyCatalog);

test('editing a built-in catalog changes a copy: Save changes, then Save as my catalog; the source stays as it was', async () => {
  const p = loadPage({ editor: true });
  const before = p.json('GENERAL_CATALOG[0]');
  p.run('QuoteCatalog.openEditor()');
  await row(p, 0);
  form(p, { description: 'Consulting, café hour', price: '', currency: 'eur', link: '' });
  await press(p, 'edsave');
  assert.ok(!('quoteMyCatalog' in p.store), 'nothing stored before the catalog is saved');
  assert.ok(p.el('ced-state').textContent.includes('Unsaved'), 'says it is not saved');
  await press(p, 'save');
  const m = mine(p);
  assert.strictEqual(m.items[0].description, 'Consulting, café hour');
  assert.strictEqual(m.items[0].price, null, 'a blank price is On request');
  assert.strictEqual(m.items[0].currency, 'EUR');
  assert.strictEqual(m.items.length, 55);
  assert.deepStrictEqual(p.json('GENERAL_CATALOG[0]'), before, 'the built-in catalog is never written');
  assert.strictEqual(p.state.activeCatalog, 'mine');
  assert.strictEqual(p.el('ced-state').textContent, '', 'a successful save shows nothing');
});

test('Cancel drops only the open item\'s edits; a wrong field is said under it and nothing is kept', async () => {
  const p = loadPage({ editor: true });
  p.run('QuoteCatalog.openEditor()');
  await row(p, 1);
  form(p, { price: '0' });
  await press(p, 'edsave');                           // kept: 0 is a price (no charge)
  await row(p, 2);
  form(p, { description: 'Changed then cancelled' });
  await press(p, 'edcancel');
  await row(p, 3);
  form(p, { price: '-5', currency: 'dollars', link: 'ftp://x' });
  assert.strictEqual(await (async () => { await press(p, 'edsave'); return p.el('cf-price-err').hidden; })(), false);
  assert.strictEqual(p.el('cf-currency-err').hidden, false);
  assert.strictEqual(p.el('cf-link-err').hidden, false);
  assert.strictEqual(p.el('cf-link').attrs['aria-invalid'], 'true');
  await press(p, 'edcancel');
  await press(p, 'save');
  const m = mine(p), g = p.json('GENERAL_CATALOG');
  assert.strictEqual(m.items[1].price, 0, 'a genuine zero stays zero');
  assert.strictEqual(m.items[2].description, g[2].description, 'cancelled');
  assert.strictEqual(m.items[3].price, g[3].price, 'refused');
});

test('a new item is added on Save changes; the list filters by price, VAT basis and text, and says when nothing matches', async () => {
  const p = loadPage({ editor: true });
  p.run('QuoteCatalog.openEditor()');
  await press(p, 'add');
  form(p, { description: 'Site survey', category: 'Surveys', price: '', currency: 'MXN' });
  await press(p, 'edsave');
  await change(p, 'ced-fprice', 'request');
  const html = p.el('ced-rows').innerHTML;
  assert.ok(html.includes('Site survey') && html.includes('On request'));
  assert.ok(!html.includes('General IT Consulting'), 'priced items filtered out');
  const onRequest = p.run('GENERAL_CATALOG.filter((i) => i.price == null).length') + 1;
  assert.strictEqual(p.el('ced-found').textContent, onRequest + ' / 56 items');
  modalOf(p).fire('input', { target: { id: 'ced-q', value: 'zzzz' } });
  await tick();
  assert.ok(p.el('ced-rows').innerHTML.includes('No items match'), 'no match is not an empty catalog');
  await press(p, 'clearf');
  assert.ok(p.el('ced-rows').innerHTML.includes('General IT Consulting'));
  assert.ok(p.el('ced-cats-nav').innerHTML.includes('Surveys'), 'the new category is in the rail');
});

test('a file that cannot be read changes nothing and says so; a good one replaces the copy after a count', async () => {
  const p = loadPage({ editor: true });
  p.run('QuoteCatalog.openEditor("import")');
  p.run('QuoteCatalog.importInEditor("not,a\\ncatalog", "x.csv")');
  assert.ok(p.el('ced-imp-msg').textContent.includes('Nothing was changed'));
  assert.ok(p.el('ced-count').textContent.startsWith('55 '));
  p.run('QuoteCatalog.importInEditor("description,price,currency\\nÚnico,0,JPY\\nOtro,,EUR\\n", "y.csv")');
  assert.ok(p.el('ced-imp-msg').textContent.includes('2'));
  await press(p, 'save');
  assert.deepStrictEqual(mine(p).items.map((i) => [i.description, i.price, i.currency]), [['Único', 0, 'JPY'], ['Otro', null, 'EUR']]);
});

test('CSV and JSON round trips keep blanks, zero, accents, currencies and the VAT basis', () => {
  const p = loadPage();
  const items = [
    { category: 'Redes', description: 'Instalación, "rápida"', provider: 'Ñandú', price: 0, currency: 'MXN', vatStripped: true, note: 'línea 1', link: 'https://a.example/x?y=1' },
    { category: 'Wi-Fi', description: 'Site survey', provider: '', price: null, currency: 'USD', vatStripped: false, note: '', link: '' },
    { category: 'Wi-Fi', description: '設置作業', provider: '', price: 1234.5, currency: 'JPY', vatStripped: false, note: '', link: '' },
  ];
  p.run(`globalThis.rt = ${JSON.stringify(items)}`);
  const csv = p.json('QuoteCatalog.parseAny(QuoteCatalog.toCSV(rt), "c").items');
  const json = p.json('QuoteCatalog.parseAny(QuoteCatalog.toJSON({ name: "c", items: rt }), "c").items');
  for (const back of [csv, json]) assert.deepStrictEqual(back, items);
  assert.ok(p.run('QuoteCatalog.toCSV(rt)').split('\r\n')[0].endsWith('category,description,provider,price,currency,vat_included,note,link'));
});

test('hiding a category in the workspace is saved with the catalog', async () => {
  const p = loadPage({ editor: true });
  p.run('QuoteCatalog.openEditor()');
  modalOf(p).fire('click', { target: { closest: (s) => (s === '[data-ced-hide]' ? { dataset: { cedHide: 'Licensing' } } : null) } });
  await tick();
  assert.ok(p.el('ced-cats-nav').innerHTML.includes('is-hidden'));
  await press(p, 'save');
  assert.ok(mine(p).hiddenCategories.includes('Licensing'));
});
