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
