#!/usr/bin/env python3
"""Pre-parse and fill the Whetstone sample workbook into review CSV files.

Covers steps 2 (pre-parse) and 3 (fill) of the ingestion script described in
docs/Whetstone Overview.md. It never touches the app: the output is for review.

    python scripts/preparse.py                 # look up blanks online, then write
    python scripts/preparse.py --offline       # use only the cache and the drafts
    python scripts/preparse.py --force         # overwrite existing review files

Only the standard library is used. Words (nothing else) are sent to the Free
Dictionary API and Datamuse. Datamuse's key is read from DATAMUSE_API_KEY.

Hand-written knowledge lives next to the script, not in it:
    data/corrections.json  spelling fixes, topic routing, phrase interpretations
    data/drafts.tsv        part of speech and drafted values for words
"""

import argparse
import csv
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = Path(__file__).resolve().parent / "data"

TABLE_NS = "urn:oasis:names:tc:opendocument:xmlns:table:1.0"
TEXT_NS = "urn:oasis:names:tc:opendocument:xmlns:text:1.0"

DICTIONARY_URL = "https://api.dictionaryapi.dev/api/v2/entries/en/"
DATAMUSE_URL = "https://api.datamuse.com/words"
USER_AGENT = "preparse-script/1.0"

POS_FULL = {"n": "noun", "v": "verb", "adj": "adjective", "adv": "adverb",
            "interj": "interjection", "conj": "conjunction", "prep": "preposition"}
POS_PREFIX = re.compile(r"^\s*\(?\b(adj|adv|interj|conj|prep|n|v)\b\s*[.)]\s*", re.I)
SENTENCE_GLUE = re.compile(r"(?<=[a-z’'][.!?])(?=[A-Z])")
MAX_SYNONYMS = 5
# Dictionary senses carrying these labels are rarely the one a learner wants.
ODD_SENSE = re.compile(r"^\([^)]*(obsolete|archaic|dated|rare|historical|law|heraldry|"
                       r"nautical|dialectal?|nonstandard)", re.I)

WORD_FIELDS = ["Word", "Definition", "Examples", "Synonyms", "Source", "Notes"]
PHRASE_FIELDS = ["Author", "Phrase", "Interpretation / Context",
                 "unverified_author", "Source", "Notes"]


# ---------------------------------------------------------------- reading ----

def cell_text(element):
    """Text of an ODS paragraph, including repeated spaces, tabs and breaks."""
    out = element.text or ""
    for child in element:
        if child.tag == f"{{{TEXT_NS}}}s":
            out += " " * int(child.get(f"{{{TEXT_NS}}}c", "1"))
        elif child.tag == f"{{{TEXT_NS}}}tab":
            out += " "
        elif child.tag == f"{{{TEXT_NS}}}line-break":
            out += "\n"
        elif not child.tag.endswith("annotation"):
            out += cell_text(child)
        out += child.tail or ""
    return out


def read_workbook(path):
    """Return {tab name: [(row number, [cells])]} for non-empty rows."""
    with zipfile.ZipFile(path) as archive:
        root = ET.fromstring(archive.read("content.xml"))
    tabs = {}
    for table in root.iter(f"{{{TABLE_NS}}}table"):
        rows, number = [], 0
        for row in table.iter(f"{{{TABLE_NS}}}table-row"):
            cells = []
            for cell in row:
                repeat = int(cell.get(f"{{{TABLE_NS}}}number-columns-repeated", "1"))
                text = "\n".join(cell_text(p) for p in cell.findall(f"{{{TEXT_NS}}}p"))
                cells += [text] * min(repeat, 12)
            number += 1
            if any(c.strip() for c in cells):
                rows.append((number, cells))
            number += int(row.get(f"{{{TABLE_NS}}}number-rows-repeated", "1")) - 1
        tabs[table.get(f"{{{TABLE_NS}}}name")] = rows
    return tabs


def read_drafts(path):
    """word -> {pos, definition, example, synonyms}.

    A value starting with "!" replaces whatever the sheet or a lookup gave.
    """
    drafts = {}
    if not path.exists():
        return drafts
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.strip() or line.startswith("#"):
            continue
        parts = [p.strip() for p in line.split("|")]
        parts += [""] * (5 - len(parts))
        drafts[key(parts[0])] = dict(zip(("pos", "definition", "example", "synonyms"),
                                         parts[1:5]))
    return drafts


