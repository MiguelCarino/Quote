/*
 * carino-brochure-md.js — a brochure as Markdown, both ways.
 * SPDX-License-Identifier: AGPL-3.0-or-later — Copyright (c) 2026 Miguel Carino
 *
 * The JSON Brochures' build.py reads (and carino-brochure.js draws) written as one Markdown file a person
 * can read and edit, and read back into the same JSON.
 *
 *   CarinoBrochureMd.toMarkdown(content, { kind, lang, indent, newline }) -> string
 *   CarinoBrochureMd.fromMarkdown(text) -> { content, kind, lang, indent, newline, errors: [{ line, message }] }
 *
 * The file:
 *
 *   ---                                   front matter: kind, lang, slug, name, domain, dir, mark, kicker
 *   kind: offer
 *   ---
 *   # Headline
 *   The lede: the paragraph under the headline.
 *   ## Facts                              | Label | Value | Detail | table
 *   ## Features                           - **Title**: text
 *   ## Steps                              1. **Title**: text
 *   ## Audience                           - text
 *   ## Note                               a paragraph
 *   ## Prices: Title                      intro paragraph; ### Group, each with
 *                                         | Concept | Description | <price column heading> | Unit |;
 *                                         Notes: and a list
 *   ## Map: Title                         intro paragraph; ![Topo SVG](file), ![Picture](file),
 *                                         ![Topo link](url); - **Scenario**: text; Legend: and
 *                                         - <solid|dashed|dotted> <colour> <label>
 *
 * Section names are English keywords in every brochure language; the text under them is in any.
 * What Markdown can't show (catalog stamps on price rows, keys this format doesn't know, a key order
 * or a line break inside a field, the JSON's indent) rides in the front matter's `exact:` line, so
 * that JSON -> Markdown -> JSON comes back byte for byte. Each entry there carries what the Markdown
 * said when it was written, and is dropped once that text is edited, so it never overrides an edit.
 *
 * Nothing here makes a request.
 */
