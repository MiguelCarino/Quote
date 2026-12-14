#!/usr/bin/env python3
"""Write the parity fixtures for tests/brochure.test.js from the Python builders.

    python3 -B tools/brochure-fixtures.py

Reads (never writes) the sibling repos: ../Brochures (build.py, offers/build.py and
their content), ../Branding (the document template), ../Topo (its icon tables) and the
projects' marks. The
fixtures are the inputs, the HTML the Python builders make of them, and what
check() and width() say about a set of cases, so the JS generator
(carino-brochure.js) is held to the same output without Python on the test machine.
Run it again whenever Brochures changes a builder.
"""
import importlib.util
import json
import random
import shutil
import sys
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent.parent
FLEET = HERE.parent
BRO = FLEET / "Brochures"
OUT = HERE / "tests" / "brochure"
sys.path.insert(0, str(BRO))
import build  # noqa: E402

spec = importlib.util.spec_from_file_location("offers_build", BRO / "offers" / "build.py")
offers = importlib.util.module_from_spec(spec)
spec.loader.exec_module(offers)

OUT.mkdir(parents=True, exist_ok=True)
style, carino_mark = build.template_parts()
manifest = {"products": [], "offers": []}


def product_mark_file(c):
    d = FLEET / c.get("dir", "")
    cands = []
    if c.get("dir"):
        if c.get("mark"):
            cands.append(d / c["mark"])
        cands += [d / "logo.svg", d.parent / "logo.svg"]
    cands.append(build.MARKS / f"{c['slug']}.svg")
    return next((p for p in cands if p.is_file()), None)


def keep_mark(c, name):
    p = product_mark_file(c)
    if p:
        shutil.copyfile(p, OUT / name)
        return name
    return None


# Product pages: English, Japanese (width limits) and Russian (Cyrillic fonts).
for lang, src in (("en", BRO / "content" / "quote.json"), ("ja", BRO / "content" / "ja" / "topo.json"),
                  ("ru", BRO / "content" / "ru" / "topo.json"), ("es", BRO / "content" / "es" / "topo.json")):
    c = json.loads(src.read_text(encoding="utf-8"))
    base = f"{c['slug']}.{lang}"
    shutil.copyfile(src, OUT / f"{base}.json")
    (OUT / f"{base}.html").write_text(build.page(c, style, carino_mark, lang), encoding="utf-8")
    manifest["products"].append({"name": base, "lang": lang, "mark": keep_mark(c, f"{c['slug']}.mark.svg"),
                                 "problems": build.check(c, lang)})

# Offers, built the way offers/build.py main() builds them.
for f in sorted((BRO / "offers").glob("*.json")):
    if f.name.endswith(".topo.json"):
        continue
    slug, lang = f.stem.rsplit(".", 1)
    c = json.loads(f.read_text(encoding="utf-8"))
    labels = dict(build.LABELS)
    build.LABELS[lang] = offers.LABELS[lang]
    out = build.page(c, style, carino_mark, lang)
    doc = offers.LABELS[lang]["doc"]
    total = 1 + ("map" in c) + ("prices" in c)
    extra, h2, n = "", 4, 2
    files = {}
    if "map" in c:
        extra += offers.map_page(c, carino_mark, doc, h2, n, total)
        h2, n = h2 + 1, n + 1
        if c["map"].get("topo"):
            shutil.copyfile(BRO / "offers" / c["map"]["topo"], OUT / c["map"]["topo"])
            files[c["map"]["topo"]] = c["map"]["topo"]
            tj = c["map"]["topo"].replace(".svg", ".json")
            if (BRO / "offers" / tj).is_file():
                shutil.copyfile(BRO / "offers" / tj, OUT / tj)
    if "prices" in c:
        extra += offers.price_page(c, carino_mark, doc, h2, n, total)
    out = out.replace("</style>", offers.MAP_CSS + offers.PRICE_CSS + "</style>", 1)
    out = out.replace("<span>1 / 1</span>", f"<span>1 / {total}</span>")
    out = out.replace("</body>", extra + "</body>")
    build.LABELS.clear()
    build.LABELS.update(labels)
    shutil.copyfile(f, OUT / f.name)
    (OUT / f"{slug}.{lang}.html").write_text(out, encoding="utf-8")
    manifest["offers"].append({"name": f"{slug}.{lang}", "lang": lang, "mark": keep_mark(c, f"{slug}.mark.svg"),
                               "files": files, "problems": build.check(c, lang)})

