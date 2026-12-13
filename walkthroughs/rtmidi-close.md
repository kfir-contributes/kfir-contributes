# Mido · Waking a reader when its input closes

A music application listens to MIDI input in one thread. Another thread closes the device. In [Mido #332](https://github.com/mido/mido/issues/332), the listener never reaches the end of its loop.

## Why checking a flag is insufficient

1. The listener finds an empty queue and waits inside `get()`.
2. The other thread closes the device and marks the port closed.
3. The device can no longer send a message. Nothing wakes the listener to check the flag.

The [fork patch](https://github.com/kfir-contributes/mido/compare/d261ee41db32717fb73dfaa14162159fb6529ef5...dd5a2e278e48c6f11e500c80fd888845d5b6c22a) places a private marker at the tail of the queue after closing the device. Earlier notes remain readable. The first reader to see the marker puts it back for the next reader. A blocking read raises `OSError`, which the existing iterator interprets as the end of input on a closed port. A nonblocking read returns `None`.

The order matters. Marking the port closed **before** waking readers prevents an iterator from mistaking normal shutdown for an unrelated I/O fault.

## When a callback closes its own input

A MIDI application can install a callback after notes have arrived. Mido hands the queued notes to the new callback before registering it with the device. A callback is ordinary Python code. It can close the port while that loop is running.

In the [offline viewer](lab/README.md), select **Mido → Callback**. Four notes are waiting. Close the port inside the callback on note 2.

| Version | What the handler received | Notes left for readers | Tried to register after deleting the device |
| --- | --- | --- | --- |
| [Original](https://github.com/mido/mido/commit/d261ee41db32717fb73dfaa14162159fb6529ef5) | 1, 2, 3, 4 | None | Yes |
| [First patch](https://github.com/kfir-contributes/mido/commit/c1cd9e1af5c45e22f6a38540466d5d03c2450609) | 1, 2, 3, 4 and the private marker | None | Yes |
| [Revision](https://github.com/kfir-contributes/mido/commit/d0fca4224ed522f59aafd901b7ba0ad239399ce9) | 1, 2 | 3, 4 | No |

The first patch woke waiting readers in all 600 shutdown tests. Those tests never installed a callback during shutdown. The callback could take the very marker that the readers needed.

The revision cancels the device callback directly. It checks whether the user closed the port after each queued delivery. A close stops the loop before it takes another note or tries to register on a deleted device. Setting a callback on a closed port raises `ValueError` before the driver is touched.

The [replay](rtmidi_close.py) tries each possible stopping point in queues of 1 to 16 notes. That gives 136 cases per revision. Another 17 controls keep the port open, check delivery of a new note, clear the handler and verify that the next note returns to the queue. The [twelve viewer examples](lab/data/midi-callbacks.json) capture all four stopping points on the three revisions. The fake driver records attempted calls after deletion. Real hardware may reject those calls.

## Can a note arrive after the end?

In the [offline viewer](lab/README.md), choose **Mido → Final note**. The simulated device sends notes 60 and 61, then begins sending 94. Set **Shutdown** to **Driver returns early**. The previous reader stops after 61. Its first poll finds nothing. Its second poll returns **94**. A program that stops at the first end signal would lose that note.

The previous patch could put the marker in the queue while a callback was still running. When the callback resumed, it added the note behind the marker. Polling moved the marker to the back and exposed the note.

| Shutdown order | Previous reader | Reader with [the queue lock](https://github.com/kfir-contributes/mido/commit/dd5a2e278e48c6f11e500c80fd888845d5b6c22a) |
| --- | --- | --- |
| The callback finishes before shutdown | 60, 61, 94, end | 60, 61, 94, end |
| The driver waits for the callback | 60, 61, 94, end | 60, 61, 94, end |
| The driver returns during decoding | 60, 61, end, then 94 on poll 2 | 60, 61, end |
| The driver returns during insertion | 60, 61, end, then 94 on poll 2 | 60, 61, 94, end |

**Why a second lock?** Checking `closed` and adding the message must happen together. Otherwise the callback could pause between those two actions. Using the existing callback lock would make the writer wait for the thread closing the driver. A driver can itself wait for the writer, as in [RtMidi’s ALSA close path](https://github.com/thestk/rtmidi/blob/f6ea40d406affaed540d16c54372a0230a84f22b/RtMidi.cpp#L1998-L2024).

The new lock protects two short operations. A writer checks the port and inserts one note. The closer marks the port closed and inserts the marker. Device shutdown happens first, outside that lock. If a writer is already inserting a note, it finishes first. A note still being decoded when the marker goes in stays out of the stream.

The [experiment](rtmidi_handoff.py) pauses the callback with events at two points, tries three shutdown orders, starts the reader before or after closing, and varies the number of waiting notes from 0 to 16. That gives **204 cases on each revision**. The script checks every note, four polls after the iterator stops and all [twelve saved traces](lab/data/midi-handoff.json). It releases a paused writer when the closer actually has to wait for the queue lock.

| Result | [Before](https://github.com/kfir-contributes/mido/commit/d0fca4224ed522f59aafd901b7ba0ad239399ce9) | [After](https://github.com/kfir-contributes/mido/commit/dd5a2e278e48c6f11e500c80fd888845d5b6c22a) |
| --- | ---: | ---: |
| Final note read before the end | 136 | 170 |
| Final note found after the end | 68 | 0 |
| Unfinished note discarded at the closed port | 0 | 34 |

These are controlled schedules on a simulated driver. They show which outcomes are possible under the model. They do not estimate their frequency on a physical device.

## Try two readers

Use Git and a fresh, activated Python 3.12 environment. Start in an empty folder. The demo fakes the native MIDI device and delivers real MIDI bytes to Mido's callback. It exercises the backend, message decoder, queue, and iterator without requiring hardware.

```sh
git clone --depth 1 https://github.com/kfir-contributes/kfir-contributes.git portfolio
git clone --depth 4 --branch fix/rtmidi-wake-readers-on-close https://github.com/kfir-contributes/mido.git mido
git -C mido switch --detach d261ee41db32717fb73dfaa14162159fb6529ef5
python -m pip install -e ./mido
python portfolio/walkthroughs/rtmidi_close.py --callbacks original
python portfolio/walkthroughs/rtmidi_close.py
```

The original version exits with a timeout after a reader stays blocked. Run the callback and queue checks below. The command with `before` expects the late note, so it fails if that behavior changes.

```sh
git -C mido switch --detach c1cd9e1af5c45e22f6a38540466d5d03c2450609
python portfolio/walkthroughs/rtmidi_close.py --callbacks first
git -C mido switch --detach d0fca4224ed522f59aafd901b7ba0ad239399ce9
python portfolio/walkthroughs/rtmidi_close.py --callbacks revised
python portfolio/walkthroughs/rtmidi_handoff.py before
git -C mido switch --detach dd5a2e278e48c6f11e500c80fd888845d5b6c22a
python portfolio/walkthroughs/rtmidi_handoff.py after
python portfolio/walkthroughs/rtmidi_close.py --callbacks revised
python portfolio/walkthroughs/rtmidi_close.py
```

The last two commands should report the following results.

```text
revised: 136 callback shutdowns and 17 open-port controls verified
600 shutdowns, 2985 notes delivered exactly once, all readers exited
```

The [stress test](rtmidi_close.py) releases two readers at three different points, before sending notes, immediately before closing, or after closing. It checks the combined set of deliveries with duplicates preserved. Either reader can win the race for a note. A missing or duplicated note fails the run.

The [regression tests](https://github.com/kfir-contributes/mido/blob/dd5a2e278e48c6f11e500c80fd888845d5b6c22a/tests/backends/test_rtmidi.py#L54-L150) synchronize the readers at the queue, check the exception seen by a direct caller, verify that queued notes drain in order and pause a callback while the driver closes. The stress test samples scheduling behavior. Native device drivers and physical hardware remain outside its scope.
