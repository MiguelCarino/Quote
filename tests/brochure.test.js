// node --test tests/   (no browser): carino-brochure.js against what the Python builders in the
// Brochures repo make of the same content. tests/brochure/ holds the inputs, the HTML build.py and
// offers/build.py wrote, and what build.check() and build.width() said (tools/brochure-fixtures.py).
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const FIX = path.join(__dirname, 'brochure');
const B = require(path.join(ROOT, 'carino-brochure.js'));
const manifest = JSON.parse(fs.readFileSync(path.join(FIX, 'manifest.json'), 'utf8'));
const read = (f) => fs.readFileSync(path.join(FIX, f), 'utf8');
const tpl = B.templateParts(fs.readFileSync(path.join(ROOT, 'documents/plantilla-documento-blanco.html'), 'utf8'));

// The first line that differs, so a failure says where.
function sameText(got, want, name) {
  if (got === want) return;
  const a = got.split('\n'), b = want.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) {
      let j = 0;
      while (a[i] && b[i] && a[i][j] === b[i][j]) j++;
      assert.fail(`${name}: line ${i + 1} differs at column ${j + 1}\n  js: ${String(a[i]).slice(Math.max(0, j - 60), j + 80)}\n  py: ${String(b[i]).slice(Math.max(0, j - 60), j + 80)}`);
    }
  }
}

test('the template copy in Quote is the one the fixtures were built from', () => {
  // build.page() puts the template's style first; the fixtures carry it.
  const html = read('quote.en.html');
  assert.ok(html.includes('<style>' + tpl.style), 'documents/plantilla-documento-blanco.html differs from Branding\'s');
});

for (const p of manifest.products) {
  test(`product page ${p.name} is the HTML build.py writes`, () => {
    const c = JSON.parse(read(p.name + '.json'));
    const html = B.render(c, { lang: p.lang, kind: 'product', style: tpl.style, mark: tpl.mark, productMark: p.mark ? read(p.mark) : null });
    sameText(html, read(p.name + '.html'), p.name);
    assert.deepStrictEqual(B.check(c, p.lang), p.problems);
  });
}

