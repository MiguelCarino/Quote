// node --test tests/   (no browser): the quick templates of brochure-templates.js. That they also fit
// their pages in the three themes is measured in a browser (CarinoBrochure.fit); see README.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const B = require(path.join(ROOT, 'carino-brochure.js'));
const TP = require(path.join(ROOT, 'brochure-templates.js'));
const tpl = B.templateParts(fs.readFileSync(path.join(ROOT, 'documents/plantilla-documento-blanco.html'), 'utf8'));

test('every template passes build.py\'s check in every language it has', () => {
  assert.ok(TP.list.length >= 5);
  for (const t of TP.list) {
    assert.ok(t.langs.includes('en'), `${t.key} has English to fall back on`);
    for (const l of t.langs) {
      const m = TP.make(t.key, l);
      assert.strictEqual(m.lang, l);
      assert.strictEqual(m.fallback, false);
      assert.deepStrictEqual(B.check(m.content, l), [], `${t.key} ${l}`);
      for (const [k, n] of B.COUNTS) assert.strictEqual(m.content[k].length, n, `${t.key} ${l} ${k}`);
    }
  }
});

test('the product template has the five languages of the product labels; offers have English and Spanish', () => {
  for (const t of TP.list) {
    const want = t.kind === 'offer' ? ['en', 'es'] : ['en', 'es', 'pt-BR', 'ja', 'ru'];
    assert.deepStrictEqual([...t.langs].sort(), want.sort(), t.key);
    if (t.kind === 'offer') for (const l of t.langs) assert.ok(B.OFFER_LABELS[l], `${t.key}: no offer labels for ${l}`);
  }
});

test('a language a template lacks opens it in English, and says so', () => {
  const m = TP.make('service', 'ja');
  assert.strictEqual(m.lang, 'en');
  assert.strictEqual(m.fallback, true);
  assert.deepStrictEqual(m.content, TP.make('service', 'en').content);
});

test('make() gives a fresh copy each time', () => {
  const a = TP.make('app', 'en');
  a.content.facts[0].v = 'changed';
  assert.notStrictEqual(TP.make('app', 'en').content.facts[0].v, 'changed');
});

test('every template renders, with its map drawn from its network and its price page', () => {
  for (const t of TP.list) {
    for (const l of t.langs) {
      const m = TP.make(t.key, l), files = {};
      if (m.network) {
        m.content.map.url = 'net';
        files.net = JSON.stringify(m.network);
        const svg = B.drawTopo(m.network);
        assert.strictEqual((svg.match(/<rect x="-24" y="-24" width="48" height="48"/g) || []).length, m.network.nodes.length);
        for (const n of m.network.nodes) assert.ok(B.TOPO_ICONS[n.type], `${t.key}: Topo has no ${n.type} icon`);
        for (const k of m.network.links) assert.ok(m.network.nodes.some((n) => n.id === k.source) && m.network.nodes.some((n) => n.id === k.target));
      }
      const html = B.render(m.content, { lang: m.lang, kind: m.kind, style: tpl.style, mark: tpl.mark, files });
      const pages = 1 + !!m.content.map + !!m.content.prices;
      assert.strictEqual((html.match(/<section class="page/g) || []).length, pages, `${t.key} ${l}`);
      if (m.network) assert.match(html, /<div class="topo"><svg /);
      if (m.content.prices) assert.match(m.content.note, new RegExp('(page|página) ' + pages), `${t.key} ${l}: the note points at the price page`);
    }
  }
});

test('the picker\'s titles and descriptions are translated', () => {
  global.window = global;
  global.document = { addEventListener() {}, documentElement: {} };
  global.addEventListener = () => {};
  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const I18N = new Function(read('i18n.js') + '\n' + read('brochure-i18n.js') + '; return I18N;')();
  for (const l of ['es', 'pt-BR', 'ja', 'ru']) for (const t of TP.list) {
    assert.ok(I18N[l][t.title], `${l}: ${t.title}`);
    assert.ok(I18N[l][t.desc], `${l}: ${t.desc}`);
  }
});

test('the templates file calls nothing outside', () => {
  const js = fs.readFileSync(path.join(ROOT, 'brochure-templates.js'), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|https?:\/\//.test(js));
});
