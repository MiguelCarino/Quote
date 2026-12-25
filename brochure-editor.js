/* Quote — the brochure editor (brochure.html).

   Writes the content files of Carino's one-page Letter brochures, the same JSON the Brochures repo
   builds from (content/<slug>.json for a product, offers/<slug>.<lang>.json for a service offer with a
   map page and a price page), and draws them with carino-brochure.js, the generator Brochures shares,
   so what is seen here is what Brochures prints.

   - The content object is kept as it was opened: the form edits fields in place, so keys it does not
     know survive and Save JSON gives back the same shape (2-space indent, like the repo's files).
   - Limits come from CarinoBrochure.limits(); the counts beside each field are the ones build.py checks.
   - The fit check measures the preview the way Brochures' render.mjs does and names the fields to
     shorten. Type is never made smaller to make text fit.
   - The map is a Carino Topo drawing: its SVG export (and the Topo document it came from) are kept
     beside the content, as the files offers/build.py reads.
   - Price rows can come from a Quote catalog (My catalog, a published one, the Carino shop): such a row
     carries a fifth element, the catalog stamp quote items carry ({ cat, price, currency, link }).
     offers/build.py reads only the first four.
   - Everything stays in this browser (localStorage). The only request is the shop catalog's Refresh,
     which the visitor presses. */
