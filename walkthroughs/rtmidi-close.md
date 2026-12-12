# Mido · Waking a reader when its input closes

A music application listens to MIDI input in one thread. Another thread closes the device. In [Mido #332](https://github.com/mido/mido/issues/332), the listener never reaches the end of its loop.

## Why checking a flag is insufficient

1. The listener finds an empty queue and waits inside `get()`.
2. The other thread closes the device and marks the port closed.
3. The device can no longer send a message. Nothing wakes the listener to check the flag.

The [fork patch](https://github.com/kfir-contributes/mido/commit/c1cd9e1af5c45e22f6a38540466d5d03c2450609) places a private marker at the tail of the queue after closing the device. Earlier notes remain readable. The first reader to see the marker puts it back for the next reader. A blocking read raises `OSError`, which the existing iterator interprets as the end of input on a closed port. A nonblocking read returns `None`.

The order matters. Marking the port closed **before** waking readers prevents an iterator from mistaking normal shutdown for an unrelated I/O fault.

## Try two readers

Use Git and a fresh, activated Python 3.12 environment. Start in an empty folder. The demo fakes the native MIDI device and delivers real MIDI bytes to Mido's callback. It exercises the backend, message decoder, queue, and iterator without requiring hardware.

```sh
git clone --depth 1 https://github.com/kfir-contributes/kfir-contributes.git portfolio
git clone --depth 2 --branch fix/rtmidi-wake-readers-on-close https://github.com/kfir-contributes/mido.git mido
git -C mido switch --detach d261ee41db32717fb73dfaa14162159fb6529ef5
python -m pip install -e ./mido
python portfolio/walkthroughs/rtmidi_close.py
```

The original version exits with a timeout after a reader stays blocked. Now run the same test with the patch.

```sh
git -C mido switch --detach c1cd9e1af5c45e22f6a38540466d5d03c2450609
python portfolio/walkthroughs/rtmidi_close.py
```

```text
600 shutdowns, 2985 notes delivered exactly once, all readers exited
```

The [stress test](rtmidi_close.py) releases two readers at three different points, before sending notes, immediately before closing, or after closing. It checks the combined set of deliveries with duplicates preserved. Either reader can win the race for a note. A missing or duplicated note fails the run.

The [regression tests](https://github.com/kfir-contributes/mido/blob/c1cd9e1af5c45e22f6a38540466d5d03c2450609/tests/backends/test_rtmidi.py#L54) synchronize the readers at the queue, check the exception seen by a direct caller, and verify that queued notes drain in order. The stress test samples scheduling behavior. Native device drivers and physical hardware remain outside its scope.
