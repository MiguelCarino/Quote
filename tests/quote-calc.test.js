// node --test tests/   (no browser): quote-calc.js, the one place the quote's amounts are worked out.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../quote-calc.js');

const item = (o) => Object.assign({ desc: 'x', price: 0, qty: 1, currency: 'USD', stripVat: false }, o);
const fixture = [
  item({ desc: 'Network assessment', price: 180, qty: 1 }),
  item({ desc: 'Wi-Fi 6 access point', price: 125, qty: 3 }),
  item({ desc: 'Installation and setup', price: 65, qty: 4 }),
];

test('net prices at 16 % VAT: 815.00 + 130.40 = 945.40 USD', () => {
  const r = C.compute({ items: fixture, vatRate: 16, target: 'USD' });
  assert.deepStrictEqual(r.lines.map((l) => C.money(l.lineNet)), ['180.00', '375.00', '260.00']);
  assert.strictEqual(C.money(r.subtotal), '815.00');
  assert.strictEqual(C.money(r.vat), '130.40');
  assert.strictEqual(C.money(r.total), '945.40');
  assert.deepStrictEqual(r.unknown, []);
});

test('a price that includes VAT is taken back to net, so the total is the price itself', () => {
  const r = C.compute({ items: [item({ price: 116, stripVat: true })], vatRate: 16, target: 'USD' });
  assert.strictEqual(C.money(r.lines[0].netUnit), '100.00');
  assert.strictEqual(C.money(r.total), '116.00');
});

test('other currencies convert at the rate given; a missing rate is reported, never guessed silently', () => {
  const rates = { EUR: 2 };
  const rateOf = (a, b) => (b === 'USD' && rates[a]) || null;
  const r = C.compute({ items: [item({ price: 10, currency: 'EUR' }), item({ price: 10, currency: 'JPY' })], vatRate: 0, target: 'USD', rateOf });
  assert.strictEqual(r.lines[0].lineNet, 20);
  assert.strictEqual(r.lines[0].rateKnown, true);
  assert.strictEqual(r.lines[1].rateKnown, false, 'JPY has no rate');
  assert.deepStrictEqual(r.unknown, ['JPY']);
  // Counted at 1:1 until one is typed, as the quote always has, and flagged by `unknown`.
  assert.strictEqual(r.lines[1].lineNet, 10);
});

test('quantity defaults to 1, a blank price is 0, and the sums are of unrounded lines', () => {
  const r = C.compute({ items: [item({ qty: 0, price: '' }), item({ price: 0.005, qty: 3 })], vatRate: 0, target: 'USD' });
  assert.strictEqual(r.lines[0].qty, 1);
  assert.strictEqual(r.lines[0].lineNet, 0);
  assert.strictEqual(C.money(r.subtotal), '0.01', '3 × 0.005, summed before rounding');
});

test('an empty quote is all zeros', () => {
  const r = C.compute({ items: [], vatRate: 16, target: 'MXN' });
  assert.strictEqual(r.total, 0);
  assert.strictEqual(r.target, 'MXN');
});
