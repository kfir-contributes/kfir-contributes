# SQLFluff · When one statement becomes two

Given the following PostgreSQL input, how many statements should a parser return?

```sql
ALTER DATABASE db SET default_transaction_read_only = ON;
```

The original parser returned **two**. It accepted `ALTER DATABASE db` on its own and interpreted the rest as a separate `SET`. It reported zero errors. A tool walking that tree could mistake a database default for a change to the current session.

## Isolate the grammar

[Issue #9479](https://github.com/sqlfluff/sqlfluff/issues/9479) reported a more visible failure. PostgreSQL's [search path](https://www.postgresql.org/docs/current/runtime-config-client.html#GUC-SEARCH-PATH) accepts a list of schemas. Try the same list in two places.

```sql
SET search_path TO team, public;
ALTER DATABASE db SET search_path TO team, public;
```

The first form parsed. The second stopped at the comma. Removing `, public` made both pass. That comparison points to the grammar for database settings. The tokenizer already understood the comma.

The [Python patch](https://github.com/kfir-contributes/sqlfluff/commit/ae54782f3d601739f96ca805d77b0bcf41f5fe54) uses SQLFluff's `Delimited` grammar after `TO` or `=`. It reuses the dialect's handling of `ON` as a setting value. `DEFAULT` and `FROM CURRENT` keep their separate grammar paths. The SQL and generated YAML fixtures check the structure of the resulting tree.

## Check the tree against PostgreSQL

Two parsers can both accept a command and disagree about what it means. The [comparison program](postgres_reference.py) uses [pglast](https://pglast.readthedocs.io/en/latest/introduction.html) to read the same input with the PostgreSQL 18.6 parser. It compares statement boundaries, the database or session affected, the parameter, the kind of assignment and the ordered values.

The generator produces 165 database commands and repeats each one with a separate session-level `SET`. It includes both assignment operators, every ordered pair of six values, punctuation inside quoted names and comments, and controls for `DEFAULT`, `FROM CURRENT`, `ON` and `OFF`.

| Result for the same 330 inputs | Original | Patch |
| --- | ---: | ---: |
| Matches the reference on all checked fields | 34 | 330 |
| Reports a parse error | 292 | 0 |
| Accepts the text but splits a command | 4 | 0 |

For example, `"dev,qa"` is a single name. In `"dev,qa", /* ignore , */ public` only the comma between the two values separates items. The comparison checks the actual values and their order, so a parser that splits or drops part of a name fails even if the number of statements is correct.

The program verifies each case separately, including the exact original failure. These are targeted syntax examples. It never executes the SQL, checks database permissions or assumes that SQLFluff rejects every command a server would reject.

## Replay both revisions

Use Git and an activated, fresh Python 3.12 environment. Run these commands in an empty directory. The editable install lets each new Python process load the checked-out revision. No PostgreSQL server is needed.

```sh
git clone --depth 1 https://github.com/kfir-contributes/kfir-contributes.git portfolio
git clone --depth 2 --branch fix/postgres-alter-database-setting-lists https://github.com/kfir-contributes/sqlfluff.git sqlfluff
git -C sqlfluff switch --detach 6f8fce85eb6109b22cb1886e396abe9c182415bb
python -m pip install -e ./sqlfluff pglast==8.9
python portfolio/walkthroughs/database_settings.py before
python portfolio/walkthroughs/postgres_reference.py before
git -C sqlfluff switch --detach ae54782f3d601739f96ca805d77b0bcf41f5fe54
python portfolio/walkthroughs/database_settings.py after
python portfolio/walkthroughs/postgres_reference.py after
```

The [script](database_settings.py) checks both parse errors and the types of the top-level statements. Each run should exit successfully for its matching revision.

| Input | Before | After |
| --- | --- | --- |
| One schema | One statement | One statement |
| Two schemas after `TO` | Parse error | One statement |
| Three schemas after `=`, including `"$user"` | Parse error | One statement |
| Boolean setting with `ON` | Two statements | One statement |
| A comma inside a quoted name | One statement | One statement |
| A trailing comma | Parse error | Parse error |
| An explicit semicolon followed by `SET` | Two statements | Two statements |

The last two controls matter. Accepting a dangling comma or swallowing the next statement would trade one parsing bug for another. [Fork verification run](https://github.com/kfir-contributes/sqlfluff/actions/runs/48981137456)
