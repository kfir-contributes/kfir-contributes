"""Compare the viewer's first four ranks with a native rank_limits.py run."""

import json
import re
import sys
from pathlib import Path


def verify(lines, rows):
    pending = {row["window"]: row for row in rows}
    assert len(pending) == len(rows) == 3
    complete = False
    for line in lines:
        line = re.sub(r"^\S+Z\s+", "", line).strip()
        if line.startswith("Verified 387 block and 12 scan outputs"):
            complete = True
        if not line.startswith("precision width "):
            continue
        match = re.fullmatch(
            r"precision width (\d+) gap (True|False) parent (\[.*?\]) "
            r"previous blocks (\[.*?\]) revised (\[.*?\])",
            line,
        )
        assert match, line
        width, gap, *outputs = match.groups()
        row = pending.pop(int(width))
        assert row["leadingGap"] == (gap == "True")
        # The native check also requires the previous scan to equal the
        # parent and both revised paths to agree with the same fractions.
        for key, values in zip(("scan", "blocks", "fixed"), outputs, strict=True):
            observed = json.loads(values.replace("nan", "null"))
            assert len(observed) == 4 and row[key] == observed, (width, key, observed)
    assert complete and not pending, sorted(pending)


if __name__ == "__main__":
    data = Path(__file__).resolve().parents[1] / "data" / "rank-precision.json"
    verify(sys.stdin, json.loads(data.read_text(encoding="utf-8"))["rows"])
    print("All 36 recorded float32 values match the native run.")
