// index.html's own script with catalog.js (loadPage), and brochure-editor.js (loadEditor), run in node:vm
// against a small stand-in for the page, so their logic is tested with no browser. Only what those scripts
// touch is here; a <select> behaves like a real one (a value with no option of its own becomes ''). There is
// no DOMParser: an SVG counts as unreadable.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

class El {
  constructor(tag, id) {
    this.tagName = String(tag || 'div').toUpperCase(); this.id = id || '';
    this.options = []; this.children = []; this.dataset = {}; this.attrs = {}; this.listeners = {};
    this.style = { setProperty() {}, removeProperty() {} };
    this._html = ''; this._value = ''; this.checked = false; this.hidden = false; this.textContent = '';
    const set = new Set();
    this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c), contains: (c) => set.has(c),
      toggle: (c, on) => ((on === undefined ? !set.has(c) : on) ? set.add(c) : set.delete(c)) };
  }
  get innerHTML() { return this._html; }
  set innerHTML(v) { this._html = String(v); this.options = []; this.children = []; }
  get value() { return this._value; }
  set value(v) { v = String(v); this._value = this.tagName === 'SELECT' && !this.options.some((o) => o.value === v) ? '' : v; }
  get lastChild() { return this.children[this.children.length - 1]; }
  get isConnected() { return true; }
  insertBefore(c) { return this.appendChild(c); }
  appendChild(c) {
    this.children.push(c); c.parent = this;
    if (c.tagName === 'OPTION') { this.options.push(c); if (this.options.length === 1) this._value = c.value; }
    return c;
  }
  append(...c) { c.forEach((x) => this.appendChild(x)); }
  addEventListener(k, f) { (this.listeners[k] = this.listeners[k] || []).push(f); }
  setAttribute(k, v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'src') delete this.src; }
  // Every element under this one that a test wants, by a plain function.
  all(f, out = []) { this.children.forEach((c) => { if (c instanceof El) { if (f(c)) out.push(c); c.all(f, out); } }); return out; }
  fire(k, e) { (this.listeners[k] || []).forEach((f) => f(Object.assign({ target: this, preventDefault() {}, stopPropagation() {} }, e))); }
  querySelector(s) { return (this.parts = this.parts || {})[s] || (this.parts[s] = new El('div')); }
  querySelectorAll() { return []; }
  closest() { return null; }
  focus() { El.focused = this; } click() {} remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); this.parent = null; } scrollIntoView() {} animate() {}
}

const tick = () => new Promise((r) => setTimeout(r, 0));

