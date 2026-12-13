"""Read the two branches of 'ab-ab' with different token retention rules.

Pass a directory containing a Lark checkout. The first rule consumes zero or
more optional pairs, the second consumes an ordinary repetition. A named
terminal is kept in the tree and a quoted literal is normally filtered out.
"""
import json
from itertools import product
from pathlib import Path
import sys


def pattern(mask):
    return " ".join(t if mask & (1 << i) else f'"{t.lower()}"' for i, t in enumerate("AB"))


def cases():
    from lark import Lark

    for left, right, first in product(range(4), range(4), ("left", "right")):
        rules = [f"left: (({pattern(left)})?)*", f"right: ({pattern(right)})+"]
        if first == "right":
            rules.reverse()
        grammar = 'start: left "-" right\nA: "a"\nB: "b"\n' + "\n".join(rules)
        # All three Earley lexers must give the same pair.
        outputs = set()
        for lexer in ("basic", "dynamic", "dynamic_complete"):
            parser = Lark(grammar, parser="earley", lexer=lexer, ambiguity="resolve")
            tree = parser.parse("ab-ab")
            assert [child.data for child in tree.children] == ["left", "right"]
            outputs.add(tuple("".join(child.children) for child in tree.children))
        assert len(outputs) == 1, (grammar, outputs)
        yield {"left": left, "right": right, "first": first, "tree": outputs.pop()}


if __name__ == "__main__":
    root = Path(sys.argv[1]).resolve()
    sys.path.insert(0, str(root))
    import lark

    assert Path(lark.__file__).resolve() == root / "lark" / "__init__.py"
    print(json.dumps(list(cases())))
