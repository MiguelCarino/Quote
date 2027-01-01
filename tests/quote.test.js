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
  const keys = ['Subtotal', 'VAT', 'TOTAL (Inc. VAT)', 'Link', 'incl. VAT', 'Bill To', 'Quote #', 'Valid Until', 'Add Item', 'Remove tax details', 'No matching items', 'Issued', 'Valid until', 'Total (incl. VAT)'];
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
  for (const price of ['', '-1']) {
    p.el('description').value = 'X'; p.el('price').value = price;
    assert.strictEqual(p.run('handleUpsert()'), false);
    // Said under the field (✖ comes from the CSS), with the field marked, never as a blocking alert.
    assert.strictEqual(p.el('price-err').hidden, false);
    assert.strictEqual(p.el('price').attrs['aria-invalid'], 'true');
  }
  assert.strictEqual(p.state.items.length, 1);
  assert.strictEqual(p.alerts.length, 0);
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

// ---- The redesign's flows ----
const fixture = (p) => {
  add(p, { id: 11, desc: 'Network assessment', price: 180, qty: 1 });
  add(p, { id: 12, desc: 'Wi-Fi 6 access point', price: 125, qty: 3 });
  add(p, { id: 13, desc: 'Installation and setup', price: 65, qty: 4 });
};

test('the fixture totals 815.00 + 130.40 = 945.40 USD on the sheet, in the PDF/HTML model and in the editor', () => {
  const p = loadPage();
  p.state.config.vatRate = 16;
  fixture(p);
  assert.match(foot(p), />815\.00 USD</);
  assert.match(foot(p), />130\.40 USD</);
  assert.match(foot(p), />945\.40 USD</);
  const q = p.json('quoteData()');
  assert.deepStrictEqual(q.foot.map((f) => f.value), ['815.00 USD', '130.40 USD', '945.40 USD']);
  assert.deepStrictEqual(q.rows.map((r) => r[5]), ['180.00 USD', '375.00 USD', '260.00 USD']);
  assert.ok(p.el('itemList').innerHTML.includes('Wi-Fi 6 access point'));
  assert.strictEqual(p.el('itemCount').textContent, 3);
});

test('payment terms are the issuer\'s own words, saved with the draft and printed only when written', () => {
  const p = loadPage();
  add(p);
  assert.strictEqual(p.json('quoteData()').terms, null, 'none invented');
  assert.strictEqual(p.el('print-terms').innerHTML, '');
  p.state.config.terms = 'Payment is due within 15 days of invoice.';
  p.run('saveState(); renderTable()');
  assert.ok(p.el('print-terms').innerHTML.includes('15 days'));
  assert.strictEqual(p.json('quoteData()').terms.text, 'Payment is due within 15 days of invoice.');
  assert.strictEqual(JSON.parse(p.store.quoteConfig).config.terms, 'Payment is due within 15 days of invoice.');
});

test('a refused write is shown with a way out, and the next good one clears it; success shows nothing', () => {
  const p = loadPage();
  add(p);
  p.run('localStorage.setItem = () => { throw new Error("QuotaExceededError") }');
  assert.strictEqual(p.run('saveState()'), false);
  assert.strictEqual(p.el('storeFail').hidden, false);
  assert.strictEqual(p.el('saveFail').hidden, false);
  p.run('localStorage.setItem = (k, v) => {}');
  assert.strictEqual(p.run('saveState()'), true);
  assert.strictEqual(p.el('storeFail').hidden, true);
  assert.strictEqual(p.el('saveFail').hidden, true);
});

test('the example quote is never saved, and Exit example puts the draft back exactly', () => {
  const p = loadPage();
  add(p, { desc: 'My own item', price: 42 });
  p.state.meta.client = 'Real client';
  p.run('saveState()');
  const before = p.store.quoteConfig;
  p.run('QuoteUI = { demo() {}, afterRender() {} }; tryExample()');
  assert.strictEqual(p.state.items.length, 3);
  assert.strictEqual(p.state.meta.client, 'Northstar Studio');
  p.run('appState.items[0].qty = 9; saveState()');
  assert.strictEqual(p.store.quoteConfig, before, 'storage untouched while the example shows');
  p.run('exitExample()');
  assert.strictEqual(p.run('appState.demo'), false);
  assert.deepStrictEqual(p.json('appState.items.map(i => i.desc)'), ['My own item']);
  assert.strictEqual(p.state.meta.client, 'Real client');
  assert.strictEqual(p.store.quoteConfig, before);
});

