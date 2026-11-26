#!/usr/bin/env python3
"""Parse the cached ABF pages in data/raw/ into compact JSON for the site.

    python3 -I scripts/build.py

Outputs (site/data/):
    tree.json            sections -> chapters -> headings, plus global footnote
    gir.json             Schedule 2 interpretation rules (HTML)
    ch/NN.json           chapter notes + full tariff rows for every heading
    tco/NN.json          TCOs for the chapter, keyed by 8-digit tariff code
    search-tariff.json   flat search records for tariff lines, headings, notes
    search-tco.json      flat search records for TCOs
"""
import html
import json
import os
import re
from html.parser import HTMLParser

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(HERE, "..", "data", "raw")
OUT = os.path.join(HERE, "..", "site", "data")
ZW = "​﻿ "
ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII",
         "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI"]


def read(name):
    p = os.path.join(RAW, name)
    return open(p, encoding="utf-8").read() if os.path.exists(p) else ""


def clean(s):
    s = html.unescape(s).replace("\u200b", "").replace("\ufeff", "").replace("\u00a0", " ")
    return re.sub(r"\s+", " ", s).strip()


def text_of(fragment):
    return clean(re.sub(r"<br\s*/?>", " ", re.sub(r"<[^>]+>", " ", fragment)))


def field(src, key):
    """Inner HTML of a SharePoint RichHtmlField div, e.g. key='rNotes'."""
    m = re.search(r'<div id="ctl00_PlaceHolderMain_' + key + r'__ControlWrapper_RichHtmlField"[^>]*>', src)
    if not m:
        return ""
    # walk nested divs to find the matching close
    i, depth = m.end(), 1
    for t in re.finditer(r"<(/?)div\b[^>]*>", src[i:]):
        depth += -1 if t.group(1) else 1
        if depth == 0:
            return src[i:i + t.start()]
    return src[i:]


# ---------------------------------------------------------------- tables
class TableParser(HTMLParser):
    """Collects every <table> as rows of cells: (tag, attrs, inner_html)."""

    def __init__(self):
        super().__init__(convert_charrefs=False)
        self.tables, self.depth = [], 0
        self.row = self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.depth += 1
            if self.depth == 1:
                self.tables.append([])
            return
        if self.depth != 1:
            return
        if tag == "tr":
            self.row = {"attrs": dict(attrs), "cells": []}
            self.tables[-1].append(self.row)
        elif tag in ("td", "th") and self.row is not None:
            self.cell = [tag, dict(attrs), []]
            self.row["cells"].append(self.cell)
        elif self.cell is not None:
            self.cell[2].append(self.get_starttag_text())

    def handle_endtag(self, tag):
        if tag == "table":
            self.depth -= 1
            return
        if self.depth != 1:
            return
        if tag in ("td", "th"):
            self.cell = None
        elif tag == "tr":
            self.row = None
        elif self.cell is not None:
            self.cell[2].append(f"</{tag}>")

    def handle_data(self, d):
        if self.cell is not None:
            self.cell[2].append(d)

    def handle_entityref(self, name):
        self.handle_data(f"&{name};")

    def handle_charref(self, name):
        self.handle_data(f"&#{name};")


def split_rate(cell_html):
    parts = re.split(r"<br\s*/?>", cell_html)
    out = []
    for p in parts:
        t = text_of(p)
        if not t:
            continue
        # "5% CA:Free" without <br> -> separate preference tokens
        out += [x.strip() for x in re.split(r"\s+(?=(?:[A-Z]{2,4}:|From \d))", t) if x.strip()]
    return out


def dash_level(desc):
    m = re.match(r"^[\s\-–—]+", desc)
    if not m:
        return 0, desc
    lead = m.group(0)
    return lead.count("-") + lead.count("–") + lead.count("—"), desc[m.end():].strip()


def norm_code(c):
    m = re.search(r"\d{4}(?:\.\d{1,2}){0,2}", text_of(c))
    return m.group(0) if m else ""


