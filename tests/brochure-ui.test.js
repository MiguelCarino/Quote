// node --test tests/   (no browser): the brochure editor's pages and strings.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function dictionaries() {
  global.window = global;
  global.document = { addEventListener() {}, documentElement: {} };
  global.addEventListener = () => {};
  return new Function(read('i18n.js') + '\n' + read('brochure-i18n.js') + '; return I18N;')();
}

// Every string the editor shows: T('…') in brochure-editor.js, data-i18n text in brochure.html, and
// the labels it builds from tables.
function editorKeys() {
  const js = read('brochure-editor.js'), html = read('brochure.html'), keys = new Set();
  for (const m of js.matchAll(/T\('((?:[^'\\]|\\.)*)'\)/g)) keys.add(m[1].replace(/\\'/g, "'"));
  for (const m of js.matchAll(/T\(\[([^\]]*)\]/g)) for (const k of m[1].matchAll(/'([^']*)'/g)) keys.add(k[1]);
  for (const m of html.matchAll(/<[^>]*data-i18n[^>]*>([^<]+)</g)) keys.add(m[1].trim());
  const tables = js.match(/var (PART|WHAT) = \{[\s\S]*?\};/g).join('\n');
  for (const m of tables.matchAll(/:\s*'([^']+)'/g)) keys.add(m[1]);
  for (const m of js.matchAll(/var top = \{([^}]*)\}/g)) for (const k of m[1].matchAll(/:\s*'([^']+)'/g)) keys.add(k[1]);
  ['White', 'Black', 'Blue', 'What it does', 'How it works', 'Who it is for', 'What is included', 'How we work', 'solid', 'dashed', 'dotted']
    .forEach((k) => keys.add(k));
  return [...keys];
}

test('every string of the brochure editor is translated in es, pt-BR, ja and ru', () => {
  const I18N = dictionaries(), keys = editorKeys();
  assert.ok(keys.length > 120, `found only ${keys.length} strings`);
  for (const l of ['es', 'pt-BR', 'ja', 'ru']) {
    const missing = keys.filter((k) => !I18N[l][k]);
    assert.deepStrictEqual(missing, [], `${l} is missing ${missing.length}`);
  }
});

test('index.html takes the brochure\'s prices once, and links to the editor', () => {
  const I18N = dictionaries(), index = read('index.html');
  assert.match(index, /receiveBrochurePrices\(\);\s*const catBoot/);
  assert.match(index, /localStorage\.removeItem\('quoteFromBrochure'\)/);
  assert.match(index, /href="brochure\.html"/);
  for (const l of ['es', 'pt-BR', 'ja', 'ru']) for (const k of ["Start the quote from the brochure's prices?", 'items', 'The items on the current quote are replaced.', 'Brochure editor'])
    assert.ok(I18N[l][k], `${l}: ${k}`);
});

test('brochure.html loads only files of this site, and the generator before the editor', () => {
  const html = read('brochure.html');
  for (const m of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    if (m[1].startsWith('https://quote.carino.systems/')) continue;   // the canonical link
    assert.ok(!/^[a-z]+:/i.test(m[1]) && !m[1].startsWith('//'), `outside file: ${m[1]}`);
    // A link may carry a query (./?open=catalog): the file is the part before it.
    if (!m[1].startsWith('#')) assert.ok(fs.existsSync(path.join(ROOT, m[1].split(/[?#]/)[0])), `missing: ${m[1]}`);
  }
  assert.ok(html.indexOf('carino-brochure.js') < html.indexOf('brochure-editor.js'));
  assert.ok(fs.existsSync(path.join(ROOT, 'documents/plantilla-documento-blanco.html')));
  assert.ok(fs.existsSync(path.join(ROOT, 'documents/fonts/fonts.css')));
});

test('the editor\'s only outside address is the shop catalog it reads on request', () => {
  const js = read('brochure-editor.js');
  const urls = [...js.matchAll(/https?:\/\/[^\s'"<)]+/g)].map((m) => m[0]);
  assert.deepStrictEqual([...new Set(urls)].sort(), ['https://shop.carino.systems', 'https://topo.carino.systems/'].sort());
  assert.strictEqual((js.match(/fetch\(/g) || []).length, 2, 'the template and the shop catalog');
});
