#!/usr/bin/env python3
"""Build the review-first Simrah Library book package from Project Gutenberg plain text."""
from __future__ import annotations

import json
import re
import time
import urllib.request
from pathlib import Path


BOOKS = [
    # Fiction and novels
    (1342, "Pride and Prejudice", "Jane Austen (1775–1817)", "fiction", "Classic novels", "A classic social novel about family, class, reputation and marriage.", "Review for younger learners; 19th-century social norms and language."),
    (1661, "The Adventures of Sherlock Holmes", "Arthur Conan Doyle (1859–1930)", "fiction", "Mystery", "Twelve classic detective stories following Sherlock Holmes and Dr Watson.", "Review for younger learners; crime and period language."),
    (514, "Little Women", "Louisa May Alcott (1832–1888)", "fiction", "Coming-of-age", "A coming-of-age novel about four sisters, work, family and ambition.", "Review for younger learners; period roles and language."),
    (113, "The Secret Garden", "Frances Hodgson Burnett (1849–1924)", "fiction", "Children's classics", "A children's classic about friendship, nature and change.", "Review for younger learners; dated language and colonial-era setting."),
    (120, "Treasure Island", "Robert Louis Stevenson (1850–1894)", "fiction", "Adventure", "A sea adventure about a map, a voyage and a search for buried treasure.", "Review for younger learners; violence and period language."),
    (45, "Anne of Green Gables", "L. M. Montgomery (1874–1942)", "fiction", "Coming-of-age", "A lively coming-of-age story about imagination, belonging and friendship.", "Review for younger learners; period language and social context."),
    (98, "A Tale of Two Cities", "Charles Dickens (1812–1870)", "fiction", "Historical fiction", "A historical novel set in London and Paris during the French Revolution.", "Review for younger learners; executions, violence and dense period language."),
    (84, "Frankenstein", "Mary Shelley (1797–1851)", "fiction", "Gothic & science fiction", "A Gothic novel that raises questions about science, responsibility and belonging.", "Review for younger learners; frightening scenes and period language."),
    (11, "Alice's Adventures in Wonderland", "Lewis Carroll (1832–1898)", "fiction", "Fantasy", "A playful fantasy built from puzzles, wordplay and unusual encounters.", "Review for younger learners; preserve the original text and context."),
    (55, "The Wonderful Wizard of Oz", "L. Frank Baum (1856–1919)", "fiction", "Fantasy", "A fantasy adventure about Dorothy, her companions and a journey home.", "Review for younger learners; dated language and stereotypes."),
    (35, "The Time Machine", "H. G. Wells (1866–1946)", "fiction", "Science fiction", "An early science-fiction novel about time travel and the distant future.", "Review for younger learners; dated social and scientific ideas."),
    (103, "Around the World in Eighty Days", "Jules Verne (1828–1905); translated by George M. Towle (1830–1895)", "fiction", "Adventure", "An adventure novel about an ambitious journey around the world.", "Translated historic edition; review period language, geography and stereotypes."),
    (126, "Jane Eyre", "Charlotte Brontë (1816–1855)", "fiction", "Classic novels", "A coming-of-age novel about independence, work, family and belonging.", "Review for younger learners; mature themes and period language."),
    (768, "Wuthering Heights", "Emily Brontë (1818–1848)", "fiction", "Classic novels", "A Gothic novel of family, memory, love and revenge on the Yorkshire moors.", "Review for older learners; grief, abuse and intense relationships."),
    (236, "The Jungle Book", "Rudyard Kipling (1865–1936)", "fiction", "Adventure", "A collection of animal stories, including Mowgli's life in the jungle.", "Review for younger learners; dated colonial-era language and stereotypes."),
    # Career, communication, management and personal development
    (16317, "The Art of Public Speaking", "J. Berg Esenwein (1867–1946) and Dale Carnegie (1888–1955)", "career-skills", "Communication", "A structured early guide to speech preparation, delivery and audience connection.", "A 1900s-era guide; examples and advice reflect its period."),
    (17318, "Public Speaking", "Clarence Stratton (1880–1951)", "career-skills", "Communication", "A practical early guide to speech planning and delivery.", "A 1900s-era guide; compare its advice with current professional practice."),
    (57813, "How to Master the Spoken Word", "Edwin Gordon Lawrence (1859–1950)", "career-skills", "Communication", "A self-instruction guide to voice, speech construction and delivery.", "A historical guide; examples and terminology are dated."),
    (6435, "The Principles of Scientific Management", "Frederick Winslow Taylor (1856–1915)", "career-skills", "Management & operations", "A foundational historical text on work measurement, training and operations.", "A 1911 industrial model; discuss its limitations and its effects on workers."),
    (36898, "Increasing Personal Efficiency", "Russell H. Conwell (1843–1925)", "personal-development", "Personal effectiveness", "Short essays on self-culture, public speaking and practical effectiveness.", "Historical advice with dated gender and social assumptions."),
    (935, "Self-Help", "Samuel Smiles (1812–1904)", "personal-development", "Perseverance & biography", "Stories and essays on perseverance, learning and individual effort.", "Victorian values and class assumptions; read critically, not as universal advice."),
    (4507, "As a Man Thinketh", "James Allen (1864–1912)", "personal-development", "Reflection & habits", "A short reflective work about thought, character and conduct.", "Motivational philosophy, not clinical or scientific guidance."),
    # Entrepreneurship and business history: historical ideas, not financial promises.
    (59844, "The Science of Getting Rich", "W. D. Wattles (1860–1911)", "entrepreneurship", "Business & money", "A historical motivational book about work, goals and wealth.", "Contains unsupported certainty about becoming rich; not financial advice."),
    (8581, "The Art of Money Getting", "P. T. Barnum (1810–1891)", "entrepreneurship", "Business & money", "A short nineteenth-century collection of business and money-making advice.", "Historical advice, not financial guidance; review its claims and context."),
    (368, "Acres of Diamonds", "Russell H. Conwell (1843–1925); Robert Shackleton (1860–1923), contributor", "entrepreneurship", "Opportunity & enterprise", "A collection built around a motivational lecture on recognizing local opportunities.", "Historical motivational stories; do not present as a guaranteed business formula."),
    (2376, "Up from Slavery", "Booker T. Washington (1856–1915)", "history-biography", "Biography & education", "An autobiography about enslavement, education and institution-building in the United States.", "Important first-person history; discuss racism and its historical setting with care."),
    (148, "The Autobiography of Benjamin Franklin", "Benjamin Franklin (1706–1790); edited by Charles W. Eliot (1834–1926)", "history-biography", "Biography & ideas", "Franklin's account of his life, work, experiments and public service.", "Historical autobiography; its values and circumstances are not universal."),
    # Education, science and history
    (852, "Democracy and Education", "John Dewey (1859–1952)", "education", "Education & society", "A major work on education, experience and social life.", "A dense early-twentieth-century work; pair with current education research."),
    (16510, "Essays on Education and Kindred Subjects", "Herbert Spencer (1820–1903); with a note by Charles W. Eliot (1834–1926)", "education", "Education & society", "Essays on intellectual, moral and physical education, plus related topics.", "Historical educational theories; compare with current evidence and practice."),
    (1228, "On the Origin of Species", "Charles Darwin (1809–1882)", "science-technology", "Biology & evolution", "Darwin's foundational account of natural selection and the history of life.", "Foundational historical text, not a substitute for current biology textbooks."),
    (754, "The Story of Mankind", "Hendrik Willem van Loon (1882–1944)", "history-biography", "World history", "An illustrated-style narrative history written for a broad audience.", "1921 survey; scholarship, framing and omissions are dated. Pair with current sources."),
    (18, "The Federalist Papers", "Alexander Hamilton (1755–1804), James Madison (1751–1836) and John Jay (1745–1829)", "philosophy", "Politics & institutions", "Essays arguing for the adoption of the United States Constitution.", "A primary source in US political history; not a guide to Nigerian constitutional law."),
    (147, "Common Sense", "Thomas Paine (1737–1809)", "philosophy", "Politics & argument", "A short political pamphlet and example of persuasive writing from 1776.", "Read as a historical political argument, not current civic or legal advice."),
    (2680, "Meditations", "Marcus Aurelius (121–180); translated by George Long (1800–1879)", "philosophy", "Ethics & reflection", "A collection of Stoic reflections on conduct, attention and responsibility.", "Historic translation of ancient philosophy; not an Islamic source or therapy."),
    (1497, "The Republic", "Plato (c. 428–348 BCE); translated by Benjamin Jowett (1817–1893)", "philosophy", "Ethics & society", "A foundational dialogue on justice, education and the ideal state.", "A historic translation containing ideas that should be read critically."),
    (1232, "The Prince", "Niccolò Machiavelli (1469–1527); translated by W. K. Marriott (1865–1953)", "philosophy", "Leadership & power", "A political treatise on power, leadership and the conditions of rule.", "Read as a historical political text, not as a moral or leadership handbook."),
    (3300, "The Wealth of Nations", "Adam Smith (1723–1790)", "entrepreneurship", "Economics & trade", "A foundational eighteenth-century inquiry into markets, labour and national wealth.", "A long historical work; its economic setting differs from modern Nigeria."),
    # Islamic learning and history: source perspectives are identified for learners.
    (70136, "Islâm", "Syed Ameer Ali (1849–1928)", "islamic", "Islamic intellectual history", "A 1909 overview of Islam by the Muslim jurist and historian Syed Ameer Ali.", "A historical modernist work, not Qur'an, hadith, fiqh or a substitute for qualified Deen Academy teaching."),
    (66960, "The Preaching of Islam", "Thomas Walker Arnold (1864–1930)", "islamic", "Islamic history", "An early-twentieth-century history of Islam's spread by a British historian.", "Colonial-era non-Muslim scholarship; read critically beside Muslim-authored and current sources."),
    (20660, "The Faith of Islam", "Edward Sell (1839–1932)", "islamic", "Historical perspectives on Islam", "A late-nineteenth-century account of Islamic beliefs and practice by a Christian missionary writer.", "Missionary-era outsider perspective with dated framing; compare with Muslim-authored sources and do not present as doctrine."),
]

