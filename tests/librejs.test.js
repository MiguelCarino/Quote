// node --test tests/   (no browser): every script Quote runs is labelled for GNU LibreJS — the external
// ones in jslicense.html (JavaScript License Web Labels), the inline ones with @license comments.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PAGES = fs.readdirSync(ROOT).filter((f) => f.endsWith('.html') && f !== 'jslicense.html');
// Loaded by other scripts rather than by a <script> tag.
const DYNAMIC = ['carino-html2canvas.js', 'carino-clock.js'];
// The licence pages LibreJS knows, as the Web Labels page names them.
const LICENCES = {
  'http://www.gnu.org/licenses/agpl-3.0.html': 'AGPL-3.0',
  'http://www.jclark.com/xml/copying.txt': 'Expat',
  'http://www.apache.org/licenses/LICENSE-2.0': 'Apache-2.0'
};
const AGPL_MAGNET = 'magnet:?xt=urn:btih:0b31508aeb0634b347b8270c7bee4d411b5d4109&dn=agpl-3.0.txt';

function labels() {
  const html = read('jslicense.html');
  const table = /<table id="jslicense-labels1">([\s\S]*?)<\/table>/.exec(html);
  assert.ok(table, 'jslicense.html has the jslicense-labels1 table');
  const rows = {};
  for (const m of table[1].matchAll(/<tr><td><a href="([^"]+)">[^<]*<\/a><\/td><td><a href="([^"]+)">[^<]*<\/a><\/td><td><a href="([^"]+)">/g)) rows[m[1]] = { licence: m[2], source: m[3] };
  return rows;
}

test('every script a page loads, or a script loads, has a web label', () => {
  const rows = labels(), wanted = new Set(DYNAMIC);
  for (const p of PAGES) for (const m of read(p).matchAll(/<script[^>]*\ssrc="([^"]+)"/g)) wanted.add(m[1]);
  for (const s of wanted) assert.ok(rows[s], `${s} has no row in jslicense.html`);
});

test('every script in the repository is labelled, with a licence LibreJS knows and a source', () => {
  const rows = labels();
  const files = fs.readdirSync(ROOT).filter((f) => f.endsWith('.js'))
    .concat(fs.readdirSync(path.join(ROOT, 'vendor')).filter((f) => f.endsWith('.js')).map((f) => 'vendor/' + f));
  for (const f of files) assert.ok(rows[f], `${f} is not in jslicense.html`);
  for (const [f, r] of Object.entries(rows)) {
    assert.ok(fs.existsSync(path.join(ROOT, f)), `jslicense.html names a missing file: ${f}`);
    assert.ok(LICENCES[r.licence], `${f}: ${r.licence} is not a licence page LibreJS knows`);
    if (!f.startsWith('vendor/') && f !== 'carino-html2canvas.js') {
      assert.strictEqual(LICENCES[r.licence], 'AGPL-3.0', `${f} is Quote's own: AGPL-3.0`);
      assert.strictEqual(r.source, f, `${f}: its source is the file itself`);
    } else assert.match(r.source, /^https:\/\//, `${f}: a minified library links to its upstream source`);
  }
});

test('each page with scripts links to the labels, and labels its inline scripts', () => {
  for (const p of PAGES) {
    const html = read(p);
    if (!/<script/.test(html)) continue;
    assert.match(html, /<a href="jslicense\.html" rel="jslicense"/, `${p} links to jslicense.html with rel="jslicense"`);
    for (const m of html.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
      const attrs = m[1] || '', body = m[2];
      if (/\ssrc=/.test(attrs) || /type="application\/(ld\+)?json"/.test(attrs) || !body.trim()) continue;
      assert.ok(body.includes('// @license ' + AGPL_MAGNET + ' AGPL-3.0-or-later'), `${p}: an inline script without @license`);
      assert.match(body, /\/\/ @license-end\s*$/, `${p}: an inline script without @license-end`);
    }
  }
});

test('the labels page runs no script itself', () => {
  assert.ok(!/<script/.test(read('jslicense.html')));
});
