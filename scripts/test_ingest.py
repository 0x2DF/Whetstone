"""Tests for ingest.py.

    python -m unittest discover -s scripts -v

A small stand-in for the app runs on this PC, so no real app or data is used.
The tests of the review files read outputs/review, or the folder named in
WHETSTONE_REVIEW_DIR, and are skipped when it has no CSV files.
"""

import contextlib
import csv
import io
import json
import os
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

import ingest

REVIEW = Path(os.environ.get("WHETSTONE_REVIEW_DIR")
              or Path(__file__).resolve().parent.parent / "outputs" / "review")

EMAIL, PASSWORD = "tester@example.com", "stand-in-password"


class FakeApp(BaseHTTPRequestHandler):
    """Enough of the API: sign in, list, add, and refuse duplicates."""

    def log_message(self, *args):
        pass

    def reply(self, status, body, cookie=None):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(data)

    def signed_in(self):
        return "whetstone.sid=ok" in self.headers.get("Cookie", "")

    def do_GET(self):
        if not self.signed_in():
            return self.reply(401, {"error": "Not signed in"})
        self.reply(200, self.server.entries[self.path])

    def do_POST(self):
        if self.headers["Content-Type"] != "application/json":
            return self.reply(415, {"error": "Send JSON"})
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        if self.path == "/api/auth/login":
            if body != {"email": EMAIL, "password": PASSWORD}:
                return self.reply(401, {"error": "Wrong email or password"})
            return self.reply(200, {}, "whetstone.sid=ok; Path=/; HttpOnly")
        if not self.signed_in():
            return self.reply(401, {"error": "Not signed in"})
        self.server.posted.append(body)
        if self.server.answers:
            return self.reply(*self.server.answers.pop(0))
        field = "word" if self.path == "/api/words" else "phrase"
        entries = self.server.entries[self.path]
        if ingest.match_key(body[field]) in {
                ingest.match_key(e[field]) for e in entries}:
            return self.reply(409, {"error": "Already in the list", "id": 1})
        entries.append(body)
        self.reply(201, body)


