"""Exercise the boundary between an in-flight RtMidi input and the last queue entry.

Use a simulated driver. No physical MIDI port is opened. Run with "before"
on d0fca42 or "after" on dd5a2e2. The saved example starts the reader
after closure with notes 60 and 61 already present.
"""
import json
from argparse import ArgumentParser
from collections import Counter
from itertools import product
from pathlib import Path
from runpy import run_module
from threading import Event, Thread
from types import SimpleNamespace
from unittest.mock import Mock, patch

from mido import Message


class ObservedLock:
    """Let a paused writer proceed when the closer really has to wait for it."""

    def __init__(self, lock, release):
        self.lock = lock
        self.release = release
        self.contention = 0

    def __enter__(self):
        if not self.lock.acquire(blocking=False):
            self.contention += 1
            self.release.set()
            if not self.lock.acquire(timeout=5):
                raise TimeoutError("The queue writer did not release the lock")

    def __exit__(self, *exc):
        self.lock.release()


def trial(input_class, driver, stage, schedule, count, early_reader):
    driver.reset_mock()
    driver.close_port.side_effect = None
    reached, resume = Event(), Event()
    notes, errors = [], []

    def pause():
        reached.set()
        if not resume.wait(5):
            raise TimeoutError("The callback did not get its turn")

    def receive():
        try:
            notes.extend(note.note for note in port)
        except Exception as exc:
            errors.append(exc)

    def deliver():
        try:
            send(([0x90, 94, 100], 0), None)
        except Exception as exc:
            errors.append(exc)

    def join_writer():
        resume.set()
        writer.join(5)
        if writer.is_alive():
            raise TimeoutError("The driver is waiting for a blocked callback")

    with input_class("test") as port:
        send = driver.set_callback.call_args[0][0]
        for value in range(count):
            send(([0x90, 60 + value, 100], 0), None)

        lock = None
        if hasattr(port, "_queue_lock"):
            lock = ObservedLock(port._queue_lock, resume)
            port._queue_lock = lock

        decode = Message.from_bytes
        put = port._queue.put

        def paused_decode(*args, **kwargs):
            pause()
            return decode(*args, **kwargs)

        def paused_put(msg):
            if msg is not port._CLOSED:
                pause()
            return put(msg)

        if stage == "decode":
            gate = patch.object(Message, "from_bytes", paused_decode)
        else:
            gate = patch.object(port._queue, "put", paused_put)

        reader = Thread(target=receive, daemon=True)
        writer = Thread(target=deliver, daemon=True)
        if early_reader:
            reader.start()
        with gate:
            writer.start()
            try:
                if not reached.wait(5):
                    raise TimeoutError("Callback never reached its pause")
                if schedule == "before":
                    join_writer()
                elif schedule == "join":
                    driver.close_port.side_effect = join_writer
                # In the third schedule close_port returns without waiting.
                port.close()
                if not early_reader:
                    reader.start()
                reader.join(5)
                if reader.is_alive():
                    raise TimeoutError("Reader did not see the end of input")
            finally:
                join_writer()
        if errors:
            raise errors[0]
        assert not reader.is_alive() and port.closed
        driver.delete.assert_called_once_with()
        after = [getattr(port.poll(), "note", None) for _ in range(4)]
    return notes, after, lock.contention if lock else 0


def check(revision):
    driver = Mock()
    driver.get_ports.return_value = ["test"]
    driver.get_current_api.return_value = 0
    backend = SimpleNamespace(API_UNSPECIFIED=0, MidiIn=Mock(return_value=driver))
    with patch.dict("sys.modules", rtmidi=backend):
        input_class = run_module("mido.backends.rtmidi")["Input"]

    totals = Counter()
    examples = {}
    for stage, schedule, count, early_reader in product(
        ("decode", "enqueue"), ("before", "join", "return"), range(17), (False, True)
    ):
        args = stage, schedule, count, early_reader
        notes, after, waits = trial(input_class, driver, *args)
        accepted = schedule != "return"
        if revision == "after" and stage == "enqueue":
            accepted = True
        expect_late = revision == "before" and schedule == "return"
        expected_notes = list(range(60, 60 + count)) + ([94] if accepted else [])
        expected_after = [None, 94, None, None] if expect_late else [None] * 4
        assert notes == expected_notes, (args, notes, expected_notes)
        assert after == expected_after, (args, after, expected_after)
        assert waits == int(accepted and schedule == "return"), (args, waits)
        if count == 2 and not early_reader:
            examples.setdefault(stage, {})[schedule] = {
                "read": notes, "polls": after, "waits": waits
            }
        totals["trials"] += 1
        totals["notes after termination"] += after.count(94)
        totals["accepted final notes"] += notes.count(94)
        totals["orders enforced by the lock"] += waits
    print(revision, dict(totals))
    return examples


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("revision", choices=("before", "after"))
    if not __debug__:
        parser.error("Run with assertions enabled")
    revision = parser.parse_args().revision
    data = Path(__file__).parent / "lab" / "data" / "midi-handoff.json"
    assert check(revision) == json.loads(data.read_text(encoding="utf-8"))[revision]
