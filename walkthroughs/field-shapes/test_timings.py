"""Validate the saved measurements. Live runs have no speed threshold."""

import csv
import unittest
from collections import Counter, defaultdict
from pathlib import Path
from statistics import median

from timing import CASES, COLUMNS, ENGINES, POLICIES, WIDTHS

HERE = Path(__file__).resolve().parent


def read_rows(name):
    with (HERE / name).open(encoding="utf8", newline="") as f:
        return list(csv.DictReader(f))


class TestMeasurements(unittest.TestCase):
    def test_balanced_order(self):
        rows = read_rows("windows.csv")
        self.assertEqual(len(rows), 264)
        orders = defaultdict(Counter)
        for row in rows:
            self.assertEqual(tuple(row), COLUMNS)
            width = int(row["width"])
            name = row["policy"]
            engine = row["engine"]
            self.assertIn(width, WIDTHS)
            self.assertIn(engine, ENGINES)
            self.assertIn(name, POLICIES[1:] if width == 64 else POLICIES)
            orders[engine, width, name][int(row["order"])] += 1
            batches = 1024 if engine == "lalr" else 16
            self.assertEqual(int(row["parses"]), batches // (4 if width == 64 else 1))
            self.assertGreater(int(row["build_ns"]), 0)
            for key in CASES:
                self.assertGreater(int(row[key + "_ns"]), 0)

        self.assertEqual(len(orders), 22)
        for (_, width, _), counts in orders.items():
            size = 2 if width == 64 else 3
            self.assertEqual(counts, {i: 12 // size for i in range(size)})

    def test_twelve_named_fields(self):
        samples = defaultdict(list)
        for row in read_rows("windows.csv"):
            if row["engine"] == "lalr" and row["width"] == "12":
                samples[row["policy"]].append(row)
        for name, build_ms, full_us in (
            ("original", 2292.85, 55.37),
            ("suffix", 8.40, 82.94),
            ("halves", 5.49, 82.44),
        ):
            data = samples[name]
            self.assertEqual(len(data), 12)
            builds = [int(r["build_ns"]) / 1e6 for r in data]
            self.assertEqual(round(median(builds), 2), build_ms)
            elapsed = [int(r["full_ns"]) / int(r["parses"]) / 1e3 for r in data]
            self.assertEqual(round(median(elapsed), 2), full_us)

    def test_including_construction(self):
        rows = read_rows("reuse.csv")
        self.assertEqual(len(rows), 12)
        samples = defaultdict(list)
        for i, row in enumerate(rows):
            trial, order = divmod(i, 2)
            name = ("original", "halves")[(trial + order) % 2]
            self.assertEqual((int(row["trial"]), int(row["order"])), (trial, order))
            self.assertEqual(row["policy"], name)
            samples[name].append((int(row["ns_1000"]), int(row["ns_200000"])))

        for old, new in zip(samples["original"], samples["halves"], strict=True):
            self.assertTrue(0 < new[0] < old[0] < old[1] < new[1])
        targets = {"original": [2.065, 12.178], "halves": [0.082, 14.978]}
        for name, expected in targets.items():
            columns = zip(*samples[name], strict=True)
            self.assertEqual([round(median(x) / 1e9, 3) for x in columns], expected)


if __name__ == "__main__":
    unittest.main()
