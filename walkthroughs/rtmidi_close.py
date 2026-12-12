"""Exercise Mido's real RtMidi input queue with a simulated device."""

from argparse import ArgumentParser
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


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--rounds", type=int, default=600)
    rounds = parser.parse_args().rounds
    if rounds < 1:
        parser.error("--rounds must be positive")

    device = Mock()
    device.get_ports.return_value = ["test"]
    device.get_current_api.return_value = 0
    driver = SimpleNamespace(API_UNSPECIFIED=0, MidiIn=Mock(return_value=device))
    with patch.dict("sys.modules", rtmidi=driver):
        input_class = run_module("mido.backends.rtmidi")["Input"]

    phases = ("before messages", "before close", "after close")
    delivered = 0
    for i in range(rounds):
        count = i % 11
        exercise(input_class, device, phases[i % len(phases)], count)
        delivered += count
    print(f"{rounds} shutdowns, {delivered} notes delivered exactly once, all readers exited")


if __name__ == "__main__":
    main()