# --------------------------------------------------------------- cleaning ----

def key(text):
    return re.sub(r"[\W_]+", "", text.casefold())


def squash(text):
    return re.sub(r"\s+", " ", text.replace(" ", " ")).strip()


def capitalize(text):
    return text[:1].upper() + text[1:]


def sentence(text):
    text = capitalize(squash(text)).rstrip(" ;,")
    if text and text[-1] not in ".!?\"”)":
        text += "."
    return text


def unique(items):
    seen, out = set(), []
    for item in items:
        item = squash(item)
        if item and key(item) not in seen:
            seen.add(key(item))
            out.append(item)
    return out


def split_synonyms(text):
    return unique(s.strip(" .").lower() for s in re.split(r"[;,\n]", text))


def split_examples(text):
    """One sentence per item. Never splits on commas or semicolons."""
    return unique(sentence(part) for line in text.split("\n")
                  for part in SENTENCE_GLUE.split(line) if part.strip())


def split_senses(text):
    """Split a definition cell into (pos, [senses]).

    Lines are separate senses. Semicolons inside a line are left alone.
    """
    pos, senses = "", []
    for line in SENTENCE_GLUE.sub("\n", text).split("\n"):
        line = squash(line)
        match = POS_PREFIX.match(line)
        if match:
            tag = match.group(1).lower()
            line = line[match.end():]
            # Keep the tag on a later sense only when it differs from the first.
            if pos and tag != pos:
                line = f"{tag}. {line}"
            pos = pos or tag
        if line:
            senses.append(line)
    return pos, senses


def format_definition(pos, senses):
    body = "; ".join(s.strip(" ;").rstrip(".") for s in senses if s.strip(" ;."))
    if not body:
        return ""
    body = sentence(body)
    return f"{pos}. {body}" if pos else body


def is_bare_synonym(senses):
    """A one or two word "definition" such as "Hate" is really a synonym."""
    if len(senses) != 1:
        return False
    parts = [p for p in re.split(r"[;,]", senses[0].rstrip(".")) if p.strip()]
    return bool(parts) and all(len(p.split()) <= 1 for p in parts) \
        or len(senses[0].split()) <= 2


def fix_text(text, replacements):
    for wrong, right in replacements.items():
        text = re.sub(rf"(?<!\w){re.escape(wrong)}(?!\w)", right, text)
    return text


# ---------------------------------------------------------------- lookups ----

