"""Replay the explicit parse counts in Lark's Groups panel.

Run once per checkout with Python 3.12 and either 'earlier' or 'patch'.
Pass --emit to print that column of counts as JSON instead of checking it.
"""
import argparse
import json
import sys
from itertools import product
from pathlib import Path


GRAMMAR = """
    start: ((A?)* (B?)+ (C?)*)+
    A: "a"
    B: "b"
    C: "c"
"""


def count(lexer):
    from lark import Lark
    from lark.visitors import CollapseAmbiguities

    parser = Lark(GRAMMAR, parser="earley", lexer=lexer, ambiguity="explicit")
    result = {}
    for length in range(1, 6):
        for letters in product("abc", repeat=length):
            word = "".join(letters)
            trees = CollapseAmbiguities().transform(parser.parse(word))
            assert all("".join(t.children) == word for t in trees), (lexer, word)
            result[word] = len(trees)
    return result


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("root", type=Path)
    cli.add_argument("version", choices=("earlier", "patch"))
    cli.add_argument("--emit", action="store_true")
    args = cli.parse_args()
    if not __debug__:
        cli.error("Run with Python assertions enabled")
    root = args.root.resolve()
    sys.path.insert(0, str(root))
    import lark

    assert Path(lark.__file__).resolve() == root / "lark" / "__init__.py"
    counts = count("basic")
    for lexer in ("dynamic", "dynamic_complete"):
        assert counts == count(lexer), lexer
    if args.emit:
        print(json.dumps(counts))
        return

    file = Path(__file__).resolve().parents[1] / "data" / "group-counts.json"
    saved = json.loads(file.read_text(encoding="utf-8"))
    assert counts.keys() == saved.keys() and len(counts) == 363
    col = 0 if args.version == "earlier" else 1
    for word, value in counts.items():
        assert saved[word][col] == value, (word, saved[word][col], value)
    print(f"Groups {args.version}: 363 words, {sum(counts.values())} trees per lexer, all 3 lexers agree")


if __name__ == "__main__":
    main()
