"""Replay the saved Lark results from one local clone, without changing its checkout."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ORIGINAL = "70bc2f773a047b2212e5af45771e9852b07e73f3"
PATCH = "528cb38769dc6283b5275d038e03b283250ac12a"
CHECKS = "f8fea094cc14c818213cdc54e532c654adc27b85"
DIGEST = "0972d0324f1852cd97ebae506a95bb9b95f488cdd340db0ce97b6777eff591aa"
DATA = Path(__file__).with_name("lab") / "data" / "parse-counts.json"


def git(repo, *args):
    return subprocess.check_output(["git", "-C", str(repo), *args], timeout=30)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("repo", type=Path, help="Local clone of the Lark comparison branch")
    args = cli.parse_args()
    if not __debug__:
        cli.error("Run with Python assertions enabled")

    # Each process imports a single library revision, including its package data.
    # Extract only the library. No installed copy or Git branch switch is needed.
    assert git(args.repo, "rev-parse", PATCH + "~2").decode().strip() == ORIGINAL
    code = git(args.repo, "show", CHECKS + ":.github/check_repetitions.py")
    assert hashlib.sha256(code).hexdigest() == DIGEST
    rows = json.loads(DATA.read_text(encoding="utf-8"))
    assert len(rows) == 8
    with TemporaryDirectory() as tmp:
        check = Path(tmp) / "check_repetitions.py"
        check.write_bytes(code)
        for label, revision in [("before", ORIGINAL), ("after", PATCH)]:
            root = Path(tmp) / label
            archive = root.with_suffix(".zip")
            archive.write_bytes(git(args.repo, "archive", "--format=zip", revision, "lark"))
            with ZipFile(archive) as source:
                for name in source.namelist():
                    assert (root / name).resolve().is_relative_to((root / "lark").resolve())
                source.extractall(root)
            cmd = [sys.executable, "-IB", str(check), str(root)]
            if label == "before":
                cmd.append("--baseline")
            output = subprocess.check_output(cmd, text=True, timeout=180)
            print(output, end="")
            observed = []
            for line in output.splitlines():
                if re.fullmatch(r"[a-h]+ [0-9]+ [0-9]+ [0-9]+", line):
                    text, *counts = line.split()
                    observed.append((text, list(map(int, counts))))
            assert observed == [(row["input"], row[label]) for row in rows]
            assert "Control errors: 0 of 3810" in output
            expected = 10287 if label == "before" else 13716
            assert f"Count agreement: {expected}/13716" in output
            if label == "after":
                assert "Tree, position and rejection comparisons passed: 4800" in output
    print("All 48 saved values match Lark on the two pinned revisions.")


if __name__ == "__main__":
    main()
