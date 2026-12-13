"""Independent counts for all ordered binary trees with two to ten leaves."""

import hashlib
import math
import unittest
from collections.abc import Iterator

from shapes import Cost, Tree, cost, grouped, paths, smallest_table


def trees(n: int) -> Iterator[Tree]:
    if n == 1:
        yield None
        return
    for size in range(1, n):
        for left in trees(size):
            for right in trees(n - size):
                yield left, right


def by_state(tree: Tree, n: int) -> tuple[int, int]:
    """Count individual state rows and padding without using leaf depths."""
    entries = 2 * n
    masks = n

    def visit(node: Tree, start: int) -> int:
        nonlocal entries, masks
        if node is None:
            return start + 1
        left, right = node
        middle = visit(left, start)
        end = visit(right, middle)
        follow = n - end + 1
        # After L, a parser may enter R. All three alternatives can reduce.
        entries += 2 * (end - middle) - 1 + 3 * follow
        masks += (middle - start + 1) + (end - middle + 1)
        return end

    assert visit(tree, 0) == n
    return entries, masks


def fingerprint():
    """All attainable height caps for the TypeScript viewer's input bounds."""
    digest = hashlib.sha256()
    plans = depths = 0
    for n in range(2, 65):
        for h in range((n - 1).bit_length(), n):
            tree = smallest_table(n, h)
            c = cost(tree)
            row = [n, h, c.entries, c.masks, *map(len, paths(tree))]
            digest.update((",".join(map(str, row)) + "\n").encode("ascii"))
            plans += 1
            depths += n
    return plans, depths, digest.hexdigest()


class TestShapes(unittest.TestCase):
    def test_two(self):
        tree = (None, None)
        self.assertEqual(list(paths(tree)), ["L", "R"])
        self.assertEqual(cost(tree), Cost(2, 1, 2, 1))
        self.assertEqual(by_state(tree, 2), (8, 6))

    def test_mirror(self):
        tree = grouped(9, balanced=False)

        def reflect(node):
            if node is None:
                return None
            return reflect(node[1]), reflect(node[0])

        a, b = cost(tree), cost(reflect(tree))
        self.assertEqual(a.masks, b.masks)
        self.assertEqual(a.right_turns + b.right_turns, a.depth_sum)
        self.assertEqual((a.entries, b.entries), (106, 134))

    def test_capacity(self):
        with self.assertRaises(ValueError):
            cost(None)
        with self.assertRaises(ValueError):
            grouped(0, balanced=True)
        for n, h in [(1, 1), (2, 0), (9, 3), (65, 6)]:
            with self.assertRaises(ValueError):
                smallest_table(n, h)
        self.assertEqual(smallest_table(8, 3), grouped(8, balanced=True))
        self.assertEqual(smallest_table(12, 1000), grouped(12, balanced=False))

    def test_enumeration(self):
        total = 0
        for n in range(2, 11):
            options = []
            for tree in trees(n):
                c = cost(tree)
                entries, masks = by_state(tree, n)
                self.assertEqual((c.entries, c.masks), (entries, masks))
                options.append((c.height, entries, masks))
            self.assertEqual(len(options), math.comb(2 * n - 2, n - 1) // n)
            total += len(options)
            for h in range((n - 1).bit_length(), n):
                best = min((e, m) for height, e, m in options if height <= h)
                choice = cost(smallest_table(n, h))
                self.assertEqual(choice.fields, n)
                self.assertLessEqual(choice.height, h)
                self.assertEqual((choice.entries, choice.masks), best, (n, h))
        self.assertEqual(total, 6917)

    def test_viewer_plans(self):
        plans, depths, digest = fingerprint()
        self.assertEqual((plans, depths), (1758, 77673))
        self.assertEqual(
            digest, "0efafed63437df36e47cb504840f245c8e0bd368cbe8e128053e85fe998c0251"
        )

    def test_wide(self):
        for n in [12, 26, 63, 64, 65]:
            chain = cost(grouped(n, balanced=False))
            self.assertEqual(chain.entries, n * n + 3 * n - 2)
            halves = cost(grouped(n, balanced=True))
            h = (n - 1).bit_length()
            self.assertEqual(halves.height, h)
            self.assertEqual(halves.depth_sum, (h + 1) * n - 2**h)
        capped = cost(smallest_table(64, 8))
        self.assertEqual((capped.height, capped.entries, capped.masks), (8, 5977, 675))


if __name__ == "__main__":
    unittest.main()
