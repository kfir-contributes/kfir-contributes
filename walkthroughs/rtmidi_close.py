"""Exercise Mido's real RtMidi input queue with a simulated device."""

import json
from argparse import ArgumentParser
from pathlib import Path
from runpy import run_module
from threading import Barrier, Thread
from types import SimpleNamespace
from unittest.mock import Mock, patch


def exercise(input_class, device, phase, count):
    device.reset_mock()
    gate = Barrier(3, timeout=5)
    batches = [None, None]

    def drain(index):
        gate.wait()
        batches[index] = [message.note for message in port]

    with input_class("test") as port:
        callback = device.set_callback.call_args.args[0]
        # A broken implementation must fail the demo instead of hanging at exit.
        readers = [Thread(target=drain, args=(i,), daemon=True) for i in range(2)]
        for reader in readers:
            reader.start()

        if phase == "before messages":
            gate.wait()
        for note in range(count):
            callback(([0x90, note, 100], 0), None)
        if phase == "before close":
            gate.wait()
        port.close()
        if phase == "after close":
            gate.wait()

        for reader in readers:
            reader.join(timeout=3)
            if reader.is_alive():
                raise TimeoutError(f"A reader is still blocked ({phase})")
        if sorted(batches[0] + batches[1]) != list(range(count)):
            raise AssertionError(f"Missing or duplicate messages ({phase}): {batches}")
        if port.poll() is not None or port.receive(block=False) is not None:
            raise AssertionError("A drained port returned a message")
    device.delete.assert_called_once_with()


def callback_case(input_class, device, count, stop):
    """Install a handler after queuing notes. Zero means keep the port open."""
    device.reset_mock()
    heard = []
    with input_class("test") as port:
        def play(note):
            send = device.set_callback.call_args.args[0]
            send(([0x90, note, 100], 0), None)

        def listen(message):
            if message is getattr(port, "_CLOSED", None):
                heard.append("marker")
            else:
                heard.append(message.note)
            if len(heard) == stop:
                port.close()

        for note in range(1, count + 1):
            play(note)
        port.callback = listen
        if stop == 0:
            # A handler installed normally should also receive live messages.
            play(count + 1)
            port.callback = None
            play(count + 2)
            assert not port.closed
            assert heard == list(range(1, count + 2))
            assert [msg.note for msg in port.iter_pending()] == [count + 2]
            return

        assert port.closed
        pending = [msg.note for msg in port.iter_pending()]
        # The fake device records calls a real driver might reject.
        calls = [call[0] for call in device.mock_calls]
        later = calls[calls.index("delete") + 1:]
        assert later in ([], ["set_callback"])
        return {"heard": heard, "pending": pending, "reinstalled": bool(later)}


def callback_trials(input_class, device, revision):
    """Check every prefix of queues containing one through sixteen notes."""
    saved = []
    checked = 0
    for count in range(17):
        callback_case(input_class, device, count, 0)
        notes = list(range(1, count + 1))
        for stop in range(1, count + 1):
            actual = callback_case(input_class, device, count, stop)
            if revision == "revised":
                expected = {"heard": notes[:stop], "pending": notes[stop:], "reinstalled": False}
            else:
                heard = notes + (["marker"] if revision == "first" else [])
                expected = {"heard": heard, "pending": [], "reinstalled": True}
            assert actual == expected, (revision, count, stop, actual, expected)
            if count == 4:
                saved.append(actual)
            checked += 1
    print(f"{revision}: {checked} callback shutdowns and 17 open-port controls verified")
    return saved


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--rounds", type=int, default=600)
    parser.add_argument("--callbacks", choices=("original", "first", "revised"))
    args = parser.parse_args()
    if not __debug__:
        parser.error("Run with Python assertions enabled")
    rounds = args.rounds
    if rounds < 1:
        parser.error("--rounds must be positive")

    device = Mock()
    device.get_ports.return_value = ["test"]
    device.get_current_api.return_value = 0
    driver = SimpleNamespace(API_UNSPECIFIED=0, MidiIn=Mock(return_value=device))
    with patch.dict("sys.modules", rtmidi=driver):
        input_class = run_module("mido.backends.rtmidi")["Input"]

    if args.callbacks:
        saved = callback_trials(input_class, device, args.callbacks)
        data = Path(__file__).with_name("lab") / "data" / "midi-callbacks.json"
        assert saved == json.loads(data.read_text(encoding="utf-8"))[args.callbacks]
        return

    phases = ("before messages", "before close", "after close")
    delivered = 0
    for i in range(rounds):
        count = i % 11
        exercise(input_class, device, phases[i % len(phases)], count)
        delivered += count
    print(f"{rounds} shutdowns, {delivered} notes delivered exactly once, all readers exited")


if __name__ == "__main__":
    main()