# Source pages mark these Muslim-authored works as public domain and provide the exact
# plain-text editions below. They still import with rights unconfirmed for Simrah's regions.
ARCHIVE_BOOKS = [
    {
        "id": "iia-iqbal-reconstruction", "title": "The Reconstruction of Religious Thought in Islam",
        "author": "Muhammad Iqbal (1877–1938)", "category": "islamic", "subcategory": "Islamic philosophy and theology",
        "description": "Seven lectures on religious experience, the self, Muslim intellectual life and ijtihad by the poet-philosopher Muhammad Iqbal.",
        "sourceUrl": "https://islamicarchives.org/works/reconstruction-of-religious-thought-in-islam/",
        "downloadUrl": "https://islamicarchives.org/dl/reconstruction-of-religious-thought-in-islam.txt",
        "license": "Source marks the 1934 edition public domain; regional review required",
        "rightsNote": "Islamic Internet Archives marks the 1934 Oxford edition public domain. Its text is AI-tidied OCR from a scan and is not yet proofread. This package is not legal clearance: verify the exact edition, all contributors and the laws of Nigeria and every learner territory before publishing.",
        "reviewNotes": "Primary text in Islamic philosophy and modern thought; OCR needs proofreading. Read with context and a qualified teacher; it is not a basic creed or fiqh manual.",
    },
    {
        "id": "iia-pickthall-koran", "title": "The Meaning of the Glorious Koran",
        "author": "Muhammad Marmaduke Pickthall (1875–1936)", "category": "islamic", "subcategory": "Qur'an translation",
        "description": "Pickthall's complete 1930 English rendering of the Qur'an, organized by surah and verse.",
        "sourceUrl": "https://islamicarchives.org/works/pickthall-the-meaning-of-the-glorious-koran/",
        "downloadUrl": "https://islamicarchives.org/dl/pickthall-the-meaning-of-the-glorious-koran.txt",
        "license": "Source marks the 1930 translation public domain; regional review required",
        "rightsNote": "Islamic Internet Archives marks Pickthall's 1930 translation public domain and records its source and scan. The text is machine-read and not checked. This package is not legal clearance: verify the exact edition and laws of Nigeria and every learner territory before publishing.",
        "reviewNotes": "English translation, not the Arabic Qur'an; the source page notes machine-read text that has not been checked. Keep a clear translation label and compare passages with a trusted Arabic text and tafsir.",
    },
]

