# One filename, two album revisions

[Reproduction](album_paths.py) · [Second patch and tests](https://github.com/kfir-contributes/beets/commit/a3d1085a9b23d3397c0c06972213f99186ba1a65) · [Both changes](https://github.com/kfir-contributes/beets/compare/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7...a3d1085a9b23d3397c0c06972213f99186ba1a65) · [Original report](https://github.com/beetbox/beets/issues/4944)

A music importer uses the template `$albumartist/$album/$title` to choose a destination. The track says **Local / Track**. Its album says **Band / Group**. For a path, album values take precedence while the album exists.

| When the filename is evaluated | Expected path |
| --- | --- |
| Before removal | `Band/Group/Song.flac` |
| After removal | `Local/Track/Song.flac` |
| One possible result with the first patch | `Band/Track/Song.flac` |

Neither version of the library contained the last path. An importer could silently send a song to the wrong folder. The experiment computes destinations without moving any files.

## Why 1,010 passing sequences missed it

The [first experiment](album-cache.md) checked the result **after** each operation. It found a stale cache when another copy of the same track changed albums. The first patch also handled an album that had been deleted. But two field reads inside one filename could still observe different database revisions.

The new [test program](album_paths.py) creates a temporary SQLite file. It verifies that the main thread and one writer use separate connections to the same library. A wrapper calls the real field lookup and pauses after the first album-backed value. The writer commits an edit or removal. Only then does the reader continue. The test does not depend on a sleep interval.

| Reader | Writer |
| --- | --- |
| Look up the first album field. For example, the artist is `Band`. | |
| Wait for the writer to finish. | Remove the album while keeping the track. |
| Look up the album title. The first patch now returns `Track`. | |
| Start another filename. Both fields should now come from the track. | |

The compiler may fetch variables in a different order from their positions in the path. The program therefore accepts either field as the first lookup and checks both possible mixtures explicitly.

## A subtler failure with overlapping paths

Keeping a reference for one path fixes deletion. What if the album stays present and someone edits it? A second path can refresh the cached object while the first is still reading it. An in-place refresh changes what the first reference sees.

The [regression tests](https://github.com/kfir-contributes/beets/blob/a3d1085a9b23d3397c0c06972213f99186ba1a65/test/test_library.py#L650-L670) put two formatted views of one track on opposite sides of an edit. The newer view must read the new album name. The older view must still read its original name. The same test covers removal.

The revised code makes two small changes.

1. A [path mapping](https://github.com/kfir-contributes/beets/blob/a3d1085a9b23d3397c0c06972213f99186ba1a65/beets/library/models.py#L233-L244) keeps the album it looked up, including an absent album. Other formatted views keep their ordinary lookup behavior.
2. The [item cache](https://github.com/kfir-contributes/beets/blob/a3d1085a9b23d3397c0c06972213f99186ba1a65/beets/library/models.py#L807-L819) checks album identity and reuses the [revision check](https://github.com/kfir-contributes/beets/blob/a3d1085a9b23d3397c0c06972213f99186ba1a65/beets/dbcore/db.py#L635-L647) from the database model. After a change, it replaces the reference. An existing path can finish using its original object. When nothing changes, the cache avoids another query.

## Results

There are six orders of three fields and two changes, edit or removal. For each combination the writer acts before formatting, between two album fields, between fields with a second path evaluated immediately after the write, or after formatting. That gives **6 × 2 × 4 = 48 controlled schedules**. Every case also checks a later path on the same track.

| Outcome | Original | First patch | Revised patch |
| --- | ---: | ---: | ---: |
| Consistent path and correct later reads | 12 | 24 | 48 |
| Lookup raised `NotFoundError` | 24 | 0 | 0 |
| Mixed fields in the first path | 12 | 24 | 0 |

Removing the exception exposed a second failure. Some runs that previously crashed now produced a mixed path. That is why the test checks the exact filename and the next read.

These cases cover two album fields and a fixed track title. They do not prove that an entire import is atomic, that every plugin observes one revision, or that duplicate matching is safe under every possible schedule.

The [full Linux run](https://github.com/kfir-contributes/beets/actions/runs/49006702311) first confirmed all six new regression cases failed on the original models. All six passed on the revision. The standard suite reported 3,135 passed, 29 skipped, 11 expected failures and 3 warnings. The documentation build, formatting, lint and type checks passed.

## Reproduce the comparison

Run each command separately from the root of this repository with `uv` installed. The first two commands exit with status 1 because they detect real failures. The third must exit with status 0. The programs use temporary configuration and library directories.

```sh
uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/beetbox/beets/archive/53172a1e2ba1b4d9d038b5dc47cbbc7a947af0d7.zip" python -I -B walkthroughs/album_paths.py

uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/df2a5a2e3f2666ba38c9197323fa4e45c4bb52ed.zip" python -I -B walkthroughs/album_paths.py

uv run --no-project --python 3.12 --isolated --with "beets @ https://github.com/kfir-contributes/beets/archive/a3d1085a9b23d3397c0c06972213f99186ba1a65.zip" python -I -B walkthroughs/album_paths.py
```
