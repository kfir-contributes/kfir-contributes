"""Compare PostgreSQL statement boundaries with and without the SQLFluff patch."""

from argparse import ArgumentParser

from sqlfluff.core import Linter


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("revision", choices=("before", "after"))
    before = parser.parse_args().revision == "before"
    linter = Linter(dialect="postgres")

    def check(sql, errors=(), statements=("alter_database_statement",)):
        parsed = linter.parse_string(sql)
        actual_errors = tuple(v.rule_code() for v in parsed.violations)
        actual_statements = tuple(
            s.segments[0].type for s in parsed.tree.get_children("statement")
        )
        print(sql)
        print("  errors", actual_errors, "statements", actual_statements)
        if (actual_errors, actual_statements) != (errors, statements):
            raise AssertionError(f"Expected errors {errors} and statements {statements}")

    split = ("alter_database_statement", "set_statement")
    check("ALTER DATABASE db SET search_path TO team;")
    check(
        "ALTER DATABASE db SET search_path TO team, public;",
        errors=("PRS",) if before else (),
    )
    check(
        'ALTER DATABASE db SET search_path = "$user", public, pg_catalog;',
        errors=("PRS",) if before else (),
    )
    check(
        "ALTER DATABASE db SET default_transaction_read_only = ON;",
        statements=split if before else ("alter_database_statement",),
    )

    # A quoted comma belongs to a name. A trailing comma needs another value.
    check('ALTER DATABASE db SET search_path TO "team,public";')
    check("ALTER DATABASE db SET search_path TO team,;", errors=("PRS",))
    check(
        "ALTER DATABASE db SET search_path TO team; SET search_path TO public;",
        statements=split,
    )


if __name__ == "__main__":
    main()
