// node --test tests/   (no browser): index.html's quote logic, on tests/page-stub.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { loadPage } = require('./page-stub.js');

const XSS = '<img src=x onerror=alert(1)>';
const item = (o) => Object.assign({ id: 1, desc: 'Thing', price: 100, qty: 1, currency: 'USD', provider: '', link: '', note: '', stripVat: false }, o);
const add = (p, o) => { p.state.items.push(p.run('(' + JSON.stringify(item(o)) + ')')); p.run('renderTable()'); };
const foot = (p) => p.el('#quoteTable tfoot').innerHTML;

test('a loaded config\'s currency is a currency code or is ignored', async () => {
  const p = loadPage();
  add(p);
  await p.load({ settings: { currencies: ['usd', XSS, 'EUR'], defaults: { currency: XSS } } });
  assert.strictEqual(p.state.config.targetCurrency, 'USD');
  assert.deepStrictEqual(p.json('appState.availableCurrencies'), ['USD', 'EUR']);
  assert.ok(!foot(p).includes('<img') && !p.store.quoteConfig.includes('<img'));
});

test('a currency stored by an earlier version is cleaned when it is read back', () => {
  const p = loadPage({ storage: { quoteConfig: JSON.stringify({ config: { targetCurrency: XSS }, availableCurrencies: [XSS], items: [item()] }) } });
  assert.strictEqual(p.state.config.targetCurrency, 'USD');
  assert.ok(!foot(p).includes('<img'));
});

test('a config\'s dictionary is text, never markup', async () => {
  const p = loadPage({ lang: 'es', rates: { EUR: 0.9 } });
  add(p, { currency: 'EUR', stripVat: true, link: 'https://a.example/' });
  p.state.meta.client = 'C'; p.state.meta.validUntil = '2027-01-01'; p.state.config.fiscal = p.run('({ label: "x", lines: ["y"] })');
  const keys = ['Subtotal', 'VAT', 'TOTAL (Inc. VAT)', 'Link', 'incl. VAT', 'Bill To', 'Quote #', 'Valid Until', 'Add Item', 'Remove tax details', 'No matching items'];
  await p.load({ dictionary: { es: Object.fromEntries(keys.map((k) => [k, '"' + XSS + k])) } });
  p.run('renderCatalog()');
  const row = p.el('#quoteTable tbody').children[0].innerHTML;
  for (const html of [foot(p), row, p.el('print-meta').innerHTML, p.el('print-billto').innerHTML, p.el('fiscal-box').innerHTML, p.el('cat-grid').innerHTML]) {
    assert.ok(html.includes('&lt;img'), 'the config\'s own wording is used: ' + html.slice(0, 80));
    assert.ok(!html.includes('<img'), html);
  }
  await p.load(JSON.parse('{"dictionary":{"__proto__":{"polluted":"yes"}}}'));
  assert.strictEqual(p.run('({}).polluted'), undefined);
});

test('an item in a currency the list does not have keeps it, through the form and through an edit', () => {
  const p = loadPage({ rates: { EUR: 0.5 } });
  p.state.catalog = p.run('[{ category: "A", description: "Euro item", price: 100, currency: "EUR" }]');
  p.run('fillFromCatalog(0); handleUpsert()');
  assert.strictEqual(p.state.items[0].currency, 'EUR');
  assert.match(foot(p), />200\.00 USD</);
  p.el('item-currency').innerHTML = '';   // a page opened again builds its list anew
  p.run('appState.availableCurrencies = ["USD"]; loadItemForEdit(appState.items[0].id)');
  p.el('quantity').value = 2;
  p.run('handleUpsert()');
  assert.strictEqual(p.state.items[0].currency, 'EUR');
  assert.match(foot(p), />400\.00 USD</);
});

test('a rate typed by hand holds only for the target it was typed for', () => {
  const p = loadPage({ rates: { EUR: 0.5, MXN: 20 } });
  p.state.config.targetCurrency = 'MXN';
  add(p, { currency: 'EUR' });
  const typed = Object.assign(p.el('rates-box'), { input: { dataset: { fx: 'EUR' }, value: '21,5' }, querySelectorAll() { return [this.input]; } });
  p.run('renderRatesBox()'); typed.input.onchange();
  assert.match(foot(p), />2150\.00 MXN</);
  p.state.config.targetCurrency = 'USD'; p.run('renderTable()');
  assert.match(foot(p), />200\.00 USD</);
  p.state.config.targetCurrency = 'MXN'; p.run('renderTable()');
  assert.match(foot(p), />2150\.00 MXN</);
});

