"""Compare beets' album fallback with a small model of a track and two albums."""

import os
from contextlib import contextmanager
from itertools import permutations
from tempfile import TemporaryDirectory
from unittest.mock import patch


@contextmanager
def library():
    # Import after setting BEETSDIR so no local config or music files are used.
    from beets.library import Item, Library

    lib = Library(":memory:", directory=os.environ["BEETSDIR"])
    try:
        track = Item(title="Song")
        first = lib.add_album([track])
        second = lib.add_album([Item(title="Other")])
        for album, color in [(first, "red"), (second, "blue")]:
            album["sleeve"] = color
            album.store(inherit=False)
        yield lib, track, first, second
    finally:
        lib._close()


def observe(track, expected_id, colors):
    expected = colors.get(expected_id)
    assert track.album_id == expected_id
    assert track.get("sleeve", with_album=False) is None
    actual = track.get("sleeve")
    assert actual == expected, (expected, actual)
    assert ("sleeve" in track.keys(with_album=True)) == (expected is not None)
    assert track.formatted(for_path=True).get("sleeve") == (expected or "")
    try:
        found = track["sleeve"]
    except KeyError:
        assert expected is None
    else:
        assert expected is not None and found == expected


def replay(steps):
    from beets.dbcore.db import NotFoundError

    with library() as (lib, reader, first, second):
        writer = lib.get_item(reader.id)
        # A saved change to membership becomes visible to this copy on load().
        saved = visible = first.id
        colors = {first.id: "red", second.id: "blue"}
        observe(reader, visible, colors)
        for index, step in enumerate(steps, 1):
            if step in ("move", "detach"):
                saved = second.id if step == "move" else None
                writer.album_id = saved
                writer.store()
            elif step == "delete":
                first.remove(with_items=False)
                del colors[first.id]
            elif step == "edit":
                second["sleeve"] = "green"
                second.store(inherit=False)
                colors[second.id] = "green"
            else:
                assert step == "load"
                reader.load()
                visible = saved
            try:
                observe(reader, visible, colors)
            except (AssertionError, NotFoundError) as error:
                return type(error).__name__, steps[:index], str(error)
    return None


def query_counts(repeats=200):
    from beets.dbcore.db import Transaction

    original = Transaction.query
    calls = 0

    def counted(*args, **kwargs):
        nonlocal calls
        calls += 1
        return original(*args, **kwargs)

    with (
        library() as (lib, reader, first, _),
        patch.object(Transaction, "query", counted),
    ):
        assert reader["sleeve"] == "red"
        cold = calls
        for _ in range(repeats):
            assert reader["sleeve"] == "red"
        warm = calls - cold
        start = calls
        for _ in range(repeats):
            assert lib.get_album(reader)["sleeve"] == "red"
        direct = calls - start

        first["sleeve"] = "orange"
        first.store(inherit=False)
        start = calls
        assert reader["sleeve"] == "orange"
        refresh = calls - start
        assert cold > 0 and warm == 0 and direct > 0 and refresh > 0
        print(
            f"Transaction.query calls: cold={cold}, warm({repeats})={warm}, "
            f"direct({repeats})={direct}, after edit={refresh}"
        )


def main():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled.")
    query_counts()
    steps = ("move", "detach", "delete", "edit", "load", "load")
    # Include shorter controls where no album is deleted or no reader reloads.
    orders = [
        order
        for length in range(1, len(steps) + 1)
        for order in sorted(set(permutations(steps, length)))
    ]
    shortest = {}
    failures = {}
    for order in orders:
        if failure := replay(order):
            kind, prefix, message = failure
            failures[kind] = failures.get(kind, 0) + 1
            if kind not in shortest or len(prefix) < len(shortest[kind][0]):
                shortest[kind] = (prefix, message)
    failed = sum(failures.values())
    print(f"{len(orders) - failed}/{len(orders)} orders passed")
    for kind, (prefix, message) in shortest.items():
        print(f"{kind} ({failures[kind]})", " -> ".join(prefix), message)
    if failed:
        raise SystemExit(1)


if __name__ == "__main__":
    with TemporaryDirectory() as path, patch.dict(os.environ, BEETSDIR=path):
        main()
