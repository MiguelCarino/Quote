# Quote
A general quotation template to make simple quotes.
https://quote.carino.systems
![image](https://github.com/user-attachments/assets/e7dac471-e41c-4077-9af0-b2cbe3f95f1c)

![Quote](screenshot.webp)

## The workspace

On a wide screen the editor sits on the left and the live quotation on the right. The editor starts with
**Quote details** (client, quote number, valid until), then the **Items** (each with its category's icon,
quantity × unit price and amount; a row opens it for editing, its ⋮ menu edits, duplicates or removes it, with
Undo), **Add item** and **Browse catalog**, and three sections that open on demand: **Currency and tax** (quote
currency, VAT, the exchange rates, lock and manual rates), **Branding and layout** (issuer name, website and
logo, kept in this browser) and **Terms and extras** (payment terms, disclaimer and QR code). The total with VAT
stays in view at the foot of the editor.

The preview draws the quotation as the files are drawn: a white A4 sheet with the issuer and *Quotation* at the
top, bill-to and dates, the items, the totals in a dark block, and the payment terms. Zoom it, fit it to the
width or expand it to the whole window; dashed lines mark roughly where A4 pages fall (the PDF lays out its own
pages, with the table head repeated and `n / N` at the foot).

At 900px and narrower the editor and the preview are one view at a time, switched by **Edit · Preview · Export**
along the bottom; Export opens as a sheet and closing it returns to the view it came from. The header's ⋯ menu
holds the Catalog and Brochure, the price list, Load config, Start, the theme, the language and About.

**Settings** (the gear) holds the theme, the language, Load config, *Download a copy* (the draft as a `.json` file
that Load config opens again) and, set apart, **Reset All**. A draft is saved in this browser on every change, and
nothing is shown when that works; if the browser refuses (storage full or blocked), a *Not saved* button and a
notice in the editor say so and offer *Download a copy*.

**Try example** (on an empty quote) shows a filled-in example, labelled as one. It is never saved: *Exit example*
puts the draft from before it back exactly as it was.

## Start screen

A visitor's very first visit opens with three choices: **Make a quote** (the Carino shop's catalog, with its
current prices, in the catalog browser), **Edit or import the catalog** (the catalog editor on a copy of the shop's
items, or its *Import & share* tab to import a file or connect a published catalog by URL) and **Prepare a
brochure** (the [brochure editor](#brochure-editor)). It is shown once: not when something is already saved in this
browser, and not when a link already says what to open (`?catalog=…`, a brochure's prices). Settings (the gear) › *Start*, or
⋯ › *Start* on a phone, brings it back.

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

**Edit your own:** the *Catalog* tab, Settings › *Edit catalog* (or ✎ in the catalog browser). Edit the rows in place, or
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

## Brochure editor

[`brochure.html`](https://quote.carino.systems/brochure.html) (*Brochure* in the top bar) writes Carino's
one-page Letter brochures: a **product brochure** (`content/<slug>.json` in the Brochures repo) or a
**service offer** (`offers/<slug>.<lang>.json`) with an optional map page and price page. It opens and saves
the same JSON the Brochures repo builds from. A file that is opened and saved again comes back byte for byte,
and keys the editor doesn't know are kept.

- **One generator.** The pages are drawn by `carino-brochure.js`, which writes the same HTML as Brochures'
  `build.py` and `offers/build.py` and checks content with the same `check()`. Its canonical copy is
  `Branding/carino-brochure.js`; `Carino-Systems/propagate.sh` copies it here with the document template it
  styles pages from (`documents/plantilla-documento-blanco.html` and `documents/fonts/`). Don't edit the
  copies.
- **Limits and fit.** Each field shows its count against the limit `build.py` checks (Japanese counts by
  width). Facts, features, steps and audience can be added, removed and reordered. `build.py`
  wants 4, 6, 3 and 3: another count is allowed, shown in red in the section's header and named by the check. The preview shows the white, black and blue themes, and the fit check measures each one the way
  Brochures' `render.mjs` does: content ends above the bottom band (or the footer) and nothing is wider than
  the page. When text doesn't fit, it names the fields to shorten, and about how many characters free a line.
  Type is never made smaller to make text fit.
- **The map** is a [Carino Topo](https://topo.carino.systems) drawing, given in one of three ways. The page
  uses the first one it has:
  1. **Topo's SVG export** (File › Export › SVG in Topo), kept beside the content as the `map.topo` file. It is
     cropped to the drawing the way Brochures' `offers/topo_export.py` crops it. The Topo document
     (`<slug>.topo.json`) can go with it. This is the only form Brochures' Python builder reads.
  2. **A picture** (PNG, JPEG, WebP or SVG): `map.image`, kept in the browser as a `data:` URL. Each picture can
     be up to about 1 MB.
  3. **A Topo link, unprotected** (`topo.carino.systems/#~…`, made in Topo's share dialog with the lock off):
     `map.url`. The network rides in the link's fragment, so it is read in the browser and nothing is fetched.
     The editor draws it the way Topo's export does, with Topo's icons, cables inked by medium, and group
     frames placed where Topo puts them. A protected link (`#e~…`) needs its passphrase in Topo, so it's
     refused with a note to share it again with the lock off.

  The legend and the scenarios are edited here. To change the drawing, change it in Topo.
- **Prices** are typed, or picked from a Quote catalog (*My catalog*, the published one, or the Carino
  shop's) with *From a catalog…*. A picked row carries the catalog stamp quote items carry, as a fifth element
  that `offers/build.py` ignores: `["Name", "Description", "1,500", "per visit", {"cat": {"key", "label", "rev",
  "date"}, "price", "currency", "link"}]`, and `"vatIncluded": true` when the catalog's price has VAT in it. The price
  column prints MXN, so a row priced in another currency is flagged. *Start a quote from the prices* opens Quote with one item per row.
- **Files.** Everything is saved in this browser as you type (File › the list of brochures). Save JSON gives
  the content file, and Save map SVG the map file beside it. Export › *PDF* and *HTML file* go through
  `CarinoPdf.download`, at Letter size from the template's `@page`. The PDF is a picture of each page, so its
  text can't be selected; Export › *Print / Save as PDF* (Chrome or Edge, margins none, background graphics
  on) gives a PDF with real text.
- **Quick templates.** File › *New from template…* (or *Start from a template* on the empty page) opens a
  whole brochure with sample wording that passes `check()` and fits its pages in the three themes. The
  templates live in `brochure-templates.js`:

  | Template | Kind | Languages |
  |---|---|---|
  | Carino app | product page | en, es, pt-BR, ja, ru |
  | Self-hosted service | offer: map (office network) and prices | en, es |
  | Medical imaging | offer: map (Carino DICOM at every site) and prices | es, en |
  | Equipment and installation | offer: prices only | en, es |
  | Support plans | offer: prices only (Basic, Standard, Priority) | en, es |

  Offers come in English and Spanish only, because their page labels and the price page's headings exist
  only in those two. A template opened in a language it lacks opens in English, and the editor says so. A
  template's network becomes an unprotected Topo link (`map.url`), so it opens in Topo to be redrawn. Fields
  still holding sample text are tagged *sample*, and the fit bar counts them. File › *Save as template…*
  keeps the open brochure as one of *My templates*, in this browser only.
- **Markdown.** The *Markdown* tab shows the whole brochure as one Markdown file (`carino-brochure-md.js`).
  Typing there changes the brochure as soon as the text reads without mistakes; until then the mistakes are
  listed by line and the page keeps the last good version. File › *Save Markdown* writes it, and File ›
  *Open* reads a `.md` file back. The shape:

  ```markdown
  ---
  kind: offer
  lang: en
  slug: support-plans
  name: Support plans
  domain: carino.systems
  kicker: Support plans · Month to month
  ---

  # The headline

  The lede: the paragraph under the headline.

  ## Facts

  | Label | Value | Detail |
  |---|---|---|
  | Plans | Three | Basic, Standard, Priority |

  ## Features

  - **Monitoring**: We watch your servers…

  ## Steps

  1. **Review**: We list your equipment…

  ## Audience

  - Offices with no IT person…

  ## Note

  The bottom band.

  ## Prices: Plans

  The intro paragraph.

  ### Basic

  | Concept | Description | Each month | Unit |
  |---|---|---|---|
  | Basic plan | Monitoring, monthly updates… | 1,200 | per office |

  Notes:
  - Unused hours do not carry over.

  ## Map: How your office connects

  The intro paragraph.

  ![Topo link](https://topo.carino.systems/#~…)

  - **A normal day**: Everyone works on the server…

  Legend:
  - solid #94a3b8 Network cable
  ```

  The section names (`Facts`, `Features`, `Steps`, `Audience`, `Note`, `Prices:`, `Map:`) are English in
  every brochure language; the text under them is in any. The price table's third heading is the price
  column's heading. The map takes `![Topo SVG](file)`, `![Picture](file)` and `![Topo link](url)`. What
  Markdown can't show (a price row's catalog stamp, keys the format doesn't know, a line break inside a field,
  the key order, the JSON's indent) rides in the front matter's `exact:` line, so JSON → Markdown → JSON gives
  back what Save JSON would have written. Each entry there carries the text it was written against and is
  dropped once that text is edited, so an edit always wins. Brochures' Python builders read the JSON only.
- **Nothing leaves the device.** The one exception is *Refresh* in the catalog picker, which reads
  `shop.carino.systems/catalog.json` when you press it.

`node --test tests/*.test.js` also round-trips every fixture and template through Markdown, checks the
Markdown's error reports and the LibreJS labels, checks every template (`check()`, counts, rendering, translations), and holds `carino-brochure.js` to the HTML and `check()` results the Python
builders wrote for `tests/brochure/` (a product page in English, Spanish, Japanese and Russian, and the
`continuidad-imagen` offer with its map and prices). It also checks the link decoding and the drawing, and that the
icon tables are Topo's (`tests/brochure/topo-icons.json`). When a Brochures builder changes, regenerate them with
`python3 -B tools/brochure-fixtures.py` (it only reads `../Brochures`, `../Branding` and the projects' marks).

## Dependencies per platform

Use: any current browser, nothing to install. Preview locally with `python3 -m http.server` in this folder.
Tests: Node.js 20+, `node --test tests/*.test.js`, no browser (Fedora `sudo dnf install nodejs`,
Debian/Ubuntu `sudo apt install nodejs`, Mac `brew install node`, Windows `winget install --id OpenJS.NodeJS.LTS`).

## Licensing

**GNU LibreJS.** [`jslicense.html`](jslicense.html) lists every script Quote runs, with its licence and source,
as [JavaScript License Web Labels](https://www.gnu.org/software/librejs/free-your-javascript.html); each page
links to it with `rel="jslicense"`, and each inline script carries `@license` / `@license-end` comments. The page
is generated: Carino-Systems/baseline/apply.py writes it for every Carino site, with the shared `carino-*.js` files
under their canonical repository's licence (Branding's are MIT) and each library under its own. A new script
means running `apply.py --write` in the same commit (`tests/librejs.test.js` fails otherwise).

**Mine — GNU Affero General Public License v3.0 or later.** Everything in this
repository *except* the paths listed below. Copyright © 2026 Miguel Carino.
Full terms in [LICENSE](LICENSE).

**Not mine.** The files below are third-party works redistributed here. This
project's licence does not cover them and could not: they are not mine to
relicense. Each keeps its own terms, and each carries its own notice.

| Path | What it is | Licence | Notice |
| --- | --- | --- | --- |
| [`fonts/`](fonts/) | IBM Plex Mono, IBM Plex Sans, Noto Sans JP, Red Hat Display | SIL OFL 1.1 | [`fonts/OFL.txt`](fonts/OFL.txt) |
| [`documents/fonts/`](documents/fonts/) | IBM Plex Mono, IBM Plex Sans, Red Hat Display (the brochure template's) | SIL OFL 1.1 | [`documents/fonts/OFL.txt`](documents/fonts/OFL.txt) |
| [`vendor/`](vendor/) | third-party JavaScript | per package — see the notice | [`vendor/README.md`](vendor/README.md) |
| [`carino-html2canvas.js`](carino-html2canvas.js) | html2canvas 1.4.1 (Niklas von Hertzen), with Microsoft's tslib helpers inside, as Branding ships it for `carino-pdf.js` | MIT (tslib: 0BSD) | the header of the file |

Those files travel with any fork, mirror or repackaging of this repository, and
their notices must travel with them.
