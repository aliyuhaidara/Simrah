#!/usr/bin/env python3
"""Build a link-only Simrah Library package from OpenStax's official live-book catalog.

This deliberately does not download or redistribute textbook content. OpenStax books
are CC BY-NC-SA; Simrah should link learners to the publisher unless commercial reuse
permission is separately obtained.
"""
from __future__ import annotations

import concurrent.futures
import json
import re
import urllib.request
from html import unescape
from pathlib import Path


BASE = "https://openstax.org"
CATALOG = f"{BASE}/apps/cms/api/books/?format=json"
USER_AGENT = "SimrahLibraryCatalog/1.0 (official OpenStax catalog link package)"


def fetch_json(url: str):
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(request, timeout=45) as response:
        return json.load(response)


def clean_html(value: str) -> str:
    return re.sub(r"\s+", " ", unescape(re.sub(r"<[^>]*>", " ", value or ""))).strip()


def detail_for(book):
    slug = str(book.get("slug", "")).removeprefix("books/").strip("/")
    if not slug:
        return book, {}
    try:
        return book, fetch_json(f"{BASE}/apps/cms/api/books/{slug}?format=json")
    except Exception as exc:
        return book, {"_fetch_error": str(exc)}


def main():
    catalog = fetch_json(CATALOG)
    all_books = catalog.get("books", [])
    live_books = [b for b in all_books if b.get("book_state") == "live"]
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        detail_rows = list(pool.map(detail_for, live_books))

    books, skipped = [], []
    for item, detail in detail_rows:
        slug = str(item.get("slug", "")).removeprefix("books/").strip("/")
        title = str(item.get("title", "")).strip()
        if detail.get("_fetch_error"):
            skipped.append((title, detail["_fetch_error"]))
            continue
        subjects = [str(x).strip() for x in item.get("subjects", []) if str(x).strip()]
        categories = [str(x).strip() for x in item.get("subject_categories", []) if str(x).strip()]
        locale = str((detail.get("meta") or {}).get("locale") or "en").lower()
        language = "Polish" if locale.startswith("pl") else "English" if locale.startswith("en") else locale
        authors = []
        for entry in detail.get("authors", []):
            if entry.get("type") != "author":
                continue
            name = str((entry.get("value") or {}).get("name", "")).strip()
            if name and name not in authors:
                authors.append(name)
        author = "; ".join(authors[:3]) + (" et al." if len(authors) > 3 else "")
        if not author:
            author = "OpenStax contributors"
        if len(author) > 178:
            author = author[:175].rsplit(" ", 1)[0] + " et al."

        read_url = str(item.get("webview_rex_link") or "").strip()
        if not read_url.startswith(f"{BASE}/books/"):
            read_url = f"{BASE}/details/books/{slug}"
        pdf_url = str(detail.get("pdf_url") or item.get("pdf_url") or "").strip()
        if not (pdf_url.startswith("https://assets.openstax.org/") or pdf_url.startswith("https://openstax.org/")):
            pdf_url = ""
        licence_name = str(detail.get("license_name") or "Creative Commons Attribution-NonCommercial-ShareAlike License")
        licence_version = str(detail.get("license_version") or "4.0")
        licence_url = str(detail.get("license_url") or "https://creativecommons.org/licenses/by-nc-sa/4.0/")
        subject = subjects[0] if subjects else "General studies"
        area = categories[0] if categories else subject
        description = f"Official OpenStax textbook for {', '.join(subjects) if subjects else subject}. Program area: {area}. Read the full title on the OpenStax website."
        attribution = f"OpenStax, {title}. Authors and full attribution: see the official reader. {read_url}. License: {licence_name} {licence_version} ({licence_url})."
        rights = (f"External link only: Simrah does not copy or store this textbook. OpenStax lists this work under {licence_name} {licence_version} ({licence_url}), which excludes commercial use without permission. "
                  f"Use the official reader/PDF links only. Confirm the link and attribution before listing this record: {read_url}")
        books.append({
            "id": f"openstax-{slug}", "title": title, "author": author, "category": "education",
            "subcategory": f"OpenStax · {subject}"[:100], "language": language, "description": description,
            "sourceUrl": read_url, "externalPdfUrl": pdf_url, "sourceName": "OpenStax",
            "license": f"{licence_name} {licence_version}", "externalOnly": True, "rightsConfirmed": False,
            "attribution": attribution, "rightsNote": rights,
            "reviewNotes": "External-only catalog entry. No textbook text is included. Verify the official reader and PDF links, title, language and attribution before listing.",
            "sections": [],
        })

    package = {
        "format": "simrah-library-book-package", "version": 1,
        "packageId": "simrah-openstax-link-catalog-2026",
        "packageName": "OpenStax Official Textbook Links · 2026",
        "description": "Link-only catalog of live OpenStax titles. Simrah stores catalogue details and official reader/PDF links; textbook text is not copied into this package.",
        "source": CATALOG,
        "createdAt": "2026-10-31", "books": books,
    }
    out = Path(__file__).resolve().parents[1] / "dist" / "simrah-openstax-link-catalog-2026.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(package, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {out}: {len(books)} live books, {len(skipped)} detail fetch failures, {out.stat().st_size:,} bytes")
    for title, error in skipped:
        print(f"Skipped {title}: {error}")


if __name__ == "__main__":
    main()