for (const o of manifest.offers) {
  test(`offer ${o.name} is the HTML offers/build.py writes, with its map and price pages`, () => {
    const c = JSON.parse(read(o.name + '.json'));
    const files = {};
    for (const [k, f] of Object.entries(o.files)) files[k] = read(f);
    const html = B.render(c, { lang: o.lang, style: tpl.style, mark: tpl.mark, productMark: o.mark ? read(o.mark) : null, files });
    sameText(html, read(o.name + '.html'), o.name);
    assert.deepStrictEqual(B.check(c, o.lang), o.problems);
    assert.strictEqual((html.match(/<section class="page/g) || []).length, 1 + !!c.map + !!c.prices);
  });
}

test('the continuidad-imagen offer has three Letter pages, the map embedded and every price row', () => {
  const c = JSON.parse(read('continuidad-imagen.es.json'));
  const html = B.render(c, { lang: 'es', style: tpl.style, mark: tpl.mark, files: { [c.map.topo]: read(c.map.topo) } });
  assert.match(html, /@page \{ size: 8\.5in 11in; margin: 0; \}/);
  assert.match(html, /<span>1 \/ 3<\/span>[\s\S]*<span>2 \/ 3<\/span>[\s\S]*<span>3 \/ 3<\/span>/);
  assert.match(html, /<div class="topo"><svg /);
  const rows = c.prices.groups.reduce((n, g) => n + g.rows.length, 0);
  assert.strictEqual((html.match(/<td class="n">\$/g) || []).length, rows);
});

test('check() says what build.check() says, case by case', () => {
  for (const [i, k] of manifest.check.entries()) {
    assert.deepStrictEqual(B.check(k.content, k.lang), k.problems, `case ${i} (${k.lang})`);
  }
});

test('width() rounds Japanese widths exactly as Python does', () => {
  for (const [s, ja, en] of manifest.widths) {
    assert.strictEqual(+B.width(s, 'ja'), ja, JSON.stringify(s));
    assert.strictEqual(B.width(s, 'en'), en, JSON.stringify(s));
  }
});

test('render() escapes text and keeps the shape of the content', () => {
  const c = JSON.parse(read('quote.en.json'));
  c.headline = 'A <b>bold</b> & "quoted" claim';
  const html = B.render(c, { lang: 'en', kind: 'product', style: tpl.style, mark: tpl.mark });
  assert.ok(html.includes('<p class="tag">A &lt;b&gt;bold&lt;/b&gt; &amp; "quoted" claim</p>'));
  assert.ok(!html.includes('<b>bold</b>'));
});

test('cleanMark() drops the XML header and the fixed size of the <svg> tag only', () => {
  const svg = '<?xml version="1.0"?>\n<svg width="64" height="64" viewBox="0 0 64 64"><rect width="10" height="10"/></svg>\n';
  assert.strictEqual(B.cleanMark(svg), '\n<svg viewBox="0 0 64 64"><rect width="10" height="10"/></svg>');
});

/* ---- a map given as a picture or as a Topo link ---- */
const zlib = require('zlib');
const topo = JSON.parse(read('continuidad-imagen.topo.json'));
const b64url = (buf) => Buffer.from(buf).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const linkOf = (doc) => 'https://topo.carino.systems/#~' + b64url(zlib.deflateRawSync(Buffer.from(JSON.stringify(doc))));

test('the icons drawn for a Topo link are Topo\'s own', () => {
  const icons = JSON.parse(read('topo-icons.json'));
  assert.deepStrictEqual(B.TOPO_ICONS, icons.device);
  assert.deepStrictEqual(B.GROUP_ICONS, icons.group);
});

test('decodeTopoLink() reads an unprotected Topo link, its binder and old forms, and refuses a protected one', async () => {
  assert.deepStrictEqual(await B.decodeTopoLink(linkOf(topo)), topo);
  assert.deepStrictEqual(await B.decodeTopoLink(linkOf(topo).replace('?', '') + ''), topo);
  const binder = 'https://topo.carino.systems/#b~' + b64url(zlib.deflateRawSync(Buffer.from(JSON.stringify({ kind: 'nettopo-binder', sites: [{ name: 'A', doc: topo }] }))));
  assert.deepStrictEqual(await B.decodeTopoLink(binder), topo);
  const legacy = 'https://topo.carino.systems/?profile=x#' + Buffer.from(encodeURIComponent(JSON.stringify(topo))).toString('base64');
  assert.deepStrictEqual(await B.decodeTopoLink(legacy), topo);
  await assert.rejects(B.decodeTopoLink('https://topo.carino.systems/#e~AAAA'), (e) => e.code === 'sealed');
  await assert.rejects(B.decodeTopoLink('https://topo.carino.systems/'), (e) => e.code === 'nolink');
});

test('drawTopo() draws every device, cable and group frame the way Topo\'s export does', () => {
  const svg = B.drawTopo(topo);
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="-?\d+ -?\d+ \d+ \d+"/);
  assert.strictEqual((svg.match(/<rect x="-24" y="-24" width="48" height="48"/g) || []).length, topo.nodes.length);
  assert.strictEqual((svg.match(/<path fill="none" d="M /g) || []).length, topo.links.length);
  assert.strictEqual((svg.match(/class="grp-frame"/g) || []).length, topo.groups.length);
  // A frame is its devices' centres padded 58 across and 84 up and down (Topo's GROUP_FRAME).
  assert.ok(svg.includes('<rect x="662" y="416" width="116" height="168" rx="14"'), 'the Carino Systems frame as Topo draws it');
  assert.ok(svg.includes('stroke="#14b8a6" stroke-width="2.5" stroke-dasharray="10 6"'), 'a VPN cable');
  assert.ok(svg.includes('stroke="#8b5cf6" stroke-width="2" stroke-dasharray="4 4"'), 'a wireless cable');
  assert.ok(svg.includes(B.TOPO_ICONS.carinodicom) && svg.includes(B.TOPO_ICONS.pacs));
  assert.ok(svg.includes('>Tomógrafo</text>'));
  const evil = { nodes: [{ id: 'a', type: 'nope', name: '<script>x</script>', x: 0, y: 0, icon: 'javascript:alert(1)' }] };
  const e = B.drawTopo(evil);
  assert.ok(!e.includes('<script>') && !e.includes('javascript:') && e.includes(B.TOPO_ICONS.custom));
});

test('the map box: Topo\'s export first, then a picture, then the network of the link', () => {
  const c = JSON.parse(read('continuidad-imagen.es.json'));
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==';
  const link = linkOf(topo);
  const files = { [c.map.topo]: read(c.map.topo), 'mapa.png': PNG, [link]: JSON.stringify(topo) };
  const box = (m, f) => /<div class="topo">([\s\S]*?)<\/div>\n  <div class="legend">/.exec(B.render(Object.assign({}, c, { map: Object.assign({}, c.map, m) }),
    { lang: 'es', style: tpl.style, mark: tpl.mark, files: f }))[1];
  assert.match(box({ image: 'mapa.png', url: link }, files), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" id="networkCanvas"/);
  assert.match(box({ topo: undefined, image: 'mapa.png', url: link }, files), /^<img src="data:image\/png;base64,[^"]+" alt="Cómo viajan sus estudios" style=/);
  assert.match(box({ topo: undefined, url: link }, files), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox=/);
  assert.strictEqual(box({ topo: undefined, image: 'x.png', url: link }, { 'x.png': 'javascript:alert(1)', [link]: '{' }), '');
});
