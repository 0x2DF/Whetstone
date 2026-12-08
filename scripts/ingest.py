#!/usr/bin/env python3
"""Load a reviewed Whetstone CSV file into the app through its API.

    python scripts/ingest.py words   outputs/review/words.csv
    python scripts/ingest.py phrases outputs/review/phrases.csv
    python scripts/ingest.py quotes  outputs/review/quotes.csv

Without --write it only previews: it signs in, reads what the app already holds
and reports what would happen. With --write it adds the new rows. It never
changes or deletes an entry.

Only the standard library is used.
"""

import argparse
import csv
import getpass
import http.client
import http.cookiejar
import json
import ssl
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

DEFAULT_URL = "https://localhost:9443"
LOCAL_HOSTS = ("localhost", "127.0.0.1", "::1")

# Longest values the API accepts (docs/ARCHITECTURE.md, Input normalising).
LIMITS = {"Word": 100, "Definition": 5000, "Examples": 5000, "Synonyms": 2000,
          "Author": 200, "Phrase": 600, "Interpretation / Context": 5000}

# For each kind of file: API path, the column holding the entry's text, the
# columns that must be present, and those that must not be blank.
PHRASE_COLUMNS = ("Author", "Phrase", "Interpretation / Context")
KINDS = {
    "words": ("/api/words", "Word",
              ("Word", "Definition", "Examples", "Synonyms"),
              ("Definition", "Examples")),
    "phrases": ("/api/phrases", "Phrase", PHRASE_COLUMNS,
                ("Interpretation / Context",)),
    "quotes": ("/api/phrases", "Phrase", PHRASE_COLUMNS,
               ("Interpretation / Context",)),
}


class Stop(Exception):
    """Something that ends the whole run, with a message for the person."""


# ---------------------------------------------------------------- reading ----

def match_key(text):
    """The app's rule for duplicates (matchKey in packages/shared/src/text.ts).

    Ignores case, spaces, accents and punctuation.
    """
    decomposed = unicodedata.normalize("NFKD", text)
    unmarked = "".join(c for c in decomposed
                       if not unicodedata.category(c).startswith("M"))
    return "".join(c for c in unmarked.lower()
                   if unicodedata.category(c)[0] in "LN")


def length(text):
    """Length as the API counts it, in UTF-16 units."""
    return len(text.encode("utf-16-le")) // 2


def read_rows(path, kind):
    """Return [(line number, {column: value})] for rows that hold anything."""
    columns = KINDS[kind][2]
    try:
        with open(path, encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle, strict=True, restval="")
            missing = [c for c in columns if c not in (reader.fieldnames or [])]
            if missing:
                raise Stop(f"{path} is not a {kind} file: no column "
                           f"{', '.join(missing)}. Columns must be separated "
                           "by commas.")
            rows = []
            line = reader.line_num + 1
            for row in reader:
                extra = row.pop(None, [])
                if any(v.strip() for v in [*row.values(), *extra]):
                    if any(v.strip() for v in extra):
                        row[None] = extra
                    rows.append((line, row))
                line = reader.line_num + 1
            return rows
    except UnicodeDecodeError:
        raise Stop(f"{path} is not saved as UTF-8. Save it again as "
                   "'CSV UTF-8' and retry.")
    except csv.Error as error:
        raise Stop(f"{path} cannot be read as CSV: {error}")
    except OSError as error:
        raise Stop(f"Cannot open {path}: {error.strerror}")


def build_entry(kind, row):
    """Turn a row into the request body. Raises ValueError with every problem."""
    _, _, columns, required = KINDS[kind]
    problems = []
    if None in row:
        problems.append("more values than columns")
    for column in columns:
        if "\0" in row[column]:
            problems.append(f"{column} contains a character that cannot be saved")
        if length(row[column]) > LIMITS[column]:
            problems.append(f"{column} is longer than {LIMITS[column]} characters")
    for column in required:
        if not row[column].strip():
            problems.append(f"{column} is blank")

    if kind == "words":
        # Sent as written: the API splits and tidies examples and synonyms.
        entry = {"word": row["Word"].strip(),
                 "definition": row["Definition"].strip(),
                 "examples": row["Examples"],
                 "synonyms": row["Synonyms"]}
    else:
        flag = row.get("unverified_author", "").strip().lower()
        if flag not in ("", "true", "false"):
            problems.append("unverified_author must be true or false")
        author = row["Author"].strip()
        # Clearing a suggested author during review also clears its flag.
        entry = {"type": "quote" if kind == "quotes" else "phrase",
                 "author": author,
                 "phrase": row["Phrase"].strip(),
                 "interpretation": row["Interpretation / Context"].strip(),
                 "unverifiedAuthor": flag == "true" and author != ""}

    if problems:
        raise ValueError("; ".join(problems))
    return entry


def prepare(kind, rows):
    """Sort rows into (to send, skipped, failed), without asking the app."""
    text_column = KINDS[kind][1]
    ready, skipped, failed, seen = [], [], [], {}
    for line, row in rows:
        label = " ".join(row[text_column].split())
        key = match_key(label)
        if not key:
            skipped.append((line, label, f"no {text_column.lower()} text"))
        elif key in seen:
            skipped.append((line, label, f"repeats line {seen[key]}"))
        else:
            try:
                ready.append((line, label, key, build_entry(kind, row)))
                seen[key] = line
            except ValueError as error:
                failed.append((line, label, str(error)))
    return ready, skipped, failed


# -------------------------------------------------------------------- API ----