HEADING = re.compile(r"^\s*(?:chapter|book|part|volume|section|letter|canto|essay|act)\s+(?:[ivxlcdm]+|\d+|[a-z]+)(?:\s*[.:—–-]?\s*.*)?\s*$", re.I)
START = re.compile(r"\*\*\*\s*START OF (?:THE )?PROJECT GUTENBERG EBOOK.*?\*\*\*", re.I)
END = re.compile(r"\*\*\*\s*END OF (?:THE )?PROJECT GUTENBERG EBOOK.*?\*\*\*", re.I)


def split_sections(raw: str):
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    start = START.search(raw)
    if start:
        raw = raw[start.end():]
    end = END.search(raw)
    if end:
        raw = raw[:end.start()]
    lines = [re.sub(r"\s+$", "", line) for line in raw.split("\n")]
    # Page-number debris is not useful in a search result or reader.
    lines = [line for line in lines if not re.fullmatch(r"\s*\[?\s*(?:page\s+)?\d+\s*\]?\s*", line, re.I)]
    chunks = []
    title = "Opening pages"
    text = []
    for line in lines:
        heading = HEADING.match(line) and len(line.strip()) < 180
        if heading and any(x.strip() for x in text):
            chunks.append((title, "\n".join(text).strip()))
            title, text = line.strip().replace("#", ""), []
        elif heading:
            title = line.strip().replace("#", "")
        else:
            text.append(line)
    if any(x.strip() for x in text):
        chunks.append((title, "\n".join(text).strip()))
    if not chunks:
        chunks = [("Full text", "\n".join(lines).strip())]
    # Keep chapters comfortable on a phone and below the importer section limit.
    out = []
    for title, body in chunks:
        paras = re.split(r"\n\s*\n", body)
        part, size, piece = 1, 0, []
        for para in paras:
            para = para.strip()
            if not para:
                continue
            if len(para) > 16_000:
                words = para.split()
                para_parts, cur = [], []
                for word in words:
                    if cur and sum(map(len, cur)) + len(cur) + len(word) > 12_000:
                        para_parts.append(" ".join(cur)); cur = []
                    cur.append(word)
                if cur:
                    para_parts.append(" ".join(cur))
            else:
                para_parts = [para]
            for p in para_parts:
                if piece and size + len(p) + 2 > 14_000:
                    out.append((title if part == 1 else f"{title} · continued {part}", "\n\n".join(piece)))
                    part += 1; size = 0; piece = []
                piece.append(p); size += len(p) + 2
        if piece:
            out.append((title if part == 1 else f"{title} · continued {part}", "\n\n".join(piece)))
    return [(title, body) for title, body in out if body.strip()]


