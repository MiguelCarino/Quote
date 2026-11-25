# Quote
A general quotation template to make simple quotes.
https://quote.carino.systems
![image](https://github.com/user-attachments/assets/e7dac471-e41c-4077-9af0-b2cbe3f95f1c)

![Quote](screenshot.webp)

## Catalogs

The catalog browser switches between the built-in catalogs (General, and Carino's Retina, PACS and
Infraestructura lines, also reachable as `?catalog=retina|pacs|infra`), **My catalog** and a
**published catalog**. Categories can be hidden from the browser; *DICOM & Medical Imaging* is hidden by
default.

**Carino shop** (`?catalog=shop`): Carino's licences, support plans, services and support hours as the
[Carino shop](https://shop.carino.systems) sells them, read from `https://shop.carino.systems/catalog.json`. Prices
are kept once, in the shop, and each item links to its page there. Quote reads it when it opens, when the tab
regains focus and every 5 minutes, and keeps the last good copy if the shop can't be reached; items already on a
quote never change. Its QR option **Buy online (Carino shop)** prints a link that fills a cart in the shop with the
quote's shop items and quantities (`/cart?add=…`): the customer pays there, at the shop's prices. A licence starts
as one month, like the catalog's monthly prices, and can be made a year in the cart. For work priced after a visit,
Carino makes an order in its console and the order's payment link goes in *Another link*.

**Edit your own:** Export › *Edit catalog* (or ✎ in the catalog browser). Edit the rows in place, or
import a `.json` or a spreadsheet saved as `.csv`, and *Save as my catalog*. It stays in this browser.
Export it as JSON or CSV at any time; the CSV round-trips through Excel or Google Sheets.

CSV columns: `category, description, provider, price, currency, vat_included, note, link`
(Spanish headers such as *categoría, descripción, precio, moneda, IVA incluido* work too; `,` `;` or tab).
An empty price means *quoted after a visit*.

**Publish one for a team** (the same model as [Desk](https://desk.carino.systems)): host the exported
JSON at an `https://` URL that sends `Access-Control-Allow-Origin` (GitHub Pages, S3, R2, any web
server), then connect it in the editor or hand people a link:

```
https://quote.carino.systems/?catalog=https://your-org.example.com/catalog.json
```

The link never applies silently: Quote names the host and asks once. It re-checks the file on every
load, when the tab regains focus and every 5 minutes (conditional requests when the host exposes
`ETag`/`Last-Modified`), keeps the last good copy if the host is down, and never changes items already
on a quote. Links in a catalog are kept only when they are `http(s)`.

A catalog can carry **defaults** for the quote (`"defaults": { "currency": "MXN", "vatRate": 16 }`, set
in the editor as *Quote defaults*). Picking the catalog applies them at once to an empty quote and asks
first when the quote already has items. Carino's three line catalogs default to MXN with 16 % IVA.

```jsonc
{ "appType": "carino_quote_catalog", "version": 1, "name": "Acme services", "revision": "4",
  "defaults": { "currency": "MXN", "vatRate": 16 },
  "hiddenCategories": ["Internal"], "disclaimer": "Prices before VAT.",
  "items": [ { "category": "Support", "description": "On-site visit", "price": 1500, "currency": "MXN",
               "vatIncluded": false, "note": "CDMX", "link": "https://example.com" } ] }
```

## Exchange rates and the disclaimer

Rates come from `carino-fx.js`, shared with [currency.carino.systems](https://currency.carino.systems):
the ECB reference rates through Frankfurter, with open.er-api.com for currencies the ECB does not publish
(COP, ARS, CLP, PEN…). On `*.carino.systems` the latest snapshot is shared between the sites through a
small cookie, so a rate fetched on one is reused by the other for six hours. In the rates box you can
type a rate by hand (for example the DOF *FIX* for USD in Mexico), and **lock** the rates on a quote so
it keeps the numbers it was priced with. When a quote mixes currencies, the rate used is printed under
the totals.

Every item added from a catalog remembers which catalog and revision it came from, and the quote prints
it under the totals (e.g. *Catálogo: Infraestructura · rev. 2026-10-28*), so a quote can always be traced
to the price list it was made from. Items typed by hand carry no stamp.

**Price list:** ⎙ *Price list* in the catalog browser, the editor or the Export menu prints the catalog as
a PDF, grouped by category, with its revision, the VAT note, its disclaimer and a QR to the live catalog
when it has a public link. **Hidden categories are left out entirely**, so the same catalog can carry
internal or not-yet-public lines without them reaching paper.

*Add a QR code* (off by default) prints a QR under the totals, in the PDF (clickable) and in the image
export: a link to the active catalog (a built-in one, or a published one; *My catalog* lives only in
the browser, so it has to be published first), to the organisation's website, or to any `https://` link,
with an optional caption.

*Add a disclaimer* (off by default) prints your own terms under the quote, in the PDF, the
spreadsheet and the e-mail, with one-click lines for validity, VAT, deposit and exchange rate.

**PDF preview:** every PDF (Export › PDF, Open in Files, the price list) opens in a preview first:
the pages of the very PDF about to be written, drawn from the PDF itself (`pdf-preview.js`, no PDF
viewer needed, so it works on phones too). Only the preview's own button saves or sends it; Close
discards it. `node --test tests/*.test.js` checks the preview reads back what the PDF holds.

**PDF or HTML:** the quote and the price list can also be saved as one standalone HTML file
(*File: PDF | HTML* in the preview, remembered by the browser). Both files are drawn from the same
model, so they carry the same header, tax block, table, totals, rates line, disclaimer and QR; the
HTML (`quote-report.js`) copies the PDF's A4 layout and prints like it, with the logo and QR written
in, no scripts and no linked files. Open in Files always sends the PDF.

## Dependencies per platform

Use: any current browser, nothing to install. Preview locally with `python3 -m http.server` in this folder.
Tests: Node.js 20+, `node --test tests/*.test.js`, no browser (Fedora `sudo dnf install nodejs`,
Debian/Ubuntu `sudo apt install nodejs`, Mac `brew install node`, Windows `winget install --id OpenJS.NodeJS.LTS`).

## Licensing

**Mine — GNU Affero General Public License v3.0 or later.** Everything in this
repository *except* the paths listed below. Copyright © 2026 Miguel Carino.
Full terms in [LICENSE](LICENSE).

**Not mine.** The files below are third-party works redistributed here. This
project's licence does not cover them and could not: they are not mine to
relicense. Each keeps its own terms, and each carries its own notice.

| Path | What it is | Licence | Notice |
| --- | --- | --- | --- |
| [`fonts/`](fonts/) | IBM Plex Mono, IBM Plex Sans, Noto Sans JP, Red Hat Display | SIL OFL 1.1 | [`fonts/OFL.txt`](fonts/OFL.txt) |
| [`vendor/`](vendor/) | third-party JavaScript | per package — see the notice | [`vendor/README.md`](vendor/README.md) |

Those files travel with any fork, mirror or repackaging of this repository, and
their notices must travel with them.
