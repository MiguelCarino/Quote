// The quote's arithmetic, in one place: the editor's item list and total, the white quotation, the
// Excel sheet, the PDF and HTML files and the email body all read it, so they can never disagree.
//
//   QuoteCalc.compute({ items, vatRate, target, rateOf }) -> {
//     lines: [{ item, qty, rate, rateKnown, netUnit, lineNet }],   netUnit and lineNet in the target currency
//     subtotal, vat, total, vatRate, target,
//     unknown: ['EUR', …]   currencies on the quote with no rate (counted at 1:1 until one is typed)
//   }
//
// An item's price is in its own currency; stripVat means the price already includes VAT, which is
// taken out (price / (1 + vat)) so every line is net. Amounts are not rounded here: the screen and
// the files show them with toFixed(2), as they always have, and the sums are of the unrounded lines.
(function (root) {
  'use strict';

  function compute(o) {
    o = o || {};
    const items = Array.isArray(o.items) ? o.items : [];
    const vatRate = +o.vatRate || 0;
    const target = o.target || '';
    const rateOf = typeof o.rateOf === 'function' ? o.rateOf : (a, b) => (a === b ? 1 : null);
    const unknown = [];
    let subtotal = 0;
    const lines = items.map(item => {
      const qty = +item.qty || 1;
      const cur = item.currency || target;
      const r = cur === target ? 1 : rateOf(cur, target);
      const rateKnown = r != null && isFinite(r) && r > 0;
      if (!rateKnown && !unknown.includes(cur)) unknown.push(cur);
      const rate = rateKnown ? +r : 1;
      const price = +item.price || 0;
      const netSrc = item.stripVat ? price / (1 + vatRate / 100) : price;
      const netUnit = netSrc * rate;
      const lineNet = netUnit * qty;
      subtotal += lineNet;
      return { item, qty, rate, rateKnown, netUnit, lineNet };
    });
    const vat = subtotal * (vatRate / 100);
    return { lines, subtotal, vat, total: subtotal + vat, vatRate, target, unknown };
  }

  // 1234.5 -> "1234.50": the one money format the quote has always used (files and screen alike).
  function money(n) { return (+n || 0).toFixed(2); }

  const api = { compute, money };
  root.QuoteCalc = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
