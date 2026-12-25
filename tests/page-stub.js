// index.html's own script and catalog.js run in node:vm against a small stand-in for the page, so their
// logic is tested with no browser. Only what those two scripts touch is here; a <select> behaves like a
// real one (a value with no option of its own becomes '').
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
  appendChild(c) {
    this.children.push(c);
    if (c.tagName === 'OPTION') { this.options.push(c); if (this.options.length === 1) this._value = c.value; }
    return c;
  }
  append(...c) { c.forEach((x) => this.appendChild(x)); }
  addEventListener(k, f) { (this.listeners[k] = this.listeners[k] || []).push(f); }
  setAttribute(k, v) { this.attrs[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; if (k === 'src') delete this.src; }
  querySelector(s) { return (this.parts = this.parts || {})[s] || (this.parts[s] = new El('div')); }
  querySelectorAll() { return []; }
  closest() { return null; }
  focus() {} click() {} remove() {} scrollIntoView() {} animate() {}
}

// opts: { storage: {key: string}, fetch(url, init), lang, rates: {CODE: per USD}, url, tz-independent Date is the real one }
function loadPage(opts = {}) {
  const byId = {}, listeners = {}, store = Object.assign({}, opts.storage), images = [];
  const el = (id) => byId[id] || (byId[id] = new El(/-currency$/.test(id) ? 'select' : 'div', id));
  const on = (k, f) => (listeners[k] = listeners[k] || []).push(f);
  const document = {
    getElementById: (id) => (/^ced-/.test(id) && !opts.editor ? null : el(id)),
    querySelector: (s) => (/modal-scrim/.test(s) ? null : el(s)),
    querySelectorAll: (s) => (s === '.dynamic-currency' ? [el('global-currency'), el('item-currency')] : []),
    createElement: (t) => new El(t), addEventListener: on, documentElement: new El('html'), body: new El('body'), hidden: false, cookie: '',
  };
  const alerts = [];
  const g = {
    document, console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout, setInterval: () => 0, clearInterval() {},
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
  if (opts.lang) vm.runInContext(`LOCALE = ${JSON.stringify(opts.lang)}`, g);
  vm.runInContext(inline, g, { filename: 'index.html' });
  vm.runInContext(read('catalog.js'), g, { filename: 'catalog.js' });
  const run = (code) => vm.runInContext(code, g);
  // What DOMContentLoaded does, without the network parts.
  run('applyConfig(DEFAULT_CONFIG); loadState(); QuoteCatalog.boot(); mergeCustomDictionary(); setupUI(); appState.fxLive = CarinoFX.snap; renderTable();');
  return { run, el, store, alerts, images, listeners, document, window: g, state: run('appState'), json: (code) => JSON.parse(run(`JSON.stringify(${code})`)),
    // A config or catalog file, as dropping it on the window or Export › Load config reads it.
    load: async (json) => { run('processConfigFile')({ text: JSON.stringify(json) }); await new Promise((r) => setTimeout(r, 0)); } };
}

module.exports = { ROOT, read, loadPage };
