"""Compare SQLFluff's statement boundaries and values with PostgreSQL's parser."""

from argparse import ArgumentParser
from collections import Counter
from collections.abc import Iterator
from itertools import product
from typing import NamedTuple

from pglast import ast, parse_sql
from pglast.parser import get_postgresql_version
from sqlfluff.core import Linter
from sqlfluff.core.parser import BaseSegment


class Setting(NamedTuple):
    database: str | None
    parameter: str | None
    kind: str | None
    values: tuple[str, ...]


def settings() -> Iterator[str]:
    values = ("Reporting", "public", '"$user"', '"dev,qa"', '"R""D"', "'x; SET a TO b'")
    for op in ("TO", "="):
        for value in values:
            yield f"search_path {op} {value}"
        for left, right in product(values, repeat=2):
            for separator in (", ", ", /* ignore , */\n "):
                yield f"search_path {op} {left}{separator}{right}"
        yield f'search_path {op} "$user", public, pg_catalog'
        yield f"search_path {op} DEFAULT"
        yield f"default_transaction_read_only {op} ON"
        yield f"default_transaction_read_only {op} OFF"
    yield "search_path FROM CURRENT"


def postgres_tree(sql: str) -> Iterator[Setting]:
    for raw in parse_sql(sql):
        if isinstance(raw.stmt, ast.AlterDatabaseSetStmt):
            scope, setting = raw.stmt.dbname, raw.stmt.setstmt
        else:
            assert isinstance(raw.stmt, ast.VariableSetStmt)
            scope, setting = None, raw.stmt
        values = tuple(arg.val.sval for arg in setting.args or ())
        yield Setting(scope, setting.name, setting.kind.name, values)


def sqlfluff_tree(tree: BaseSegment) -> Iterator[Setting]:
    for wrapper in tree.get_children("statement"):
        stmt = wrapper.segments[0]
        if stmt.is_type("alter_database_statement"):
            scope = stmt.get_child("database_reference").raw
        else:
            assert stmt.is_type("set_statement"), stmt.type
            scope = None
        param = stmt.get_child("parameter")
        if param is None:
            # A detached SET leaves a bare ALTER DATABASE in the original tree.
            yield Setting(scope, None, None, ())
            continue
        args = stmt.segments[stmt.segments.index(param) + 1 :]
        operator, *tokens = [s for s in args if s.is_code]
        if operator.raw_upper == "FROM":
            assert [s.raw_upper for s in tokens] == ["CURRENT"]
            kind, values = "VAR_SET_CURRENT", ()
        elif tokens[0].is_type("keyword") and tokens[0].raw_upper == "DEFAULT":
            assert len(tokens) == 1
            kind, values = "VAR_SET_DEFAULT", ()
        else:
            kind = "VAR_SET_VALUE"
            assert len(tokens) % 2 == 1
            assert all(s.is_type("comma") for s in tokens[1::2])
            # Fold unquoted names only. Quoted commas and semicolons are data.
            values = tuple(
                s.raw.lower() if s.is_type("naked_identifier") else s.raw_normalized()
                for s in tokens[::2]
            )
        yield Setting(scope, param.raw, kind, values)


def expected_tree(sql: str, before: bool) -> tuple[str, list[Setting] | None]:
    first, *rest = postgres_tree(sql)
    if before and len(first.values) > 1:
        return "parse error", None
    if (
        before
        and first.parameter == "default_transaction_read_only"
        and first.values == ("on",)
    ):
        bare = Setting(first.database, None, None, ())
        detached = first._replace(database=None)
        return "split", [bare, detached, *rest]
    return "match", [first, *rest]


def main() -> None:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("revision", choices=("before", "after"))
    args = parser.parse_args()
    linter = Linter(dialect="postgres")
    cases: Counter[str] = Counter()
    for body, suffix in product(settings(), ("", " SET search_path TO public;")):
        sql = f"ALTER DATABASE db SET {body};{suffix}"
        outcome, expected = expected_tree(sql, args.revision == "before")
        parsed = linter.parse_string(sql)
        errors = [v.rule_code() for v in parsed.violations]
        if expected is None:
            if errors != ["PRS"]:
                raise AssertionError((sql, "expected a parse error", errors))
        else:
            if errors:
                raise AssertionError((sql, errors))
            actual = list(sqlfluff_tree(parsed.tree))
            if actual != expected:
                raise AssertionError((sql, expected, actual))
        cases[outcome] += 1

    assert sum(cases.values()) == 330
    version = ".".join(map(str, get_postgresql_version()))
    print(f"PostgreSQL {version} | {args.revision} | {dict(cases)}")


if __name__ == "__main__":
    main()