(function (root) {
    'use strict';

    var SECTIONS = ['Facts', 'Features', 'Steps', 'Audience', 'Note', 'Prices', 'Map'];
    var SETTINGS = ['kind', 'lang', 'slug', 'name', 'domain', 'dir', 'mark', 'kicker'];
    var IMAGES = { 'Topo SVG': 'topo', 'Picture': 'image', 'Topo link': 'url' };

    /* ---------- writing ---------- */
    function oneLine(s) { return String(s == null ? '' : s).replace(/\r?\n/g, ' '); }
    function escText(s) { return oneLine(s).replace(/\\/g, '\\\\'); }
    function escBold(s) { return escText(s).replace(/\*/g, '\\*'); }
    function escCell(s) { return escText(s).replace(/\|/g, '\\|'); }
    // A paragraph line that would read as structure gets a backslash in front.
    function escPara(s) {
        var t = escText(s);
        return /^(#|-|\d+\.|\||!\[|>|Legend:|Notes:|---)/.test(t) ? '\\' + t : t;
    }
    // YAML-safe: plain when it can be, else a double-quoted (JSON) string.
    function fmValue(s) {
        s = String(s);
        if (s === '') return '';
        if (s !== s.trim() || /[\n\r"]/.test(s) || /^[\[\]{}#&*!|>'%@`,?:-]/.test(s) || /: | #/.test(s) ||
            /^(true|false|yes|no|on|off|null|~|[-+]?[\d.]+(e[-+]?\d+)?)$/i.test(s)) return JSON.stringify(s);
        return s;
    }
    function bold(item) {
        return '**' + escBold(item && item.t) + '**:' + (item && item.d !== '' && item.d != null ? ' ' + escText(item.d) : '');
    }
    function table(head, rows) {
        var out = ['| ' + head.map(escCell).join(' | ') + ' |', '|' + head.map(function () { return '---'; }).join('|') + '|'];
        rows.forEach(function (r) { out.push('| ' + r.map(escCell).join(' | ') + ' |'); });
        return out;
    }
    function str(v) { return v == null ? '' : typeof v === 'string' ? v : String(v); }

    function body(c, kind, lang) {
        var L = [];
        var fm = ['---', 'kind: ' + kind, 'lang: ' + fmValue(lang)];
        ['slug', 'name', 'domain', 'dir', 'mark', 'kicker'].forEach(function (k) { if (k in c && (k !== 'mark' || typeof c[k] === 'string')) fm.push(k + ':' + (str(c[k]) === '' ? '' : ' ' + fmValue(str(c[k])))); });
        var para = function (s) { if (s != null && str(s) !== '') L.push(escPara(str(s)), ''); };
        if ('headline' in c) L.push('# ' + escText(c.headline), '');
        para(c.lede);
        if (Array.isArray(c.facts)) {
            L.push('## Facts', '');
            if (c.facts.length) L.push.apply(L, table(['Label', 'Value', 'Detail'], c.facts.map(function (f) { return [str(f && f.l), str(f && f.v), str(f && f.s)]; })).concat(['']));
        }
        if (Array.isArray(c.features)) {
            L.push('## Features', '');
            if (c.features.length) L.push.apply(L, c.features.map(function (f) { return '- ' + bold(f); }).concat(['']));
        }
        if (Array.isArray(c.steps)) {
            L.push('## Steps', '');
            if (c.steps.length) L.push.apply(L, c.steps.map(function (f, i) { return (i + 1) + '. ' + bold(f); }).concat(['']));
        }
        if (Array.isArray(c.audience)) {
            L.push('## Audience', '');
            if (c.audience.length) L.push.apply(L, c.audience.map(function (a) { return '- ' + escText(str(a)); }).concat(['']));
        }
        if ('note' in c) { L.push('## Note', ''); para(c.note); }
        var p = c.prices;
        if (p && typeof p === 'object') {
            L.push('## Prices' + ('title' in p ? ':' + (str(p.title) ? ' ' + escText(p.title) : '') : ''), '');
            para(p.intro);
            (Array.isArray(p.groups) ? p.groups : []).forEach(function (g) {
                g = g || {};
                L.push('### ' + escText(g.title), '');
                L.push.apply(L, table(['Concept', 'Description', str(g.unit_head), 'Unit'],
                    (Array.isArray(g.rows) ? g.rows : []).map(function (r) { return [0, 1, 2, 3].map(function (i) { return str(r && r[i]); }); })).concat(['']));
            });
            if (Array.isArray(p.notes)) {
                L.push('Notes:');
                L.push.apply(L, p.notes.map(function (n) { return '- ' + escText(str(n)); }));
                L.push('');
            }
        }
        var m = c.map;
        if (m && typeof m === 'object') {
            L.push('## Map' + ('title' in m ? ':' + (str(m.title) ? ' ' + escText(m.title) : '') : ''), '');
            para(m.intro);
            Object.keys(IMAGES).forEach(function (alt) {
                var k = IMAGES[alt];
                if (m[k] != null && str(m[k]) !== '') {
                    var t = oneLine(str(m[k]));
                    L.push('![' + alt + '](' + (/[\s()<>]/.test(t) ? '<' + t + '>' : t) + ')', '');
                }
            });
            if (Array.isArray(m.scenarios) && m.scenarios.length) L.push.apply(L, m.scenarios.map(function (f) { return '- ' + bold(f); }).concat(['']));
            if (Array.isArray(m.legend)) {
                L.push('Legend:');
                L.push.apply(L, m.legend.map(function (l) {
                    l = Array.isArray(l) ? l : [];
                    var tok = function (s) { s = oneLine(str(s)); return s === '' || /\s/.test(s) ? '-' : s; };
                    return '- ' + tok(l[0]) + ' ' + tok(l[1]) + (str(l[2]) !== '' ? ' ' + escText(l[2]) : '');
                }));
                L.push('');
            }
        }
        while (L.length && L[L.length - 1] === '') L.pop();
        return { fm: fm, lines: L };
    }

    /* ---------- reading ---------- */
    function unesc(s) { return s.replace(/\\(.)/g, '$1'); }
    function cells(line) {
        var out = [], cur = '', i = 0, s = line.trim();
        if (s[0] === '|') s = s.slice(1);
        for (; i < s.length; i++) {
            if (s[i] === '\\' && i + 1 < s.length) { cur += s[i] + s[i + 1]; i++; }
            else if (s[i] === '|') { out.push(cur); cur = ''; }
            else cur += s[i];
        }
        if (cur.trim() !== '') out.push(cur);
        return out.map(function (x) { return unesc(x.trim()); });
    }
    var BOLD = /^\*\*((?:\\.|[^\\*])*)\*\*(?::(?: (.*))?)?$/;

    function parse(text) {
        var lines = String(text).replace(/\r\n?/g, '\n').split('\n'), errors = [], i = 0;
        var err = function (n, msg) { errors.push({ line: n + 1, message: msg }); };
        var set = { kind: null, lang: null }, c = {}, exact = null;
        // Front matter.
        if (lines[0] === '---') {
            for (i = 1; i < lines.length && lines[i] !== '---'; i++) {
                var ln = lines[i];
                if (!ln.trim() || /^\s*#/.test(ln)) continue;
                var mm = /^([a-z_]+):(?: (.*)|\s*)$/.exec(ln);
                if (!mm) { err(i, 'not a "name: value" line'); continue; }
                var v = mm[2] == null ? '' : mm[2];
                if (v[0] === '"') { try { v = JSON.parse(v); } catch (e) { err(i, 'a quoted value that is not closed properly'); continue; } }
                else if (mm[1] !== 'exact') v = v.replace(/\s+$/, '');
                if (mm[1] === 'exact') { try { exact = JSON.parse(v); } catch (e) { err(i, 'the exact: line is damaged; delete it to keep only what the Markdown says'); } }
                else if (SETTINGS.indexOf(mm[1]) >= 0) { if (mm[1] === 'kind' || mm[1] === 'lang') set[mm[1]] = v; else c[mm[1]] = v; }
                else err(i, 'unknown setting "' + mm[1] + '" (known: ' + SETTINGS.join(', ') + ')');
            }
            if (i >= lines.length) { err(0, 'the front matter has no closing ---'); i = lines.length; }
            else i++;
        }
        // Body: blocks per section.
        var sec = null, sub = null, para = [], paras = [];
        var S = { top: { paras: [] } }, order = [];
        var cur = S.top;
        var paraAt = -1;
        var flush = function () {
            if (!para.length) return;
            if (cur === S.Prices && sub) err(paraAt, 'text inside a price group: the intro goes above the first ###');
            else cur.paras.push(para.join(' '));
            para = [];
        };
        var tableOf = function (start) {
            var rows = [], n = start;
            for (; n < lines.length && /^\s*\|/.test(lines[n]); n++) rows.push({ n: n, cells: cells(lines[n]) });
            return { rows: rows, end: n };
        };
        for (; i < lines.length; i++) {
            // Trimmed, so a blank headline, group or list item is its mark alone: '#', '###', '-'.
            var line = lines[i], t = line.trim(), m;
            if (t === '') { flush(); continue; }
            if ((m = /^#(?: (.*))?$/.exec(t))) { flush(); if (cur !== S.top) err(i, 'the # headline belongs above the first ## section'); c.headline = unesc(m[1] || ''); continue; }
            if ((m = /^## (\S+?)(:)?(?: (.*))?$/.exec(t))) {
                flush();
                var name = m[1];
                if (SECTIONS.indexOf(name) < 0) { err(i, 'unknown section "## ' + name + '" (known: ' + SECTIONS.join(', ') + ')'); cur = { paras: [], list: [], junk: true }; continue; }   // its contents are skipped, not reported again
                if (S[name]) err(i, '## ' + name + ' appears twice');
                cur = S[name] = { paras: [], list: [], n: i, title: m[2] ? unesc(m[3] || '') : undefined, groups: [], images: {}, legend: null, notes: null, table: null };
                order.push(name); sub = null;
                continue;
            }
            if ((m = /^###(?: (.*))?$/.exec(t))) {
                flush();
                if (cur !== S.Prices) { err(i, '### groups belong under ## Prices'); continue; }
                sub = { title: unesc(m[1] || ''), n: i, table: null };
                cur.mode = null;
                cur.groups.push(sub);
                continue;
            }
            if (t[0] === '|') {
                flush();
                var tb = tableOf(i);
                if (tb.rows.length < 2 || !/^[\s|:-]+$/.test(lines[i + 1]) || lines[i + 1].indexOf('-') < 0) err(i, 'a table needs a header row and a --- row under it');
                var target = cur === S.Prices ? sub : cur;
                if (!target || (cur !== S.Facts && cur !== S.Prices)) err(i, 'a table belongs under ## Facts or a ### price group');
                else if (target.table) err(i, 'a second table here');
                else target.table = tb;
                i = tb.end - 1;
                continue;
            }
            if (t === 'Legend:' && cur === S.Map) { flush(); cur.legend = []; cur.mode = 'legend'; continue; }
            if (t === 'Notes:' && cur === S.Prices) { flush(); cur.notes = []; cur.mode = 'notes'; continue; }
            if ((m = /^!\[([^\]]*)\]\((?:<(.*)>|(\S*))\)$/.exec(t))) {
                flush();
                if (cur !== S.Map) { err(i, 'pictures belong under ## Map'); continue; }
                if (!IMAGES[m[1]]) { err(i, 'a map picture is ![Topo SVG](file), ![Picture](file) or ![Topo link](url)'); continue; }
                cur.images[IMAGES[m[1]]] = m[2] != null ? m[2] : m[3];
                continue;
            }
            if ((m = /^(?:-|(\d+)\.)(?: (.*))?$/.exec(t))) {
                flush();
                m[2] = m[2] || '';
                if (cur.mode === 'legend') cur.legend.push({ n: i, text: m[2] });
                else if (cur.mode === 'notes') cur.notes.push(unesc(m[2]));
                else if (cur.list) cur.list.push({ n: i, text: m[2], num: m[1] });
                else err(i, 'a list belongs under a ## section');
                continue;
            }
            if (!para.length) paraAt = i;
            para.push(line.replace(/^\s+/, ''));
        }
        flush();
        if (S.top.paras.length) c.lede = unesc(S.top.paras.join('\n\n'));
        var boldItems = function (s, what) {
            return s.list.map(function (x) {
                var b = BOLD.exec(x.text);
                if (!b) { err(x.n, what + ' is written "**Title**: text"'); return { t: '', d: unesc(x.text) }; }
                return { t: unesc(b[1]), d: unesc(b[2] || '') };
            });
        };
        var noParas = function (s, name) { if (s.paras.length) err(s.n, 'text under ## ' + name + ' that is not part of it'); };
        if (S.Facts) {
            var f = S.Facts;
            c.facts = !f.table ? [] : f.table.rows.slice(2).map(function (r) {
                if (r.cells.length !== 3) err(r.n, 'a fact row has 3 cells: Label | Value | Detail');
                return { l: r.cells[0] || '', v: r.cells[1] || '', s: r.cells[2] || '' };
            });
            noParas(f, 'Facts'); if (f.list.length) err(f.list[0].n, 'facts are a table, not a list');
        }
        if (S.Features) { c.features = boldItems(S.Features, 'A feature'); noParas(S.Features, 'Features'); }
        if (S.Audience) { c.audience = S.Audience.list.map(function (x) { return unesc(x.text); }); noParas(S.Audience, 'Audience'); }
        if (S.Steps) {
            S.Steps.list.forEach(function (x) { if (x.num == null) err(x.n, 'steps are a numbered list: 1. **Title**: text'); });
            c.steps = boldItems(S.Steps, 'A step'); noParas(S.Steps, 'Steps');
        }
        if (S.Note) { c.note = unesc(S.Note.paras.join('\n\n')); if (S.Note.list.length) err(S.Note.list[0].n, 'the note is a paragraph, not a list'); }
        if (S.Prices) {
            var P = S.Prices, p = {};
            if (P.title !== undefined) p.title = P.title;
            if (P.paras.length) p.intro = unesc(P.paras.join('\n\n'));
            p.groups = P.groups.map(function (g) {
                var o = { title: g.title, unit_head: '', rows: [] };
                if (!g.table) { err(g.n, 'a price group needs its table: | Concept | Description | Price heading | Unit |'); return o; }
                o.unit_head = g.table.rows[0].cells[2] || '';
                o.rows = g.table.rows.slice(2).map(function (r) {
                    if (r.cells.length !== 4) err(r.n, 'a price row has 4 cells: Concept | Description | Price | Unit');
                    return [0, 1, 2, 3].map(function (k) { return r.cells[k] || ''; });
                });
                return o;
            });
            if (P.notes) p.notes = P.notes;
            if (P.list.length) err(P.list[0].n, 'a list under ## Prices goes after "Notes:"');
            c.prices = p;
        }
        if (S.Map) {
            var M = S.Map, mp = {};
            if (M.title !== undefined) mp.title = M.title;
            if (M.paras.length) mp.intro = unesc(M.paras.join('\n\n'));
            if (M.list.length) mp.scenarios = boldItems(M, 'A scenario');
            ['topo', 'image', 'url'].forEach(function (k) { if (M.images[k] != null) mp[k] = M.images[k]; });
            if (M.legend) mp.legend = M.legend.map(function (x) {
                var lm = /^(\S+) (\S+)(?: (.*))?$/.exec(x.text);
                if (!lm) { err(x.n, 'a legend line is "- <solid|dashed|dotted> <colour> <label>"'); return ['solid', '#94a3b8', unesc(x.text)]; }
                var tok = function (s) { return s === '-' ? '' : s; };
                return [tok(lm[1]), tok(lm[2]), unesc(lm[3] || '')];
            });
            c.map = mp;
        }
        return { content: canon(c), kind: set.kind, lang: set.lang, exact: exact, errors: errors };
    }

    // The key order the Brochures files use.
    var ORDER = ['slug', 'name', 'domain', 'dir', 'mark', 'kicker', 'headline', 'lede', 'facts', 'features', 'audience', 'steps', 'note', 'prices', 'map'];
    var MAP_ORDER = ['title', 'intro', 'scenarios', 'topo', 'image', 'url', 'legend'];
    var PRICE_ORDER = ['title', 'intro', 'groups', 'notes'];
    function sortKeys(o, order) {
        var out = {};
        order.forEach(function (k) { if (k in o) out[k] = o[k]; });
        Object.keys(o).forEach(function (k) { if (!(k in out)) out[k] = o[k]; });
        return out;
    }
    function canon(c) {
        c = sortKeys(c, ORDER);
        if (c.map) c.map = sortKeys(c.map, MAP_ORDER);
        if (c.prices) c.prices = sortKeys(c.prices, PRICE_ORDER);
        return c;
    }

    /* ---------- the exact: line ---------- */
    function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }
    function at(o, path) { for (var i = 0; i < path.length; i++) { if (o == null || typeof o !== 'object') return undefined; o = o[path[i]]; } return o; }
    function J(x) { return x === undefined ? null : JSON.stringify(x); }
    // How the content C differs from what its Markdown alone reads back as (D): entries of
    // [path, op, value, guard], guard being what D held there when written ('set', 'del') or the
    // array it extends ('tail'). An entry whose guard no longer holds was edited, and is dropped.
    function diff(C, D, path, out) {
        if (isObj(C) && isObj(D)) {
            Object.keys(C).forEach(function (k) {
                if (!(k in D)) out.push([path.concat(k), 'add', C[k], null]);
                else diff(C[k], D[k], path.concat(k), out);
            });
            Object.keys(D).forEach(function (k) { if (!(k in C)) out.push([path.concat(k), 'del', null, J(D[k])]); });
            // After the adds and deletes, keys stand in D's order with the added ones at the end.
            var ck = Object.keys(C), after = Object.keys(D).filter(function (k) { return k in C; })
                .concat(ck.filter(function (k) { return !(k in D); }));
            if (ck.join('\u0000') !== after.join('\u0000')) out.push([path, 'order', ck, null]);
        } else if (Array.isArray(C) && Array.isArray(D) && C.length === D.length) {
            C.forEach(function (x, i) { diff(x, D[i], path.concat(i), out); });
        } else if (Array.isArray(C) && Array.isArray(D) && C.length > D.length && D.every(function (x, i) { return J(x) === J(C[i]); })) {
            // An array the Markdown shortened (a price row's catalog stamp): the rest, guarded by the array.
            out.push([path, 'tail', C.slice(D.length), J(D)]);
        } else if (J(C) !== J(D) || typeof C !== typeof D) {
            out.push([path, 'set', C, J(D)]);
        }
        return out;
    }
    function apply(c, exact) {
        (exact || []).forEach(function (e) {
            var path = e[0], op = e[1], v = e[2], g = e[3];
            if (op === 'order') {
                var o = at(c, path);
                if (!isObj(o)) return;
                var keys = Object.keys(o);
                if (keys.length !== v.length || !v.every(function (k) { return k in o; })) return;
                var copy = {};
                v.forEach(function (k) { copy[k] = o[k]; });
                keys.forEach(function (k) { delete o[k]; });
                v.forEach(function (k) { o[k] = copy[k]; });
                return;
            }
            var parentPath = path.slice(0, -1), key = path[path.length - 1];
            if (op === 'add' || op === 'del') {
                var parent = at(c, parentPath);
                if (!isObj(parent)) return;
                // A key the Markdown can't show comes back unless the Markdown now gives it; one the
                // Markdown adds by itself goes again unless its text was edited.
                if (op === 'add') { if (!(key in parent)) parent[key] = JSON.parse(JSON.stringify(v)); }
                else if (J(parent[key]) === g) delete parent[key];
            } else if (op === 'tail') {
                var arr = at(c, path);
                if (!Array.isArray(arr) || J(arr) !== g) return;
                v.forEach(function (x) { arr.push(JSON.parse(JSON.stringify(x))); });
            } else if (op === 'set') {
                if (!path.length) return;
                var par = at(c, parentPath);
                if (par == null || typeof par !== 'object' || J(par[key]) !== g) return;
                par[key] = JSON.parse(JSON.stringify(v));
            }
        });
        return c;
    }

    function toMarkdown(content, opts) {
        opts = opts || {};
        var c = content || {};
        var kind = opts.kind || (c.map || c.prices ? 'offer' : 'product');
        var b = body(c, kind, opts.lang || 'en');
        var text = function (extra) { return b.fm.concat(extra || [], ['---', '']).concat(b.lines).join('\n') + '\n'; };
        var D = parse(text()).content;
        // Order entries go last so that keys are in place before they are sorted.
        var ex = diff(c, D, [], []);
        ex = ex.filter(function (e) { return e[1] !== 'order'; }).concat(ex.filter(function (e) { return e[1] === 'order'; }));
        var meta = {};
        if (ex.length) meta.keep = ex;
        if (opts.indent != null && opts.indent !== 2) meta.indent = opts.indent;
        if (opts.newline === false) meta.newline = false;
        return text(Object.keys(meta).length ? ['# exact: what Markdown can\'t show, so the JSON comes back byte for byte', 'exact: ' + JSON.stringify(meta)] : null);
    }

    function fromMarkdown(text) {
        var r = parse(text), meta = r.exact || {};
        var c = apply(r.content, meta.keep);
        var kind = r.kind === 'offer' || r.kind === 'product' ? r.kind : (c.map || c.prices ? 'offer' : 'product');
        if (r.kind != null && r.kind !== kind) r.errors.push({ line: 1, message: 'kind is "offer" or "product"' });
        return { content: c, kind: kind, lang: r.lang || 'en', indent: meta.indent != null ? meta.indent : 2, newline: meta.newline !== false, errors: r.errors };
    }

    var api = { version: '1', toMarkdown: toMarkdown, fromMarkdown: fromMarkdown, SECTIONS: SECTIONS };
    if (typeof module === 'object' && module.exports) module.exports = api;
    else root.CarinoBrochureMd = api;
})(typeof window !== 'undefined' ? window : this);