# check(): a set of broken cases, each with what build.check() says about it.
base = json.loads((BRO / "content" / "quote.json").read_text(encoding="utf-8"))
ja = json.loads((BRO / "content" / "ja" / "topo.json").read_text(encoding="utf-8"))


def variant(c, **kw):
    c = json.loads(json.dumps(c))
    for k, v in kw.items():
        if callable(v):
            v(c)
        else:
            c[k] = v
    return c


cases = [
    ("en", base),
    ("en", variant(base, kicker="K" * 41, headline="H" * 57, lede="L" * 241, note="N" * 231)),
    ("en", variant(base, x=lambda c: c["facts"].append({"l": "a", "v": "b", "s": "c"}))),
    ("en", variant(base, x=lambda c: c.pop("audience"))),
    ("en", variant(base, x=lambda c: c.pop("note"))),
    ("en", variant(base, x=lambda c: c["facts"][1].update(l="L" * 15, v="V" * 15, s="S" * 31))),
    ("en", variant(base, x=lambda c: c["features"][5].update(t="T" * 27, d="D" * 116))),
    ("en", variant(base, x=lambda c: c["steps"][0].update(t="ステップ" * 7, d="d" * 101))),
    ("en", variant(base, x=lambda c: c["audience"].__setitem__(2, "a" * 91))),
    ("en", variant(base, lede="Arrow → here")),
    ("en", variant(base, note="Narrow space")),
    ("en", variant(base, headline="😀" * 56)),
    ("en", variant(base, headline="😀" * 57)),
    ("ja", ja),
    ("ja", variant(ja, kicker="ネットワーク・ウェブツール" * 2, headline="ab" * 30, lede="あ" * 120 + "abcdefghij",
                   note="x" * 204)),
    ("ja", variant(ja, x=lambda c: c["facts"][0].update(l="ABCDEFGHIJKLMN", v="値" * 8, s="説明" * 7 + "a"))),
    ("ja", variant(ja, x=lambda c: c["audience"].__setitem__(0, "あ" * 40 + "abcdefghijk"))),
]
check_cases = [{"lang": lang, "content": c, "problems": build.check(c, lang)} for lang, c in cases]

# width(): random mixes of full-width and narrow characters, to hold the rounding to Python's.
rnd = random.Random(20261214)
alphabet = "あいうえおカキクケコ漢字表示、。ーabcdefgXYZ0123 .,-ÁéñПр"
widths = []
for _ in range(600):
    s = "".join(rnd.choice(alphabet) for _ in range(rnd.randint(0, 140)))
    widths.append([s, build.width(s, "ja"), build.width(s, "en")])

# Topo's icon tables (device kinds and group kinds), for the map drawn from a Topo link.
import re  # noqa: E402
ui = (FLEET / "Topo" / "js" / "ui.js").read_text(encoding="utf-8")
gm = (FLEET / "Topo" / "js" / "groupmap.js").read_text(encoding="utf-8")
device = dict(re.findall(r"^\s*(\w+): '(.*?)',?$", re.search(r"const iconPaths = \{(.*?)\n\};", ui, re.S).group(1), re.M))
group = dict(re.findall(r"^\s*(\w+): '(.*?)',?$", re.search(r"const GROUP_KIND_ICONS = \{(.*?)\n\};", gm, re.S).group(1), re.M))
(OUT / "topo-icons.json").write_text(json.dumps({"device": device, "group": group}, indent=1) + "\n", encoding="utf-8")

(OUT / "manifest.json").write_text(json.dumps({**manifest, "check": check_cases, "widths": widths},
                                              ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(f"wrote {len(manifest['products'])} product and {len(manifest['offers'])} offer fixtures, "
      f"{len(check_cases)} check cases and {len(widths)} widths to {OUT.relative_to(HERE)}")