class Api:
    """A signed-in connection to the app."""

    def __init__(self, url, ca=None):
        parts = urllib.parse.urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise Stop(f"Not a web address: {url}")
        if parts.scheme == "http" and parts.hostname not in LOCAL_HOSTS:
            raise Stop("Use https, so the password is not sent unprotected.")
        self.url = url.rstrip("/")
        try:
            context = ssl.create_default_context(cafile=ca)
        except (OSError, ssl.SSLError) as error:
            raise Stop(f"Cannot read the certificate {ca}: {error}")
        # The app is on this PC or the home network, so no proxy is used.
        self.opener = urllib.request.build_opener(
            urllib.request.ProxyHandler({}),
            urllib.request.HTTPSHandler(context=context),
            urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))

    def request(self, method, path, body=None):
        """Return (status, decoded JSON or None). Raises Stop if unreachable."""
        data = None if body is None else json.dumps(body).encode()
        headers = {"Content-Type": "application/json"} if data else {}
        request = urllib.request.Request(self.url + path, data=data,
                                         headers=headers, method=method)
        try:
            try:
                response = self.opener.open(request, timeout=30)
            except urllib.error.HTTPError as error:
                response = error
            with response:
                status, raw = response.status, response.read()
        except (OSError, http.client.HTTPException) as error:
            reason = getattr(error, "reason", error)
            if isinstance(reason, ssl.SSLCertVerificationError):
                raise Stop("The app's certificate is not trusted on this PC. "
                           "Copy it out as the README describes and pass "
                           "--ca root.crt")
            raise Stop(f"Cannot reach {self.url}: {reason}")
        try:
            return status, json.loads(raw) if raw else None
        except ValueError:
            return status, None

    def sign_in(self, email, password):
        status, body = self.request("POST", "/api/auth/login",
                                    {"email": email, "password": password})
        if status != 200:
            raise Stop(f"Sign-in failed: {describe(status, body)}")

    def existing_keys(self, kind):
        path, text_column, _, _ = KINDS[kind]
        status, body = self.request("GET", path)
        if status != 200 or not isinstance(body, list):
            raise Stop(f"Cannot read the existing {kind}: {describe(status, body)}")
        # Phrases and quotes share one list, and a text may appear only once.
        return {match_key(item[text_column.lower()]) for item in body}


def describe(status, body):
    """The API's error message and field messages, or the bare status."""
    if not isinstance(body, dict):
        return f"HTTP {status}"
    text = str(body.get("error", f"HTTP {status}"))
    fields = body.get("fields")
    if fields:
        text += " (" + ", ".join(f"{k}: {v}" for k, v in fields.items()) + ")"
    return text


# ---------------------------------------------------------------- loading ----

def load(api, kind, rows, write, out=print):
    """Preview or add the rows, print a summary and return the counts."""
    ready, skipped, failed = prepare(kind, rows)
    existing = api.existing_keys(kind)
    new = []
    for line, label, key, entry in ready:
        if key in existing:
            skipped.append((line, label, "already in the app"))
        else:
            new.append((line, label, entry))

    added, stopped = 0, None
    if write:
        try:
            for line, label, entry in new:
                status, body = api.request("POST", KINDS[kind][0], entry)
                if status == 201:
                    added += 1
                    if added % 100 == 0:
                        out(f"  {added} added...")
                elif status == 409:
                    skipped.append((line, label, "already in the app"))
                elif status == 401:
                    raise Stop("The app signed the script out.")
                else:
                    failed.append((line, label, describe(status, body)))
        except Stop as error:
            stopped = error

    present = sum(reason == "already in the app" for _, _, reason in skipped)
    for line, label, reason in sorted(skipped):
        # A second run would otherwise list the whole file.
        if reason != "already in the app":
            out(f'Skipped line {line} "{label}": {reason}')
    for line, label, reason in sorted(failed):
        out(f'Failed line {line} "{label}": {reason}')

    inserted = added if write else len(new)
    out(f"{'Inserted' if write else 'Would insert'} {inserted}, "
        f"skipped {len(skipped)} ({present} already in the app), "
        f"failed {len(failed)}")
    if stopped:
        raise Stop(f"{stopped} Stopped early. Run the command again to add "
                   "the rest.")
    if not write:
        out("Preview only: nothing was changed. Add --write to insert.")
    return {"inserted": inserted, "skipped": len(skipped), "failed": len(failed)}


def check_kind(kind, path):
    """Phrase and quote files look alike, so a swapped name is refused."""
    name = Path(path).stem.lower()
    if name in KINDS and name != kind:
        raise Stop(f"{Path(path).name} would be loaded as {kind}. If that is "
                   "intended, rename the file.")


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("kind", choices=KINDS, help="what the file holds")
    parser.add_argument("file", type=Path, help="reviewed CSV file")
    parser.add_argument("--write", action="store_true",
                        help="add the rows (otherwise only preview)")
    parser.add_argument("--url", default=DEFAULT_URL,
                        help=f"address of the app (default {DEFAULT_URL})")
    parser.add_argument("--email", help="account to sign in with")
    parser.add_argument("--ca", help="the app's root certificate, if this PC "
                                     "does not trust it")
    args = parser.parse_args(argv)
    # A character the console cannot show must not end a load halfway.
    sys.stdout.reconfigure(errors="replace")

    try:
        check_kind(args.kind, args.file)
        rows = read_rows(args.file, args.kind)
        api = Api(args.url, args.ca)
        email = args.email or input("Email: ").strip()
        api.sign_in(email, getpass.getpass("Password: "))
        result = load(api, args.kind, rows, args.write)
    except Stop as error:
        print(error, file=sys.stderr)
        return 2
    except (KeyboardInterrupt, EOFError):
        print("\nStopped.", file=sys.stderr)
        return 2
    return 1 if result["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
