// node --test tests/   (no browser): brochure-editor.js's logic, on tests/page-stub.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { ROOT, loadEditor } = require('./page-stub.js');
const TP = require(path.join(ROOT, 'brochure-templates.js'));

const offer = (over) => Object.assign(TP.make('support', 'en').content, over);

test('a brochure\'s slug cannot close the comment it is printed in', async () => {
  const e = await loadEditor();
  await e.open('x.en.json', offer({ slug: '--><svg onload=alert(1)>' }));
  assert.ok(e.Q.state());
  assert.ok(!e.Q.html().includes('<svg onload'));
  assert.strictEqual(JSON.parse(e.Q.json()).slug, '--><svg onload=alert(1)>', 'the file itself is kept');
});

test('a map file that is not an SVG is never put into the page', async () => {
  const e = await loadEditor();
  await e.open(['x.en.json', 'net.json'], [offer({ map: { title: 'M', intro: '', scenarios: [], topo: 'net.json', legend: [['solid', '"><b>', 'x']] } }),
    { nodes: [], name: '<svg onload=alert(1)>' }]);
  assert.ok(e.Q.state().files['net.json']);
  assert.ok(!e.Q.html().includes('onload=alert'));
  assert.ok(e.Q.html().includes('stroke="#94a3b8"'), 'a legend colour that is not one is replaced');
});

test('a section taken out in the Markdown tab still renders', async () => {
  const e = await loadEditor();
  await e.open('x.json', TP.make('app', 'en').content);
  e.tab('md');
  const ta = e.form().all((x) => x.attrs.id === 'beMd')[0];
  for (const name of ['Facts', 'Features', 'Steps', 'Audience']) {
    ta.value = ta.value.replace(new RegExp(`## ${name}\\n[\\s\\S]*?(?=\\n## |$)`), ''); ta.fire('input');
    await e.wait();
    assert.ok(!(name.toLowerCase() in e.Q.state().content), name);
    assert.match(e.Q.html(), /<ul class="who" data-last>/);
  }
});

test('a product file with no language in its name is English, whatever the interface', async () => {
  const e = await loadEditor({ lang: 'es' }), app = TP.make('app', 'en').content;
  await e.open('quote.json', app);
  assert.strictEqual(e.Q.state().lang, 'en');
  await e.open('quote.ja.json', app);
  assert.strictEqual(e.Q.state().lang, 'ja');
  await e.open('oferta.json', offer());
  assert.strictEqual(e.Q.state().lang, 'es', 'an offer always carries it, so one without is a guess as before');
});

test('a saved offer with a Topo link opens with its map drawn, from JSON and from Markdown', async () => {
  const e = await loadEditor();
  await e.Q.template('service', 'en');
  const files = { 'a.en.json': e.Q.json(), 'a.md': e.Q.markdown() }, map = () => /<div class="topo">([\s\S]*?)<\/div>/.exec(e.Q.html())[1];
  const drawn = map();
  assert.match(drawn, /<svg/);
  for (const f of Object.keys(files)) {
    await e.open(f, files[f]);
    await e.wait();
    assert.strictEqual(map(), drawn, f);
  }
});

test('every saved brochure is in the File menu', async () => {
  const all = {};
  for (let i = 0; i < 14; i++) all['b' + i] = { id: 'b' + i, kind: 'product', lang: 'en', content: TP.make('app', 'en').content, saved: new Date(2026, 0, i + 1).toISOString() };
  const e = await loadEditor({ storage: { quoteBrochures: JSON.stringify(all) } });
  assert.deepStrictEqual(e.el('libMenu').children.map((b) => b.attrs['data-id']), Object.keys(all).reverse());
});

