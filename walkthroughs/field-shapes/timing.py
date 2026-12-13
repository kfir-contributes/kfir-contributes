"""Compare parser construction with repeated use in fresh Python processes."""

from __future__ import annotations

import argparse
import csv
import gc
import itertools
import json
import os
import statistics
import subprocess
import sys
from pathlib import Path
from time import perf_counter_ns

POLICIES = ("original", "suffix", "halves")
WIDTHS = (8, 9, 12, 64)
ENGINES = ("lalr", "earley")
CASES = ("empty", "first", "last", "alternating", "full")
COLUMNS = (
    "trial",
    "order",
    "engine",
    "width",
    "policy",
    "rules",
    "build_ns",
    "parses",
    *[name + "_ns" for name in CASES],
)


def grammar(n: int, *, brackets: bool = False) -> tuple[str, str]:
    if not brackets:
        letters = "ABCDEFGHIJKL"[:n]
        text = "start: " + " ".join(ch.lower() + "?" for ch in letters)
        text += "".join(f'\n{ch.lower()}: "{ch}"' for ch in letters)
    else:
        letters = "".join(chr(0x4E00 + i) for i in range(n))
        text = "start: " + " ".join(f"[T{i}]" for i in range(n))
        text += "".join(f'\nT{i}: "{ch}"' for i, ch in enumerate(letters))
    return text, letters


def check(parser, letters: str, word: str) -> None:
    row = parser.parse(word)
    assert row.data == "start"
    if len(letters) <= 12:
        assert [x.data for x in row.children] == list(word.lower())
    else:
        assert row.children == [ch if ch in word else None for ch in letters]
    present = [x for x in row.children if x is not None]
    for i, x in enumerate(present):
        meta = x.meta if len(letters) <= 12 else x
        assert (meta.start_pos, meta.end_pos) == (i, i + 1)


def sample(root: Path, policy: str, engine: str, n: int, trial: int) -> list[int]:
    if engine not in ENGINES or n not in WIDTHS or not __debug__:
        raise ValueError("Use the listed engines, widths and enabled assertions")
    sys.path.insert(0, str(root))
    import lark

    if Path(lark.__file__).resolve() != root / "lark/__init__.py":
        raise RuntimeError("Unexpected lark source")

    from lark.load_grammar import EBNF_to_BNF

    implementation = "original"
    if hasattr(EBNF_to_BNF, "_factor_optionals"):
        implementation = "suffix"
    if hasattr(EBNF_to_BNF, "_optional_group"):
        implementation = "halves"
    if policy != implementation:
        raise ValueError(f"Expected {policy} compiler, found {implementation}")

    def build(text):
        return lark.Lark(text, parser=engine, propagate_positions=True)

    # Warm the grammar reader before timing one construction. Never try the
    # 64-field case on an inlining compiler, even if paths are switched.
    build('start: "A"').parse("A")
    if n == 64:
        probe, _ = grammar(9, brackets=True)
        if policy == "original" or len(build(probe).rules) != 25:
            raise RuntimeError("Wide rows require an optional-field compiler")
    source, letters = grammar(n, brackets=n == 64)
    gc.collect()
    begin = perf_counter_ns()
    parser = build(source)
    elapsed = perf_counter_ns() - begin

    words = ("", letters[0], letters[-1], letters[::2], letters)
    for word in words:
        check(parser, letters, word)
    count = 1024 if engine == "lalr" else 16
    if n == 64:
        count //= 4
    totals = [0] * len(words)
    for j in range(len(words)):
        index = (trial + j) % len(words)
        word = words[index]
        gc.collect()
        begin = perf_counter_ns()
        for _ in range(count):
            parser.parse(word)
        totals[index] = perf_counter_ns() - begin
    return [len(parser.rules), elapsed, count, *totals]


def schedule(rounds: int):
    for trial in range(rounds):
        cases = list(itertools.product(WIDTHS, ENGINES))
        for j in range(len(cases)):
            width, engine = cases[(trial + j) % len(cases)]
            names = POLICIES[1:] if width == 64 else POLICIES
            orders = list(itertools.permutations(names))
            for index, policy in enumerate(orders[trial % len(orders)]):
                yield trial, index, engine, width, policy


def measure(paths: list[Path], rounds: int) -> None:
    roots = dict(zip(POLICIES, paths, strict=True))
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(COLUMNS)
    for trial, order, engine, width, name in schedule(rounds):
        cmd = [
            sys.executable,
            "-B",
            "-s",
            "-S",
            str(Path(__file__).resolve()),
            "sample",
            str(roots[name].resolve()),
            name,
            engine,
            str(width),
            str(trial),
        ]
        data = subprocess.check_output(
            cmd,
            env=dict(os.environ, PYTHONHASHSEED="1234", PYTHONPATH=""),
            timeout=120,
        )
        result = json.loads(data)
        if name == "original" or width == 8:
            expected = 2**width + width
        elif width == 64:
            expected = 3 * width - 2
        else:
            expected = 4 * width - 2
        if result[0] != expected:
            raise ValueError(f"Unexpected rule count for {name} at width {width}")
        writer.writerow([trial, order, engine, width, name, *result])
        sys.stdout.flush()


def report(path: Path) -> None:
    with path.open(encoding="utf-8-sig", newline="") as f:
        rows = list(csv.DictReader(f))
    if not rows or len(rows) % len(list(schedule(6))):
        raise ValueError("Expected a complete multiple of six rounds")
    rounds = len(rows) // len(list(schedule(1)))
    groups = {}
    for key, row in zip(schedule(rounds), rows, strict=True):
        if tuple(row[column] for column in COLUMNS[:5]) != tuple(map(str, key)):
            raise ValueError("Run order differs from the planned comparison")
        parses = int(row["parses"])
        values = [int(row["build_ns"]) / 1e6]
        values += [int(row[x + "_ns"]) / parses / 1e3 for x in CASES]
        groups.setdefault(key[2:], []).append(values)

    print(rounds, "rounds. Median build in ms and parse in us.")
    print(
        "Parser  Width  Version      Build    Empty    First     Last      Alt     Full"
    )
    for (engine, n, name), samples in groups.items():
        summary = map(statistics.median, zip(*samples, strict=True))
        print(f"{engine:<7} {n:>5}  {name:<9}", *(f"{x:>8.2f}" for x in summary))


def main() -> None:
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="action", required=True)
    run = commands.add_parser("measure", help="write the raw CSV to stdout")
    run.add_argument(
        "sources", type=Path, nargs=3, metavar="DIR", help=", ".join(POLICIES)
    )
    run.add_argument("--rounds", type=int, default=6, choices=(6, 12, 18))
    summary = commands.add_parser("report", help="summarize the raw measurements")
    summary.add_argument("csv", type=Path)
    args = cli.parse_args()
    if args.action == "measure":
        measure(args.sources, args.rounds)
    else:
        report(args.csv)


if __name__ == "__main__":
    if sys.argv[1:2] == ["sample"]:
        _, _, source, policy, algorithm, width, iteration = sys.argv
        values = sample(Path(source), policy, algorithm, int(width), int(iteration))
        print(json.dumps(values))
    else:
        main()