class WithApp(unittest.TestCase):
    def setUp(self):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), FakeApp)
        self.server.entries = {"/api/words": [], "/api/phrases": []}
        self.server.posted, self.server.answers = [], []
        threading.Thread(target=self.server.serve_forever, args=(0.05,),
                         daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.url = f"http://127.0.0.1:{self.server.server_port}"
        self.printed = []

    def api(self):
        api = ingest.Api(self.url)
        api.sign_in(EMAIL, PASSWORD)
        return api

    def load(self, kind, rows, write=True):
        return ingest.load(self.api(), kind, rows, write, self.printed.append)


def word(name="Abate", line=2, **changes):
    row = {"Word": name, "Definition": "v. To lessen.",
           "Examples": "The storm abated.", "Synonyms": "lessen"}
    row.update(changes)
    return line, row


def phrase(text="Sine qua non", line=2, **changes):
    row = {"Author": "", "Phrase": text, "Interpretation / Context": "Essential.",
           "unverified_author": "false"}
    row.update(changes)
    return line, row


class MatchKey(unittest.TestCase):
    def test_ignores_case_spaces_accents_and_punctuation(self):
        self.assertEqual(ingest.match_key("  Déjà-vu! "), "dejavu")
        self.assertEqual(ingest.match_key("Bona fide"), ingest.match_key("Bonafide"))
        self.assertEqual(ingest.match_key("...!"), "")


class Reading(unittest.TestCase):
    def read(self, content, kind="words", encoding="utf-8"):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "file.csv"
            path.write_bytes(content.encode(encoding))
            return ingest.read_rows(path, kind)

    HEADER = "Word,Definition,Examples,Synonyms\r\n"

    def test_reads_bom_quotes_and_lines_inside_a_value(self):
        rows = self.read("﻿" + self.HEADER +
                         'Abate,"To lessen; to ease.","One, two.\nThree.",ease\r\n'
                         "\r\n,,,\r\nAbet,To help.,He abetted.,\r\n")
        self.assertEqual([line for line, _ in rows], [2, 6])
        self.assertEqual(rows[0][1]["Examples"], "One, two.\nThree.")

    def test_refuses_a_file_not_saved_as_utf8(self):
        with self.assertRaisesRegex(ingest.Stop, "UTF-8"):
            self.read(self.HEADER + "Déjà vu,Seen.,Again.,\r\n", encoding="cp1252")

    def test_refuses_the_wrong_columns_or_separator(self):
        with self.assertRaisesRegex(ingest.Stop, "no column Word"):
            self.read("Author,Phrase,Interpretation / Context\r\n")
        with self.assertRaisesRegex(ingest.Stop, "separated by commas"):
            self.read(self.HEADER.replace(",", ";"))

    def test_refuses_an_unclosed_quote(self):
        with self.assertRaisesRegex(ingest.Stop, "CSV"):
            self.read(self.HEADER + 'Abate,"To lessen.,x,y\r\n')

    def test_refuses_a_missing_file(self):
        with self.assertRaisesRegex(ingest.Stop, "Cannot open"):
            ingest.read_rows("no-such-file.csv", "words")

    def test_an_unquoted_comma_fails_the_row(self):
        rows = self.read(self.HEADER + "Abate,To lessen,or ease,x,y\r\n")
        _, _, failed = ingest.prepare("words", rows)
        self.assertIn("more values than columns", failed[0][2])


class Preparing(unittest.TestCase):
    def test_sends_examples_and_synonyms_as_written(self):
        examples = "First, with a comma.\nSecond; with a semicolon."
        ready, _, _ = ingest.prepare(
            "words", [word(Examples=examples, Synonyms="a; b, c")])
        self.assertEqual(ready[0][3]["examples"], examples)
        self.assertEqual(ready[0][3]["synonyms"], "a; b, c")

    def test_skips_a_row_without_text_and_a_repeat(self):
        ready, skipped, failed = ingest.prepare(
            "words", [word("Abate", 2), word("  ", 3), word("abate.", 4)])
        self.assertEqual((len(ready), failed), (1, []))
        self.assertEqual([reason for *_, reason in skipped],
                         ["no word text", "repeats line 2"])

    def test_fails_blank_required_values_instead_of_filling_them(self):
        _, _, failed = ingest.prepare(
            "words", [word(Definition=" ", Examples="\n")])
        self.assertEqual(failed[0][2], "Definition is blank; Examples is blank")
        _, _, failed = ingest.prepare(
            "quotes", [phrase(**{"Interpretation / Context": ""})])
        self.assertIn("blank", failed[0][2])

    def test_synonyms_and_author_may_be_blank(self):
        self.assertEqual(ingest.prepare("words", [word(Synonyms="")])[2], [])
        self.assertEqual(ingest.prepare("phrases", [phrase()])[2], [])

    def test_length_limits(self):
        self.assertEqual(ingest.prepare("words", [word("a" * 100)])[2], [])
        self.assertEqual(len(ingest.prepare("words", [word("a" * 101)])[2]), 1)
        self.assertEqual(len(ingest.prepare("phrases", [phrase("a" * 601)])[2]), 1)
        # The API counts a character outside the basic plane twice.
        self.assertEqual(
            len(ingest.prepare("words", [word("\U0001d400" * 51)])[2]), 1)

    def test_a_failed_row_does_not_hide_a_later_good_one(self):
        ready, skipped, failed = ingest.prepare(
            "words", [word(line=2, Definition=""), word(line=3)])
        self.assertEqual((len(ready), len(skipped), len(failed)), (1, 0, 1))

    def test_unverified_author(self):
        def flag(**changes):
            ready, _, failed = ingest.prepare("quotes", [phrase(**changes)])
            return ready[0][3]["unverifiedAuthor"] if ready else failed[0][2]

        self.assertTrue(flag(Author="Seneca", unverified_author="TRUE"))
        self.assertFalse(flag(Author="Seneca", unverified_author=""))
        self.assertFalse(flag(Author="", unverified_author="true"))
        self.assertIn("true or false", flag(unverified_author="maybe"))

    def test_the_kind_sets_the_type(self):
        for kind, expected in (("phrases", "phrase"), ("quotes", "quote")):
            ready, _, _ = ingest.prepare(kind, [phrase()])
            self.assertEqual(ready[0][3]["type"], expected)

    def test_refuses_a_swapped_file(self):
        with self.assertRaises(ingest.Stop):
            ingest.check_kind("quotes", "outputs/review/phrases.csv")
        ingest.check_kind("quotes", "my-favourites.csv")


class Loading(WithApp):
    def test_preview_writes_nothing(self):
        result = self.load("words", [word()], write=False)
        self.assertEqual(result, {"inserted": 1, "skipped": 0, "failed": 0})
        self.assertEqual(self.server.posted, [])
        self.assertIn("Preview only", self.printed[-1])

    def test_a_second_run_adds_nothing(self):
        rows = [word("Abate", 2), word("Abet", 3)]
        self.assertEqual(self.load("words", rows)["inserted"], 2)
        again = self.load("words", rows)
        self.assertEqual(again, {"inserted": 0, "skipped": 2, "failed": 0})
        self.assertEqual(len(self.server.posted), 2)

    def test_a_quote_already_stored_as_a_phrase_is_skipped(self):
        self.load("phrases", [phrase("Carpe diem")])
        self.assertEqual(self.load("quotes", [phrase("Carpe diem.")])["skipped"], 1)

    def test_counts_refusals_and_carries_on(self):
        self.server.answers = [
            (400, {"error": "Validation failed", "fields": {"word": "Required"}}),
            (409, {"error": "Already in the list", "id": 7}),
            (500, {"error": "Something went wrong"}),
        ]
        rows = [word(name, line) for line, name in
                enumerate(["One", "Two", "Three", "Four"], 2)]
        result = self.load("words", rows)
        self.assertEqual(result, {"inserted": 1, "skipped": 1, "failed": 2})
        self.assertIn('Failed line 2 "One": Validation failed (word: Required)',
                      self.printed)

    def test_stops_and_reports_when_signed_out(self):
        self.server.answers = [(401, {"error": "Not signed in"})]
        with self.assertRaisesRegex(ingest.Stop, "Run the command again"):
            self.load("words", [word()])
        self.assertTrue(self.printed[-1].startswith("Inserted 0"))

    def test_wrong_password(self):
        with self.assertRaisesRegex(ingest.Stop, "Wrong email or password"):
            ingest.Api(self.url).sign_in(EMAIL, "wrong")

    def test_app_not_running(self):
        with self.assertRaisesRegex(ingest.Stop, "Cannot reach"):
            ingest.Api("http://127.0.0.1:1").sign_in(EMAIL, PASSWORD)

    def test_password_only_travels_unencrypted_on_this_pc(self):
        with self.assertRaisesRegex(ingest.Stop, "https"):
            ingest.Api("http://192.168.1.20:9443")

    def test_command_line(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "words.csv"
            path.write_text("Word,Definition,Examples,Synonyms\nAbate,a,b,c\n",
                            encoding="utf-8")
            argv = ["words", str(path), "--url", self.url, "--email", EMAIL]
            output = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
            with mock.patch("getpass.getpass", return_value=PASSWORD), \
                    contextlib.redirect_stdout(output):
                self.assertEqual(ingest.main(argv), 0)
                self.assertEqual(self.server.posted, [])
                self.assertEqual(ingest.main(argv + ["--write"]), 0)
        self.assertEqual(len(self.server.posted), 1)


@unittest.skipUnless(list(REVIEW.glob("*.csv")), f"no review files in {REVIEW}")
class ReviewFiles(WithApp):
    """The real files, loaded into the stand-in app."""

    def rows(self, kind):
        return ingest.read_rows(REVIEW / f"{kind}.csv", kind)

    def test_every_row_is_ready_to_send(self):
        for kind in ingest.KINDS:
            with self.subTest(kind):
                rows = self.rows(kind)
                ready, skipped, failed = ingest.prepare(kind, rows)
                self.assertEqual((skipped, failed), ([], []))
                self.assertEqual(len(ready), len(rows))

    def test_all_rows_are_read(self):
        for kind in ingest.KINDS:
            with self.subTest(kind):
                with open(REVIEW / f"{kind}.csv", encoding="utf-8-sig",
                          newline="") as handle:
                    expected = len(list(csv.DictReader(handle)))
                self.assertEqual(len(self.rows(kind)), expected)

    def test_loading_all_three_twice(self):
        total = 0
        for kind in ingest.KINDS:
            with self.subTest(kind):
                rows = self.rows(kind)
                total += len(rows)
                self.assertEqual(self.load(kind, rows),
                                 {"inserted": len(rows), "skipped": 0, "failed": 0})
        for kind in ingest.KINDS:
            with self.subTest(kind):
                self.assertEqual(self.load(kind, self.rows(kind))["inserted"], 0)
        self.assertEqual(len(self.server.posted), total)


if __name__ == "__main__":
    unittest.main()