test('rates typed before they were kept per target stay with the quote\'s currency', () => {
  const p = loadPage({ rates: { EUR: 0.5 }, storage: { quoteConfig: JSON.stringify({ config: { targetCurrency: 'MXN' }, items: [item({ currency: 'EUR' })], meta: { fxManual: { EUR: 20 } } }) } });
  assert.match(foot(p), />2000\.00 MXN</);
  assert.deepStrictEqual(p.json('appState.meta.fxManual'), { MXN: { EUR: 20 } });
});

test('a loaded config\'s currency shows in the Target Currency list', async () => {
  const p = loadPage({ rates: { MXN: 20, EUR: 0.5 } });
  add(p);
  await p.load({ settings: { currencies: ['USD', 'MXN'], defaults: { currency: 'MXN' } } });
  assert.strictEqual(p.el('global-currency').value, 'MXN');
  assert.match(foot(p), />2000\.00 MXN</);
  await p.load({ settings: { currencies: ['USD'], defaults: { currency: 'EUR' } } });
  assert.strictEqual(p.el('global-currency').value, 'EUR', 'also when the config leaves it out of its list');
});

test('an item at no charge can be filled from the catalog and edited; a missing or negative price cannot', () => {
  const p = loadPage();
  p.state.catalog = p.run('[{ category: "A", description: "Free visit", price: 0, currency: "USD" }]');
  p.run('fillFromCatalog(0); handleUpsert()');
  assert.strictEqual(p.state.items.length, 1);
  p.run('loadItemForEdit(appState.items[0].id)');
  p.el('quantity').value = 3;
  p.run('handleUpsert()');
  assert.strictEqual(p.state.items[0].qty, 3);
  for (const price of ['', '-1']) { p.el('description').value = 'X'; p.el('price').value = price; p.run('handleUpsert()'); }
  assert.strictEqual(p.state.items.length, 1);
  assert.strictEqual(p.alerts.length, 2);
});

test('adding an item in a currency with no rate yet asks for it', () => {
  const p = loadPage({ rates: { MXN: 20 } });
  p.state.catalog = p.run('[{ category: "A", description: "a", price: 1, currency: "MXN" }, { category: "A", description: "b", price: 1, currency: "DOP" }]');
  p.run('CarinoFX.asked.length = 0; quickAddCatalog(0)');
  assert.strictEqual(p.json('CarinoFX.asked').length, 0);
  p.run('quickAddCatalog(1)');
  assert.ok(p.json('CarinoFX.asked')[0].includes('DOP'));
});

test('a config with no logo, or one that cannot be read, does not keep the logo before it', async () => {
  const p = loadPage();
  const logo = () => [p.el('print-logo').src, p.state.config.logoData];
  p.state.config.logoData = 'data:old'; p.state.config.logoAspect = 1;
  await p.load({ organization: { name: 'Acme' } });
  assert.deepStrictEqual(logo(), [undefined, undefined]);
  assert.strictEqual(p.el('print-logo').style.display, 'none');
  p.state.config.logoData = 'data:old';
  await p.load({ organization: { name: 'B', logo: 'https://b.example/l.png' } });
  assert.deepStrictEqual(logo(), ['https://b.example/l.png', undefined]);
});

test('days are this browser\'s, not UTC\'s', () => {
  const p = loadPage();
  const eve = new Date(2026, 11, 24, 23, 30), early = new Date(2026, 11, 24, 0, 30);
  for (const d of [eve, early]) {
    assert.strictEqual(p.run(`localDay(${d.getTime()})`), '2026-12-24');
    assert.strictEqual(p.run(`localDay("${d.toISOString()}")`), '2026-12-24');
  }
  assert.strictEqual(p.run('localDay(0) + localDay(null) + localDay("x")'), '');
  assert.strictEqual(p.state.meta.quoteNo, 'Q-' + p.run('localDay(Date.now())').replace(/-/g, ''));
});
