# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A static website for browsing and searching the Australian Customs Tariff, Schedule 3, with chapter notes and Tariff Concession Orders (TCOs). There are two halves:

- `scripts/`: Python (standard library only) that scrapes the ABF website and turns it into compact JSON.
- `site/`: a frontend in plain HTML, CSS and JS with no framework, no bundler and no build step. It reads that JSON.

The site is an unofficial navigation aid. Every view links back to the matching ABF page.

## Commands

```sh
cd site && python3 -m http.server 8000      # must be served over HTTP; opening index.html as a file breaks the fetches
python3 -I scripts/fetch.py [--force]       # download ABF pages into data/raw/ (gitignored, ~200 requests); without --force it only fetches missing pages
python3 -I scripts/build.py                 # parse data/raw/ into site/data/*.json; prints the section, chapter, heading, line and TCO counts
node --check site/app.js site/search-worker.js   # the only lint step there is
```

There is no test suite, linter or package.json. Check frontend changes in a real browser at a desktop width (1100px or wider) and a phone width. `site/data/` is generated output and is committed: change `build.py` and rebuild rather than editing the JSON by hand.

The compilation number and date ("Compilation No. 100, 4 July 2026") are hard-coded in three places: `tree["meta"]["source"]` in `build.py`, the footer in `site/index.html` and `README.md`. Update all three when the data is refreshed against a new compilation.

## Data pipeline (`scripts/build.py` → `site/data/`)

| File | Loaded | Contents |
| --- | --- | --- |
| `tree.json` | at startup (preloaded) | sections → chapters → `[headingCode, title]`, section notes, `meta` (counts, rate-column footnote) |
| `ch/N.json` | per chapter, on demand | chapter notes HTML plus `hs`: headings, each with a flat `rows` array |
| `tco/N.json` | per chapter, on demand | `{ "8471.30.00": [{n, d, o, x}] }`, keyed by the formatted code |
| `search-tariff.json`, `search-tco.json` | by the Web Worker only | flat arrays of search records |
| `gir.json` | `#rules` | Schedule 2 interpretation rules HTML |

Key shapes that the frontend depends on:

- **Tariff rows** are a flat list in document order. Each row has `l`, its dash depth, and the tree is rebuilt from `l` wherever it's needed: a row whose next row has a higher `l` is a group row; otherwise it's a leaf, an 8-digit tariff line.
  - Other row fields: `c` is the code as displayed (`8471.30.00`), `d` the description, `s` and `u` the stat code and unit (`..` means none), `r` the rates array (general rate first, then strings like `NZ: Free`), `op` the operative date, `tco` the TCO count.
  - `sub` holds statistical sub-rows `{s, d, u, r, dl}`. A sub-row without `s` is a group label.
- **Search records** are `[type, code, text, context, stat]`, where type is one of `S`, `C`, `H`, `L`, `T`, `N` (section, chapter, heading, line, statistical code, note). TCO records are `[code, tcoNumber, description]`.
- **TCOs at six digits.** TCOs made at a 6-digit subheading (key `8471.30`) are counted into, and shown under, every 8-digit line of that subheading. Keys that match no current line are listed as orphans on the chapter's `#tcos-N` page.
- **Notes HTML** is sanitised in `build.py` (`Sanitiser`, `resolve_links`). ABF links are rewritten to in-app hash routes, such as `<a class="code" href="#code-8471">`. The frontend inserts notes HTML as-is, so sanitising belongs in the build; everything else in the frontend goes through `esc()`.
- **Stale `data-tcn` attributes.** Some ABF chapter pages carry old `data-tcn` attributes. The parser uses the visible reference number instead.

## Frontend architecture (`site/app.js`)

`app.js` is one IIFE-style block. Each view function returns an HTML string and `route()` assigns it to `#app.innerHTML`. All interaction uses event listeners delegated from `#app`, so markup can be re-rendered freely.

- **Hash routes:** `#section-XVI`, `#chapter-84`, `#heading-8471`, `#code-84713000[-31]` (`-31` is the stat code), `#tcos-84`, `#rules` (`#rates` scrolls to the rate footnote on the same page), `#search?q=…`, and an empty hash for the home page.
  - `viewCode` sends codes of 2, 4 or 6 digits to the chapter or heading view, with the matching row highlighted.
  - A link inside the page must never be a bare fragment such as `href="#foo"`, because the router would treat it as a route. The skip link avoids this with `preventDefault`.
- **`route()`** is guarded by a token (`routeTok`), so a slow fetch can't overwrite a newer page.
  - It wraps the DOM swap in a View Transition. `place()` and `direction()` give the transition a forward or backward type from depth and code order.
  - It restores the scroll position saved in `history.state.y`, using manual `scrollRestoration` and a debounced `replaceState` on scroll.
  - On every route change except the first load it moves focus to the page's `h1`. Every view needs exactly one `h1` that comes before any dialog.
- **Search** runs in `search-worker.js`.
  - It loads the tariff index when the search box first gets focus, then the TCO index at low priority after the first query.
  - Results are matched by message `id`, and a worker reply can come twice: once without TCOs, then again with them.
  - Typing updates the URL with `history.replaceState`, so there is no history entry per keystroke. Only the first character pushes an entry, which navigates to `#search`.
  - Synonyms that map everyday words to tariff wording are in `SYN_RAW`. Keys and values are stemmed when the worker loads.
- **Notes** appear as a sticky tabbed `<aside>` at widths of 1100px and up. Below that, a button opens the same tabs in a modal `<dialog id="notesdlg">`.
  - Both use `notesPanel()`, with ID prefixes `a-` and `d-`.
  - Tabs follow the ARIA tabs pattern: roving `tabindex`, and arrow, Home and End keys handled by one delegated keydown listener.
- **Fetching:** `getJSON()` caches each URL's promise in a map and accepts a `priority` argument. Use `'low'` only for prefetches: hovering or focusing a link with a `data-pre` chapter number, and TCO data from the heading view.

## CSS conventions (`site/app.css`)

- The header comment in `app.css` sets the design: white ground, black ink, signal red for codes in focus, Archivo font.
- Colours are custom properties using `light-dark()`. The theme toggle sets `data-theme` on `<html>`, and an inline script in `<head>` applies the saved theme before first paint.
- **Breakpoints:** 1100px switches between the notes aside and the dialog; 760px is the phone header layout. The tariff table stacks with `@container tbl (width < 640px)` on its `.scroll` wrapper, not a media query.
- **Long lists:** `.tcos`, `.res`, `.list` and the home `.secrow` use `content-visibility: auto` with `contain-intrinsic-size`, starting a little below the first screen (`:nth-child(n+…)`). Keep that offset if you change these lists.
