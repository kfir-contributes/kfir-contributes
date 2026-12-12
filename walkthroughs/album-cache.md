# When a song still remembers its old album

[beets #4944](https://github.com/beetbox/beets/issues/4944) · [Fork patch and four regression cases](https://github.com/kfir-contributes/beets/commit/df2a5a2e3f2666ba38c9197323fa4e45c4bb52ed) · [Replay program](album_cache.py)

An importer can move a track to another album while a second copy of the track still holds its original album in memory. Even after a reload, the track could report the **new album ID and the old album’s metadata**. Deleting the original album could also turn a field lookup into an exception.

## The two-step failure

Imagine a red album sleeve. The track gets its sleeve color from the album. The test saves the field with `inherit=False` so the track never receives a copy of the color.

```python
assert track["sleeve"] == "red"  # Warm the cache.
other = lib.get_item(track.id)
other.album_id = None
other.store()
track.load()

assert track.album_id is None
assert track.get("sleeve") is None  # Previously returned "red".
```

[Item assignment](https://github.com/beetbox/beets/blob/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7/beets/library/models.py#L832-L840) normally clears the cache when `album_id` changes. [Model.load()](https://github.com/beetbox/beets/blob/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7/beets/dbcore/db.py#L635-L646) updates the object's dictionary directly. That bypasses the setter and can leave the old album attached.

The patch checks that the cached album still has the track’s current album ID before refreshing it. If the album disappeared, the lookup discards it and follows the usual missing-field behavior. Callers keep one reference for each lookup so the album they use is the one they checked.

## What the test compares

The [program](album_cache.py) uses two copies of a track, two albums and an in-memory SQLite database. Its reference model keeps three pieces of state.

- The **saved album ID** changes when a writer moves or detaches the track.
- The **visible album ID** on the reader changes when it reloads.
- The **album colors** change when the writer edits or removes an album.

After each operation the model looks up the visible ID in the remaining colors. It checks the track's ID, field access, field names, missing-key behavior and path formatting against that prediction.

The program tries every distinct order of one through six operations drawn from one move, one detach, removal of the first album, an edit to the second album and two reloads. Short sequences include controls that never delete an album. Each sequence starts with a new database and a warm cache.

| First outcome per sequence | [Original](https://github.com/beetbox/beets/commit/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7) | [Patch](https://github.com/kfir-contributes/beets/commit/df2a5a2e3f2666ba38c9197323fa4e45c4bb52ed) |
| --- | ---: | ---: |
| All observations matched | 62 | 1,010 |
| Returned the old color | 344 | 0 |
| Raised `NotFoundError` | 604 | 0 |

These are overlapping test sequences, so the proportions say nothing about how frequently real music imports fail. This checks specific orderings of completed operations. A thread can also interrupt an operation partway through.

The [follow-up experiment](album-paths.md) pauses a real filename calculation between two field reads. Even after passing all 1,010 sequences above, the first patch could mix two album revisions in one path. A second patch passes all 48 controlled schedules with two SQLite connections.

## Why keep the cache?

The program counts calls to `Transaction.query` while letting each query run. Both revisions made two calls for the first field read, **zero more for 200 unchanged reads**, and two for the first read after a metadata edit. Fetching the album directly 200 times made 400 calls. This measures database work on a tiny example. Wall-clock performance depends on the library and workload.

## Run both revisions

From the root of this repository, use `uv` with Python 3.12. The program uses a temporary configuration and an in-memory database. No audio files are needed.

The first command should report 62 passing sequences and exit with status 1.

```sh
uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/beetbox/beets/archive/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7.zip" python -I -B walkthroughs/album_cache.py
```

The second should report `1010/1010 orders passed` and exit with status 0.

```sh
uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/df2a5a2e3f2666ba38c9197323fa4e45c4bb52ed.zip" python -I -B walkthroughs/album_cache.py
```

The [Linux run](https://github.com/kfir-contributes/beets/actions/runs/48998952053) verified two stale reads and two missing-album errors with the original model. All four new cases and the existing fallback test passed on the patch. The full standard suite reported 3,133 passed, 29 skipped, 11 expected failures and 3 warnings. The documentation build, formatting, lint and type checks passed.
