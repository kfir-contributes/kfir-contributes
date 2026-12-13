"""Replay the Fields panel against a Lark source checkout, without installing it."""
import argparse
import hashlib
import json
import string
import sys
from pathlib import Path


cli = argparse.ArgumentParser(description=__doc__)
cli.add_argument("source", type=Path)
cli.add_argument("revision", choices=("before", "after"))
args = cli.parse_args()
root = args.source.resolve()
sys.path.insert(0, str(root))

import lark
from lark import Lark, Tree, UnexpectedInput

if not __debug__ or Path(lark.__file__).resolve() != root / "lark/__init__.py":
    raise RuntimeError("Select a Lark source checkout and keep assertions enabled")


def replay(width, engine):
    names = string.ascii_lowercase[:width]
    grammar = "start: " + " ".join(letter + "?" for letter in names)
    grammar += "".join(f'\n{name}: "{name.upper()}"' for name in names)
    parser = Lark(grammar, parser=engine, propagate_positions=True)
    digest = hashlib.sha256()
    spans = 0
    for mask in range(1 << width):
        word = "".join(name for i, name in enumerate(names) if mask & (1 << i))
        tree = parser.parse(word.upper())
        assert tree.data == "start"
        assert all(isinstance(x, Tree) and not x.children for x in tree.children)
        positions = [(str(x.data), x.meta.start_pos, x.meta.end_pos) for x in tree.children]
        assert positions == [(letter, i, i + 1) for i, letter in enumerate(word)]
        digest.update(repr(positions).encode("ascii") + b"\n")
        spans += len(positions)
    rejected = 0
    for i, first in enumerate(names):
        for second in names[: i + 1]:
            try:
                parser.parse((first + second).upper())
            except UnexpectedInput:
                rejected += 1
            else:
                raise AssertionError((width, first, second))
    assert spans == width * 2 ** (width - 1)
    assert rejected == width * (width + 1) // 2
    return len(parser.rules), digest.hexdigest(), spans, rejected


fixture = Path(__file__).resolve().parents[1] / "data" / "optional-fields.json"
rows = json.loads(fixture.read_text(encoding="utf-8"))
assert [row["width"] for row in rows] == list(range(1, 13))
for algorithm in ("lalr", "earley"):
    accepted = spans = rejected = 0
    for row in rows:
        width = row["width"]
        count, digest, fields, invalid = replay(width, algorithm)
        assert count == row[args.revision], (width, count)
        assert digest == row["sha256"], (width, digest)
        accepted += 1 << width
        spans += fields
        rejected += invalid
    assert (accepted, spans, rejected) == (8190, 45057, 364)
    print(args.revision, algorithm, accepted, "words,", spans, "spans,", rejected, "rejections", flush=True)