def parse_chapter_rows(src):
    """Return list of headings: {c, t, rows:[...]} for one chapter page."""
    tp = TableParser()
    tp.feed(src)
    headings, cur, line = [], None, None
    for table in tp.tables:
        for r in table:
            cells = r["cells"]
            if not cells or any("Reference" in "".join(c[2]) for c in cells[:1]):
                continue  # header row
            if re.match(r"\d{4}(?:\.\d|\b)", text_of("".join(cells[0][2]))) and len(cells) >= 4:
                code = norm_code("".join(cells[0][2]))
                rest = cells[1:]
                stat = text_of("".join(rest[0][2])) if len(rest) > 0 else ""
                unit = text_of("".join(rest[1][2])) if len(rest) > 1 else ""
                desc = text_of("".join(rest[2][2])) if len(rest) > 2 else ""
                rate = split_rate("".join(rest[3][2])) if len(rest) > 3 else []
                if not code:
                    continue
                th_raw = "".join(cells[0][2])
                op = re.search(r'title="[^"]*?Operative\s+([\d/]+)', th_raw)
                if re.fullmatch(r"\d{4}", code):
                    cur = {"c": code, "t": desc.rstrip(":").strip(), "rows": []}
                    if op:
                        cur["op"] = op.group(1)
                    headings.append(cur)
                    line = None
                    continue
                if cur is None or cur["c"] != code[:4]:
                    # heading with no subdivision: a single 8-digit line, e.g. 0205.00.00
                    cur = {"c": code[:4], "t": desc.rstrip(":").strip(), "rows": [], "single": 1}
                    headings.append(cur)
                lvl, d = dash_level(desc)
                line = {"c": code, "d": d, "l": max(lvl, 1)}
                if op:
                    line["op"] = op.group(1)
                if stat and stat != "..":
                    line["s"] = stat
                elif stat == "..":
                    line["s"] = ".."
                if unit:
                    line["u"] = unit
                if rate:
                    line["r"] = rate
                cur["rows"].append(line)
            elif line is not None and cur is not None:
                # statistical sub-row under a rowspanned tariff line
                vals = [text_of("".join(c[2])) for c in cells]
                stat = vals[0] if len(vals) > 0 else ""
                unit = vals[1] if len(vals) > 1 else ""
                desc = vals[2] if len(vals) > 2 else ""
                rate = split_rate("".join(cells[3][2])) if len(cells) > 3 else []
                if not (stat or desc):
                    continue
                dots = len(desc) - len(desc.lstrip("."))
                sub = {"d": desc.lstrip(". ").strip(), "dl": dots}
                if stat:
                    sub["s"] = stat
                if unit:
                    sub["u"] = unit
                if rate:
                    sub["r"] = rate
                line.setdefault("sub", []).append(sub)
    return headings


# ---------------------------------------------------------------- notes sanitiser
OL_TYPES = {"lower-alpha": "a", "upper-alpha": "A", "lower-roman": "i", "upper-roman": "I",
            "lower-latin": "a", "upper-latin": "A", "decimal": "1"}
KEEP = {"p", "br", "ol", "ul", "li", "em", "strong", "b", "u", "sup", "sub", "table", "thead", "tbody",
        "tr", "td", "th", "dl", "dt", "dd", "h4", "h5", "blockquote", "pre", "hr"}
VOID = {"br", "hr"}
MONTHS = r"(?:January|February|March|April|May|June|July|August|September|October|November|December)"