def download(book_id: int) -> str:
    urls = [
        f"https://www.gutenberg.org/cache/epub/{book_id}/pg{book_id}.txt",
        f"https://www.gutenberg.org/files/{book_id}/{book_id}-0.txt",
        f"https://www.gutenberg.org/files/{book_id}/{book_id}.txt",
    ]
    last = None
    for url in urls:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "SimrahOpenLibraryBuilder/1.0 (source metadata preserved)"})
            with urllib.request.urlopen(req, timeout=25) as response:
                return response.read().decode("utf-8-sig", errors="replace")
        except Exception as exc:  # try Gutenberg's alternate plain-text paths
            last = exc
    raise RuntimeError(f"Project Gutenberg eBook #{book_id} could not be downloaded: {last}")


def download_url(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "SimrahOpenLibraryBuilder/1.0 (source metadata preserved)"})
    with urllib.request.urlopen(req, timeout=30) as response:
        return response.read().decode("utf-8-sig", errors="replace")


def split_archive_sections(raw: str):
    raw = raw.replace("\r\n", "\n").replace("\r", "\n")
    # The archive's text files place a line of asterisks after the edition metadata and contents.
    if "****************************************" in raw:
        raw = raw.split("****************************************", 1)[1]
    lines = raw.split("\n")
    part, i = 0, 0
    while i < len(lines) - 1:
        title = lines[i].strip()
        if title and len(title) < 180 and re.fullmatch(r"\s*[=-]{3,}\s*", lines[i + 1]):
            part += 1
            lines[i] = f"Chapter {part}: {title}"
            lines[i + 1] = ""
            i += 2
        else:
            i += 1
    return split_sections("\n".join(lines))


