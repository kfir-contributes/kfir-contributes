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
PREVIOUS = "14b126b71099959fdf9abbb1853bb470d97d5979"
DIRECT = "f52c0fc43a1ff39622210acc8ecab521a435d507"
PATCH = "390a7d07335ee9424f10b44a0e5382186d175d48"
CHECKS = "40da0d98096cc9fed89c49b2c4c18c1f5d3c282e"
RUNNERS = {
    "check_repetitions.py": "e8f48136bad153ab47623f630ad56bdbbb5895a0a277e02f2c3a30c37cf9e5d5",
    "check_forests.py": "2a10eda3b3adbbad4da00b1d1fd02b9b574c8f3ab355b4a7915f0be972b4b9f5",
    "check_nested.py": "d792e874b0ba3a61546553d97515fabdbef9d48c0af694428aba9b4f454b88d8",
}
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
    assert git(args.repo, "rev-parse", CHECKS + "^2").decode().strip() == PATCH
    assert git(args.repo, "rev-parse", PATCH + "^").decode().strip() == DIRECT
    assert git(args.repo, "rev-parse", DIRECT + "^").decode().strip() == PREVIOUS
    assert git(args.repo, "rev-parse", DIRECT + "~6").decode().strip() == ORIGINAL
    rows = json.loads(DATA.read_text(encoding="utf-8"))
    assert len(rows) == 8
    saved = json.loads(DATA.with_name("token-trees.json").read_text(encoding="utf-8"))
    assert len(saved) == 32
    token_script = Path(__file__).with_name("parse-tokens.py")
    group_script = DATA.parents[1] / "test" / "group-counts.py"
    digests = []
    with TemporaryDirectory() as tmp:
        for name, digest in RUNNERS.items():
            code = git(args.repo, "show", CHECKS + ":.github/" + name)
            assert hashlib.sha256(code).hexdigest() == digest, name
            (Path(tmp) / name).write_bytes(code)
        check = Path(tmp) / "check_repetitions.py"
        nested = Path(tmp) / "check_nested.py"
        for label, revision, column in [
            ("before", ORIGINAL, "original"),
            ("intermediate", PREVIOUS, "previous"),
            ("direct", DIRECT, None),
            ("after", PATCH, "patch"),
        ]:
            root = Path(tmp) / label
            archive = root.with_suffix(".zip")
            archive.write_bytes(git(args.repo, "archive", "--format=zip", revision, "lark"))
            with ZipFile(archive) as source:
                for name in source.namelist():
                    assert (root / name).resolve().is_relative_to((root / "lark").resolve())
                source.extractall(root)
            if label in ("direct", "after"):
                version = "earlier" if label == "direct" else "patch"
                subprocess.run(
                    [sys.executable, "-IB", str(group_script), str(root), version],
                    check=True, timeout=60,
                )
                cmd = [sys.executable, "-IB", str(nested), str(root)]
                if label == "direct":
                    subprocess.run(cmd + ["--baseline"], check=True, timeout=180)
                    continue
                subprocess.run(cmd, check=True, timeout=180)
            # Match each output to its choices and declaration order, including
            # cases in which the previous version duplicated a visible token.
            observed_trees = json.loads(subprocess.check_output(
                [sys.executable, "-IB", str(token_script), str(root)], timeout=60
            ))
            expected_trees = [
                dict(left=r["left"], right=r["right"], first=r["first"], tree=r[column])
                for r in saved
            ]
            assert observed_trees == expected_trees, column
            cmd = [sys.executable, "-IB", str(check), str(root)]
            if label == "intermediate":
                output = subprocess.check_output(cmd + ["--before-filters"], text=True, timeout=120)
                assert "Single-token visibility: 1440/2916" in output
                assert "Paired-token visibility: 144/576" in output
                print(output, end="")
                continue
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
            assert "LALR: 400/480 configurations compiled, 48400 input outcomes" in output
            matches = re.findall(r"^LALR rules and outcomes: ([0-9a-f]{64})$", output, re.M)
            assert len(matches) == 1
            digests.append(matches[0])
            if label == "before":
                assert "Single-token visibility: 2376/2916" in output
                assert "Paired-token visibility: 432/576" in output
            if label == "after":
                assert "Single-token visibility: 2916/2916" in output
                assert "Paired-token visibility: 576/576" in output
                assert "Tree, position and rejection comparisons passed: 4800" in output
                assert "Shared-prefix comparisons passed: 3630" in output
                assert "Required-suffix comparisons passed: 1815" in output
                assert "Reconstruction round trips passed: 16" in output
    assert len(digests) == 2 and digests[0] == digests[1]
    print("The two LALR runs matched on generated rules and 48,400 input outcomes.")
    print("All 96 token trees match three Lark revisions and three Earley lexers.")
    print("All 48 saved values match Lark on the two pinned revisions.")


if __name__ == "__main__":
    main()
