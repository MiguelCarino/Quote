// HTML versions of Quote's two PDFs: the quote (Export › PDF) and a catalog's price list.
//
// The PDFs are drawn with jsPDF + AutoTable in index.html (buildPDF, buildCatalogPDF). Both the
// PDF and the HTML are made from the same plain model (quoteData(), catalogData(cat) in
// index.html: every string already formatted and translated), so the two files say the same
// thing: header, issuer's tax block, table, totals, rates line, catalog revision, disclaimer, QR.
// The HTML copies the PDF's look: A4 with the same margins, the same layout and type sizes in pt
// (the quote: quotation sheet; the price list: gold head, striped rows); on paper it prints as the PDF does.
//
// The file stands alone: one <style>, no script, no linked file, the logo and the QR written in
// as data: URLs, so it opens offline and CarinoPdf.htmlFile() hands it back byte for byte.
// Text is the system's (Noto Sans JP when installed, else Helvetica/Arial): the PDF's embedded
// Noto Sans JP is 2.7 MB and is not written into every HTML file.
//
//   QuoteReport.quoteHtml(model)      -> string   model: see quoteData() in index.html
//   QuoteReport.priceListHtml(model)  -> string   model: see catalogData() in index.html
//   QuoteReport.SHEET_PX               the sheet's width on screen, margins included (preview scaling)
(function (root) {
  'use strict';

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // A string inside a CSS "…" (the price list's page footer): no quote, backslash, line break or "<".
  const cssStr = s => '"' + String(s == null ? '' : s).replace(/[\\"<\n\r]/g, c => '\\' + c.charCodeAt(0).toString(16) + ' ') + '"';
  // Only pictures already inside the page (the logo, the QR) are written in; never an address.
  const dataImg = s => (typeof s === 'string' && /^data:image\/(png|jpe?g|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(s) ? s : '');
  const httpLink = s => (typeof s === 'string' && /^https?:\/\//i.test(s.trim()) ? s.trim() : '');

  const SHEET_PX = 826;   // 210 mm at 96 dpi (794 px) + 16 px either side

  // jsPDF / AutoTable values, so the HTML reads like the PDF: gold head (234,179,8) on near-black,
  // body text 80 grey, every other body row 245 grey (from the first), foot 245 with (31,41,55).
  const CSS = `
@page { size: A4; margin: 12mm 14mm 14mm 14mm; }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
body { margin: 0; color: #000; font-family: "Noto Sans JP", "Noto Sans", "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 10pt; line-height: 1.25; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
@media screen {
  html { background: #d6d8dc; }
  body { width: 210mm; min-height: 297mm; margin: 16px auto; padding: 12mm 14mm 14mm; background: #fff; box-shadow: 0 1px 6px rgba(0,0,0,.28); }
}
.q-head { position: relative; min-height: 28mm; padding-right: 32mm; }
.q-logo { position: absolute; top: 0; right: 2mm; width: 26mm; height: auto; }
.q-org { margin: 0; padding-top: 2.4mm; font-size: 16pt; font-weight: normal; line-height: 1.2; overflow-wrap: anywhere; }
.q-lines { margin: 2mm 0 0; padding: 0; list-style: none; font-size: 10pt; line-height: 6mm; }
.q-sub { margin: 2.4mm 0 0; font-size: 12pt; font-weight: normal; }
.q-meta { margin: 1.6mm 0 0; font-size: 9pt; color: #5a5a5a; }
.q-fiscal { margin: 1mm 0 0; max-width: 150mm; font-size: 8pt; line-height: 4.5mm; overflow-wrap: anywhere; }
.q-meta + .q-fiscal { color: #5a5a5a; }
table { width: 100%; margin-top: 5mm; border-collapse: collapse; font-size: 9pt; color: #505050; }
th, td { padding: 1.76mm; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
thead th { background: #eab308; color: #050505; font-weight: bold; }
tbody tr.odd > td { background: #f5f5f5; }
tfoot td { background: #f5f5f5; color: #1f2937; font-weight: bold; }
tfoot td.r, td.r, th.r { text-align: right; }
tfoot tr.total td { font-weight: bold; }
td.link a { color: #0000ff; text-decoration: none; word-break: break-all; }
td.qty { white-space: nowrap; }
td.money { white-space: nowrap; }
td.desc { white-space: pre-line; }
tr { break-inside: avoid; page-break-inside: avoid; }
thead { display: table-header-group; }
.pl th, .pl td { padding: 2.2mm; }
.pl .c-desc { width: 112mm; }
.pl .c-prov { width: 30mm; }
.pl td.prov { color: #5a5a5a; }
.pl td.price { text-align: right; }
.pl tr.cat > td { background: #f5f5f5; color: #a16207; font-size: 10pt; }
.pl .note { display: block; }
.q-after { display: flex; align-items: flex-start; gap: 6mm; margin-top: 6mm; break-inside: avoid; page-break-inside: avoid; }
.q-notes { flex: 1; min-width: 0; margin: 0; font-size: 8pt; line-height: 4mm; color: #5a5a5a; }
.q-notes p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.q-qr { flex: none; width: 34mm; margin: -2mm 0 0; text-align: center; }
.q-qr a { display: inline-block; }
.q-qr img { display: block; width: 28mm; height: 28mm; margin: 0 auto; }
.q-qr figcaption { margin-top: 1mm; font-size: 7pt; line-height: 3mm; color: #5a5a5a; overflow-wrap: anywhere; }
`;

  function page(o, body, extraCss) {
    return '<!DOCTYPE html>\n<html lang="' + esc(o.lang || 'en') + '">\n<head>\n<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<meta name="generator" content="Carino Quote">\n' +
      '<title>' + esc(o.title || '') + '</title>\n<style>' + CSS + (extraCss || '') + '</style>\n</head>\n<body>\n' +
      body + '</body>\n</html>\n';
  }

  function logo(o) {
    const src = o.logo && dataImg(o.logo.src);
    return src ? '<img class="q-logo" src="' + esc(src) + '" alt="' + esc(o.logoAlt || 'Logo') + '">' : '';
  }

  // The notes under the table, and the QR beside them, as in the PDF (QR 28 mm at the right).
  function after(o) {
    const notes = (o.notes || []).filter(Boolean);
    const qr = o.qr && dataImg(o.qr.src) ? o.qr : null;
    if (!notes.length && !qr) return '';
    let h = '<div class="q-after">';
    h += '<div class="q-notes">' + notes.map(n => '<p>' + esc(n) + '</p>').join('') + '</div>';
    if (qr) {
      const href = httpLink(qr.url);
      const img = '<img src="' + esc(qr.src) + '" alt="QR">';
      h += '<figure class="q-qr">' + (href ? '<a href="' + esc(href) + '">' + img + '</a>' : img) +
        (qr.caption ? '<figcaption>' + esc(qr.caption) + '</figcaption>' : '') + '</figure>';
    }
    return h + '</div>\n';
  }

  // The quotation sheet, as the PDF draws it (buildPDF in index.html): a thin gold rule at the top,
  // the issuer on the left and "Quotation" with its number on the right, bill-to and dates, a grey
  // column head repeated on every printed page, a hairline under each row, the totals kept together
  // with a dark total block (its border keeps it when a browser prints without backgrounds), payment
  // terms, then the notes and QR. Scoped under .qd so the price list keeps its own look.
  const QUOTE_CSS = `
.qd { border-top: 2.2mm solid #eab308; margin: -12mm -14mm 0; padding: 8mm 14mm 0; color: #111113; }
@media print { .qd { margin-top: -12mm; } }
.qd-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 8mm; padding-bottom: 6mm; border-bottom: 0.3mm solid #e4e4e7; }
.qd-issuer { display: flex; align-items: center; gap: 4mm; min-width: 0; }
.qd .q-logo { position: static; width: auto; max-width: 30mm; height: 14mm; object-fit: contain; }
.qd .q-org { padding: 0; font-size: 17pt; font-weight: bold; }
.qd-doc { text-align: right; flex: none; }
.qd-title { font-size: 20pt; font-weight: bold; line-height: 1.1; }
.qd-no { margin-top: 2mm; font-size: 10pt; color: #5f6368; }
.qd .q-fiscal { color: #5f6368; }
.qd-parties { display: flex; justify-content: space-between; gap: 10mm; margin: 7mm 0 6mm; }
.qd-bill span { display: block; font-size: 7.5pt; letter-spacing: 0.12em; text-transform: uppercase; color: #5f6368; }
.qd-bill strong { display: block; margin-top: 1.5mm; font-size: 13pt; overflow-wrap: anywhere; }
.qd-dates { display: grid; grid-template-columns: auto auto; gap: 1.5mm 10mm; margin: 0; font-size: 9.5pt; }
.qd-dates dt { color: #5f6368; }
.qd-dates dd { margin: 0; text-align: right; white-space: nowrap; }
.qd-t { margin-top: 0; color: #111113; font-size: 9.5pt; }
.qd-t thead th { background: #f3f4f6; color: #111113; font-weight: bold; padding: 2.6mm 3.5mm; }
.qd-t td { padding: 3.5mm; border-bottom: 0.3mm solid #e4e4e7; }
.qd-t .c { text-align: center; width: 16mm; }
.qd-t .r { text-align: right; width: 32mm; white-space: nowrap; }
.qd-t .sub { display: block; margin-top: 1mm; font-size: 8.3pt; color: #5f6368; white-space: pre-line; }
.qd-t .sub a { color: #a16207; text-decoration: none; }
.qd-t .amt { font-weight: bold; }
.qd-totals { margin: 4mm 0 0 auto; width: 76mm; break-inside: avoid; page-break-inside: avoid; font-size: 9.5pt; }
.qd-totals .row { display: flex; justify-content: space-between; padding: 1.5mm 3.5mm; }
.qd-totals .row span:first-child { color: #5f6368; }
.qd-total { display: flex; justify-content: space-between; align-items: baseline; gap: 4mm; margin-top: 2mm; padding: 3.5mm; border: 0.4mm solid #111113; border-radius: 1mm; background: #111113; color: #fff; }
.qd-total strong { color: #eab308; font-size: 13pt; white-space: nowrap; }
.qd-terms { margin-top: 8mm; break-inside: avoid; page-break-inside: avoid; }
.qd-terms h2 { margin: 0 0 1.5mm; font-size: 10pt; }
.qd-terms p { margin: 0; color: #5f6368; white-space: pre-line; overflow-wrap: anywhere; }
.qd-foot { margin-top: 10mm; padding-top: 3mm; border-top: 0.3mm solid #e4e4e7; font-size: 8.5pt; font-weight: bold; }
`;

  // model: see quoteData() in index.html: { lang, title, org, logo: { src } | null, logoAlt, docTitle, number,
  //          billTo: { label, name } | null, dates: [[label, value]], lines: [string] (older models), fiscal,
  //          cols: [4 labels], rows: [[qty, description, provider, link, unit, amount]], details: [{ note, orig }],
  //          linkLabel, foot: [{ label, value, bold }], terms: { label, text } | null, site, notes: [string],
  //          qr: { src, url, caption } | null }
  function quoteHtml(o) {
    o = o || {};
    const head = o.head || [];
    const cols = o.cols || [head[1], head[0], head[4], head[5]];
    let h = '<div class="qd">\n<header class="qd-head"><div class="qd-issuer">' + logo(o) + '<h1 class="q-org">' + esc(o.org) + '</h1></div>' +
      '<div class="qd-doc"><div class="qd-title">' + esc(o.docTitle || 'Quotation') + '</div>' + (o.number ? '<div class="qd-no">' + esc(o.number) + '</div>' : '') + '</div></header>\n';
    if (o.fiscal) h += '<p class="q-fiscal">' + esc(o.fiscal) + '</p>\n';
    if (o.billTo || o.dates) {
      h += '<section class="qd-parties"><div class="qd-bill">' + (o.billTo ? '<span>' + esc(o.billTo.label) + '</span><strong>' + esc(o.billTo.name) + '</strong>' : '') + '</div>' +
        '<dl class="qd-dates">' + (o.dates || []).map(d => '<dt>' + esc(d[0]) + '</dt><dd>' + esc(d[1]) + '</dd>').join('') + '</dl></section>\n';
    } else {
      h += '<ul class="q-lines">' + (o.lines || []).map(l => '<li>' + esc(l) + '</li>').join('') + '</ul>\n';
    }
    h += '<table class="qd-t">\n<thead><tr><th>' + esc(cols[0]) + '</th><th class="c">' + esc(cols[1]) + '</th><th class="r">' + esc(cols[2]) + '</th><th class="r">' + esc(cols[3]) + '</th></tr></thead>\n<tbody>\n';
    (o.rows || []).forEach((r, i) => {
      const d = (o.details || [])[i] || {}, link = httpLink(r[3]);
      const by = [r[2] ? esc(r[2]) : '', link ? '<a href="' + esc(link) + '">' + esc(o.linkLabel ? o.linkLabel + ' ↗' : link) + '</a>' : ''].filter(Boolean).join(' · ');
      h += '<tr><td class="desc">' + esc(r[1]) + (d.note ? '<span class="sub">' + esc(d.note) + '</span>' : '') + (by ? '<span class="sub">' + by + '</span>' : '') + '</td>' +
        '<td class="c">' + esc(r[0]) + '</td><td class="r">' + esc(r[4]) + (d.orig ? '<span class="sub">' + esc(d.orig) + '</span>' : '') + '</td>' +
        '<td class="r amt">' + esc(r[5]) + '</td></tr>\n';
    });
    h += '</tbody>\n</table>\n<div class="qd-totals">';
    (o.foot || []).forEach(f => {
      h += f.bold ? '<div class="qd-total"><span>' + esc(f.label) + '</span><strong>' + esc(f.value) + '</strong></div>'
        : '<div class="row"><span>' + esc(f.label) + '</span><span>' + esc(f.value) + '</span></div>';
    });
    h += '</div>\n';
    if (o.terms && o.terms.text) h += '<section class="qd-terms"><h2>' + esc(o.terms.label) + '</h2><p>' + esc(o.terms.text) + '</p></section>\n';
    h += after(o);
    if (o.site) h += '<footer class="qd-foot">' + esc(o.site) + '</footer>\n';
    h += '</div>\n';
    // Page numbers, n / N, at the bottom right of every printed page, as in the PDF.
    return page(o, h, QUOTE_CSS + '@page { @bottom-right { content: counter(page) " / " counter(pages); font-size: 8pt; color: #5f6368; } }\n');
  }

  // model: { lang, title, org, logo, logoAlt, heading, meta, fiscal, head: [3 labels],
  //          groups: [{ name, items: [{ description, note, provider, price }] }],
  //          notes: [string], qr: { src, url, caption } | null, pageFoot: string }
  function priceListHtml(o) {
    o = o || {};
    const head = o.head || [];
    let h = '<header class="q-head">' + logo(o) + '<h1 class="q-org">' + esc(o.org) + '</h1>';
    h += '<h2 class="q-sub">' + esc(o.heading) + '</h2>';
    if (o.meta) h += '<p class="q-meta">' + esc(o.meta) + '</p>';
    if (o.fiscal) h += '<p class="q-fiscal">' + esc(o.fiscal) + '</p>';
    h += '</header>\n<table class="pl">\n<colgroup><col class="c-desc"><col class="c-prov"><col></colgroup>\n' +
      '<thead><tr><th>' + esc(head[0]) + '</th><th>' + esc(head[1]) + '</th><th class="r">' + esc(head[2]) + '</th></tr></thead>\n<tbody>\n';
    let n = 0;   // AutoTable stripes by body row, the category rows included
    (o.groups || []).forEach(g => {
      h += '<tr class="cat"><td colspan="3">' + esc(g.name) + '</td></tr>\n'; n++;
      (g.items || []).forEach(it => {
        h += '<tr' + (n % 2 === 0 ? ' class="odd"' : '') + '><td class="desc">' + esc(it.description) +
          (it.note ? '<span class="note">' + esc(it.note) + '</span>' : '') + '</td>' +
          '<td class="prov">' + esc(it.provider) + '</td><td class="price">' + esc(it.price) + '</td></tr>\n';
        n++;
      });
    });
    h += '</tbody>\n</table>\n' + after(o);
    // The PDF's page footer (catalog · revision · page number), 7 pt grey at the bottom right, on paper.
    const foot = o.pageFoot ? '@page { @bottom-right { content: ' + cssStr(o.pageFoot + ' · ') + ' counter(page); font-size: 7pt; color: #8c8c8c; } }\n' : '';
    return page(o, h, foot);
  }

  const api = { quoteHtml, priceListHtml, esc, SHEET_PX };
  root.QuoteReport = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
