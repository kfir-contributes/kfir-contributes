"""Check predictions against Lark's real LALR tables and reduce callbacks.

Pass an extracted source tree. Use "original" for the independent grammar
enumeration, or select the grouping used by a particular compiler patch.
"""

from __future__ import annotations

import argparse
import io
import math
import sys
from functools import partial
from pathlib import Path

# Run with -I and select both source locations explicitly.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from shapes import Tree, cost, grouped, paths, smallest_table  # noqa: E402
from test_shapes import trees  # noqa: E402


def alphabet(n: int) -> str:
    return "".join(chr(0x4E00 + i) for i in range(n))


def grammar(tree: Tree, symbols: str) -> str:
    """Emit ordinary BNF, without using either optional-field optimization."""
    terminals = iter(range(len(symbols)))
    rules = []

    def emit(node: Tree, name: str) -> str:
        if node is None:
            return f"T{next(terminals)}"
        prefix = "_" if name == "start" else name
        left = emit(node[0], prefix + "l")
        right = emit(node[1], prefix + "r")
        rule = f"{name}: {left} {right} | {left} | {right}"
        rules.append(rule + (" |" if name == "start" else ""))
        return name

    emit(tree, "start")
    return "\n".join(rules)


def tokens(symbols: str) -> str:
    return "".join(f'\nT{i}: "{letter}"' for i, letter in enumerate(symbols))


class Reductions:
    """Count actual rule callbacks after Lark constructs the parser."""

    def __init__(self, parser):
        self.count = 0
        callbacks = parser._callbacks
        for rule in parser.rules:
            callbacks[rule] = partial(self.reduce, callbacks[rule])

    def reduce(self, callback, children):
        self.count += 1
        return callback(children)


def verify_table(parser, tree: Tree, brackets: bool) -> int:
    expected = cost(tree)
    states = parser.parser.parser._parse_table.states
    entries = sum(map(len, states.values()))
    masks = sum(len(r.options.empty_indices) for r in parser.rules)
    assert len(parser.rules) == 3 * expected.fields - 2
    assert len(states) == 3 * expected.fields - 1
    assert entries == expected.entries, (tree, entries, expected)
    assert masks == (expected.masks if brackets else 0)
    return entries


def words(symbols: str):
    if len(symbols) <= 12:
        for mask in range(1 << len(symbols)):
            yield "".join(x for i, x in enumerate(symbols) if mask & (1 << i))
    else:
        yield from symbols
        yield from ("", symbols, symbols[::2], symbols[1::2], symbols[0] + symbols[-1])


def verify_words(parser, tree: Tree, symbols: str, brackets: bool, unexpected) -> tuple:
    # A join reduces once if any of its descendant fields is present.
    routes = {
        ch: {path[:i] for i in range(len(path))}
        for ch, path in zip(symbols, paths(tree), strict=True)
    }
    names = {ch: f"T{i}" for i, ch in enumerate(symbols)}
    probe = Reductions(parser)
    valid = invalid = 0
    for word in words(symbols):
        probe.count = 0
        result = parser.parse(word)
        children = (
            [ch if ch in word else None for ch in symbols] if brackets else list(word)
        )
        assert result.data == "start" and result.children == children
        present = (x for x in result.children if x is not None)
        for i, token in enumerate(present):
            assert token.type == names[word[i]]
            assert (token.start_pos, token.end_pos) == (i, i + 1)
        active = {""}
        for ch in word:
            active.update(routes[ch])
        assert probe.count == len(active), (tree, word, probe.count, active)
        valid += 1

    for i, a in enumerate(symbols):
        for b in symbols[: i + 1]:
            try:
                parser.parse(a + b)
            except unexpected:
                invalid += 1
            else:
                raise AssertionError(f"Accepted {a + b!r} for {tree}")
    return valid, invalid


def enumerate_trees(lark, limit: int) -> None:
    count = valid = invalid = 0
    for n in range(2, limit + 1):
        symbols = alphabet(n)
        options = []
        for tree in trees(n):
            source = grammar(tree, symbols) + tokens(symbols)
            parser = lark.Lark(source, parser="lalr")
            entries = verify_table(parser, tree, False)
            yes, no = verify_words(parser, tree, symbols, False, lark.UnexpectedInput)
            valid += yes
            invalid += no
            options.append((cost(tree).height, entries))
        assert len(options) == math.comb(2 * n - 2, n - 1) // n
        for h in range((n - 1).bit_length(), n):
            best = min(e for height, e in options if height <= h)
            assert best == cost(smallest_table(n, h)).entries
        count += len(options)
        print(n, "fields", len(options), "groupings", flush=True)
    print("Total", count, "groupings", valid, "valid inputs", invalid, "rejections")

    # Confirm the optimizer's choices at widths too wide to enumerate.
    for n, h in ((12, 4), (26, 8), (64, 7), (64, 8)):
        symbols = alphabet(n)
        tree = smallest_table(n, h)
        parser = lark.Lark(grammar(tree, symbols) + tokens(symbols), parser="lalr")
        entries = verify_table(parser, tree, False)
        yes, no = verify_words(parser, tree, symbols, False, lark.UnexpectedInput)
        print(n, "fields cap", h, "entries", entries, "valid", yes, "rejected", no)


def verify_compiler(lark, balanced: bool) -> None:
    valid = invalid = 0
    for n in (9, 12, 26, 64):
        symbols = alphabet(n)
        tree = grouped(n, balanced=balanced)
        for brackets in (False, True):
            fields = [f"[T{i}]" if brackets else f"T{i}?" for i in range(n)]
            source = "start: " + " ".join(fields) + tokens(symbols)
            parser = lark.Lark(source, parser="lalr", maybe_placeholders=True)
            stored = io.BytesIO()
            parser.save(stored)
            stored.seek(0)
            for program in (parser, lark.Lark.load(stored)):
                verify_table(program, tree, brackets)
                yes, no = verify_words(
                    program, tree, symbols, brackets, lark.UnexpectedInput
                )
                valid += yes
                invalid += no
        print(n, "terminals", cost(tree), flush=True)
    print("Live and reloaded", valid, "valid inputs", invalid, "rejections")


def main() -> None:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("source", type=Path)
    cli.add_argument("mode", choices=("original", "suffix", "halves"))
    cli.add_argument("--limit", type=int, choices=range(2, 10), default=9)
    args = cli.parse_args()
    root = args.source.resolve()
    sys.path.insert(0, str(root))
    import lark

    if not __debug__ or Path(lark.__file__).resolve() != root / "lark/__init__.py":
        raise RuntimeError("Enable assertions and select a checkout containing lark")
    if args.mode == "original":
        enumerate_trees(lark, args.limit)
    else:
        verify_compiler(lark, args.mode == "halves")


if __name__ == "__main__":
    main()
