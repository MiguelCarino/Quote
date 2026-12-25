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