// opts: { storage: {key: string}, fetch(url, init), lang, rates: {CODE: per USD}, url }
function loadPage(opts = {}) {
  const byId = {}, listeners = {}, store = Object.assign({}, opts.storage), images = [];
  const el = (id) => byId[id] || (byId[id] = new El(/-currency$/.test(id) ? 'select' : 'div', id));
  const on = (k, f) => (listeners[k] = listeners[k] || []).push(f);
  const document = {
    // catalog.js builds the editor (#ced-modal) itself, once.
    getElementById: (id) => (id === 'ced-modal' ? document.body.children.find((c) => c.id === id) || null : /^ced-/.test(id) && !opts.editor ? null : el(id)),
    querySelector: (s) => (/modal-scrim/.test(s) ? null : el(s)),
    querySelectorAll: (s) => (s === '.dynamic-currency' ? [el('global-currency'), el('item-currency')] : []),
    createElement: (t) => new El(t), addEventListener: on, documentElement: new El('html'), body: new El('body'), hidden: false, cookie: '',
  };
  const alerts = [];
  const g = {
    document, console, URL, URLSearchParams, AbortController, setTimeout: (f, ms) => setTimeout(f, ms).unref(), clearTimeout, setInterval: () => 0, clearInterval() {},
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    location: new URL(opts.url || 'https://quote.carino.systems/'), history: { replaceState() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener: on,
    alert: (m) => alerts.push(m), confirm: () => true, fetch: opts.fetch || (() => Promise.reject(new Error('offline'))),
    Image: class { constructor() { images.push(this); } },
    FileReader: class { readAsText(f) { this.onload({ target: { result: f.text } }); } },
    CarinoFX: {
      asked: [], snap: { b: 'USD', d: '2026-12-24', s: 'ECB', e: [], r: Object.assign({ USD: 1 }, opts.rates) },
      latest(o) { this.asked.push(o.need); return Promise.resolve(this.snap); },
      rate: (s, a, b) => (a === b ? 1 : s && s.r[a] && s.r[b] ? s.r[b] / s.r[a] : null), describe: () => 'ECB',
    },
  };
  g.window = g; g.globalThis = g;
  vm.createContext(g);
  const inline = [...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes('const GENERAL_CATALOG'));
  vm.runInContext(read('i18n.js'), g, { filename: 'i18n.js' });
  vm.runInContext(read('quote-calc.js'), g, { filename: 'quote-calc.js' });
  if (opts.lang) vm.runInContext(`LOCALE = ${JSON.stringify(opts.lang)}`, g);
  vm.runInContext(inline, g, { filename: 'index.html' });
  vm.runInContext(read('catalog.js'), g, { filename: 'catalog.js' });
  const run = (code) => vm.runInContext(code, g);
  // What DOMContentLoaded does, without the network parts.
  run('applyConfig(DEFAULT_CONFIG); loadState(); QuoteCatalog.boot(); mergeCustomDictionary(); setupUI(); appState.fxLive = CarinoFX.snap; renderTable();');
  // Answers the open ask() dialog; false when there is none.
  const answer = async (yes) => {
    const box = document.body.children.find((c) => c.dataset.ask);
    if (box) box.fire('click', { target: { closest: () => ({ dataset: { r: yes ? '1' : '0' } }) } });
    await tick();
    return !!box;
  };
  return { run, el, store, alerts, answer, images, listeners, document, window: g, state: run('appState'), json: (code) => JSON.parse(run(`JSON.stringify(${code})`)),
    // A config or catalog file, as dropping it on the window or Export › Load config reads it.
    load: async (json) => { run('processConfigFile')({ text: JSON.stringify(json) }); await tick(); } };
}

// The brochure editor. opts: { storage, lang, confirm(text) }
async function loadEditor(opts = {}) {
  const byId = {}, listeners = {}, store = Object.assign({}, opts.storage), toasts = [];
  const el = (id) => byId[id] || (byId[id] = new El(/^be(Kind|Lang)$/.test(id) ? 'free-select' : 'div', id));
  const document = {
    getElementById: el, querySelector: () => null, querySelectorAll: () => [], createElement: (t) => new El(t),
    createTextNode: (t) => Object.assign(new El('#text'), { textContent: t }),
    addEventListener: (k, f) => (listeners[k] = listeners[k] || []).push(f), body: new El('body'), documentElement: new El('html'), readyState: 'complete',
  };
  const g = {
    document, console, URL, Blob, Response, TextEncoder, TextDecoder, atob, btoa, CompressionStream, DecompressionStream,
    setTimeout: (f, ms) => setTimeout(f, Math.min(ms, 5)), clearTimeout, confirm: opts.confirm || (() => true),
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    location: { href: 'https://quote.carino.systems/brochure.html' }, addEventListener() {}, matchMedia: () => ({ matches: false }),
    fetch: (u) => Promise.resolve({ text: async () => read(u) }), CarinoLang: { current: opts.lang || 'en' }, CarinoUI: { modal: { open() {}, close() {} } },
    FileReader: class { readAsText(f) { this.result = f.text; this.onload(); } readAsDataURL(f) { this.result = f.text; this.onload(); } },
  };
  g.window = g;
  vm.createContext(g);
  for (const f of ['carino-brochure.js', 'carino-brochure-md.js', 'brochure-templates.js', 'brochure-editor.js']) vm.runInContext(read(f), g, { filename: f });
  const wait = (ms = 30) => new Promise((r) => setTimeout(r, ms));
  await wait();
  const click = (dataset, sel) => listeners.click.forEach((f) => f({ target: { closest: (s) => (s === sel ? { dataset } : null) } }));
  return { Q: g.QuoteBrochure, el, store, wait, window: g, toasts,
    open: async (name, data) => { await g.QuoteBrochure.open([].concat(name).map((n, i) => ({ name: n, type: '', text: typeof [].concat(data)[i] === 'string' ? [].concat(data)[i] : JSON.stringify([].concat(data)[i]) }))); await wait(); },
    act: (act, more) => click(Object.assign({ act }, more), '[data-act]'), tab: (t) => click({ tab: t }, '.tabbtn[data-tab]'),
    form: () => el('beForm'), field: (p) => el('beForm').all((e) => e.attrs['data-path'] === p)[0] };
}

module.exports = { ROOT, read, loadPage, loadEditor, tick };
