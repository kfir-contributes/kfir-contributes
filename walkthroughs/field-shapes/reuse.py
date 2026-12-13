"""Time construction plus 1,000 and 200,000 full rows on the same parser."""

import argparse
import gc
import sys
from pathlib import Path
from time import perf_counter_ns

from timing import check, grammar


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    args = cli.parse_args()
    root = args.source.resolve()
    sys.path.insert(0, str(root))
    import lark
    from lark.load_grammar import EBNF_to_BNF

    if not __debug__ or Path(lark.__file__).resolve() != root / "lark/__init__.py":
        raise RuntimeError("Enable assertions and select a checkout containing lark")
    policy = "halves" if hasattr(EBNF_to_BNF, "_optional_group") else "original"
    options = dict(parser="lalr", propagate_positions=True)
    lark.Lark('start: "A"', **options).parse("A")
    source, word = grammar(12)

    gc.collect()
    begin = perf_counter_ns()
    parser = lark.Lark(source, **options)
    for _ in range(1_000):
        parser.parse(word)
    first = perf_counter_ns() - begin
    for _ in range(199_000):
        parser.parse(word)
    total = perf_counter_ns() - begin

    assert len(parser.rules) == (46 if policy == "halves" else 4108)
    check(parser, word, word)
    print(f"{policy},{first},{total}")


if __name__ == "__main__":
    main()
