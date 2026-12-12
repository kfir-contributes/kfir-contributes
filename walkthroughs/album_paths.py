"""Interrupt real beets filename formatting with a second database connection."""

import os
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from itertools import permutations, product
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

TRACK = {"albumartist": "Local", "album": "Track", "title": "Song"}
ALBUM = dict(TRACK, albumartist="Band", album="Group")
EDIT = dict(TRACK, albumartist="Choir", album="Live")


def filename(fields, source):
    return "/".join(source[key] for key in fields) + ".flac"


def exercise(worker, folder, fields, change, timing):
    from beets.dbcore.db import NotFoundError
    from beets.library import Item, Library
    from beets.library.models import FormattedItemMapping

    # Each thread gets its own connection. A file lets them share the rows.
    lib = Library(folder / "library.db", directory=folder)
    try:
        track = Item(**TRACK)
        album = lib.add_album([track])
        album.albumartist, album.album = ALBUM["albumartist"], ALBUM["album"]
        album["sleeve"] = "red"
        album.store(inherit=False)
        reader = lib.get_item(track.id)
        assert reader.get("sleeve") == "red"  # warm the album cache
        assert reader.albumartist == TRACK["albumartist"]
        assert reader.album == TRACK["album"]
        connection = lib._connection()

        def write():
            assert lib._connection() is not connection
            other = lib.get_album(album.id)
            if change == "remove":
                other.remove(with_items=False)
                assert lib.get_album(album.id) is None
            else:
                other.albumartist, other.album = EDIT["albumartist"], EDIT["album"]
                other.store(inherit=False)

        pending = None
        nested = None

        def commit():
            nonlocal pending
            assert pending is None
            pending = worker.submit(write)
            pending.result(timeout=5)

        pattern = "/".join("$" + key for key in fields)

        def path():
            try:
                result = reader.destination(
                    relative_to_libdir=True,
                    path_formats=[("default", pattern)],
                    extension="flac",
                )
            except NotFoundError:
                return "NotFoundError"
            return Path(os.fsdecode(result)).as_posix()

        # Pause after one album-backed field. The template compiler can look
        # up variables in a different order from their place in the path.
        get = FormattedItemMapping.__getitem__

        def checkpoint(mapping, key):
            nonlocal nested
            value = get(mapping, key)
            if (
                pending is None
                and mapping.item is reader
                and key in ("album", "albumartist")
            ):
                commit()
                if timing == "nested":
                    # Resolve another path on the same item before finishing
                    # the first. This also exercises in-place cache refresh.
                    nested = path()
            return value

        if timing == "before":
            commit()
        if timing in ("between", "nested"):
            with patch.object(FormattedItemMapping, "__getitem__", checkpoint):
                first = path()
        else:
            first = path()
        if timing == "after":
            commit()
        # A template may catch an exception and retry via the interpreter.
        # Confirm that every schedule committed exactly one successful write.
        assert pending is not None and pending.done()
        pending.result(timeout=5)
        second = path()

        later = TRACK if change == "remove" else EDIT
        old = filename(fields, ALBUM)
        new = filename(fields, later)
        mixed = {
            filename(fields, ALBUM | {key: later[key]})
            for key in ("albumartist", "album")
        }
        expected = new if timing == "before" else old
        if "NotFoundError" in (first, second, nested):
            return "missing album", first, second
        if first in mixed:
            return "mixed fields", first, second
        if timing == "nested" and nested != new:
            return "stale nested path", nested, second
        if (first, second) != (expected, new):
            return "wrong revision", first, second
        return "consistent", first, second
    finally:
        lib._close()


def main():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled.")
    totals = Counter()
    examples = {}
    schedules = product(
        permutations(TRACK),
        ("remove", "edit"),
        ("before", "between", "nested", "after"),
    )
    with (
        TemporaryDirectory() as config,
        patch.dict(os.environ, BEETSDIR=config),
        ThreadPoolExecutor(max_workers=1) as worker,
    ):
        for fields, change, when in schedules:
            with TemporaryDirectory(dir=config) as tmp:
                result, first, second = exercise(
                    worker, Path(tmp), fields, change, when
                )
            totals[result] += 1
            if result != "consistent":
                examples.setdefault(result, (change, when, first, second))

    print(f"{totals['consistent']}/{totals.total()} schedules passed")
    for label, (change, when, first, second) in examples.items():
        print(f"{label} ({totals[label]}) {change} {when}: {first} then {second}")
    assert totals.total() == 48
    if totals["consistent"] != totals.total():
        raise SystemExit(1)


if __name__ == "__main__":
    main()