// Quote's My catalog as catalog.js saves it, picked into the first price group, then handed to index.html.
test('a catalog price with VAT in it stays so in the quote, and a typed price keeps the focus', async () => {
  const e = await loadEditor({ storage: { quoteMyCatalog: JSON.stringify({ name: 'Mine', items: [
    { category: 'A', description: 'With VAT', price: 1160, currency: 'MXN', vatStripped: true }, { category: 'A', description: 'Net', price: 1500, currency: 'MXN', vatStripped: false }] }) } });
  await e.open('x.en.json', offer({ prices: { title: 'P', intro: '', groups: [{ title: 'G', unit_head: '', rows: [['', '', '', '']] }], notes: [] } }));
  e.tab('prices');
  const button = (root, text) => root.all((b) => b.textContent === text && b.listeners.click)[0];
  button(e.form(), '＋ From a catalog…').fire('click');
  e.el('pickSrc').value = 'mine';
  e.el('pickQ').listeners.input[0]();
  const picks = e.el('pickList').all((b) => b.textContent === '＋ Add');
  assert.strictEqual(picks.length, 2);
  assert.ok(e.el('pickList').all((x) => /incl\. VAT/.test(x.textContent)).length === 1);
  picks.forEach((b) => b.fire('click'));
  const quoted = () => { e.Q.state(); e.act('quote'); return JSON.parse(e.store.quoteFromBrochure).items; };
  assert.deepStrictEqual(quoted().map((i) => [i.desc, i.price, i.stripVat]), [['With VAT', 1160, true], ['Net', 1500, false]]);

  const price = e.field('prices.groups.0.rows.1.2');
  const stamps = () => e.form().all((x) => x.attrs.class === 'be-stamp').length;
  assert.strictEqual(stamps(), 2);
  const stamp = e.form().all((x) => x.attrs.class === 'be-stamp')[1];
  stamp.parent.querySelector = () => stamp;
  for (const v of ['2', '20', '200', '2000']) { price.value = v; price.fire('input'); }
  assert.strictEqual(e.field('prices.groups.0.rows.1.2'), price, 'the field being typed in is not drawn again');
  assert.strictEqual(stamps(), 1);
  assert.deepStrictEqual(quoted().map((i) => i.price), [1160, 2000]);
});

test('a price range is quoted from its first amount, with its wording in the note', async () => {
  const e = await loadEditor(), rows = ['Desde 500 hasta 1,500', '2,500 – 6,000', '1,500.50', '$1,500', 'S/. 1500', '1 500', '.50', 'a convenir', '1,500 + 16% IVA'];
  await e.open('x.en.json', offer({ prices: { title: 'P', intro: '', groups: [{ title: 'G', unit_head: '', rows: rows.map((r) => [r, 'D', r, '']) }], notes: [] } }));
  e.act('quote');
  const items = JSON.parse(e.store.quoteFromBrochure).items;
  assert.deepStrictEqual(items.map((i) => i.price), [500, 2500, 1500.5, 1500, 1500, 1500, 0.5, 0, 1500]);
  assert.strictEqual(items[0].note, 'D · Desde 500 hasta 1,500');
  assert.strictEqual(items[2].note, 'D');
});

test('Markdown with mistakes does not undo what the page changed since without asking', async () => {
  for (const keep of [false, true]) {
    const asked = [], e = await loadEditor({ confirm: (m) => { asked.push(m); return keep; } });
    await e.open('x.json', TP.make('app', 'en').content);
    e.tab('md');
    const ta = () => e.form().all((x) => x.attrs.id === 'beMd')[0];
    ta().value = ta().value.replace('## Facts', '## Fact'); ta().fire('input');
    await e.wait();
    e.tab('page'); e.tab('md');
    assert.strictEqual(asked.length, 0, 'nothing changed: the text is just there again');
    assert.match(ta().value, /## Fact\n/);
    e.tab('page');
    const h = e.field('headline'); h.value = 'NEWHEAD'; h.fire('input');
    e.tab('md');
    assert.strictEqual(asked.length, 1);
    assert.strictEqual(/## Fact\n/.test(ta().value), keep);
    assert.strictEqual(ta().value.includes('NEWHEAD'), !keep);
    assert.strictEqual(e.Q.state().content.headline, 'NEWHEAD');
    e.tab('md');
    assert.strictEqual(asked.length, 1, 'asked once');
  }
});

test('the days stamped on a brochure are this browser\'s', async () => {
  const saved = new Date(2026, 11, 24, 23, 30).toISOString();
  const e = await loadEditor({ storage: { quoteMyCatalog: JSON.stringify({ name: 'Mine', saved, items: [{ description: 'X', price: 1 }] }) } });
  await e.open('x.en.json', offer({ prices: { title: 'P', intro: '', groups: [{ title: 'G', unit_head: '', rows: [] }], notes: [] } }));
  e.tab('prices');
  e.form().all((b) => b.textContent === '＋ From a catalog…')[0].fire('click');
  e.el('pickSrc').value = 'mine'; e.el('pickQ').listeners.input[0]();
  e.el('pickList').all((b) => b.textContent === '＋ Add')[0].fire('click');
  assert.strictEqual(e.Q.state().content.prices.groups[0].rows[0][4].cat.date, '2026-12-24');
  const now = new Date(e.Q.state().saved), two = (n) => String(n).padStart(2, '0');
  assert.ok(e.el('beSaved').textContent.endsWith(two(now.getHours()) + ':' + two(now.getMinutes())));
});
