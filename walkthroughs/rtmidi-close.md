# Mido · Waking a reader when its input closes

A music application listens to MIDI input in one thread. Another thread closes the device. In [Mido #332](https://github.com/mido/mido/issues/332), the listener never reaches the end of its loop.

## Why checking a flag is insufficient

1. The listener finds an empty queue and waits inside `get()`.
2. The other thread closes the device and marks the port closed.
3. The device can no longer send a message. Nothing wakes the listener to check the flag.

The [fork patch](https://github.com/kfir-contributes/mido/compare/d261ee41db32717fb73dfaa14162159fb6529ef5...d0fca4224ed522f59aafd901b7ba0ad239399ce9) places a private marker at the tail of the queue after closing the device. Earlier notes remain readable. The first reader to see the marker puts it back for the next reader. A blocking read raises `OSError`, which the existing iterator interprets as the end of input on a closed port. A nonblocking read returns `None`.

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

## Try two readers

Use Git and a fresh, activated Python 3.12 environment. Start in an empty folder. The demo fakes the native MIDI device and delivers real MIDI bytes to Mido's callback. It exercises the backend, message decoder, queue, and iterator without requiring hardware.

```sh
git clone --depth 1 https://github.com/kfir-contributes/kfir-contributes.git portfolio
git clone --depth 3 --branch fix/rtmidi-wake-readers-on-close https://github.com/kfir-contributes/mido.git mido
git -C mido switch --detach d261ee41db32717fb73dfaa14162159fb6529ef5
python -m pip install -e ./mido
python portfolio/walkthroughs/rtmidi_close.py --callbacks original
python portfolio/walkthroughs/rtmidi_close.py
```

The original version exits with a timeout after a reader stays blocked. Check the first patch and the revision against their recorded callback behavior. Then repeat the two-reader test on the revision.

```sh
git -C mido switch --detach c1cd9e1af5c45e22f6a38540466d5d03c2450609
python portfolio/walkthroughs/rtmidi_close.py --callbacks first
git -C mido switch --detach d0fca4224ed522f59aafd901b7ba0ad239399ce9
python portfolio/walkthroughs/rtmidi_close.py --callbacks revised
python portfolio/walkthroughs/rtmidi_close.py
```

```text
revised: 136 callback shutdowns and 17 open-port controls verified
600 shutdowns, 2985 notes delivered exactly once, all readers exited
```

The [stress test](rtmidi_close.py) releases two readers at three different points, before sending notes, immediately before closing, or after closing. It checks the combined set of deliveries with duplicates preserved. Either reader can win the race for a note. A missing or duplicated note fails the run.

The [regression tests](https://github.com/kfir-contributes/mido/blob/d0fca4224ed522f59aafd901b7ba0ad239399ce9/tests/backends/test_rtmidi.py#L54-L115) synchronize the readers at the queue, check the exception seen by a direct caller, and verify that queued notes drain in order. The stress test samples scheduling behavior. Native device drivers and physical hardware remain outside its scope.
