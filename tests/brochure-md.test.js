// node --test tests/   (no browser): carino-brochure-md.js, a brochure as Markdown and back.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const M = require(path.join(ROOT, 'carino-brochure-md.js'));
const TP = require(path.join(ROOT, 'brochure-templates.js'));
const FIX = path.join(__dirname, 'brochure');
const saved = (c, indent = 2, newline = true) => JSON.stringify(c, null, indent) + (newline ? '\n' : '');
const back = (r) => saved(r.content, r.indent, r.newline);
function roundTrip(c, opts = {}) {
  const md = M.toMarkdown(c, opts);
  const r = M.fromMarkdown(md);
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(back(r), saved(c, opts.indent ?? 2, opts.newline !== false));
  return { md, r };
}

test('every brochure fixture comes back as the same JSON', () => {
  const names = fs.readdirSync(FIX).filter((f) => f.endsWith('.json') && !/\.topo\.|manifest|icons/.test(f));
  assert.ok(names.length >= 5);
  for (const f of names) {
    const raw = fs.readFileSync(path.join(FIX, f), 'utf8');
    const c = JSON.parse(raw);
    const { r } = roundTrip(c, { lang: f.split('.')[1] || 'en' });
    assert.strictEqual(r.kind, c.map || c.prices ? 'offer' : 'product', f);
  }
});

test('every template comes back the same, with no exact: line', () => {
  for (const t of TP.list) for (const l of t.langs) {
    const m = TP.make(t.key, l);
    const { md, r } = roundTrip(m.content, { kind: m.kind, lang: l });
    assert.ok(!md.includes('exact:'), `${t.key} ${l} needs nothing the Markdown can't show`);
    assert.strictEqual(r.kind, m.kind);
    assert.strictEqual(r.lang, l);
  }
});

