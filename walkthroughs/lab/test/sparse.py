"""Check rank_few.py results against the saved sweep and viewer examples."""

import argparse
import csv
import json
import math
from pathlib import Path
import re
import sys

DATA = Path(__file__).resolve().parents[1] / "data"
HEADER = "name length window minimum outputs prior_ms trial_ms revised_ms"


def from_log(lines):
    """Ignore other bench tables in the same job, even if names overlap."""
    start = False
    for line in lines:
        line = re.sub(r"^\S+Z\s+", "", line).strip()
        if line == HEADER:
            assert not start, "duplicate rank_few table"
            start = True
        elif start and re.fullmatch(
            r"(?:random|ties|sorted|equal|step_\d+)(?: \d+){4}(?: \d+\.\d+){3}", line
        ):
            yield line.split()
    assert start, "missing rank_few table"


def table(rows):
    result = {}
    for name, length, width, minimum, outputs, prior, trial, revised in rows:
        key = (name, int(length), int(width), int(minimum), int(outputs))
        times = tuple(map(float, (prior, trial, revised)))
        assert all(math.isfinite(t) and t > 0 for t in times), key
        assert key not in result, key
        result[key] = times
    assert len(result) == 254, len(result)
    return result


def verify(lines, exact):
    with (DATA / "rank-sparse.csv").open(encoding="utf-8", newline="") as file:
        rows = csv.reader(file)
        assert next(rows) == HEADER.split()
        saved = table(rows)
    observed = table(from_log(lines))
    assert saved.keys() == observed.keys(), saved.keys() ^ observed.keys()
    if exact:
        for key, times in saved.items():
            assert observed[key] == times, key
    data = json.loads((DATA / "rank-sparse.json").read_text(encoding="utf-8"))
    for row in data["rows"]:
        key = (
            "step_" + str(row["spacing"]),
            data["length"],
            data["width"],
            data["width"],
            row["outputs"],
        )
        assert saved[key] == (row["previous"], row["trial"], row["revised"]), key
    print(f"Verified {len(observed)} input and output counts and {len(data['rows'])} viewer rows.")
    if exact:
        print("All 762 median times match the archived run.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--exact", action="store_true", help="check times on the original log only")
    args = cli.parse_args()
    if not __debug__:
        cli.error("Run with assertions enabled")
    verify(sys.stdin, args.exact)
