"""Check viewer records against one installed revision of beets or SQLFluff."""

import json
import os
from argparse import ArgumentParser
from itertools import permutations
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def postgres_spans(sql):
    from pglast import parse_sql
    from pglast.parser import ParseError

    # PostgreSQL reports offsets in the input buffer. These examples use
    # ASCII, so the byte positions index the Python string directly.
    assert sql.isascii()
    try:
        statements = parse_sql(sql)
    except ParseError:
        return None
    spans = []
    for stmt in statements:
        start = stmt.stmt_location
        end = start + stmt.stmt_len if stmt.stmt_len else None
        spans.append(sql[start:end].strip())
    return spans


def check_parser(after):
    from sqlfluff.core import Linter

    linter = Linter(dialect="postgres")
    for query in read("settings.json"):
        assert postgres_spans(query["sql"]) == query["postgres"], query["sql"]
        result = linter.parse_string(query["sql"])
        expected = query["results"][int(after)]
        statements = result.tree.get_children("statement")
        actual = {
            "errors": [item.rule_code() for item in result.violations],
            "statements": [stmt.raw for stmt in statements],
            "types": [stmt.segments[0].type for stmt in statements],
        }
        assert actual == expected, (query["sql"], actual, expected)
    print("Verified PostgreSQL spans and SQLFluff statements, types and errors.")


def check_albums(after):
    from beets.dbcore.db import NotFoundError

    # Reuse the sample library but keep observing past the first failure.
    # The viewer lets the reader inspect those later steps too.
    library = run_path(str(ROOT.parent / "album_cache.py"))["library"]
    records = read("albums.json")
    seen = set()
    colors = {None: "-", "red": "r", "blue": "b", "green": "g"}

    for steps in sorted(set(permutations("mdxell"))):
        with library() as (lib, reader, first, second):
            writer = lib.get_item(reader.id)
            names = {first.id: "A", second.id: "B", None: "-"}
            prefix = ""
            for step in ("", *steps):
                if step in {"m", "d"}:
                    writer.album_id = second.id if step == "m" else None
                    writer.store()
                elif step == "x":
                    first.remove(with_items=False)
                elif step == "e":
                    second["sleeve"] = "green"
                    second.store(inherit=False)
                elif step == "l":
                    reader.load()
                prefix += step

                try:
                    color = colors[reader.get("sleeve")]
                except NotFoundError:
                    color = "!"
                album = lib.get_album(reader)
                expected = colors[album["sleeve"]] if album else "-"
                saved = names[lib.get_item(reader.id).album_id]
                loaded = names[reader.album_id]
                row = records[prefix]
                assert row[:3] == saved + loaded + expected, prefix
                assert row[4 if after else 3] == color, prefix
                seen.add(prefix)

    assert seen == set(records)
    print(f"Checked {len(seen)} states including the initial read.")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run with assertions enabled.")
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("project", choices=("beets", "sqlfluff"))
    parser.add_argument("revision", choices=("before", "after"))
    args = parser.parse_args()
    if args.project == "sqlfluff":
        check_parser(args.revision == "after")
    else:
        with TemporaryDirectory() as path, patch.dict(os.environ, BEETSDIR=path):
            check_albums(args.revision == "after")
