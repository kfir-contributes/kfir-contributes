"""Predict the size of Lark's LALR table for ordered, optional terminals.

A leaf is a single terminal. An internal node combines its two nonempty
children as LR | L | R. Only the root can also produce the empty string.
"""

from __future__ import annotations

import argparse
from collections.abc import Iterator
from dataclasses import dataclass
from functools import cache
from typing import TypeAlias

Tree: TypeAlias = tuple["Tree", "Tree"] | None


def grouped(n: int, *, balanced: bool) -> Tree:
    """Split in half or peel off the first field at every step."""
    if n < 1:
        raise ValueError("A group needs at least one field")
    if n == 1:
        return None
    left = n // 2 if balanced else 1
    return grouped(left, balanced=balanced), grouped(n - left, balanced=balanced)


def paths(tree: Tree, prefix: str = "") -> Iterator[str]:
    """Paths to the terminals in input order."""
    if tree is None:
        yield prefix
        return
    left, right = tree
    yield from paths(left, prefix + "L")
    yield from paths(right, prefix + "R")


@dataclass(frozen=True)
class Cost:
    fields: int
    height: int
    depth_sum: int
    right_turns: int

    @property
    def masks(self) -> int:
        """Placeholder mask entries if every terminal uses brackets."""
        return self.depth_sum + 3 * self.fields - 2

    @property
    def entries(self) -> int:
        """Total populated cells including reductions and nonterminal gotos."""
        n = self.fields
        return 4 * n - 2 + 3 * n * (n - 1) // 2 - self.right_turns


def cost(tree: Tree) -> Cost:
    if tree is None:
        raise ValueError("The model needs at least two terminals")
    routes = list(paths(tree))
    return Cost(
        len(routes),
        max(map(len, routes)),
        sum(map(len, routes)),
        sum(path.count("R") for path in routes),
    )


def smallest_table(fields: int, height: int) -> Tree:
    """Minimize table entries under a worst-case singleton reduction bound.

    Ties favor fewer placeholder entries, then a smaller left subtree.
    Each subproblem uses an ordered interval of interchangeable fields.
    """
    if fields < 2 or height < (fields - 1).bit_length():
        raise ValueError("No such ordered binary tree fits the requested bound")

    @cache
    def solve(n: int, h: int) -> tuple[int, int, Tree]:
        # Minimize the pair (-right_turns, total_depth). A leaf adds neither.
        if n == 1:
            return 0, 0, None
        capacity = 1 << (h - 1)
        first = max(1, n - capacity)
        last = min(n - 1, capacity)
        best = None
        for a in range(first, last + 1):
            b = n - a
            x, d, left = solve(a, min(h - 1, a - 1))
            y, e, right = solve(b, min(h - 1, b - 1))
            # Every path grows by one. Only the b paths on the right gain R.
            score = (x + y - b, d + e + n)
            if best is None or score < best:
                best = score
                pair = (left, right)
        assert best is not None
        return best[0], best[1], pair

    return solve(fields, min(height, fields - 1))[2]


def main() -> None:
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("fields", type=int, nargs="?", default=64)
    cli.add_argument("--height", type=int, help="cap reductions for a single token")
    args = cli.parse_args()
    n = args.fields
    if not 2 <= n <= 128:
        cli.error("use between 2 and 128 fields")
    minimum = (n - 1).bit_length()
    height = minimum + 2 if args.height is None else args.height
    if height < minimum:
        cli.error(f"{n} fields need a height of at least {minimum}")

    print(f"{n} terminals, {3 * n - 2} rules, {3 * n - 1} states")
    print("Grouping        First  Last  Worst   Sum   Masks  Table")
    for name, tree in (
        ("Suffix", grouped(n, balanced=False)),
        ("Halves", grouped(n, balanced=True)),
        (f"Cap {height}", smallest_table(n, height)),
    ):
        c = cost(tree)
        depths = list(map(len, paths(tree)))
        print(
            f"{name:<16}{depths[0]:>5}{depths[-1]:>6}{c.height:>7}"
            f"{c.depth_sum:>6}{c.masks:>8}{c.entries:>7}"
        )


if __name__ == "__main__":
    main()
