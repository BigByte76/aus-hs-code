# Schedule 3 Navigator

A fast static website for navigating the Australian Customs Tariff, Schedule 3
(Customs Tariff Act 1995 (Cth), Compilation No. 100, 4 July 2026).

- Drill down: Section → Chapter → Heading → subheading → 8-digit tariff line → statistical code
- Section notes and chapter notes (including subheading and additional notes) beside every chapter, heading and line
- Tariff Concession Orders on every line (including TCOs made at the 6-digit subheading level), plus a per-chapter TCO list
- Search across tariff lines, statistical codes, headings, notes and TCO descriptions, by words or by code
- Schedule 2 General Rules for Interpretation and the rate-column footnote

No framework and no build step for the frontend. Data loads per chapter, so the first view needs only a 340 KB tree file.
Search runs in a Web Worker and loads its index the first time the search box gets focus.

## Run it

```sh
cd site
python3 -m http.server 8000
# open http://localhost:8000
```

It must be served over HTTP; opening `index.html` as a file blocks the data fetches.
Any static host works (GitHub Pages, Netlify, S3, nginx). Turn on gzip/brotli for `.json`: the search indexes shrink by about 80%.

## Refresh the data

```sh
python3 -I scripts/fetch.py --force   # download from abf.gov.au into data/raw/ (about 200 requests, 2 at a time)
python3 -I scripts/build.py           # parse into site/data/
```

`fetch.py` without `--force` only downloads pages missing from `data/raw/`.

| Output | Contents |
| --- | --- |
| `site/data/tree.json` | sections, chapter and heading titles, section notes, rate footnote |
| `site/data/ch/N.json` | chapter notes and every tariff row of chapter N (with statistical sub-rows) |
| `site/data/tco/N.json` | TCOs for chapter N, keyed by tariff classification |
| `site/data/search-tariff.json` | search records for lines, statistical codes, headings and notes |
| `site/data/search-tco.json` | search records for TCOs |
| `site/data/gir.json` | Schedule 2 interpretation rules |

## URLs

`#section-XVI`, `#chapter-84`, `#heading-8471`, `#code-84713000`, `#code-84713000-31` (with statistical code),
`#tcos-84`, `#rules`, `#search?q=lithium%20battery` (search results can be bookmarked and shared).

## Notes on the source data

- Some ABF chapter pages carry stale `data-tcn` attributes (old code numbers on renumbered rows); the parser uses the visible reference number instead.
- About 1,400 TCOs in the register are classified at a 6-digit subheading or under codes no longer in the tariff. 6-digit ones are shown under every 8-digit line of that subheading; the rest are listed on the chapter's TCO page.
- Search maps some everyday words to tariff wording (battery → accumulator, laptop → automatic data processing, cordless → self-contained electric motor). The list is `SYN_RAW` in `site/search-worker.js`.

This is an unofficial navigation aid. Check the ABF current tariff and TCO register before relying on a classification or rate.