class Sanitiser(HTMLParser):
    def __init__(self, headings, codes):
        super().__init__(convert_charrefs=True)
        self.out, self.stack, self.in_a = [], [], 0
        self.headings, self.codes = headings, codes

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "i" and "fa-star" in (a.get("class") or ""):
            self.out.append('<span class="star">★</span>')
            self.stack.append(None)
            return
        if tag == "a":
            href = a.get("href") or ""
            title = a.get("title")
            if title and (not href or href.startswith("#")):
                self.out.append(f'<abbr title="{html.escape(title)}">')
                self.stack.append("abbr")
            elif "/schedule-3/" in href or href.startswith("/"):
                self.out.append(f'<a data-href="{html.escape(href)}">')
                self.stack.append("a")
                self.in_a += 1
            elif href.startswith("http"):
                self.out.append(f'<a href="{html.escape(href)}" target="_blank" rel="noopener">')
                self.stack.append("a")
                self.in_a += 1
            else:
                self.stack.append(None)
            return
        if tag in ("i",):
            tag = "em"
        if tag not in KEEP:
            if tag not in VOID:
                self.stack.append(None)
            return
        attr = ""
        if tag == "ol":
            st = (a.get("style") or "").replace("&#58;", ":")
            m = re.search(r"list-style-type\s*:\s*([a-z\-]+)", st)
            if m and m.group(1) in OL_TYPES:
                attr += f' type="{OL_TYPES[m.group(1)]}"'
            if a.get("start"):
                attr += f' start="{html.escape(a["start"])}"'
        if tag in ("td", "th"):
            for k in ("colspan", "rowspan"):
                if a.get(k):
                    attr += f' {k}="{html.escape(a[k])}"'
        self.out.append(f"<{tag}{attr}>")
        if tag not in VOID:
            self.stack.append(tag)

    def handle_startendtag(self, tag, attrs):
        if tag in VOID:
            self.out.append(f"<{tag}>")

    def handle_endtag(self, tag):
        if tag in VOID or not self.stack:
            return
        t = self.stack.pop()
        if t == "a":
            self.in_a -= 1
        if t:
            self.out.append(f"</{t}>")

    def handle_data(self, d):
        for z in ZW[:2]:
            d = d.replace(z, "")
        d = html.escape(d, quote=False)
        if not self.in_a:
            d = self.linkify(d)
        self.out.append(d)

    def linkify(self, s):
        def sub8(m):
            c = m.group(0)
            return f'<a href="#code-{c.replace(".", "")}" class="code">{c}</a>' if c in self.codes or c[:4] in self.headings else c

        s = re.sub(r"(?<![\d.])\d{4}\.\d{2}(?:\.\d{2})?(?![\d.]*\d)", sub8, s)

        def sub4(m):
            c = m.group(1)
            pre = s[max(0, m.start() - 12):m.start()]
            if c not in self.headings or re.search(MONTHS + r"\s*$", pre) or re.search(r"\d\s*$", pre):
                return m.group(0)
            return f'<a href="#code-{c}" class="code">{c}</a>'

        # avoid touching text already inside generated tags
        parts = re.split(r"(<[^>]+>[^<]*</a>)", s)
        return "".join(p if p.startswith("<a ") else re.sub(r"(?<![\d.$/])\b(\d{4})\b(?![.\d%])", sub4, p)
                       for p in parts)

    def result(self):
        while self.stack:
            t = self.stack.pop()
            if t:
                self.out.append(f"</{t}>")
        h = "".join(self.out)
        h = re.sub(r"(<br>\s*)+(</(?:li|p|dt|dd|h4)>)", r"\2", h)
        h = re.sub(r"<p>\s*</p>", "", h)
        return h.strip()


def resolve_links(h):
    """Turn ABF schedule-3 links into in-app routes (needs the link text)."""
    def rep(m):
        href, inner = html.unescape(m.group(1)), m.group(2)
        txt = clean(re.sub(r"<[^>]+>", "", inner))
        mc = re.search(r"/chapter-(\d+)", href)
        if re.fullmatch(r"\d{4}(\.\d{2}(\.\d{2})?)?", txt):
            return f'<a href="#code-{txt.replace(".", "")}" class="code">{inner}</a>'
        m4 = re.match(r"(\d{4})\b", txt)
        if m4 and mc and m4.group(1)[:2].lstrip("0") == mc.group(1):
            return f'<a href="#code-{m4.group(1)}" class="code">{inner}</a>'
        if mc:
            return f'<a href="#chapter-{int(mc.group(1))}">{inner}</a>'
        ms = re.search(r"/section-([ivx]+)", href)
        if ms:
            return f'<a href="#section-{ms.group(1).upper()}">{inner}</a>'
        return f'<a href="https://www.abf.gov.au{html.escape(href)}" target="_blank" rel="noopener">{inner}</a>'
    return re.sub(r'<a data-href="([^"]*)">(.*?)</a>', rep, h, flags=re.S)


def sanitise(fragment, headings, codes):
    s = Sanitiser(headings, codes)
    s.feed(fragment)
    s.close()
    return resolve_links(s.result())