def main():
    books = []
    failed = []
    for i, (book_id, title, author, category, subcategory, description, review) in enumerate(BOOKS, 1):
        try:
            raw = download(book_id)
            sections = split_sections(raw)
            if not sections:
                raise ValueError("No readable sections found")
            source_url = f"https://www.gutenberg.org/ebooks/{book_id}"
            rights = ("Project Gutenberg lists this ebook as public domain in the United States. This package is a review candidate, not a legal clearance. ")
            rights += "Verify the exact edition and all authors, editors, translators, introductions and notes under Nigerian law and the laws of every learner territory before publishing."
            books.append({
                "id": f"pg-{book_id}", "title": title, "author": author, "category": category,
                "subcategory": subcategory, "language": "English", "description": description,
                "sourceUrl": source_url, "sourceName": "Project Gutenberg", "license": "Project Gutenberg US public-domain listing; regional review required",
                "rightsConfirmed": False, "attribution": f"{title} by {author}. Project Gutenberg eBook #{book_id} ({source_url}).",
                "rightsNote": rights, "reviewNotes": review,
                "sections": [{"id": f"section-{n:04d}", "title": heading, "text": body} for n, (heading, body) in enumerate(sections, 1)],
            })
            chars = sum(len(s["text"]) for s in books[-1]["sections"])
            print(f"[{i:02d}/{len(BOOKS)}] {title}: {len(sections)} sections, {chars:,} characters", flush=True)
            time.sleep(0.12)
        except Exception as exc:
            failed.append((book_id, title, str(exc)))
            print(f"[skip] {title}: {exc}", flush=True)

    for i, book in enumerate(ARCHIVE_BOOKS, 1):
        try:
            raw = download_url(book["downloadUrl"])
            sections = split_archive_sections(raw)
            if not sections:
                raise ValueError("No readable sections found")
            books.append({
                "id": book["id"], "title": book["title"], "author": book["author"], "category": book["category"],
                "subcategory": book["subcategory"], "language": "English", "description": book["description"],
                "sourceUrl": book["sourceUrl"], "sourceName": "Islamic Internet Archives", "license": book["license"],
                "rightsConfirmed": False, "attribution": f"{book['title']} by {book['author']}. Islamic Internet Archives, Archive of Modern Islamic Thought ({book['sourceUrl']}).",
                "rightsNote": book["rightsNote"], "reviewNotes": book["reviewNotes"],
                "sections": [{"id": f"section-{n:04d}", "title": heading, "text": body} for n, (heading, body) in enumerate(sections, 1)],
            })
            chars = sum(len(s["text"]) for s in books[-1]["sections"])
            print(f"[IA {i:02d}/{len(ARCHIVE_BOOKS)}] {book['title']}: {len(sections)} sections, {chars:,} characters", flush=True)
        except Exception as exc:
            failed.append((book["id"], book["title"], str(exc)))
            print(f"[skip] {book['title']}: {exc}", flush=True)

    package = {
        "format": "simrah-library-book-package", "version": 1,
        "packageId": "simrah-open-library-starter-2026",
        "packageName": "Simrah Open Library Starter · 2026",
        "description": "A curated, review-first set of classic fiction, Islamic history, communication, education, enterprise, science and philosophy texts. Each book retains its Project Gutenberg source attribution and chapter sections.",
        "source": "Project Gutenberg plain-text editions and selected public-domain works from Islamic Internet Archives; source links are recorded per book. Rights are intentionally unconfirmed pending administrator review of the exact edition and learner territories.",
        "createdAt": "2026-10-31", "books": books,
    }
    root = Path(__file__).resolve().parents[1]
    outdir = root / "dist"
    outdir.mkdir(parents=True, exist_ok=True)
    output = outdir / "simrah-open-library-starter-2026.json"
    output.write_text(json.dumps(package, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {output} · {len(books)} books · {output.stat().st_size:,} bytes", flush=True)
    if failed:
        print(f"Skipped {len(failed)} titles; see the lines above.", flush=True)


if __name__ == "__main__":
    main()