test('duplicate copies under the original; remove takes it out and Undo puts it back in its place', () => {
  const p = loadPage();
  fixture(p);
  p.run('duplicateItem(12)');
  assert.deepStrictEqual(p.json('appState.items.map(i => i.desc)'), ['Network assessment', 'Wi-Fi 6 access point', 'Wi-Fi 6 access point', 'Installation and setup']);
  assert.notStrictEqual(p.state.items[2].id, 12);
  p.run('deleteItem(11)');
  assert.strictEqual(p.state.items.length, 3);
  assert.strictEqual(JSON.parse(p.store.quoteConfig).items.length, 3, 'saved without it');
  p.run('undoRemove()');
  assert.strictEqual(p.state.items[0].desc, 'Network assessment');
  assert.strictEqual(JSON.parse(p.store.quoteConfig).items.length, 4);
});

test('a copy of the draft (Download a copy) loads back as the quote', async () => {
  const p = loadPage();
  fixture(p);
  p.state.meta.client = 'Northstar Studio';
  const draft = p.json('draftPayload()');
  const q = loadPage();
  await q.load({ appType: 'carino_quote_draft', version: 1, draft });
  assert.deepStrictEqual(q.json('appState.items.map(i => i.desc)'), ['Network assessment', 'Wi-Fi 6 access point', 'Installation and setup']);
  assert.strictEqual(q.state.meta.client, 'Northstar Studio');
  assert.strictEqual(JSON.parse(q.store.quoteConfig).items.length, 3);
});

test('a catalog item keeps its category (the editor\'s icon), and a VAT-inclusive price is shown net', () => {
  const p = loadPage();
  p.state.config.vatRate = 16;
  p.state.catalog = p.run('[{ category: "Networking", description: "Switch", price: 116, currency: "USD", vatStripped: true }]');
  p.run('quickAddCatalog(0)');
  assert.strictEqual(p.state.items[0].category, 'Networking');
  assert.strictEqual(p.run('catIcon("Networking")'), 'network');
  assert.strictEqual(p.run('catIcon("Something else")'), '');
  assert.match(foot(p), />100\.00 USD</);
  assert.match(foot(p), />116\.00 USD</);
});

test('every string index.html and catalog.js show (data-i18n, data-i18n-aria, t(), T()) is translated in es, pt-BR, ja and ru', () => {
  const fs = require('fs'), path = require('path');
  global.window = global; global.document = { addEventListener() {}, documentElement: {} }; global.addEventListener = () => {};
  const I18N = new Function(fs.readFileSync(path.join(__dirname, '..', 'i18n.js'), 'utf8') + '; return I18N;')();
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8'), keys = new Set();
  for (const m of html.matchAll(/<[^>]*data-i18n(?:-aria="([^"]+)")?[^>]*>([^<]*)</g)) {
    if (m[1]) keys.add(m[1]); else if (m[2].trim()) keys.add(m[2].trim().replace(/&amp;/g, '&'));
  }
  for (const m of html.matchAll(/\bt\('((?:[^'\\]|\\.)+)'\)/g)) keys.add(m[1].replace(/\\'/g, "'"));
  // The catalog workspace's strings (T('…') in catalog.js) too.
  for (const m of fs.readFileSync(path.join(__dirname, '..', 'catalog.js'), 'utf8').matchAll(/\bT\('((?:[^'\\]|\\.)+)'\)/g)) keys.add(m[1].replace(/\\'/g, "'"));
  const same = /^(PDF|Excel|Image|Email|Auto)$/;   // product names, or the same word in a language
  for (const l of ['es', 'pt-BR', 'ja', 'ru']) for (const k of keys) if (!same.test(k)) assert.ok(I18N[l][k], `${l}: ${k}`);
});

test('the email body carries the same amounts and the payment terms (built, never sent)', () => {
  const p = loadPage();
  p.state.config.vatRate = 16;
  fixture(p);
  p.state.config.terms = 'Payment is due within 15 days of invoice.';
  p.run('sendEmail()');
  const href = String(p.window.location.href);
  assert.ok(href.startsWith('mailto:?subject='), 'a mailto: link for the person\'s own mail app');
  const body = decodeURIComponent(href.split('&body=')[1]);
  for (const s of ['815.00 USD', '130.40 USD', '945.40 USD', '• 3x Wi-Fi 6 access point: 375.00 USD', 'Payment is due within 15 days of invoice.']) assert.ok(body.includes(s), s);
});