# ---------------------------------------------------------------- TCOs
def parse_tcos(src):
    out = {}
    if "grdTCO" not in src:
        return out
    for row in re.findall(r"<tr>(.*?)</tr>", src, flags=re.S):
        tds = re.findall(r"<td>(.*?)</td>", row, flags=re.S)
        if len(tds) < 5:
            continue
        code = norm_code(tds[0])
        desc = html.unescape(re.sub(r"</?pre>", "", tds[2])).strip("\n ").replace("\r", "")
        desc = "\n".join(line.rstrip() for line in desc.split("\n"))
        rec = {"n": text_of(tds[1]), "d": desc, "o": text_of(tds[3]), "x": text_of(tds[4])}
        out.setdefault(code, []).append(rec)
    return out


# ---------------------------------------------------------------- main
def main():
    os.makedirs(os.path.join(OUT, "ch"), exist_ok=True)
    os.makedirs(os.path.join(OUT, "tco"), exist_ok=True)

    # section -> chapter list
    sections = []
    for i, rn in enumerate(ROMAN):
        src = read(f"section-{rn.lower()}.html")
        if not src:
            continue
        title = text_of(re.search(r"<h2[^>]*>(.*?)</h2>", src, re.S).group(1))
        title = re.sub(r"^Section [IVX]+\s*[-–]\s*", "", title)
        chs = sorted({int(c) for c in re.findall(r"/section-" + rn.lower() + r"/chapter-(\d+)\"", src)})
        sections.append({"id": rn, "t": title, "chs": chs, "_notes": field(src, "rNotes")})

    # pass 1: tables
    chapters = {}
    for s in sections:
        for n in s["chs"]:
            src = read(f"chapter-{n}.html")
            m = re.search(r"<h3[^>]*>(.*?)</h3>", src, re.S)
            title = re.sub(r"^Chapter \d+\s*[-–]\s*", "", text_of(m.group(1))) if m else f"Chapter {n}"
            foot = field(src, "rfootNote")
            ver = re.search(r'float-right">\s*([^<]+)<', foot)
            oper = re.search(r"Operative\s+([\d/]+)", text_of(foot))
            chapters[n] = {"n": n, "sec": s["id"], "t": title, "src": src, "foot": foot,
                           "v": clean(ver.group(1)) if ver else "",
                           "op": oper.group(1) if oper else "",
                           "hs": parse_chapter_rows(field(src, "ctl05") or src)}

    headings = {h["c"] for c in chapters.values() for h in c["hs"]}
    codes = {r["c"] for c in chapters.values() for h in c["hs"] for r in h["rows"]}

    # TCOs
    tco_total = 0
    tco_search = []
    tco_counts = {}
    for n, c in chapters.items():
        t = parse_tcos(read(f"tco-{n:02d}.html"))
        if t:
            with open(os.path.join(OUT, "tco", f"{n}.json"), "w", encoding="utf-8") as f:
                json.dump(t, f, ensure_ascii=False, separators=(",", ":"))
        for code, lst in t.items():
            tco_counts[code] = tco_counts.get(code, 0) + len(lst)
            tco_total += len(lst)
            for r in lst:
                tco_search.append([code, r["n"], r["d"]])
        c["tcoCount"] = sum(len(v) for v in t.values())

    # pass 2: notes + write chapters
    tariff_search = []
    tree = {"sections": [], "meta": {}}
    for s in sections:
        snotes = sanitise(s.pop("_notes"), headings, codes)
        sec = {"id": s["id"], "t": s["t"], "notes": snotes, "chs": []}
        tariff_search.append(["S", s["id"], f"Section {s['id']}: {s['t']}", "", ""])
        for n in s["chs"]:
            c = chapters[n]
            notes = sanitise(field(c["src"], "rNotes"), headings, codes)
            for h in c["hs"]:
                for r in h["rows"]:
                    k = tco_counts.get(r["c"], 0)
                    if len(r["c"]) == 10:
                        k += tco_counts.get(r["c"][:7], 0)  # TCOs made at 6-digit subheading level
                    if k:
                        r["tco"] = k
            hcount = len(c["hs"])
            out = {"n": n, "sec": s["id"], "t": c["t"], "v": c["v"], "op": c["op"],
                   "notes": notes, "tcoCount": c.get("tcoCount", 0), "hs": c["hs"]}
            with open(os.path.join(OUT, "ch", f"{n}.json"), "w", encoding="utf-8") as f:
                json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
            sec["chs"].append({"n": n, "t": c["t"], "hc": hcount, "tc": c.get("tcoCount", 0),
                               "hs": [[h["c"], h["t"]] for h in c["hs"]]})
            tariff_search.append(["C", str(n), f"Chapter {n}: {c['t']}", "", ""])
            # search records: [type, code, text, context, stat]
            for h in c["hs"]:
                tariff_search.append(["H", h["c"], h["t"], f"Ch {n}", ""])
                stack = []
                for r in h["rows"]:
                    while stack and stack[-1][0] >= r["l"]:
                        stack.pop()
                    ctx = " › ".join(x[1].rstrip(":") for x in stack)
                    tariff_search.append(["L", r["c"], r["d"], ctx, r.get("s", "")])
                    stack.append((r["l"], r["d"]))
                    labels = {}  # statistical group labels by dot level, e.g. "Laptops, notebooks...:"
                    for sb in r.get("sub", []):
                        base = (ctx + " › " if ctx else "") + r["d"].rstrip(":")
                        lab = " › ".join(labels[k] for k in sorted(labels) if k < sb["dl"])
                        full = base + (" › " + lab if lab else "")
                        if sb.get("s"):
                            tariff_search.append(["T", r["c"], sb["d"], full, sb["s"]])
                        else:
                            labels = {k: v for k, v in labels.items() if k < sb["dl"]}
                            labels[sb["dl"]] = sb["d"].rstrip(":")
                            tariff_search.append(["T", r["c"], sb["d"].rstrip(":"), full, ""])
            # notes: top-level paragraphs/items, searchable
            plain = re.sub(r"</(li|p|dt|dd)>", "\n", notes)
            for para in [text_of(p) for p in plain.split("\n")]:
                if len(para) > 25:
                    tariff_search.append(["N", str(n), para, f"Chapter {n} notes", ""])
        for para in [text_of(p) for p in re.sub(r"</(li|p)>", "\n", snotes).split("\n")]:
            if len(para) > 25:
                tariff_search.append(["N", "S" + s["id"], para, f"Section {s['id']} notes", ""])
        tree["sections"].append(sec)

    any_foot = next((c["foot"] for c in chapters.values() if "Unless otherwise indicated" in c["foot"]), "")
    foot_body = re.split(r"<hr\s*/?>", any_foot, maxsplit=1)[-1]
    tree["meta"] = {
        "source": "Customs Tariff Act 1995 (Cth) Schedule 3, Compilation No. 100 (4 July 2026)",
        "url": "https://www.abf.gov.au/importing-exporting-and-manufacturing/tariff-classification/current-tariff/schedule-3",
        "footnote": sanitise(foot_body, headings, codes)[sanitise(foot_body, headings, codes).find("<p>#"):],
        "lines": sum(len(h["rows"]) for c in chapters.values() for h in c["hs"]),
        "headings": len(headings),
        "tcos": tco_total,
    }
    with open(os.path.join(OUT, "tree.json"), "w", encoding="utf-8") as f:
        json.dump(tree, f, ensure_ascii=False, separators=(",", ":"))

    gir = read("schedule-2.html")
    gir_html = field(gir, "ctl05") or field(gir, "ctl04")
    with open(os.path.join(OUT, "gir.json"), "w", encoding="utf-8") as f:
        g = sanitise(gir_html, headings, codes)
        # ABF markup puts the sub-lists of Rules 2 and 5 outside their <li>; nest them properly
        g = re.sub(r'</li>\s*<ol type="a">\s*<ol type="a">(.*?)</ol>\s*</ol>', r'<ol type="a">\1</ol></li>', g, flags=re.S)
        g = re.sub(r"(<br>\s*)+$", "", g)
        json.dump({"html": g}, f, ensure_ascii=False)

    with open(os.path.join(OUT, "search-tariff.json"), "w", encoding="utf-8") as f:
        json.dump(tariff_search, f, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "search-tco.json"), "w", encoding="utf-8") as f:
        json.dump(tco_search, f, ensure_ascii=False, separators=(",", ":"))

    print(f"sections={len(sections)} chapters={len(chapters)} headings={len(headings)} "
          f"lines={tree['meta']['lines']} tcos={tco_total} search={len(tariff_search)}")


if __name__ == "__main__":
    main()