test('the Markdown reads as Markdown', () => {
  const m = TP.make('service', 'en');
  const md = M.toMarkdown(m.content, { kind: 'offer', lang: 'en' });
  assert.match(md, /^---\nkind: offer\nlang: en\nslug: self-hosted-service\n/);
  assert.match(md, /\n# Your own service, on your own server, looked after\.\n\nWe install/);
  assert.match(md, /\n## Facts\n\n\| Label \| Value \| Detail \|\n\|---\|---\|---\|\n\| Where it runs \| Your office \| On a server you own \|/);
  assert.match(md, /\n- \*\*Installed and connected\*\*: We set up/);
  assert.match(md, /\n1\. \*\*Survey\*\*: We look/);
  assert.match(md, /\n## Prices: Prices\n\nMexican pesos[^\n]*\n\n### Set-up\n\n\| Concept \| Description \| One payment \| Unit \|/);
  assert.match(md, /\nNotes:\n- Included hours/);
  assert.match(md, /\n## Map: How your office connects\n/);
  assert.match(md, /\nLegend:\n- solid #94a3b8 Network cable\n/);
});

test('text that looks like Markdown stays text', () => {
  const c = {
    slug: 'x', name: '- not a list', domain: 'a.b', dir: '', kicker: 'key: value # not a comment', headline: '## not a section',
    lede: '- starts like a list, has a | pipe, a \\ backslash and **stars**',
    facts: [{ l: 'a | b', v: '**v**', s: 'back\\slash' }, { l: '', v: '', s: '' }, { l: 'x', v: 'y', s: 'z' }, { l: '1.', v: '#', s: '|' }],
    features: [{ t: 'Title **with** stars', d: 'Text: with a colon' }, { t: '', d: '' }, { t: 'a', d: 'b' }, { t: 'c', d: 'd' }, { t: 'e', d: 'f' }, { t: 'g', d: 'h' }],
    audience: ['Legend: not a legend', '1. not a step', 'plain'],
    steps: [{ t: '01', d: '- dash' }, { t: 'b', d: '' }, { t: 'c', d: 'd' }],
    note: 'Notes: not notes'
  };
  roundTrip(c, { lang: 'en' });
});

test('what Markdown can\'t show rides in exact: and comes back', () => {
  const c = JSON.parse(fs.readFileSync(path.join(FIX, 'continuidad-imagen.es.json'), 'utf8'));
  c.mark = 'icon.svg';
  c.extra = { anything: [1, true, null] };
  c.lede = 'Two\nlines';
  c.facts[0].v = 42;
  c.prices.groups[0].rows[0].push({ cat: { key: 'shop', label: 'Carino shop', rev: '7', date: '2026-12-01' }, price: 500, currency: 'MXN' });
  const reordered = { name: c.name, slug: c.slug };
  for (const k of Object.keys(c)) if (!(k in reordered)) reordered[k] = c[k];
  const { md } = roundTrip(reordered, { lang: 'es', indent: 4, newline: false });
  assert.match(md, /\nmark: icon\.svg\n/);
  assert.match(md, /\n# exact: [^\n]*\nexact: \{/);
});

test('an edit wins over exact:, and only the edited text loses what exact: kept', () => {
  const c = JSON.parse(fs.readFileSync(path.join(FIX, 'continuidad-imagen.es.json'), 'utf8'));
  c.extra = 'kept';
  c.prices.groups[0].rows[0].push({ cat: { key: 'shop' }, price: 500 });
  c.prices.groups[0].rows[1].push({ cat: { key: 'shop' }, price: 1500 });
  c.lede = 'Two\nlines';
  let md = M.toMarkdown(c, { lang: 'es' });
  // Edit the first row's price and the lede; leave the second row alone.
  md = md.replace('| Remota | Gateway instalado y conectado al PACS a distancia, con prueba de envío y de conmutación. | 500 |', '| Remota | Gateway instalado y conectado al PACS a distancia, con prueba de envío y de conmutación. | 600 |');
  md = md.replace('\nTwo lines\n', '\nUn nuevo lede.\n');
  const r = M.fromMarkdown(md);
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(r.content.lede, 'Un nuevo lede.');
  assert.strictEqual(r.content.prices.groups[0].rows[0].length, 4, 'the edited row drops its stamp');
  assert.strictEqual(r.content.prices.groups[0].rows[0][2], '600');
  assert.deepStrictEqual(r.content.prices.groups[0].rows[1][4], { cat: { key: 'shop' }, price: 1500 }, 'the untouched row keeps it');
  assert.strictEqual(r.content.extra, 'kept');
});

test('mistakes are reported with their line, never dropped quietly', () => {
  const md = [
    '---', 'kind: offer', 'colour: red', '---', '', '# H', '', '## Fatcs', '', '## Facts', '',
    '| Label | Value | Detail |', '|---|---|---|', '| only | two |', '', '## Features', '', '- no bold title', '',
    '## Steps', '', '- **a**: not numbered', '', '## Prices: P', '', '### G', '', 'no table here', '',
    '## Map: M', '', '![Map](x.svg)', '', 'Legend:', '- solid', ''
  ].join('\n');
  const r = M.fromMarkdown(md);
  const at = (n) => r.errors.filter((e) => e.line === n).map((e) => e.message).join(' / ');
  assert.match(at(3), /unknown setting "colour"/);
  assert.match(at(8), /unknown section "## Fatcs"/);
  assert.match(at(14), /3 cells/);
  assert.match(at(18), /\*\*Title\*\*: text/);
  assert.match(at(22), /numbered list/);
  assert.match(at(26), /needs its table/);
  assert.match(at(28), /inside a price group/);
  assert.match(at(32), /!\[Topo SVG\]/);
  assert.match(at(35), /legend line/);
});

test('a damaged exact: line is reported, and the Markdown is still read', () => {
  const md = M.toMarkdown({ headline: 'H', lede: 'a\nb' }, { lang: 'en' }).replace(/exact: \{.*\}/, 'exact: {broken');
  const r = M.fromMarkdown(md);
  assert.strictEqual(r.content.headline, 'H');
  assert.match(r.errors[0].message, /exact: line is damaged/);
});

test('the converter calls nothing outside', () => {
  const js = fs.readFileSync(path.join(ROOT, 'carino-brochure-md.js'), 'utf8');
  assert.ok(!/fetch\(|XMLHttpRequest|https?:\/\//.test(js));
});

test('blank items, groups and a blank headline come back as they are', () => {
  const four = (f) => [0, 1, 2, 3].map(f);
  const blank = { slug: '', name: '', domain: '', dir: '', kicker: '', headline: '', lede: '', facts: four(() => ({ l: '', v: '', s: '' })), features: four(() => ({ t: '', d: '' })),
    audience: ['', '', ''], steps: [{ t: '', d: '' }], note: '' };
  const { md, r } = roundTrip(blank);
  assert.ok(!('lede' in M.fromMarkdown(md.replace(/^exact:.*\n/m, '')).content), 'the blank headline is not read as text');
  assert.strictEqual(r.content.headline, '');
  roundTrip(Object.assign({}, blank, { prices: { title: '', intro: '', groups: [{ title: '', unit_head: '', rows: [['', '', '', '']] }], notes: ['', 'x'] },
    map: { title: '', intro: '', scenarios: [{ t: '', d: '' }], topo: '', legend: [['solid', '#94a3b8', '']] } }), { kind: 'offer' });
  const typed = M.fromMarkdown(md.replace('name:', 'name: Typed'));
  assert.deepStrictEqual(typed.errors, []);
  assert.strictEqual(typed.content.name, 'Typed');
  // Text that is only a mark is still text.
  roundTrip(Object.assign({}, blank, { lede: '-', note: '#', headline: '###', audience: ['-', '1.', '#'] }));
});