class Lookup:
    """Cached calls to the two word services. Failures are not cached."""

    def __init__(self, cache_path, offline, delay):
        self.path, self.offline, self.delay = cache_path, offline, delay
        self.cache = (json.loads(cache_path.read_text(encoding="utf-8"))
                      if cache_path.exists() else {})
        self.failed, self.calls = set(), 0

    def save(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.write_text(json.dumps(self.cache, ensure_ascii=False), encoding="utf-8")

    def _get(self, cache_key, url):
        if cache_key in self.cache:
            return self.cache[cache_key]
        if self.offline:
            return []
        for attempt in range(4):
            time.sleep(self.delay)
            try:
                request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
                with urllib.request.urlopen(request, timeout=20) as response:
                    result = json.load(response)
                break
            except urllib.error.HTTPError as error:
                if error.code == 404:
                    result = []
                    break
                wait = 60 if error.code == 429 else 3 * (attempt + 1)
            except (OSError, ValueError):
                wait = 3 * (attempt + 1)
            if attempt < 3:
                time.sleep(wait)
        else:
            self.failed.add(cache_key)
            return []
        self.cache[cache_key] = result
        self.calls += 1
        if self.calls % 25 == 0:
            self.save()
            print(f"  {self.calls} lookups...", flush=True)
        return result

    def dictionary(self, word, pos):
        """Meanings for a word, those matching the part of speech first."""
        entries = self._get("dict:" + word.lower(),
                            DICTIONARY_URL + urllib.parse.quote(word.lower()))
        meanings = [m for e in entries for m in e.get("meanings", [])]
        wanted = POS_FULL.get(pos)
        if wanted:
            meanings = [m for m in meanings if m.get("partOfSpeech") == wanted]
        return meanings

    def datamuse(self, word):
        params = {"rel_syn": word.lower(), "max": MAX_SYNONYMS}
        cache_key = "muse:" + word.lower()
        if os.environ.get("DATAMUSE_API_KEY"):
            params["k"] = os.environ["DATAMUSE_API_KEY"]
        result = self._get(cache_key, DATAMUSE_URL + "?" + urllib.parse.urlencode(params))
        return [item["word"] for item in result]


def uses_word(text, word):
    stem = word.lower()[:max(3, len(word) - 3)]
    return stem in text.lower()


# ------------------------------------------------------------------ words ----

def build_word(raw, drafts, fixes, lookup):
    original = squash(raw["word"])
    word = fixes["words"].get(original, original)
    notes = list(raw.get("notes", []))
    if word != original:
        notes.append(f'Word was "{original}"')
    draft = drafts.get(key(word), {})
    source = {}

    def forced(field):
        value = draft.get(field, "")
        return value[1:].strip() if value.startswith("!") else ""

    def drafted(field):
        return draft.get(field, "").lstrip("!").strip()

    sheet_pos, senses = split_senses(fix_text(raw.get("definition", ""), fixes["text"]))
    synonyms = split_synonyms(fix_text(raw.get("synonyms", ""), fixes["text"]))
    examples = split_examples(fix_text(raw.get("examples", ""), fixes["text"]))
    if synonyms:
        source["synonyms"] = "sheet"

    if senses and is_bare_synonym(senses):
        moved = [re.sub(r"^(a|an|the) ", "", s) for s in split_synonyms(senses[0])]
        moved = [s for s in moved if key(s) != key(word)]
        synonyms = unique(synonyms + moved)
        source["synonyms"] = "sheet"
        senses = []
        notes.append("Short definition moved to synonyms")

    # The curated part of speech wins, so a mis-tagged sheet row gets corrected.
    pos = drafted("pos") or sheet_pos
    if sheet_pos and pos != sheet_pos:
        notes.append(f"Part of speech changed from {sheet_pos}. to {pos}.")

    meanings = None

    def online():
        nonlocal meanings
        if meanings is None:
            meanings = lookup.dictionary(word, pos)
        return meanings

    if forced("definition"):
        if senses:
            notes.append("Definition replaced; sheet had: " + "; ".join(senses))
        senses, source["definition"] = [forced("definition")], "draft"
    elif senses:
        source["definition"] = "sheet"
    else:
        found = [d["definition"] for m in online() for d in m.get("definitions", [])
                 if not ODD_SENSE.match(d["definition"])]
        if found:
            senses, source["definition"] = found[:1], "dictionaryapi"
        elif drafted("definition"):
            senses, source["definition"] = [drafted("definition")], "draft"

    if forced("example"):
        if examples:
            notes.append("Example replaced; sheet had: " + " / ".join(examples))
        examples, source["examples"] = [sentence(forced("example"))], "draft"
    elif examples:
        source["examples"] = "sheet"
    else:
        found = [d["example"] for m in online() for d in m.get("definitions", [])
                 if len(d.get("example", "").split()) >= 4
                 and uses_word(d["example"], word)]
        if found:
            examples, source["examples"] = [sentence(found[0])], "dictionaryapi"
        elif drafted("example"):
            examples, source["examples"] = [sentence(drafted("example"))], "draft"

    if forced("synonyms"):
        if source.get("synonyms") == "sheet":
            notes.append("Synonyms replaced; sheet had: " + ", ".join(synonyms))
        synonyms, source["synonyms"] = split_synonyms(forced("synonyms")), "draft"
    elif not synonyms:
        found = [s for m in online() for s in m.get("synonyms", [])]
        found += [s for m in online() for d in m.get("definitions", [])
                  for s in d.get("synonyms", [])]
        synonyms = [s for s in split_synonyms(";".join(found)) if key(s) != key(word)]
        if synonyms:
            source["synonyms"] = "dictionaryapi"
        else:
            synonyms = [s for s in split_synonyms(";".join(lookup.datamuse(word)))
                        if key(s) != key(word)]
            if synonyms:
                source["synonyms"] = "datamuse"
            elif drafted("synonyms"):
                synonyms, source["synonyms"] = split_synonyms(drafted("synonyms")), "draft"
        synonyms = synonyms[:MAX_SYNONYMS]

    return {
        "Word": capitalize(word) if word != "e (Euler's number)" else word,
        "Definition": format_definition(pos, senses),
        "Examples": "\n".join(examples),
        "Synonyms": "; ".join(synonyms),
        "Source": "; ".join([raw["origin"]] + [f"{k}={v}" for k, v in source.items()]),
        "Notes": "; ".join(notes),
    }


# ---------------------------------------------------------------- phrases ----

def build_phrase(raw, fixes):
    original = squash(raw["phrase"])
    info = fixes["phrases"].get(original, {})
    text = info.get("phrase") or capitalize(fix_text(original, fixes["text"]))
    if raw["type"] == "phrase":
        text = text if info.get("phrase") else text.rstrip(".")
    elif text[-1] not in ".!?\"”":
        text += "."
    notes = list(raw.get("notes", []))
    if text.rstrip(".") != original.rstrip("."):
        notes.append(f'Text was "{original}"')
    if info.get("note"):
        notes.append(info["note"])

    sheet_author = squash(fix_text(raw.get("author", ""), fixes["text"]))
    author, unverified, source = sheet_author, False, {}
    if sheet_author:
        source["author"] = "sheet"
    elif info.get("author"):
        author, unverified, source["author"] = info["author"], True, "suggested"

    sheet_meaning = raw.get("interpretation", "").strip()
    if info.get("interpretation"):
        meaning = info["interpretation"]
        source["interpretation"] = "sheet, edited" if sheet_meaning else "draft"
    else:
        meaning = sentence(fix_text(sheet_meaning, fixes["text"])) if sheet_meaning else ""
        if meaning:
            source["interpretation"] = "sheet"

    return {
        "Author": author,
        "Phrase": text,
        "Interpretation / Context": meaning,
        "unverified_author": "true" if unverified else "false",
        "Source": "; ".join([raw["origin"]] + [f"{k}={v}" for k, v in source.items()]),
        "Notes": "; ".join(notes),
    }


# --------------------------------------------------------------- assembly ----

def collect(tabs, fixes):
    """Turn the five tabs into raw word and phrase records."""
    words, phrases = [], []

    def cells(row, count):
        return (row + [""] * count)[:count]

    for number, row in tabs.get("Vocab", [])[1:]:
        word, definition, examples, synonyms = cells(row, 4)  # rest is ignored
        words.append({"word": word, "definition": definition, "examples": examples,
                      "synonyms": synonyms, "origin": f"Vocab row {number}"})

    for tab, kind in (("Phrases & Sayings", "phrase"), ("Quotes", "quote")):
        for number, row in tabs.get(tab, [])[1:]:
            author, phrase, meaning = cells(row, 3)
            phrases.append({"type": kind, "author": author, "phrase": phrase,
                            "interpretation": meaning, "origin": f"{tab} row {number}"})

    for number, row in tabs.get("Topics", [])[1:]:
        topic, description = cells(row, 2)
        name = squash(topic)
        origin = f"Topics row {number}"
        route = fixes["topics"].get(name, "phrase")
        if route == "word":
            words.append({"word": name, "definition": description, "origin": origin})
        else:
            phrases.append({"type": "phrase", "phrase": name,
                            "interpretation": description, "origin": origin})

    pair = []
    for number, row in tabs.get("Facts", []):
        term, _, meaning = row[0].partition(":")
        term = fixes["words"].get(squash(term), squash(term))
        pair.append(f"{term}: {squash(meaning)}")
        words.append({"word": term, "definition": squash(meaning),
                      "origin": f"Facts row {number}"})
    if pair:
        phrases.append({"type": "phrase", "phrase": "Resistance vs Resilience",
                        "interpretation": ". ".join(pair) + ".",
                        "origin": "Facts tab"})
    return words, phrases


def dedupe(records, field, aliases, dropped):
    """Drop rows without text and repeats of an earlier row."""
    seen, out = {}, []
    for record in records:
        text = squash(record[field])
        if not text:
            dropped.append(f'{record["origin"]}: no {field} text')
            continue
        identity = key(aliases.get(text, text))
        if identity in seen:
            dropped.append(f'{record["origin"]}: "{text}" duplicates {seen[identity]}')
            continue
        seen[identity] = record["origin"]
        out.append(record)
    return out


def write_csv(path, fields, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(rows)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("input", nargs="?", type=Path, default=ROOT / "inputs" / "sample.ods")
    parser.add_argument("--out", type=Path, default=ROOT / "outputs" / "review")
    parser.add_argument("--offline", action="store_true", help="no network lookups")
    parser.add_argument("--force", action="store_true", help="overwrite review files")
    parser.add_argument("--delay", type=float, default=0.6, help="seconds between lookups")
    args = parser.parse_args()

    targets = [args.out / n for n in ("words.csv", "phrases.csv", "quotes.csv", "report.md")]
    if not args.force and any(t.exists() for t in targets):
        sys.exit(f"Review files already exist in {args.out}. They may hold your "
                 "corrections; pass --force to overwrite them.")

    fixes = json.loads((DATA / "corrections.json").read_text(encoding="utf-8"))
    drafts = read_drafts(DATA / "drafts.tsv")
    raw_words, raw_phrases = collect(read_workbook(args.input), fixes)

    dropped = []
    raw_words = dedupe(raw_words, "word", fixes["words"], dropped)
    aliases = dict(fixes["duplicates"])
    # A phrase that is already a word (Bona fide) is kept only as the word.
    word_keys = {key(fixes["words"].get(squash(r["word"]), r["word"])) for r in raw_words}
    kept = []
    for record in raw_phrases:
        text = squash(record["phrase"])
        if text and key(text) in word_keys and record["origin"] != "Facts tab":
            dropped.append(f'{record["origin"]}: "{text}" is already in words')
        else:
            kept.append(record)
    raw_phrases = dedupe(kept, "phrase", aliases, dropped)

    lookup = Lookup(ROOT / "outputs" / "lookup_cache.json", args.offline, args.delay)
    try:
        words = [build_word(r, drafts, fixes, lookup) for r in raw_words]
    finally:
        lookup.save()
    built = [(r["type"], build_phrase(r, fixes)) for r in raw_phrases]
    phrases = [row for kind, row in built if kind == "phrase"]
    quotes = [row for kind, row in built if kind == "quote"]

    args.out.mkdir(parents=True, exist_ok=True)
    write_csv(targets[0], WORD_FIELDS, words)
    write_csv(targets[1], PHRASE_FIELDS, phrases)
    write_csv(targets[2], PHRASE_FIELDS, quotes)

    report = ["# Pre-parse report", ""]
    report.append(f"Rows written: {len(words)} words, {len(phrases)} phrases, "
                  f"{len(quotes)} quotes.")
    report += ["", "## Where word values came from", "",
               "| Field | sheet | dictionaryapi | datamuse | draft | blank |",
               "| --- | --- | --- | --- | --- | --- |"]
    for field, column in (("definition", "Definition"), ("examples", "Examples"),
                          ("synonyms", "Synonyms")):
        counts = [sum(f"{field}={s}" in w["Source"] for w in words)
                  for s in ("sheet", "dictionaryapi", "datamuse", "draft")]
        counts.append(sum(not w[column] for w in words))
        report.append(f"| {column} | " + " | ".join(map(str, counts)) + " |")

    blanks = [f'{w["Word"]}: {c}' for w in words for c in WORD_FIELDS[:4] if not w[c]]
    blanks += [f'{p["Phrase"]}: interpretation' for p in phrases + quotes
               if not p["Interpretation / Context"]]
    suggested = sum(p["unverified_author"] == "true" for p in phrases + quotes)
    report += ["", f"Suggested authors to confirm: {suggested}."]
    for title, items in (("Rows dropped", dropped), ("Still blank", blanks),
                         ("Lookups that failed (rerun to retry)", sorted(lookup.failed))):
        report += ["", f"## {title} ({len(items)})", ""]
        report += [f"- {item}" for item in items] or ["None."]
    targets[3].write_text("\n".join(report) + "\n", encoding="utf-8")

    print(f"Wrote {len(words)} words, {len(phrases)} phrases, {len(quotes)} quotes "
          f"to {args.out}")
    print(f"Dropped {len(dropped)}, still blank {len(blanks)}, "
          f"failed lookups {len(lookup.failed)}")


if __name__ == "__main__":
    main()