(function () {
    'use strict';
    var B = window.CarinoBrochure;
    var MD = window.CarinoBrochureMd;
    var T = function (s) { return typeof window.t === 'function' ? window.t(s) : s; };
    var $ = function (id) { return document.getElementById(id); };
    var LS_LIB = 'quoteBrochures', LS_CUR = 'quoteBrochureCurrent', LS_VIEW = 'quoteBrochureView';
    var LS_TPL = 'quoteBrochureTemplates';
    var LS_MINE = 'quoteMyCatalog', LS_SRC = 'quoteCatalogSource', LS_RAW = 'quoteCatalogRaw', LS_SHOP = 'quoteShopCatalog';
    var SHOP = 'https://shop.carino.systems';
    var DOCS = new URL('documents/', location.href).href;
    var THEMES = ['white', 'black', 'blue'];
    var LANGS = [['en', 'English'], ['es', 'Español'], ['pt-BR', 'Português (Brasil)'], ['ja', '日本語'], ['ru', 'Русский'],
        ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano']];
    var LEGEND_STYLES = ['solid', 'dashed', 'dotted'];

    var tpl = null;       // { style, mark } from documents/plantilla-documento-blanco.html
    var st = null;        // the open brochure: { id, kind, lang, content, files, mark, name, saved }
    var tab = 'page';
    var view = lsGet(LS_VIEW) || 'all';
    var lastFit = {};     // theme -> CarinoBrochure.fit() result
    var mdDraft = null;   // { id, text, was }: the Markdown tab's text while it has mistakes, and what the brochure read then

    /* ───────────── small helpers ───────────── */
    function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
    function lsSet(k, v) {
        try { localStorage.setItem(k, JSON.stringify(v)); return true; }
        catch (e) { toast(T('Could not save: browser storage is full'), 'err'); return false; }
    }
    // A moment in this browser's own time, 'YYYY-MM-DD HH:MM'; '' for none. toISOString() would give UTC's.
    function localTime(when) {
        var d = new Date(when || NaN), two = function (n) { return String(n).padStart(2, '0'); };
        return isNaN(d) ? '' : d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
    function get(o, path) {
        return String(path).split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o);
    }
    function put(o, path, v) {
        var ks = String(path).split('.'), last = ks.pop();
        ks.forEach(function (k) { o = o[k]; });
        o[last] = v;
    }
    function el(tag, attrs, kids) {
        var e = document.createElement(tag);
        Object.keys(attrs || {}).forEach(function (k) {
            if (k === 'text') e.textContent = attrs[k];
            else if (k === 'html') e.innerHTML = attrs[k];
            else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
            else if (attrs[k] != null && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
        });
        (kids || []).forEach(function (c) { if (c != null) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
        return e;
    }
    var toastTimer = 0;
    function toast(msg, kind) {
        var t = $('beToast');
        t.textContent = msg;
        t.className = 'toast show ' + (kind || 'ok');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
    }
    function download(name, text, type) {
        var a = el('a', { href: URL.createObjectURL(new Blob([text], { type: type })), download: name });
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 60000);
    }
    function readFile(f, asUrl) {
        return new Promise(function (res, rej) {
            var r = new FileReader();
            r.onload = function () { res(String(r.result)); };
            r.onerror = function () { rej(r.error); };
            if (asUrl) r.readAsDataURL(f); else r.readAsText(f);
        });
    }
    var RASTER = /\.(png|jpe?g|webp|gif)$/i;
    function isRaster(f) { return /^image\/(png|jpeg|webp|gif)$/.test(f.type) || RASTER.test(f.name); }

    /* ───────────── content: blank files, names, round trip ───────────── */
    function blankProduct() {
        var four = [0, 1, 2, 3], three = [0, 1, 2], six = [0, 1, 2, 3, 4, 5];
        return {
            slug: '', name: '', domain: '', dir: '', kicker: '', headline: '', lede: '',
            facts: four.map(function () { return { l: '', v: '', s: '' }; }),
            features: six.map(function () { return { t: '', d: '' }; }),
            audience: three.map(function () { return ''; }),
            steps: three.map(function () { return { t: '', d: '' }; }),
            note: ''
        };
    }
    function blankPrices() {
        return { title: '', intro: '', groups: [{ title: '', unit_head: '', rows: [['', '', '', '']] }], notes: [] };
    }
    function blankMap() {
        return { title: '', intro: '', scenarios: [0, 1, 2, 3].map(function () { return { t: '', d: '' }; }), topo: '',
            legend: [['solid', '#94a3b8', ''], ['dotted', '#8b5cf6', ''], ['dashed', '#14b8a6', '']] };
    }
    function fileName() {
        var c = st.content, slug = c.slug || 'brochure';
        return st.kind === 'offer' || st.lang !== 'en' ? slug + '.' + st.lang + '.json' : slug + '.json';
    }
    // The repo's files are json.dumps(indent=2, ensure_ascii=False) or hand-written in the same style.
    function toJSON(c) {
        return JSON.stringify(c, function (k, v) { return v; }, st && st.indent != null ? st.indent : 2) + (st && st.newline === false ? '' : '\n');
    }

    // Anything that came from a file and is put into a page: an SVG goes through an inert document and
    // loses scripts, event attributes, foreign objects and javascript: links before it is kept. It is always
    // written out again from that document, without comments, CDATA or processing instructions: those are where
    // the HTML parser that draws the page reads something else than the XML parser checked here.
    var SVG_DROP = /^(script|foreignobject|iframe|object|embed|base|meta|link|frame|frameset)$/;
    function safeSvg(text) {
        // &nbsp; is HTML's (an earlier crop may hold it); XML knows only the number.
        text = String(text).replace(/^\uFEFF/, '').replace(/&nbsp;/g, '&#160;');
        var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
        var svg = doc.documentElement;
        if (!svg || svg.nodeName.toLowerCase() !== 'svg' || doc.querySelector('parsererror')) throw new Error(T('Not an SVG file'));
        var walk = doc.createTreeWalker(svg, NodeFilter.SHOW_CDATA_SECTION | NodeFilter.SHOW_PROCESSING_INSTRUCTION | NodeFilter.SHOW_COMMENT), odd = [];
        while (walk.nextNode()) odd.push(walk.currentNode);
        odd.forEach(function (n) { if (n.nodeType === 4) n.replaceWith(doc.createTextNode(n.data)); else n.remove(); });
        var isJs = function (v) { return /(^|;)javascript:/i.test(v.replace(/[\u0000-\u0020]/g, '')); };
        [svg].concat(Array.prototype.slice.call(svg.querySelectorAll('*'))).forEach(function (n) {
            if (SVG_DROP.test(n.localName.toLowerCase())) { n.remove(); return; }
            Array.prototype.slice.call(n.attributes).forEach(function (a) {
                // values, to, from, by: an animation can set a link's address.
                if (/^on/i.test(a.name) || (/(href|^values|^to|^from|^by)$/i.test(a.name) && isJs(a.value))) n.removeAttribute(a.name);
            });
        });
        return new XMLSerializer().serializeToString(svg);
    }

    // Topo's SVG export cropped to the drawing, as Brochures' offers/topo_export.py crops it, so an
    // export saved from Topo by hand is embedded the same way.
    function cropTopo(text) {
        var holder = el('div', { style: 'position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none' });
        holder.innerHTML = String(text).replace(/^﻿/, '').replace(/^<\?xml[^>]*>\s*/, '');
        document.body.appendChild(holder);
        try {
            var svg = holder.querySelector('svg'), ws = svg && svg.querySelector('#workspace');
            if (!svg) throw new Error(T('Not an SVG file'));
            if (!ws) return String(text).replace(/^<\?xml[^>]*>\s*/, '').trim() + '\n';
            // In the user units of the viewBox it has: Topo's own export starts at 0 at scale 1 (the
            // harness's case, same numbers); an export cropped before keeps its crop.
            var a = ws.getBoundingClientRect(), box = svg.getBoundingClientRect(), pad = 16;
            var vb = svg.viewBox && svg.viewBox.baseVal && svg.viewBox.baseVal.width ? svg.viewBox.baseVal : { x: 0, y: 0, width: box.width, height: box.height };
            var sx = vb.width / box.width, sy = vb.height / box.height;
            var x = Math.floor(vb.x + (a.left - box.left) * sx - pad), y = Math.floor(vb.y + (a.top - box.top) * sy - pad);
            var w = Math.ceil(a.width * sx + 2 * pad), h = Math.ceil(a.height * sy + 2 * pad);
            svg.setAttribute('viewBox', x + ' ' + y + ' ' + w + ' ' + h);
            svg.setAttribute('width', w); svg.setAttribute('height', h);
            var bg = svg.querySelector(':scope > rect');
            if (bg) { bg.setAttribute('x', x); bg.setAttribute('y', y); bg.setAttribute('width', w); bg.setAttribute('height', h); }
            return svg.outerHTML + '\n';
        } finally { holder.remove(); }
    }

    // What render() is given: the content as it is, except a missing list and what the page would print as
    // markup (a slug that closes the comment it is written in, a legend colour that is not a colour).
    function forRender(c) {
        c = Object.assign({}, c);
        // A file, or Markdown with a section taken out, may lack a list the page draws.
        B.COUNTS.forEach(function (kn) { if (!Array.isArray(c[kn[0]])) c[kn[0]] = []; });
        if (c.slug != null) c.slug = String(c.slug).replace(/[<>]/g, '');
        if (c.map && Array.isArray(c.map.legend)) c.map = Object.assign({}, c.map, { legend: c.map.legend.map(function (l) {
            return /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(String(l[1])) ? l : [l[0], '#94a3b8', l[2]];
        }) });
        return c;
    }
    // The SVGs render() writes into the page as they are, cleaned here too: whatever a file, a template or an
    // earlier version left under their names. One that is not an SVG is left out, like a missing one.
    var cleaned = {};     // the last clean copy of each: { map | mark: { text, svg } }
    function svgFor(what, text) {
        if (text == null) return null;
        if (!cleaned[what] || cleaned[what].text !== text) {
            var svg = null;
            try { svg = safeSvg(text); } catch (e) { /* not an SVG */ }
            cleaned[what] = { text: text, svg: svg };
        }
        return cleaned[what].svg;
    }
    function filesForRender() {
        var topo = st.content.map && st.content.map.topo;
        if (!topo || st.files[topo] == null) return st.files;
        var files = Object.assign({}, st.files);
        files[topo] = svgFor('map', files[topo]);
        return files;
    }
    function html(theme, withBase) {
        var out = B.render(forRender(st.content), { lang: st.lang, kind: st.kind, style: tpl.style, mark: tpl.mark,
            productMark: svgFor('mark', st.mark || null), files: filesForRender() });
        out = out.replace('<html lang="' + st.lang + '" data-theme="white">', '<html lang="' + st.lang + '" data-theme="' + (theme || 'white') + '">');
        if (withBase) out = out.replace('<head>\n', '<head>\n<base href="' + DOCS + '">\n');
        return out;
    }

    /* ───────────── the library in this browser ───────────── */
    function lib() { return lsGet(LS_LIB) || {}; }
    var saveTimer = 0;
    function changed() {
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 400);
        schedulePreview();
    }
    function save() {
        if (!st) return;
        var all = lib();
        st.saved = new Date().toISOString();
        all[st.id] = st;
        if (lsSet(LS_LIB, all)) {
            lsSet(LS_CUR, st.id);
            $('beSaved').textContent = T('Saved in this browser') + ' · ' + localTime(st.saved).slice(11);
        }
        renderLib();
    }
    function renderLib() {
        var box = $('libMenu'), all = lib(), ids = Object.keys(all).sort(function (a, b) { return String(all[b].saved).localeCompare(String(all[a].saved)); });
        box.innerHTML = '';
        if (!ids.length) { box.appendChild(el('div', { class: 'cs-menu-note', style: 'padding:6px 12px', text: T('Nothing saved in this browser yet') })); return; }
        ids.forEach(function (id) {
            var b = all[id];
            box.appendChild(el('button', { type: 'button', class: 'cs-menu-item', role: 'menuitem', 'data-act': 'load', 'data-id': id },
                [el('span', { text: id === (st && st.id) ? '●' : '○' }), ' ', el('span', { text: (b.content && b.content.name) || T('Untitled') }),
                    el('span', { class: 'cs-menu-note', text: (b.kind === 'offer' ? T('offer') : T('product')) + ' · ' + b.lang })]));
        });
    }
    function open(b) {
        st = b;
        if (!st.files) st.files = {};
        $('hero').hidden = true;
        $('work').hidden = false;
        $('rail').hidden = false;
        $('beKind').value = st.kind;
        $('beLang').value = st.lang;
        if ((tab === 'map' || tab === 'prices') && st.kind !== 'offer') tab = 'page';
        renderForm();
        renderPreview();
        save();
        drawLink(true);
    }
    // A brochure whose map is a Topo link carries its network in the link: a saved JSON or Markdown file has
    // only the link, so the network is read out of it again.
    function drawLink(say) {
        var b = st, m = b.content.map, url = m && m.url;
        if (!url || b.files[url] != null) return;
        B.decodeTopoLink(url).then(function (doc) {
            b.files[url] = JSON.stringify(doc);
            if (st !== b) return;
            if (tab === 'map') renderForm();
            changed();
        }).catch(function (e) { if (say) toast(linkError(e), 'err'); });
    }
    function linkError(e) {
        return e.code === 'sealed' ? T('This Topo link is protected by a passphrase. In Topo, share it again with the lock off, and paste that link.')
            : T('This is not a Topo link, or it was cut short.');
    }
    function newId() { return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
    function startNew(kind) {
        var lang = (window.CarinoLang && window.CarinoLang.current) || 'en';
        if (kind === 'offer' && !B.OFFER_LABELS[lang]) lang = lang === 'en' ? 'en' : 'es';
        var c = blankProduct();
        if (kind === 'offer') { c.domain = 'carino.systems'; c.prices = blankPrices(); }
        open({ id: newId(), kind: kind, lang: lang, content: c, files: {}, mark: null });
        toast(kind === 'offer' ? T('New service offer') : T('New product brochure'));
    }

    /* ───────────── quick templates (brochure-templates.js) ───────────── */
    // Text a template put in: a field still holding it is tagged "sample", and the fit bar counts them.
    function isSample(v) { return !!(st && st.samples && v && st.samples.indexOf(v) >= 0); }
    function strings(o, out) {
        // A legend's line style and colour are settings, not wording.
        if (typeof o === 'string') { if (o.trim() && !/^(solid|dashed|dotted|#[0-9a-f]{3,8})$/i.test(o)) out.push(o); }
        else if (Array.isArray(o)) o.forEach(function (x) { strings(x, out); });
        else if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (k !== 'cat') strings(o[k], out); });
        return out;
    }
    function samplesLeft() {
        if (!st || !st.samples || !st.samples.length) return 0;
        return strings(st.content, []).filter(isSample).length;
    }
    function b64url(bytes) {
        var bin = '';
        for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    // A Topo share link for a network, as Topo writes it (#~ and deflate-raw); the old form where the
    // browser cannot compress. Either opens in Topo to be changed.
    async function topoLinkOf(doc) {
        var json = JSON.stringify(doc), base = 'https://topo.carino.systems/';
        if (typeof CompressionStream === 'function') {
            var cs = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
            return base + '#~' + b64url(new Uint8Array(await new Response(cs).arrayBuffer()));
        }
        return base + '#' + btoa(unescape(encodeURIComponent(encodeURIComponent(json))));
    }
    function tplLib() { return lsGet(LS_TPL) || {}; }
    function openTemplates() {
        var TP = window.CarinoBrochureTemplates, sel = $('tplLang');
        if (!sel.options.length) LANGS.forEach(function (l) { sel.appendChild(el('option', { value: l[0], text: l[1] })); });
        sel.value = (st && st.lang) || (window.CarinoLang && window.CarinoLang.current) || 'en';
        if (!sel.value) sel.value = 'en';
        var list = $('tplList');
        list.innerHTML = '';
        TP.list.forEach(function (t) {
            var kind = t.kind === 'offer' ? T('Service offer') : T('Product brochure');
            list.appendChild(el('button', { type: 'button', class: 'be-tpl', onclick: function () { useTemplate(t.key, sel.value); } }, [
                el('span', { class: 'be-tpl-k', text: kind + ' · ' + t.langs.join(' · ') }), el('b', { text: T(t.title) }), el('span', { text: T(t.desc) })]));
        });
        renderMine();
        window.CarinoUI.modal.open('tplModal');
    }
    function renderMine() {
        var box = $('tplMine'), all = tplLib(), ids = Object.keys(all).sort(function (a, b) { return String(all[b].saved).localeCompare(String(all[a].saved)); });
        box.innerHTML = '';
        if (!ids.length) { box.appendChild(el('p', { class: 'be-note', text: T('None yet. File › Save as template keeps the brochure you have open as one, in this browser.') })); return; }
        ids.forEach(function (id) {
            var t = all[id];
            box.appendChild(el('div', { class: 'be-tpl mine', role: 'button', tabindex: '0', onclick: function (e) { if (!e.target.closest('.be-x')) useMine(id); },
                onkeydown: function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); useMine(id); } } }, [
                el('span', {}, [el('span', { class: 'be-tpl-k', text: (t.kind === 'offer' ? T('Service offer') : T('Product brochure')) + ' · ' + t.lang }), el('br'), el('b', { text: t.name || T('Untitled') })]),
                smallBtn('✕', function () {
                    if (!confirm(T('Remove this template from this browser?'))) return;
                    var a = tplLib(); delete a[id]; lsSet(LS_TPL, a); renderMine();
                }, 'danger', T('Remove'))]));
        });
    }
    async function useTemplate(key, lang) {
        var m = window.CarinoBrochureTemplates.make(key, lang), files = {};
        if (m.network) {
            var link = await topoLinkOf(m.network);
            m.content.map.url = link;
            files[link] = JSON.stringify(m.network);
        }
        window.CarinoUI.modal.close('tplModal');
        tab = 'page';
        open({ id: newId(), kind: m.kind, lang: m.lang, content: m.content, files: files, mark: null, samples: strings(m.content, []) });
        toast(m.fallback ? T('This template has no text in that language yet: it opened in English.') : T('Template opened: replace the tagged sample text with your own.'), m.fallback ? 'warn' : 'ok');
    }
    function useMine(id) {
        var t = tplLib()[id];
        if (!t) return;
        var b = JSON.parse(JSON.stringify(t));
        window.CarinoUI.modal.close('tplModal');
        tab = 'page';
        open({ id: newId(), kind: b.kind, lang: b.lang, content: b.content, files: b.files || {}, mark: b.mark || null });
        toast(T('Template opened') + ': ' + (t.name || T('Untitled')));
    }
    function saveTemplate() {
        if (needOpen()) return;
        var name = prompt(T('Name of the template'), st.content.name || '');
        if (name == null) return;
        name = name.trim() || st.content.name || T('Untitled');
        var all = tplLib(), id = 't' + newId().slice(1);
        all[id] = { name: name, kind: st.kind, lang: st.lang, content: JSON.parse(JSON.stringify(st.content)), files: st.files || {}, mark: st.mark || null, saved: new Date().toISOString() };
        if (lsSet(LS_TPL, all)) toast(T('Saved as a template in this browser') + ': ' + name);
    }

    /* ───────────── opening files ───────────── */
    function looksTopo(j) { return j && typeof j === 'object' && (Array.isArray(j.nodes) || (j.doc && Array.isArray(j.doc.nodes)) || j.kind === 'nettopology' || j.kind === 'nettopo-binder'); }
    function looksBrochure(j) { return j && typeof j === 'object' && !Array.isArray(j) && ('kicker' in j || 'headline' in j || 'facts' in j); }
    function langFromName(name) {
        var m = /\.([a-z]{2}(?:-[A-Z]{2})?)\.json$/.exec(name);
        return m && B.LABELS[m[1]] ? m[1] : null;
    }
    // Several files at once: a content file, the map's Topo SVG export and its Topo document, a
    // picture of the map, a mark. forMap: the Map tab's button, where any picture is the map.
    async function openFiles(list, forMap) {
        var files = Array.prototype.slice.call(list || []);
        var texts = await Promise.all(files.map(function (f) { return readFile(f, isRaster(f)); }));
        var brochure = null, svgs = [], topos = [], pics = [];
        files.forEach(function (f, i) {
            var text = texts[i];
            if (isRaster(f)) { pics.push({ name: f.name, url: text }); return; }
            if (/\.svg$/i.test(f.name) || /^\s*(<\?xml[^>]*>\s*)?<svg\b/i.test(text)) { svgs.push({ name: f.name, text: text }); return; }
            if (/\.(md|markdown)$/i.test(f.name)) { brochure = { name: f.name, md: text }; return; }
            var j;
            try { j = JSON.parse(text); } catch (e) { toast(f.name + ': ' + T('not a JSON file'), 'err'); return; }
            if (looksBrochure(j)) brochure = { name: f.name, json: j, text: text };
            else if (looksTopo(j)) topos.push({ name: f.name, text: text, json: j });
            else toast(f.name + ': ' + T('neither a brochure nor a Topo document'), 'err');
        });
        if (brochure && brochure.md != null) {
            var r = MD.fromMarkdown(brochure.md);
            open({ id: newId(), kind: r.kind, lang: B.LABELS[r.lang] ? r.lang : 'en', content: r.content, files: {}, mark: null,
                indent: r.indent, newline: r.newline });
            if (r.errors.length) { tab = 'md'; mdDraft = { id: st.id, text: brochure.md, was: mdText() }; renderForm(); }
            toast(brochure.name + ' · ' + (r.errors.length ? T('opened with mistakes: see the Markdown tab') : T('opened')), r.errors.length ? 'warn' : 'ok');
        } else if (brochure) {
            var c = brochure.json;
            var indent = /^\{\n( +|\t)"/.exec(brochure.text);
            open({ id: newId(), kind: B.isOffer(c) ? 'offer' : 'product',
                // fileName() leaves the language out only for an English product page.
                lang: langFromName(brochure.name) || (!B.isOffer(c) && !/\.[a-z]{2}(-[A-Z]{2})?\.json$/.test(brochure.name) ? 'en' : (window.CarinoLang && window.CarinoLang.current) || 'en'),
                content: c, files: {}, mark: null, indent: indent ? (indent[1] === '\t' ? '\t' : indent[1].length) : 2,
                newline: /\n$/.test(brochure.text) });
            var same = toJSON(c) === brochure.text;
            toast(brochure.name + ' · ' + (same ? T('opened; Save JSON gives back the same file') : T('opened')));
        } else if (!st && (svgs.length || topos.length || pics.length)) {
            startNew('offer');
        }
        if (!st) return;
        svgs.forEach(function (s) { addSvg(s.name, s.text, forMap); });
        pics.forEach(function (pc) { addPicture(pc.name, pc.url); });
        topos.forEach(function (tp) { addTopoDoc(tp.name, tp.text); });
        renderForm();
        renderPreview();
        save();
    }
    function addSvg(name, text, forMap) {
        try {
            var clean = safeSvg(text);
            var isTopo = /id="networkCanvas"|id="workspace"/.test(clean) || /\.topo\.svg$/i.test(name);
            if (!isTopo && forMap) {
                addPicture(name, 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(clean))));
                return;
            }
            if (!isTopo && !(st.content.map && st.content.map.topo === name)) {
                st.mark = clean;
                toast(T('Product mark set') + ': ' + name);
                return;
            }
            if (st.kind !== 'offer') { st.kind = 'offer'; $('beKind').value = 'offer'; }
            if (!st.content.map) st.content.map = blankMap();
            var cropped = cropTopo(clean);
            if (st.content.map.topo && st.content.map.topo !== name) delete st.files[st.content.map.topo];
            st.content.map.topo = name;
            st.files[name] = cropped;
            toast(T('Map set from') + ' ' + name);
        } catch (e) { toast(name + ': ' + e.message, 'err'); }
    }
    // A picture of the map (a screenshot, a drawing): kept beside the content as map.image.
    function addPicture(name, url) {
        if (url.length > 1.5e6) { toast(name + ': ' + T('too large for this browser\'s storage (over about 1 MB): make it smaller first'), 'err'); return; }
        if (st.kind !== 'offer') { st.kind = 'offer'; $('beKind').value = 'offer'; }
        if (!st.content.map) st.content.map = blankMap();
        var m = st.content.map;
        if (m.image && m.image !== name) delete st.files[m.image];
        m.image = name;
        st.files[name] = url;
        toast(T('Map picture set') + ': ' + name + (m.topo && st.files[m.topo] != null ? ' · ' + T('Topo\'s SVG export is still used while it is here') : ''),
            m.topo && st.files[m.topo] != null ? 'warn' : 'ok');
    }
    // An unprotected Topo share link: its network is read here and drawn on the map page.
    async function setTopoLink(url) {
        var m = st.content.map;
        url = String(url || '').trim();
        if (!url) { if (m.url) { delete st.files[m.url]; delete m.url; } renderForm(); changed(); return; }
        if (url === m.url && st.files[url] != null) return;   // already drawn
        try {
            var doc = await B.decodeTopoLink(url);
            if (m.url && m.url !== url) delete st.files[m.url];
            m.url = url;
            st.files[url] = JSON.stringify(doc);
            toast(T('Map drawn from the Topo link') + ': ' + doc.nodes.length + ' ' + T('devices') +
                (m.topo && st.files[m.topo] != null || m.image && st.files[m.image] ? ' · ' + T('a Topo SVG or a picture is still used while it is here') : ''));
            renderForm(); changed();
        } catch (e) { toast(linkError(e), 'err'); }
    }
    function addTopoDoc(name, text) {
        if (!st.content.map) st.content.map = blankMap();
        st.files[name] = text;
        st.topoDoc = name;
        if (!st.content.map.topo || !st.files[st.content.map.topo]) {
            toast(T('Topo document kept. Export its SVG in Topo and add it here to draw the map.'), 'info');
        }
    }

    /* ───────────── the form ───────────── */
    function limitOf(path) {
        var L = B.limits(st.lang), ps = path.split('.');
        if (ps.length === 1) return L.limits[ps[0]] || null;
        var sub = L.sub[ps[0]];
        if (sub == null) return null;
        if (typeof sub === 'number') return ps.length === 2 ? sub : null;
        return ps.length === 3 ? sub[ps[2]] || null : null;
    }
    function count(path, value) {
        var lim = limitOf(path), w = B.width(value || '', st.lang);
        return { lim: lim, w: +w, text: lim ? String(w) + ' / ' + lim : String(w) };
    }
    function paintCount(f, path, value) {
        var n = count(path, value), span = f.querySelector('.be-n'), input = f.querySelector('.input, .textarea');
        span.textContent = n.text;
        span.className = 'be-n' + (n.lim && n.w > n.lim ? ' err' : n.lim && n.w > n.lim * 0.92 ? ' warn' : '');
        if (input) input.classList.toggle('over', !!(n.lim && n.w > n.lim));
    }
    // One text field bound to a path in the content.
    function field(path, label, opts) {
        opts = opts || {};
        var id = 'f-' + path.replace(/\./g, '-');
        var value = get(st.content, path);
        var input = opts.multi
            ? el('textarea', { class: 'textarea', id: id, rows: opts.rows || 2, 'data-path': path, spellcheck: 'true', lang: st.lang })
            : el('input', { class: 'input', id: id, type: 'text', 'data-path': path, autocomplete: 'off', lang: st.lang });
        input.value = value == null ? '' : value;
        var tag = el('span', { class: 'be-sample', text: T('sample'), title: T('Sample text from the template: write your own'), hidden: !isSample(input.value) });
        var f = el('div', { class: 'be-f', 'data-field': path }, [
            el('label', { for: id }, [el('span', {}, [label, tag]), el('span', { class: 'be-n' })]), input]);
        input.addEventListener('input', function () {
            put(st.content, path, input.value);
            paintCount(f, path, input.value);
            tag.hidden = !isSample(input.value);
            f.classList.toggle('is-sample', !tag.hidden);
            if (opts.onInput) opts.onInput(input.value);
            changed();
        });
        paintCount(f, path, input.value);
        if (!tag.hidden) f.classList.add('is-sample');
        return f;
    }
    function sec(title, extra) { return el('div', { class: 'be-sec' }, [el('span', { text: title }), el('span', { class: 'be-sp' })].concat(extra || [])); }
    function smallBtn(text, fn, cls, title) { return el('button', { type: 'button', class: 'be-x' + (cls ? ' ' + cls : ''), text: text, title: title || null, 'aria-label': title || null, onclick: fn }); }
    function listTools(arr, i, rerender) {
        return [
            smallBtn('↑', function () { if (i > 0) { var x = arr.splice(i, 1)[0]; arr.splice(i - 1, 0, x); rerender(); changed(); } }, '', T('Move up')),
            smallBtn('↓', function () { if (i < arr.length - 1) { var x = arr.splice(i, 1)[0]; arr.splice(i + 1, 0, x); rerender(); changed(); } }, '', T('Move down')),
            smallBtn('✕', function () { arr.splice(i, 1); rerender(); changed(); }, 'danger', T('Remove'))
        ];
    }

    function renderForm() {
        var box = $('beForm');
        var y = $('rail').scrollTop;
        box.innerHTML = '';
        document.querySelectorAll('.tabbtn').forEach(function (b) {
            var off = (b.dataset.tab === 'map' || b.dataset.tab === 'prices') && st.kind !== 'offer';
            b.hidden = off;
            b.classList.toggle('active', b.dataset.tab === tab);
            b.setAttribute('aria-selected', b.dataset.tab === tab ? 'true' : 'false');
        });
        var pane = el('div', { class: 'tabpane' });
        box.appendChild(pane);
        if (tab === 'map') formMap(pane);
        else if (tab === 'prices') formPrices(pane);
        else if (tab === 'md') formMarkdown(pane);
        else formPage(pane);
        $('rail').scrollTop = y;
        markFit();
    }

    // The whole brochure as Markdown (carino-brochure-md.js): typing here changes the brochure as soon
    // as the text reads without mistakes; until then the mistakes are listed and the page keeps the
    // last good version.
    function mdText() { return MD.toMarkdown(st.content, { kind: st.kind, lang: st.lang, indent: st.indent, newline: st.newline }); }
    var mdTimer = 0;
    function formMarkdown(p) {
        p.appendChild(el('p', { class: 'be-note', text: T('The whole brochure as Markdown. Edit it here or in any text editor (File › Save Markdown), and open the .md file again. Section names stay in English in every language.') }));
        var errs = el('div', { class: 'be-md-errs', role: 'status', 'aria-live': 'polite' });
        var ta = el('textarea', { class: 'textarea be-md', id: 'beMd', spellcheck: 'false', 'aria-label': T('Markdown'), translate: 'no' });
        // The page was changed in another tab since: applying the unfinished text would undo that, so ask which one stays.
        if (mdDraft && mdDraft.id === st.id && mdDraft.was !== mdText()) {
            if (confirm(T('The Markdown here has mistakes and was never applied, and the brochure was changed since. Keep this Markdown? Fixing it will replace those changes. Cancel shows the brochure as it is now.'))) mdDraft.was = mdText();
            else mdDraft = null;
        }
        ta.value = mdDraft && mdDraft.id === st.id ? mdDraft.text : mdText();
        var paint = function (r) {
            errs.innerHTML = '';
            if (!r.errors.length) return;
            var ul = el('ul');
            r.errors.slice().sort(function (a, b) { return a.line - b.line; }).forEach(function (e) {
                ul.appendChild(el('li', {}, [el('button', { type: 'button', class: 'be-go', text: T('line') + ' ' + e.line, onclick: function () { goLine(ta, e.line); } }), ': ' + e.message]));
            });
            errs.appendChild(el('div', { class: 'alert warn' }, [el('b', { text: T('Not applied yet. Fix these first:') }), ul]));
        };
        var read = function () {
            var r = MD.fromMarkdown(ta.value);
            paint(r);
            if (r.errors.length) { mdDraft = { id: st.id, text: ta.value, was: mdText() }; return; }
            mdDraft = null;
            st.content = r.content; st.kind = r.kind; st.lang = B.LABELS[r.lang] ? r.lang : st.lang;
            st.indent = r.indent; st.newline = r.newline;
            $('beKind').value = st.kind; $('beLang').value = st.lang;
            changed();
            drawLink(false);
        };
        ta.addEventListener('input', function () { clearTimeout(mdTimer); mdTimer = setTimeout(read, 350); });
        if (mdDraft && mdDraft.id === st.id) paint(MD.fromMarkdown(ta.value));
        p.appendChild(errs);
        p.appendChild(ta);
        p.appendChild(el('div', { class: 'be-acts' }, [smallBtn('⤓ ' + T('Save Markdown'), function () { saveMd(); })]));
    }
    function goLine(ta, n) {
        var lines = ta.value.split('\n'), start = 0;
        for (var i = 0; i < n - 1 && i < lines.length; i++) start += lines[i].length + 1;
        ta.focus();
        ta.setSelectionRange(start, start + (lines[n - 1] || '').length);
        var lh = parseFloat(getComputedStyle(ta).lineHeight) || 18;
        ta.scrollTop = Math.max(0, (n - 4) * lh);
    }

    function formPage(p) {
        var c = st.content, n = function (k, i) { return T(k) + ' ' + (i + 1); };
        p.appendChild(sec(T('Name and address')));
        p.appendChild(el('div', { class: 'be-head' }, [field('name', T('Name')), field('domain', T('Address'))]));
        p.appendChild(el('div', { class: 'be-head' }, [field('slug', T('File name (slug)')), field('dir', T('Project folder'))]));
        p.appendChild(el('div', { class: 'be-file' }, [
            el('span', { text: T('Product mark') + ':' }), el('b', { text: st.mark ? T('your SVG') : T('the Carino mark') }),
            smallBtn(T('Choose SVG…'), function () { $('markInput').click(); }),
            st.mark ? smallBtn(T('Use the Carino mark'), function () { st.mark = null; renderForm(); changed(); }) : null]));
        p.appendChild(sec(T('Top of the page')));
        p.appendChild(field('kicker', T('Kicker')));
        p.appendChild(field('headline', T('Headline')));
        p.appendChild(field('lede', T('Lede'), { multi: true, rows: 3 }));
        var L = st.kind === 'offer' ? B.OFFER_LABELS : B.LABELS;
        // A list the page draws: items added, removed and moved here. build.py wants a fixed count of
        // each (CarinoBrochure.COUNTS); another count is allowed, shown in the header and in the check.
        var list = function (key, title, blank, item) {
            var arr = c[key] = Array.isArray(c[key]) ? c[key] : [];
            var want = (B.COUNTS.filter(function (x) { return x[0] === key; })[0] || [])[1];
            var tally = el('span', { class: 'be-n' + (want && arr.length !== want ? ' err' : ''), text: arr.length + (want ? ' / ' + want : ''),
                title: want ? T('build.py wants this many') : null });
            p.appendChild(sec(title, [tally, smallBtn('＋ ' + T('Add'), function () { arr.push(blank()); renderForm(); changed(); focusField(key + '.' + (arr.length - 1) + (typeof arr[0] === 'object' ? '.' + Object.keys(blank())[0] : '')); })]));
            arr.forEach(function (x, i) { p.appendChild(item(i, listTools(arr, i, renderForm))); });
        };
        var head = function (text, tools) { return el('div', { class: 'be-item-h' }, [el('span', { text: text }), el('span', { class: 'be-sp' })].concat(tools)); };
        list('facts', T('Facts'), function () { return { l: '', v: '', s: '' }; }, function (i, tools) {
            return el('div', { class: 'be-item' }, [head(n('Fact', i) + (i === 0 ? ' · ' + T('highlighted') : ''), tools),
                el('div', { class: 'be-grid3' }, [field('facts.' + i + '.l', T('Label')), field('facts.' + i + '.v', T('Value')), field('facts.' + i + '.s', T('Detail'))])]);
        });
        list('features', '01 · ' + T(L.en.does), function () { return { t: '', d: '' }; }, function (i, tools) {
            return el('div', { class: 'be-item' }, [head(n('Feature', i), tools),
                field('features.' + i + '.t', T('Title')), field('features.' + i + '.d', T('Text'), { multi: true })]);
        });
        list('steps', '02 · ' + T(L.en.works), function () { return { t: '', d: '' }; }, function (i, tools) {
            return el('div', { class: 'be-item' }, [head(n('Step', i), tools),
                field('steps.' + i + '.t', T('Title')), field('steps.' + i + '.d', T('Text'), { multi: true })]);
        });
        list('audience', '03 · ' + T(L.en.who), function () { return ''; }, function (i, tools) {
            var f = field('audience.' + i, n('Audience', i), { multi: true });
            f.querySelector('label').appendChild(el('span', {}, tools));
            return f;
        });
        p.appendChild(sec(T('Bottom band')));
        // A file without a note keeps none until one is typed (build.py prints an empty band then).
        p.appendChild(field('note', T('Note'), { multi: true, rows: 3 }));
    }

    function formMap(p) {
        var c = st.content;
        if (!c.map) {
            p.appendChild(el('p', { class: 'be-note', text: T('A service offer may have a map page: a network drawn in Carino Topo, with a legend and the scenarios it shows.') }));
            p.appendChild(el('button', { type: 'button', class: 'btn btn-primary', text: T('Add a map page'), onclick: function () { c.map = blankMap(); reorder(); renderForm(); changed(); } }));
            return;
        }
        var m = c.map;
        p.appendChild(sec(T('Map page'), [smallBtn(T('Remove the map page'), function () {
            if (!confirm(T('Remove the map page from this offer?'))) return;
            [m.topo, m.image, m.url].forEach(function (k) { if (k) delete st.files[k]; });
            delete c.map; renderForm(); changed();
        }, 'danger')]));
        p.appendChild(field('map.title', T('Title')));
        p.appendChild(field('map.intro', T('Introduction'), { multi: true, rows: 3 }));
        p.appendChild(sec(T('The map, drawn in Carino Topo')));
        var have = m.topo && st.files[m.topo] != null, havePic = m.image && st.files[m.image] != null, haveUrl = m.url && st.files[m.url] != null;
        var used = have ? 'topo' : havePic ? 'image' : haveUrl ? 'url' : null;
        var inUse = function (k) { return used === k ? el('span', { class: 'pill', style: 'color:var(--ok)', text: T('on the page') }) : null; };
        var drop = function (k) {
            return smallBtn('✕', function () { if (m[k]) delete st.files[m[k]]; delete m[k]; renderForm(); changed(); }, 'danger', T('Remove'));
        };
        p.appendChild(el('div', { class: 'be-file' }, [
            el('span', { text: T('Topo SVG export') + ':' }), el('b', { text: m.topo || T('none yet') }), inUse('topo'),
            m.topo && !have ? el('span', { class: 'pill', style: 'color:var(--err)', text: T('missing: add it') }) : null,
            smallBtn(T('Add Topo SVG or document…'), function () { $('mapInput').click(); }),
            have ? smallBtn(T('Save SVG'), function () { saveSvg(); }) : null, m.topo ? drop('topo') : null]));
        p.appendChild(el('div', { class: 'be-file' }, [
            el('span', { text: T('Picture') + ':' }), el('b', { text: m.image || T('none yet') }), inUse('image'),
            m.image && !havePic ? el('span', { class: 'pill', style: 'color:var(--err)', text: T('missing: add it') }) : null,
            smallBtn(T('Add an image…'), function () { $('mapPicInput').click(); }), m.image ? drop('image') : null]));
        var linkIn = el('input', { class: 'input', id: 'f-map-url', type: 'url', placeholder: 'topo.carino.systems/#~…', autocomplete: 'off', spellcheck: 'false' });
        linkIn.value = m.url || '';
        linkIn.addEventListener('change', function () { setTopoLink(linkIn.value); });
        var count = 0;
        if (haveUrl) { try { count = JSON.parse(st.files[m.url]).nodes.length; } catch (e) { /* drawn as empty */ } }
        p.appendChild(el('div', { class: 'be-f', 'data-field': 'map.url' }, [
            el('label', { for: 'f-map-url' }, [el('span', { text: T('Topo link (unprotected)') }), el('span', { class: 'be-n', text: haveUrl ? count + ' ' + T('devices') : '' })]),
            el('div', { style: 'display:flex;gap:6px;align-items:center' }, [linkIn, inUse('url'),
                smallBtn(T('Draw'), function () { setTopoLink(linkIn.value); }), m.url ? drop('url') : null])]));
        p.appendChild(el('p', { class: 'be-note', text: T('The page shows the first of these it has: Topo\'s SVG export, then the picture, then the network of the link, drawn here with Topo\'s icons. The link is read in this browser; nothing is fetched. Brochures\' Python builder reads only the SVG export.') }));
        var doc = st.topoDoc && st.files[st.topoDoc];
        if (doc) {
            var nodes = 0;
            try { var j = JSON.parse(doc); nodes = (j.nodes || (j.doc && j.doc.nodes) || []).length; } catch (e) { /* kept as text */ }
            p.appendChild(el('div', { class: 'be-file' }, [el('span', { text: T('Topo document') + ':' }), el('b', { text: st.topoDoc }),
                el('span', { text: nodes + ' ' + T('devices') }),
                smallBtn(T('Save'), function () { download(st.topoDoc, doc, 'application/json'); })]));
        }
        p.appendChild(el('p', { class: 'be-note', html: esc(T('Draw or change the map in Carino Topo: open the Topo document there, then File › Export › SVG and add the SVG here. It is cropped to the drawing, as Brochures crops it.')) +
            ' <a href="https://topo.carino.systems/" target="_blank" rel="noopener">topo.carino.systems ↗</a>' }));
        p.appendChild(sec(T('Legend'), [smallBtn('＋ ' + T('Line'), function () { (m.legend = m.legend || []).push(['solid', '#94a3b8', '']); renderForm(); changed(); })]));
        (m.legend || []).forEach(function (l, i) {
            var style = el('select', { class: 'select', 'aria-label': T('Line style') }, LEGEND_STYLES.map(function (s) { return el('option', { value: s, text: T(s) }); }));
            style.value = l[0];
            style.addEventListener('change', function () { l[0] = style.value; changed(); });
            var col = el('input', { type: 'color', 'aria-label': T('Colour') });
            col.value = /^#[0-9a-f]{6}$/i.test(l[1]) ? l[1] : '#94a3b8';
            col.addEventListener('input', function () { l[1] = col.value; changed(); });
            var text = field('map.legend.' + i + '.2', T('Text'));
            text.style.marginBottom = '0';
            p.appendChild(el('div', { class: 'be-legend' }, [style, col, text, el('div', {}, listTools(m.legend, i, renderForm))]));
        });
        p.appendChild(sec(T('Scenarios'), [smallBtn('＋ ' + T('Scenario'), function () { (m.scenarios = m.scenarios || []).push({ t: '', d: '' }); renderForm(); changed(); })]));
        (m.scenarios || []).forEach(function (s, i) {
            p.appendChild(el('div', { class: 'be-item' }, [el('div', { class: 'be-item-h' }, [el('span', { text: T('Scenario') + ' ' + (i + 1) }), el('span', { class: 'be-sp' })].concat(listTools(m.scenarios, i, renderForm))),
                field('map.scenarios.' + i + '.t', T('Title')), field('map.scenarios.' + i + '.d', T('Text'), { multi: true })]));
        });
    }
    // offers/build.py numbers the map page before the prices; the file keeps prices, then map, as the repo's does.
    function reorder() {
        var c = st.content;
        if (c.prices && c.map) { var p = c.prices, m = c.map; delete c.prices; delete c.map; c.prices = p; c.map = m; }
    }

    function stampText(s) {
        var cat = s && s.cat;
        if (!cat) return '';
        return T('Catalog') + ': ' + cat.label + (cat.rev ? ' · ' + T('rev.') + ' ' + cat.rev : '') + (cat.date && cat.date !== cat.rev ? ' · ' + cat.date : '') +
            (s.currency && s.currency !== 'MXN' ? ' · ' + T('priced in') + ' ' + s.currency : '') + (s.vatIncluded ? ' · ' + T('incl. VAT') : '');
    }
    function formPrices(p) {
        var c = st.content;
        if (!c.prices) {
            p.appendChild(el('p', { class: 'be-note', text: T('A service offer may have a price page: groups of rows, each with a name, a description, a price in MXN and its unit.') }));
            p.appendChild(el('button', { type: 'button', class: 'btn btn-primary', text: T('Add a price page'), onclick: function () { c.prices = blankPrices(); reorder(); renderForm(); changed(); } }));
            return;
        }
        var pr = c.prices;
        p.appendChild(sec(T('Price page'), [smallBtn(T('Remove the price page'), function () {
            if (!confirm(T('Remove the price page from this offer?'))) return;
            delete c.prices; renderForm(); changed();
        }, 'danger')]));
        p.appendChild(el('div', { class: 'be-acts' }, [
            el('button', { type: 'button', class: 'btn', text: '⇢ ' + T('Start a quote from the prices'), onclick: startQuote })]));
        p.appendChild(field('prices.title', T('Title (page header)')));
        p.appendChild(field('prices.intro', T('Introduction'), { multi: true, rows: 3 }));
        (pr.groups || []).forEach(function (g, gi) {
            p.appendChild(sec(T('Group') + ' ' + (gi + 1), listTools(pr.groups, gi, renderForm)));
            p.appendChild(el('div', { class: 'be-head' }, [field('prices.groups.' + gi + '.title', T('Title')), field('prices.groups.' + gi + '.unit_head', T('Unit column'))]));
            (g.rows || []).forEach(function (r, ri) {
                var base = 'prices.groups.' + gi + '.rows.' + ri + '.';
                var item = el('div', { class: 'be-item' }, [
                    el('div', { class: 'be-item-h' }, [el('span', { text: T('Row') + ' ' + (ri + 1) }), el('span', { class: 'be-sp' })].concat(listTools(g.rows, ri, renderForm))),
                    el('div', { class: 'be-row' }, [field(base + '0', T('Concept')), field(base + '2', T('Price (MXN)'), { onInput: function () {
                        // A typed price is no longer the catalog's. Only the stamp goes: drawing the form again would take the focus.
                        if (r[4]) { r.length = 4; item.querySelector('.be-stamp').remove(); }
                    } }), field(base + '3', T('Unit'))]),
                    field(base + '1', T('Description'), { multi: true })]);
                if (r[4]) item.appendChild(el('p', { class: 'be-stamp', text: stampText(r[4]) }));
                p.appendChild(item);
            });
            p.appendChild(el('div', { class: 'be-acts' }, [
                smallBtn('＋ ' + T('Row'), function () { (g.rows = g.rows || []).push(['', '', '', '']); renderForm(); changed(); }),
                smallBtn('＋ ' + T('From a catalog…'), function () { openPicker(gi); })]));
        });
        p.appendChild(el('div', { class: 'be-acts' }, [smallBtn('＋ ' + T('Group'), function () {
            (pr.groups = pr.groups || []).push({ title: '', unit_head: '', rows: [['', '', '', '']] }); renderForm(); changed();
        })]));
        p.appendChild(sec(T('Notes under the prices'), [smallBtn('＋ ' + T('Note'), function () { (pr.notes = pr.notes || []).push(''); renderForm(); changed(); })]));
        (pr.notes || []).forEach(function (x, i) {
            var f = field('prices.notes.' + i, T('Note') + ' ' + (i + 1), { multi: true });
            f.querySelector('label').appendChild(el('span', {}, listTools(pr.notes, i, renderForm)));
            p.appendChild(f);
        });
    }

    /* ───────────── catalogs ───────────── */
    function day(when) { return localTime(when).slice(0, 10); }
    // As catalog.js reads it: a file says vatIncluded, My catalog keeps vatStripped.
    function vatIncluded(i) {
        var v = i.vatIncluded != null ? i.vatIncluded : i.vatStripped != null ? i.vatStripped : i.vat_included;
        return v === true || /^(1|true|yes|y|si|sí|x)$/i.test(String(v == null ? '' : v).trim());
    }
    function parseCatalog(raw) {
        var j = typeof raw === 'string' ? JSON.parse(raw) : raw;
        var items = Array.isArray(j) ? j : (j && Array.isArray(j.items) ? j.items : []);
        return { name: j && j.name, revision: j && j.revision != null ? String(j.revision) : '', hidden: (j && j.hiddenCategories) || [],
            items: items.filter(function (i) { return i && (i.description || i.desc); }).map(function (i) {
                var price = i.price == null || i.price === '' ? null : +i.price;
                return { category: String(i.category || ''), description: String(i.description || i.desc || ''), note: String(i.note || ''),
                    price: isFinite(price) ? price : null, currency: String(i.currency || 'MXN').toUpperCase(), vatIncluded: vatIncluded(i),
                    link: /^https?:\/\//i.test(i.link || '') ? String(i.link) : '' };
            }) };
    }
    // Quote's catalogs, read from this browser as index.html keeps them, with the stamp quote items get.
    function catalogs() {
        var out = [];
        var m = lsGet(LS_MINE);
        if (m && Array.isArray(m.items)) {
            var pm = parseCatalog(m);
            out.push({ key: 'mine', label: m.name || T('My catalog'), items: pm.items, hidden: pm.hidden,
                stamp: { key: 'mine', label: m.name || T('My catalog'), rev: pm.revision, date: day(m.saved) } });
        }
        var raw = localStorage.getItem(LS_RAW), src = lsGet(LS_SRC);
        if (raw && src && src.url) {
            try {
                var ph = parseCatalog(raw), host = (function () { try { return new URL(src.url).host; } catch (e) { return src.url; } })();
                out.push({ key: 'hosted', label: ph.name || src.name || host, items: ph.items, hidden: ph.hidden,
                    stamp: { key: 'hosted', label: ph.name || src.name || host, rev: ph.revision,
                        date: src.lastModified ? day(Date.parse(src.lastModified)) : day(src.lastSync) } });
            } catch (e) { /* a CSV catalog: open it in Quote's editor and save it as My catalog */ }
        }
        var sh = lsGet(LS_SHOP);
        if (sh && typeof sh.raw === 'string') {
            try {
                var ps = parseCatalog(sh.raw);
                out.push({ key: 'shop', label: T('Carino shop'), items: ps.items, hidden: ps.hidden,
                    stamp: { key: 'shop', label: T('Carino shop'), rev: ps.revision, date: day(sh.lastSync) } });
            } catch (e) { /* kept for Quote to refresh */ }
        }
        return out;
    }
    var pickGroup = 0;
    function openPicker(gi) {
        pickGroup = gi;
        var sel = $('pickSrc'), all = catalogs(), prev = sel.value;
        sel.innerHTML = '';
        all.forEach(function (s) { sel.appendChild(el('option', { value: s.key, text: s.label })); });
        if (!all.some(function (s) { return s.key === 'shop'; })) sel.appendChild(el('option', { value: 'shop', text: T('Carino shop') + ' · ' + T('not loaded') }));
        if (prev && sel.querySelector('option[value="' + prev + '"]')) sel.value = prev;
        $('pickQ').value = '';
        $('pickSub').textContent = T('Group') + ' ' + (gi + 1) + (get(st.content, 'prices.groups.' + gi + '.title') ? ' · ' + get(st.content, 'prices.groups.' + gi + '.title') : '');
        renderPicker();
        window.CarinoUI.modal.open('pickModal');
        setTimeout(function () { $('pickQ').focus(); }, 30);
    }
    function fmtPrice(n) {
        return n == null ? '' : n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
    }
    function renderPicker() {
        var key = $('pickSrc').value, src = catalogs().filter(function (s) { return s.key === key; })[0];
        var list = $('pickList'), acts = $('pickActs'), q = $('pickQ').value.trim().toLowerCase();
        list.innerHTML = ''; acts.innerHTML = '';
        if (key === 'shop') {
            acts.appendChild(el('button', { type: 'button', class: 'btn', text: '↻ ' + T('Refresh from shop.carino.systems'), onclick: refreshShop }));
            acts.appendChild(el('span', { class: 't-micro', style: 'align-self:center', text: src ? T('Last read') + ' ' + (src.stamp.date || '—') : T('Reads shop.carino.systems/catalog.json when you press it.') }));
        }
        if (!src) {
            if (!catalogs().length) list.appendChild(el('p', { class: 'be-note', html: esc(T('No catalog in this browser yet. Make one in Quote (Export › Edit catalog), connect a published one there, or refresh the Carino shop.')) + ' <a href="./">Quote ↗</a>' }));
            return;
        }
        var hidden = src.hidden || [], cat = null;
        var items = src.items.filter(function (i) { return hidden.indexOf(i.category) < 0; })
            .filter(function (i) { return !q || (i.description + ' ' + i.note + ' ' + i.category).toLowerCase().indexOf(q) >= 0; });
        if (!items.length) { list.appendChild(el('p', { class: 'be-note', text: T('Nothing matches.') })); return; }
        items.slice(0, 300).forEach(function (i) {
            if (i.category !== cat) { cat = i.category; list.appendChild(el('div', { class: 'be-cat-group', text: cat || '—' })); }
            list.appendChild(el('div', { class: 'be-pick' }, [
                el('div', {}, [el('b', { text: i.description }), i.note ? el('small', { text: i.note }) : null]),
                el('span', { class: 'num', text: i.price == null ? T('after a visit') : '$' + fmtPrice(i.price) + ' ' + i.currency + (i.vatIncluded ? ' · ' + T('incl. VAT') : '') }),
                el('button', { type: 'button', class: 'be-x', text: '＋ ' + T('Add'), onclick: function () { addRow(i, src.stamp); } })]));
        });
    }
    function addRow(i, stamp) {
        var g = get(st.content, 'prices.groups.' + pickGroup);
        if (!g) return;
        g.rows = g.rows || [];
        // A blank row left from a new group is filled instead of kept.
        var last = g.rows[g.rows.length - 1];
        if (last && !last[0] && !last[1] && !last[2] && !last[3]) g.rows.pop();
        var extra = { cat: Object.assign({}, stamp), price: i.price, currency: i.currency };
        if (i.vatIncluded) extra.vatIncluded = true;
        if (i.link) extra.link = i.link;
        g.rows.push([i.description, i.note, fmtPrice(i.price), '', extra]);
        toast('✓ ' + i.description + (i.currency !== 'MXN' ? ' · ' + T('priced in') + ' ' + i.currency : ''), i.currency !== 'MXN' ? 'warn' : 'ok');
        renderForm(); changed();
    }
    async function refreshShop() {
        try {
            var res = await fetch(SHOP + '/catalog.json', { cache: 'no-store', credentials: 'omit' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            var text = await res.text();
            if (!parseCatalog(text).items.length) throw new Error(T('empty catalog'));
            lsSet(LS_SHOP, { raw: text, lastSync: Date.now() });
            var sel = $('pickSrc'), opt = sel.querySelector('option[value="shop"]');
            if (opt) opt.textContent = T('Carino shop');
            renderPicker();
            toast('✓ ' + T('Carino shop'));
        } catch (e) { toast(T('Could not read the shop catalog') + ': ' + e.message, 'err'); }
    }

    // A price cell is free text: '1,500', 'Desde 500 hasta 1,500'. The first amount in it, and whether there are more.
    function typedPrice(s) {
        var all = String(s || '').replace(/(^|[\s$])\.(?=\d)/g, function (m, before) { return before + '0.'; }).match(/\d{1,3}(?:[ \u00a0\u202f]\d{3})+(?!\d)(?:\.\d+)?|\d[\d,]*(?:\.\d+)?/g) || [];
        return { price: parseFloat((all[0] || '').replace(/[^\d.]/g, '')), range: all.length > 1 };
    }
    // The price rows as quote items, handed to index.html through this browser's storage.
    function startQuote() {
        var p = st && st.content.prices;
        var items = [];
        ((p && p.groups) || []).forEach(function (g) {
            (g.rows || []).forEach(function (r) {
                if (!r[0]) return;
                var x = r[4] || {};
                var typed = typedPrice(r[2]), n = x.price != null && r[4] ? x.price : typed.price;
                // A range is quoted from its first amount; its wording goes along in the note.
                var note = [r[1], typed.range && !r[4] ? String(r[2]).trim() : ''].filter(Boolean).join(' · ');
                items.push({ desc: r[0] + (r[3] ? ' (' + r[3] + ')' : ''), price: isFinite(n) ? n : 0, qty: 1,
                    currency: x.currency || 'MXN', note: note, link: x.link || '', provider: '', stripVat: !!x.vatIncluded,
                    cat: x.cat || undefined });
            });
        });
        if (!items.length) { toast(T('No price rows to quote'), 'warn'); return; }
        lsSet('quoteFromBrochure', { name: st.content.name || '', items: items, at: Date.now() });
        save();
        location.href = './?from=brochure';
    }

    /* ───────────── preview and fit ───────────── */
    var previewTimer = 0;
    function schedulePreview() { clearTimeout(previewTimer); previewTimer = setTimeout(renderPreview, 250); }
    function themesShown() { return view === 'all' ? THEMES : [view]; }
    function renderPreview() {
        if (!st || !tpl) return;
        document.querySelectorAll('[data-theme-btn]').forEach(function (b) { b.classList.toggle('active', b.dataset.themeBtn === view); });
        var box = $('bePages'), shown = themesShown();
        box.style.gridTemplateColumns = 'repeat(' + shown.length + ', minmax(0, 1fr))';
        Array.prototype.forEach.call(box.children, function (c) { if (shown.indexOf(c.dataset.theme) < 0) c.remove(); });
        Object.keys(lastFit).forEach(function (k) { if (shown.indexOf(k) < 0) delete lastFit[k]; });
        shown.forEach(function (theme, i) {
            var col = box.querySelector('[data-theme="' + theme + '"]');
            if (!col) {
                col = el('div', { class: 'be-theme', 'data-theme': theme }, [
                    el('div', { class: 'be-theme-h' }, [el('span', { text: T(theme[0].toUpperCase() + theme.slice(1)) }), el('span', { class: 'be-st' })]),
                    el('div', { class: 'be-frame' })]);
                box.insertBefore(col, box.children[i] || null);
            }
            draw(col, theme);
        });
    }
    // Every face the page's style declares, loaded before the page is measured: Safari (and Firefox at times)
    // resolves document.fonts.ready before the faces a new frame uses have arrived, and a page measured in the
    // fallback face reads wider and longer than it prints.
    function fontsLoaded(d) {
        if (!d.fonts) return Promise.resolve();
        var all = [];
        d.fonts.forEach(function (f) { all.push(f.load().catch(function () { /* a face that fails is reported by fit's own check */ })); });
        return Promise.race([Promise.all(all).then(function () { return d.fonts.ready; }), new Promise(function (r) { setTimeout(r, 6000); })]);
    }
    function measure(col, theme, d) {
        lastFit[theme] = B.fit(d);
        col.querySelector('.be-st').textContent = lastFit[theme].ok ? '✓ ' + T('fits') : '✕ ' + T('does not fit');
        col.querySelector('.be-st').className = 'be-st ' + (lastFit[theme].ok ? 'ok' : 'bad');
    }
    // Each theme in its own frame; the next page is drawn in a hidden frame and swapped in when it is
    // measured, so typing never flashes an empty page.
    function draw(col, theme) {
        var frame = col.querySelector('.be-frame');
        var gen = (+col.dataset.gen || 0) + 1;
        col.dataset.gen = gen;
        var ifr = el('iframe', { class: 'next', title: T('Preview') + ' · ' + theme, sandbox: 'allow-same-origin', tabindex: '-1', 'aria-hidden': 'true' });
        frame.appendChild(ifr);
        ifr.addEventListener('load', function () {
            var d = ifr.contentDocument;
            fontsLoaded(d).then(function () {
                // A frame that finishes after a newer one was started is dropped, never shown.
                if (!ifr.isConnected || +col.dataset.gen !== gen) { ifr.remove(); return; }
                var h = d.documentElement.scrollHeight;
                ifr.style.height = h + 'px';
                var scale = Math.min(1, frame.clientWidth / 816);
                ifr.style.transform = 'scale(' + scale + ')';
                frame.style.height = Math.ceil(h * scale) + 'px';
                Array.prototype.forEach.call(frame.querySelectorAll('iframe'), function (o) { if (o !== ifr) o.remove(); });
                ifr.classList.remove('next');
                measure(col, theme, d);
                // A face that finishes loading later (a slow first visit) changes the widths: measure again.
                if (d.fonts && d.fonts.addEventListener) d.fonts.addEventListener('loadingdone', function () {
                    if (ifr.isConnected && +col.dataset.gen === gen) { measure(col, theme, d); paintFit(); }
                });
                paintFit();
            });
        });
        ifr.srcdoc = html(theme, true);
    }
    window.addEventListener('resize', function () {
        document.querySelectorAll('.be-frame').forEach(function (frame) {
            var ifr = frame.querySelector('iframe:not(.next)');
            if (!ifr) return;
            var scale = Math.min(1, frame.clientWidth / 816);
            ifr.style.transform = 'scale(' + scale + ')';
            frame.style.height = Math.ceil(parseFloat(ifr.style.height || 0) * scale) + 'px';
        });
    });

    var PART = { l: 'label', v: 'value', s: 'detail', t: 'title', d: 'text' };
    // A field's name as the form shows it.
    function label(path) {
        var ps = path.split('.'), n = function (i) { return ' ' + (+i + 1); };
        var top = { kicker: 'Kicker', headline: 'Headline', lede: 'Lede', note: 'Note', name: 'Name', domain: 'Address' };
        if (ps.length === 1) return T(top[ps[0]] || ps[0]);
        if (ps[0] === 'facts') return T('Fact') + n(ps[1]) + ' · ' + T(PART[ps[2]]);
        if (ps[0] === 'features') return T('Feature') + n(ps[1]) + ' · ' + T(PART[ps[2]]);
        if (ps[0] === 'steps') return T('Step') + n(ps[1]) + ' · ' + T(PART[ps[2]]);
        if (ps[0] === 'audience') return T('Audience') + n(ps[1]);
        if (ps[0] === 'map') {
            if (ps[1] === 'scenarios') return T('Map') + ' · ' + T('Scenario') + n(ps[2]) + ' · ' + T(PART[ps[3]]);
            if (ps[1] === 'legend') return T('Map') + ' · ' + T('Legend') + n(ps[2]);
            if (ps[1] === 'topo') return T('Map file');
            return T('Map') + ' · ' + T(ps[1] === 'intro' ? 'Introduction' : 'Title');
        }
        if (ps[0] === 'prices') {
            if (ps[1] === 'notes') return T('Prices') + ' · ' + T('Note') + n(ps[2]);
            if (ps[1] === 'groups') {
                var g = T('Group') + n(ps[2]);
                if (ps[3] === 'rows') return g + ' · ' + T('Row') + n(ps[4]) + ' · ' + T(['Concept', 'Description', 'Price (MXN)', 'Unit'][ps[5]]);
                return g + ' · ' + T(ps[3] === 'unit_head' ? 'Unit column' : 'Title');
            }
            return T('Prices') + ' · ' + T(ps[1] === 'intro' ? 'Introduction' : 'Title');
        }
        return path;
    }
    // A field just added: into view and focused, the drawer left as it is.
    function focusField(path) {
        var f = document.querySelector('[data-field="' + path + '"]'), input = f && f.querySelector('.input, .textarea');
        if (!input) return;
        f.scrollIntoView({ block: 'center' });
        input.focus({ preventScroll: true });
    }
    function tabOf(path) { return /^map\./.test(path) ? 'map' : /^prices\./.test(path) ? 'prices' : 'page'; }
    function goTo(path) {
        if (tabOf(path) !== tab) { tab = tabOf(path); renderForm(); }
        var f = document.querySelector('[data-field="' + path + '"]');
        if (!f) return;
        if (window.matchMedia('(max-width: 900px)').matches) document.querySelector('[data-ws-toggle]').click();
        f.scrollIntoView({ block: 'center', behavior: 'smooth' });
        var input = f.querySelector('.input, .textarea');
        if (input) input.focus({ preventScroll: true });
        f.classList.add('flash');
        setTimeout(function () { f.classList.remove('flash'); }, 1200);
    }
    var WHAT = {
        band: 'the text runs into the bottom band by {px} px',
        footer: 'the content runs into the footer by {px} px',
        cta: 'the bottom band touches the footer',
        wide: 'something is wider than the page',
        nomap: 'the map file is missing'
    };
    // Problems found in any theme shown, said once, with the themes they were found in.
    function fitProblems() {
        var seen = {};
        Object.keys(lastFit).forEach(function (theme) {
            lastFit[theme].problems.forEach(function (p) {
                var k = p.page + '|' + p.what;
                if (!seen[k]) seen[k] = { p: p, themes: [] };
                seen[k].themes.push(theme);
            });
        });
        return Object.keys(seen).map(function (k) { return seen[k]; });
    }
    function paintFit() {
        var box = $('beFit'), probs = fitProblems(), check = B.check(st.content, st.lang);
        box.innerHTML = '';
        var left = samplesLeft();
        if (left) box.appendChild(el('div', { class: 'alert info', text: T('{n} fields still hold the template\'s sample text.').replace('{n}', left) }));
        if (check.length) {
            var a = el('div', { class: 'alert warn' }, [el('b', { text: T('Over the limits build.py checks') + ': ' }), check.join('; ')]);
            box.appendChild(a);
        }
        if (!probs.length) {
            markFit();
            return;
        }
        var over = overLimit();
        probs.forEach(function (x) {
            var p = x.p, ul = el('ul');
            // A field over its limit on this page comes first: it is the one build.py rejects anyway.
            var first = p.what === 'band' || p.what === 'footer' ? over.filter(function (o) { return pageOf(o) === p.page; }).map(function (o) { return { path: o, chars: 0 }; }) : [];
            var fields = first.concat(p.fields.filter(function (f) { return over.indexOf(f.path) < 0; })).slice(0, 4);
            fields.forEach(function (f) {
                var known = /^[a-z_]+(\.\d+)?(\.[a-z_0-9]+)*$/.test(f.path) && f.path.indexOf('.') !== 0;
                ul.appendChild(el('li', {}, [known ? el('button', { type: 'button', class: 'be-go', text: label(f.path), onclick: function () { goTo(f.path); } }) : el('code', { text: f.path }),
                    f.chars ? ' — ' + T('about {n} characters shorter saves a line').replace('{n}', f.chars) : '']));
            });
            var head = T('Page') + ' ' + p.page + ': ' + T(WHAT[p.what]).replace('{px}', p.px);
            box.appendChild(el('div', { class: 'alert err' }, [el('b', { text: head }),
                ' (' + x.themes.map(function (t) { return T(t[0].toUpperCase() + t.slice(1)); }).join(', ') + '). ',
                fields.length ? T(p.what === 'wide' ? 'Shorten or break up:' : 'Shorten one of:') : T('Shorten the text on this page.'), ul]));
        });
        markFit();
    }
    // The fields over the limits build.py checks, as paths.
    function overLimit() {
        var out = [], L = B.limits(st.lang), c = st.content;
        Object.keys(L.limits).forEach(function (k) { if (+B.width(c[k] || '', st.lang) > L.limits[k]) out.push(k); });
        Object.keys(L.sub).forEach(function (k) {
            var lim = L.sub[k];
            (c[k] || []).forEach(function (item, i) {
                if (typeof lim === 'number') { if (+B.width(item, st.lang) > lim) out.push(k + '.' + i); return; }
                Object.keys(lim).forEach(function (f) { if (+B.width(item[f], st.lang) > lim[f]) out.push(k + '.' + i + '.' + f); });
            });
        });
        return out;
    }
    function pageOf(path) {
        if (/^map\./.test(path)) return 2;
        if (/^prices\./.test(path)) return st.content.map ? 3 : 2;
        return 1;
    }
    function markFit() {
        var bad = {};
        fitProblems().forEach(function (x) { x.p.fields.forEach(function (f) { bad[f.path] = true; }); });
        document.querySelectorAll('[data-field]').forEach(function (f) {
            var input = f.querySelector('.input, .textarea');
            if (input) input.classList.toggle('fit-bad', !!bad[f.dataset.field]);
        });
    }

    /* ───────────── files out ───────────── */
    function needOpen() { if (!st) { toast(T('Open or start a brochure first'), 'warn'); return true; } return false; }
    function baseName() { return fileName().replace(/\.json$/, ''); }
    function theme() { return view === 'all' ? 'white' : view; }
    function saveJson() {
        if (needOpen()) return;
        download(fileName(), toJSON(st.content), 'application/json');
        if (st.content.map && st.content.map.topo && st.files[st.content.map.topo] == null) toast(T('Saved. The map file it names is not here: keep it next to the JSON.'), 'warn');
    }
    function saveMd() {
        if (needOpen()) return;
        var text = tab === 'md' && mdDraft && mdDraft.id === st.id ? mdDraft.text : mdText();
        download(baseName() + '.md', text, 'text/markdown');
        if (mdDraft && mdDraft.id === st.id) toast(T('Saved as typed, mistakes included'), 'warn');
    }
    function saveSvg() {
        if (needOpen()) return;
        var m = st.content.map;
        if (!m || !m.topo || st.files[m.topo] == null) { toast(T('This brochure has no map SVG'), 'warn'); return; }
        download(m.topo, st.files[m.topo], 'image/svg+xml');
    }
    async function exportFile(format) {
        if (needOpen()) return;
        if (!window.CarinoPdf) { toast(T('Still loading, try again'), 'warn'); return; }
        var name = baseName() + '-' + theme();
        toast(format === 'pdf' ? T('Creating the PDF…') : T('Creating the HTML file…'), 'info');
        var r = await window.CarinoPdf.download({ html: html(theme(), false), name: name, format: format, base: DOCS, fonts: false,
            title: (st.content.name || 'Brochure') + ' — Carino Systems', producer: 'Carino Systems · Quote' });
        if (r.ok) toast('✓ ' + r.name + (format === 'pdf' ? ' · ' + T('image-based: use Print / Save as PDF for selectable text') : ''));
        else toast((format === 'pdf' ? T('Could not create the PDF') : T('Could not create the HTML file')) + ': ' + r.error, 'err');
    }
    function printIt() {
        if (needOpen()) return;
        var ifr = el('iframe', { sandbox: 'allow-same-origin allow-modals', style: 'position:fixed;left:-10000px;top:0;width:816px;height:1056px;border:0', 'aria-hidden': 'true', tabindex: '-1' });
        ifr.addEventListener('load', function () {
            var d = ifr.contentDocument;
            fontsLoaded(d).then(function () {
                ifr.contentWindow.focus();
                ifr.contentWindow.print();
                setTimeout(function () { ifr.remove(); }, 1000);
            });
        });
        document.body.appendChild(ifr);
        ifr.srcdoc = html(theme(), true).replace('<title>', '<title>' + baseName() + ' · ');
    }
    function removeCurrent() {
        if (needOpen()) return;
        if (!confirm(T('Remove this brochure from this browser? Files you saved are not touched.'))) return;
        var all = lib();
        delete all[st.id];
        lsSet(LS_LIB, all);
        localStorage.removeItem(LS_CUR);
        st = null;
        $('hero').hidden = false; $('work').hidden = true; $('rail').hidden = true;
        renderLib();
    }

    /* ───────────── wiring ───────────── */
    function act(name, btn) {
        if (name === 'new-product') startNew('product');
        else if (name === 'new-offer') startNew('offer');
        else if (name === 'templates') openTemplates();
        else if (name === 'save-template') saveTemplate();
        else if (name === 'open') $('openInput').click();
        else if (name === 'load') { var b = lib()[btn.dataset.id]; if (b) open(b); }
        else if (name === 'json') saveJson();
        else if (name === 'md') saveMd();
        else if (name === 'svg') saveSvg();
        else if (name === 'delete') removeCurrent();
        else if (name === 'pdf') exportFile('pdf');
        else if (name === 'html') exportFile('html');
        else if (name === 'print') printIt();
        else if (name === 'quote') { if (!needOpen()) startQuote(); }
    }
    async function boot() {
        try {
            var src = await (await fetch('documents/plantilla-documento-blanco.html')).text();
            tpl = B.templateParts(src);
        } catch (e) { toast(T('Could not read the document template') + ': ' + e.message, 'err'); return; }
        var lang = $('beLang');
        LANGS.forEach(function (l) { lang.appendChild(el('option', { value: l[0], text: l[1] })); });
        document.addEventListener('click', function (e) {
            var b = e.target.closest('[data-act]');
            if (b) { act(b.dataset.act, b); return; }
            var tb = e.target.closest('.tabbtn[data-tab]');
            if (tb && st) { tab = tb.dataset.tab; renderForm(); return; }
            var th = e.target.closest('[data-theme-btn]');
            if (th && st) { view = th.dataset.themeBtn; lsSet(LS_VIEW, view); lastFit = {}; renderPreview(); }
        });
        $('beKind').addEventListener('change', function () {
            st.kind = $('beKind').value;
            if (st.kind === 'offer' && !B.OFFER_LABELS[st.lang]) toast(T('Service offers have labels in English and Spanish; other languages use the English ones.'), 'info');
            renderForm(); changed();
        });
        lang.addEventListener('change', function () { st.lang = lang.value; renderForm(); changed(); });
        $('openInput').addEventListener('change', function (e) { openFiles(e.target.files).finally(function () { e.target.value = ''; }); });
        $('mapInput').addEventListener('change', function (e) { openFiles(e.target.files).finally(function () { e.target.value = ''; }); });
        $('mapPicInput').addEventListener('change', function (e) { openFiles(e.target.files, true).finally(function () { e.target.value = ''; }); });
        $('markInput').addEventListener('change', async function (e) {
            var f = e.target.files[0]; e.target.value = '';
            if (!f || !st) return;
            try { st.mark = safeSvg(await readFile(f)); renderForm(); changed(); }
            catch (err) { toast(f.name + ': ' + err.message, 'err'); }
        });
        $('pickSrc').addEventListener('change', renderPicker);
        $('pickQ').addEventListener('input', renderPicker);
        // Files dropped anywhere on the page open like File › Open.
        document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) e.preventDefault(); });
        document.addEventListener('drop', function (e) {
            if (!e.dataTransfer || !e.dataTransfer.files.length) return;
            e.preventDefault();
            openFiles(e.dataTransfer.files);
        });
        window.onLanguageApplied = function () {
            if (st) { renderForm(); $('bePages').innerHTML = ''; lastFit = {}; renderPreview(); save(); }
            renderLib();
        };
        renderLib();
        var cur = lsGet(LS_CUR), b = cur && lib()[cur];
        if (b) open(b);
    }
    window.QuoteBrochure = { open: openFiles, state: function () { return st; }, json: function () { return st && toJSON(st.content); },
        html: function (theme) { return st && html(theme || 'white', false); }, fit: function () { return lastFit; },
        markdown: function () { return st && mdText(); },
        template: useTemplate, samplesLeft: samplesLeft };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
