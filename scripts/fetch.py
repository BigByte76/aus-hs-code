#!/usr/bin/env python3
"""Download Schedule 3 of the Customs Tariff from the ABF website.

Saves only the main content area of each page into data/raw/ so the cache
stays small. Re-running skips files that already exist (use --force to refresh).

    python3 -I scripts/fetch.py            # sections, chapters, TCOs
    python3 -I scripts/fetch.py --force
"""
import concurrent.futures as cf
import os
import re
import sys
import time
import urllib.request

BASE = "https://www.abf.gov.au"
S3 = "/importing-exporting-and-manufacturing/tariff-classification/current-tariff/schedule-3"
TCO = "/tariff-classification-subsite/Pages/TariffConcessionOrders.aspx?ch="
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "raw")
UA = "Mozilla/5.0 (compatible; tariff-navigator-builder/1.0)"
FORCE = "--force" in sys.argv


def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(BASE + url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read().decode("utf-8", errors="replace")
        except Exception as e:  # noqa: BLE001
            if i == tries - 1:
                raise
            print(f"  retry {url}: {e}", file=sys.stderr)
            time.sleep(3 * (i + 1))


def slice_content(html, start_marker, end_marker="Need a hand"):
    i = html.find(start_marker)
    j = html.find(end_marker, i if i >= 0 else 0)
    if i < 0:
        i = 0
    if j < 0:
        j = len(html)
    return html[i:j]


def save(name, text):
    with open(os.path.join(ROOT, name), "w", encoding="utf-8") as f:
        f.write(text)


def exists(name):
    return not FORCE and os.path.exists(os.path.join(ROOT, name))


def fetch_index():
    html = get(S3)
    save("index.html", slice_content(html, "PublishingPageContent4"))
    secs = sorted(set(re.findall(re.escape(S3) + r"/(section-[ivx]+)\"", html)))
    return secs


def fetch_section(sec):
    name = f"{sec}.html"
    if exists(name):
        html = open(os.path.join(ROOT, name), encoding="utf-8").read()
    else:
        html = slice_content(get(f"{S3}/{sec}"), "PublishingPageContent4")
        save(name, html)
    return [(sec, c) for c in dict.fromkeys(re.findall(re.escape(S3) + "/" + sec + r"/(chapter-\d+)\"", html))]


def fetch_chapter(sec, ch):
    name = f"{ch}.html"
    if not exists(name):
        save(name, slice_content(get(f"{S3}/{sec}/{ch}"), "PublishingPageContent4"))
        print(f"  {ch}")
    num = ch.split("-")[1]
    tname = f"tco-{int(num):02d}.html"
    if not exists(tname):
        html = get(TCO + f"{int(num):02d}")
        save(tname, slice_content(html, "grdTCO", "</table>"))
        print(f"  {tname}")


def main():
    os.makedirs(ROOT, exist_ok=True)
    print("index")
    if not exists("schedule-2.html"):
        s2 = "/importing-exporting-and-manufacturing/tariff-classification/current-tariff/schedule-2"
        save("schedule-2.html", slice_content(get(s2), "PublishingPageContent4"))
    secs = fetch_index()
    print(f"{len(secs)} sections")
    chapters = []
    for s in secs:
        chapters += fetch_section(s)
    print(f"{len(chapters)} chapters")
    with cf.ThreadPoolExecutor(max_workers=2) as ex:
        futs = [ex.submit(fetch_chapter, s, c) for s, c in chapters]
        for f in cf.as_completed(futs):
            f.result()
    print("done")


if __name__ == "__main__":
    main()
