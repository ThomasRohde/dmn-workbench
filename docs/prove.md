# Prove the decision tables with Lean

`dmn prove model.dmn` proves with [Lean 4](https://lean-lang.org) that each decision table of a model does what
its hit policy asks, for **all** input values. A test case checks one input. A proof covers every input, also the
numbers between the limits and the texts that no rule names.

The command is in the npm package `@trohde/dmn` since 1.31.0.

## What it proves

| Hit policy | What Lean proves |
|---|---|
| UNIQUE | Exactly one rule matches each allowed input (`Unique`). |
| UNIQUE with a default output | At most one rule matches each allowed input (`NoOverlap`). |
| FIRST, PRIORITY | One rule or more matches each allowed input (`Complete`). |
| ANY | One rule or more matches, and rules that match together give the same output (`sameOutput`). The outputs must be fixed values, such as `1` or `"high"`: they are compared by value, as the engine does, so `1` and `1 + 0` are the same. |
| ANY with a default output | Only `sameOutput`. |
| FIRST or PRIORITY with a default output, COLLECT, RULE ORDER, OUTPUT ORDER | Nothing: the hit policy allows gaps and overlaps. |

"Allowed" means what the model allows: the input values of the column, the allowed values and the constraint of its
type (also of a type from an imported model), and two facts about counts: a count is a whole number and is never
below 0. These are the same assumptions as the gap check of the workbench (Check the table). An allowed value that
the proof cannot read, for example `? = floor(?)`, is left out, and the result has a note: the proof is then about
more values than the model allows, so a proof still holds.

With `--empty`, each input can also be empty (null). A test on an empty value matches as the FEEL engine says:
`< 10` does not match an empty value, `-` and `null` do. Most tables then have gaps, because their rules do not
say what happens when an input is empty. The result shows each one.

## How it works

1. The command reads the model and its imports with the engine of the workbench. It reads each cell with the FEEL
   parser of the engine.
2. It writes a Lean project: `Dmn.lean` (a rule, the hit count and the facts above) and one file for each decision
   table in `Proofs/`. A column becomes a Lean type: a list of allowed texts becomes its own type, a number becomes
   `Rat` (exact fractions, so `0.01` is exactly 1/100), a count becomes `Int`, a date becomes `Int` (days since
   1970-01-01), a text becomes `String`, true or false becomes `Bool`. A column where every cell is `-` becomes
   `Unit`. With `--empty`, each type is an `Option`. A comparison with null, such as `< null`, gives no answer
   in FEEL (null, not true or false). The proof keeps that: such a test never matches, also inside `not(…)`.
3. It runs the gap check of the workbench on each table (with `--empty`, also on each set of empty columns). When the
   check finds a gap or an overlap, the file gets a theorem that the example of the check really is one, and Lean
   checks it. Then the file does not try the proof of the hit policy, because it is false.
4. Else the file has the theorem of the hit policy. The proof splits the cases of the columns with a list of values,
   and then uses `decide` (when every column has a list of values) or `simp` and `grind` (for numbers and texts).
5. Each file ends with a translation check: for each cell, at the values around its limits, Lean must give the same
   answer as the FEEL engine. Then a rule check: on inputs at the edge of each rule, the same rules must match in
   Lean (the `rules` that the proofs use) as in the FEEL engine. A failed check is a fault of `dmn prove`, not of
   the model.
6. It runs Lean on each file and compares the result with the gap check.

The proofs use only the core library of Lean (no Mathlib). The project fixes the Lean version in `lean-toolchain`.

## Install Lean

Install elan, the version manager of Lean: see [lean-lang.org/install](https://lean-lang.org/install). The first
run of `dmn prove` installs the Lean version of the project (one download). `dmn prove` finds `lake` on the PATH,
or in `~/.elan/bin`. Give `--lake <path>` for another place.

## The command

```
dmn prove model.dmn                          # prove each decision table; the Lean files are removed after the run
dmn prove model.dmn --out model-lean         # keep the Lean project in model-lean/
dmn prove model.dmn --out model-lean --no-run  # write the project only (no Lean needed)
dmn prove model.dmn --empty                  # each input can also be empty
dmn prove model.dmn --decision "Risk level"  # only this table (name or id); give it again for more
dmn prove model.dmn --json                   # the result as JSON
```

| Option | What it does |
|---|---|
| `--out <folder>` | Keep the Lean project in this folder. The folder must be new, empty, or made by `dmn prove` before (the command replaces its files and keeps the build cache `.lake`). Default: a temporary folder that the command removes. |
| `--no-run` | Write the project to `--out`, and do not run Lean. |
| `--empty` | Each input can also be empty (null). |
| `--decision <name>` | Only the table of this decision or BKM (name or id). Give it again for more. |
| `--lake <path>` | The program `lake` of Lean. |
| `--timeout <seconds>` | The time limit of Lean for each table. Default: 300. |
| `--json` | The result as JSON (see below). |

To read a proof, open the folder of `--out` in VS Code with the Lean 4 extension. Put the cursor after `by` in a
file of `Proofs/`, and step through the proof. `lake build` in the folder checks all files again.

## The result

Each table gets one status:

| Status | Meaning |
|---|---|
| `proved` | Lean proved what the hit policy asks, for all allowed inputs. |
| `gap`, `overlap` | The gap check found a gap or an overlap, and Lean confirms each example. |
| `not-proved` | Lean found no proof, and there is no example of a gap or an overlap. |
| `no-duty` | The hit policy asks for nothing. |
| `not-translated` | The table is not in Lean. `reason` says why, for example a cell that uses another value (`> Limit`), a calculation, or text compared with `<`. |
| `not-run` | The file is written, and Lean did not run (`--no-run`, or Lean is not installed). |
| `timeout` | Lean did not end in the time limit. |
| `error` | Lean stopped with an error, or the translation check failed. |

`agrees` is `true` when Lean and the gap check say the same, and `false` when they do not. It is left out when one
of them cannot say anything (for example, the gap check cannot check a table that uses other values in a cell).

The JSON output has `ok`, `model`, `version`, `toolchain`, `empty`, `lean` (`{ version }`, or `null` when Lean
did not run), `out` (with `--out`), `problem` (for example: Lean is not installed), `tables` and `nested`. Each
table has `id`, `name`, `element` (`decision` or `bkm`), `hitPolicy`, `aggregation`, `rules`, `duty` (the facts to
prove), `status`, `workbench` (`status`, `summary`, `reason` of the gap check), `agrees`, `theorems`, `examples`
(each with `kind`, `description`, `input`, `rules`, `theorem` and `confirmed`), `reason`, `error`, `file`,
`seconds` and `notes`. `nested` lists the decision tables inside other expressions: they are not proved, and the gap
check does not check them either.

Exit code: 0 when each table is proved or has nothing to prove (a table that is not translated does not change
it: Lean did not check it, and the report says so); 1 for a gap, an overlap, a table that is not proved, an error, a disagreement with the gap check, or when Lean
is not installed; 2 for a wrong command line or a file that does not exist. With `--no-run`, 0 when the files are
written. In CI, also read the `status` of each table in the JSON output: exit code 0 does not say that each table
is proved.

## What a proof does not show

- That the engine computes the input values right. The proof starts from the values of the columns.
- That a value of another type gives a result. The proof is about the values of the type of each column. So a
  column must have a type that the engine checks: the type of its input data, decision, parameter or field. A
  column with no type, or with the type Any, can hold any value, and is not translated. The types `integer`,
  `long` and `double` of Camunda Modeler are numbers, as in the engine.
- A calculation in a column, such as `if X = 1 then "text" else X`, has a type only when the engine surely gives
  that type: a comparison, a test (`between`, `in`) or a quantifier (`every`, `some`) gives true or false, a count
  or a sum gives a number, a calculation on typed numbers gives a number, and a BKM gives the result type that the
  engine checks. The typeRef of the input expression is not enough, because the engine does not check it. For
  another calculation, make it a decision with a type, and use that decision in the column.
- That a calculation gives a value. A type checks the result, but a calculation can still give no value (null): for
  example `1 / X` gives null when `X` is 0, and then no rule matches. The proof without `--empty` is about values
  only. Run it with `--empty` too, to include empty results, and test the calculation with test cases.
- That the engine refuses a value outside the input values of a column. The input values of a column make the
  proof smaller, but the engine does not refuse a value outside them: such a value can match no rule. To make the
  engine refuse it, put the allowed values on the type of the input.
- That the output cells give the right values. The proof is about which rules match.
- That the Lean text is the same as the model in every case. The translation check compares the two at the values
  around each limit. It does not prove the translation.
- That the hit policy is the right one for the business. A table can be complete and still say the wrong thing.

## Limits

These tables are not translated (the result says why): a cell that uses a name or a calculation, a date and time, a
time or a duration, text compared with `<`, `>` or a range, a column that mixes types, a column with no type that the engine
checks (or a type that does not fit its cells), a calculated column whose type is not sure, a column that holds a
list (also `Rows.amount` of a list of rows), an output of hit policy ANY that is not a fixed value, and a table with no input
column. Decision tables inside a boxed context, a function or another expression are listed in `nested`.
With `--empty`, the gap check tries at most 64 sets of empty columns for a table. For a larger table, `agrees` is
left out.

## CI

The job "prove" of `.github/workflows/ci.yml` installs Lean and runs `node scripts/prove-examples.mjs`. It proves
the tables of each model in `examples/`, without and with empty values, and of the test model
`packages/wizard/test/prove/seeded.dmn`, whose tables have known gaps and overlaps. It fails when Lean and the gap
check do not agree, when a table has an error, or when the test model does not give its known results. The job
"prove-windows" runs the same script on Windows, with Lean in a home folder whose name has a space and not on the
PATH: so `dmn prove` must find `lake` in `~/.elan/bin` by itself.
