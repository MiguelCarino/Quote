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
