# A DMN model as Python, and in Excel

Two targets (since 1.22, issue 214) make the decisions of a model in Python:

- `dmn build <model.dmn> --target python` writes a folder with one Python module, `<name>.py`. It needs Python 3.9
  or later and nothing else: no pip install, no network, no Workbench.
- `dmn build <model.dmn> --target excel` writes an Excel workbook (`.xlsx`) for Python in Excel. A user types the
  inputs of a case in a row, and a `=PY` cell in the same row gives the decision, the results and the reason. No
  add-in and no macro.

The two targets hold the same program: the FEEL runtime of DMN Workbench in Python, and the model as data.

## A model that imports other models

Since 1.24 both targets take a model with DMN imports, as the other targets do. The build reads the imported models
from the files that the imports name (next to the model), and puts them into the program as data with the model:
the program needs no other file. An input of an imported model has its qualified name (`rates.Customer`), and a
case can give its value under that name, nested under the import name (`{"rates": {"Customer": …}}`) or by
namespace (`"https://example.org/rates#Customer"`), as for the engine. In a workbook the column of such an input
has the qualified name (`rates.Customer.region` for a field).

Nested imports, a model imported under two names, imports without a name and models that import each other work as
in the engine. `IDENTITY` (and the sheet About of a workbook) names each imported model with the SHA-256 of its file.

## A translated target: the check against the engine

The other targets carry the DMN engine of DMN Workbench, so they give its results by design. These two do not: the
runtime is a port of the engine to Python, a second evaluator ([targets.md](targets.md) calls it a translated
target). So each build checks the program against the engine:

1. The build runs the test cases of `<name>.tests.yaml` in the engine, as for every target. All must pass.
2. Then it runs each test case in Python and in the engine: for each decision that the program offers and each
   other decision of the model, with and without missing inputs allowed.
3. The status, the results, the missing inputs, the reason lines and the full trace (`--explain full`: each
   decision and each call of a function) must be the same. If one is not, the build stops, names the first cases,
   and writes nothing.

The build looks for Python in this order: the environment variable `DMN_PYTHON` (a path or a command), then
`python3`, `python` and `py`. It must be Python 3.9 or later. With no Python, the build writes the program and gives
a warning: it was not checked. With no test file there is nothing to check, and a warning says so. With
`--no-tests` there is no check and no warning. A test file with no cases stops the build (since `@trohde/dmn`
1.27.1). Build on a computer with Python, and with test cases, to have the check.

`--json` gives the check as `checked`: `{ "calls": 6394, "python": "3.12.4" }`.

## Limits of this version

- A boxed expression that the runtime does not know stops the build, with the name of the element.
- A function may call itself 150 levels deep, as in the engine. With Python 3.9 and 3.10 a deep call stops
  sooner (Python has fewer frames there), with another message; the result is null in both. Python 3.11 or later
  (Python in Excel has it) gives the message of the engine.
- Patterns (`matches`, `replace`, `split`) match as in the engine, which uses the patterns of JavaScript: `\w` and
  `\d` are ASCII, the flag `i` compares letters as JavaScript does (`ı` and `İ` are not `i`). One limit stays:
  with the flag `i`, Python compares the letters of a back reference (`\1`, `\k<name>`) by their lower case and the
  engine by case folding. For a few pairs of letters these differ (`i` and `İ`, `s` and `ſ`, `σ` and `ς`, some
  Greek and Cyrillic forms). When the text has such a pair, the Python module gives null with a message that names
  the letters, not a result that could differ.
- A group inside a repeated group, such as `(b)` in `(a|(b))+`: JavaScript forgets its text at each repeat, Python
  keeps the text of an earlier repeat. A back reference to such a group stops the build (or gives null with a
  message when a case makes the pattern), and so does a use of its text in `replace` (`$2`) or the parts of `split`.
  Other uses of such a pattern (`matches`, `$&`, the other groups) give the engine's result. The same holds for a
  repeated group inside a look-behind, such as `(a|b)` in `(?<=(a|b){2})c`: JavaScript reads a look-behind from
  right to left and keeps the text of the first repeat, Python the text of the last.
- A look-behind in a pattern needs one length in Python. `(?<=ab|c)` works (the build writes one look-behind per
  choice), but `(?<=a+)`, `(?<=(ab|c))` and a back reference inside a look-behind do not. The build stops when the
  model writes such a pattern as text; a pattern that a case makes at run time gives null and a message.
- Unicode properties in a pattern: the general categories (`\p{L}`, `\p{Lu}`, `\p{Letter}`), the blocks
  (`\p{IsBasicLatin}`) and `\p{ASCII}`, `\p{Any}`, `\p{Assigned}` work. Python has no data of the scripts
  (`\p{Script=Greek}`) and of the other binary properties (`\p{Alphabetic}`, `\p{Emoji}`): such a pattern stops the
  build, or gives null and a message when a case makes it.
- Time zones (`@Europe/Copenhagen`): Python reads the offsets from its own zone data (of the system, or of the
  package `tzdata`), Node.js from the data in it. A name is found in any case of letters, as in the engine, and
  offsets before the year 1 and after 9999 follow the rules of the zone, as in the engine. Where the two zone data
  differ, an offset can differ: an old alias that a small zone list does not have (`US/Eastern`, then not a valid
  date and time in Python), a rule change that one of the two does not have yet, or an old date in a zone that
  newer data joins with another one (`Europe/Copenhagen` before 1894). Offsets (`+01:00`) do not depend on this.
- Python and Node.js can know other versions of Unicode (Python 3.12 knows Unicode 15.0, Node.js 22 can know 17.0).
  So the module carries the Unicode data of the Node.js that built it: `\p{...}` takes the categories of that
  data, also for a letter that is new in Unicode. `upper case`, `lower case` and the flag `i` use the case letters of
  Python; for a character that has other case letters in the data of the build (such as `ƛ`, which has an upper
  case letter since Unicode 16), the result is null with a message that names the character. For the same reason the
  same model gives other bytes when another version of Node.js builds it.

## Build the Python module

```
npx @trohde/dmn build psd2-sca-exemptions.dmn --target python --service "SCA check"
```

This writes the folder `psd2-sca-exemptions-python` next to the model:

| File | What it is |
|---|---|
| `<name>.py` | The module: the runtime, the name and version (`PACKAGE`), the identity of the model (`IDENTITY`), and the model as data. |
| `examples/inputs.json` | The inputs of the first test case, for a first try. A build with no test cases removes the file of an earlier build, with a warning (since `@trohde/dmn` 1.27.2). |
| `README.md` | How to use it. A README.md that you wrote yourself stays: remove its first line to have it written again. |

The options are those of `--target batch` ([batch.md](batch.md#build-it)), with these differences:

| Option | What it does | Default |
|---|---|---|
| `-o`, `--out <folder>` | The folder of the module. | `<name>-python` next to the model |
| `--name <name>` | The name of the module: small letters, digits and `_`, not a digit first, not a word of Python, and not the name of a module of the Python standard library (such as `json` or `decimal`): that module would hide it. | `targets.python.name` of the service file, else from the file name (`Price check.dmn` gives `price_check`, `json.dmn` gives `json_model`) |
| `--package-version <v>` | The version in `PACKAGE`. | `version` of the service file, else the version of the module that is there, else `1.0.0` |

The function is `buildPythonPackage` of `@trohde/dmn`, or `buildTarget({ target: 'python', ... })`
([wizard-compiler.md](wizard-compiler.md)). The service file can keep the name:

```yaml
targets:
  python: { name: sca_check }
```

## Use the module

In a program:

```python
import psd2_sca_exemptions as sca

outcome = sca.decide({"Request": {...}, "Provider": {...}}, now="2026-12-11T10:00:00Z")
if outcome["status"] == "decided":
    print(outcome["result"]["Strong customer authentication"])
    print("\n".join(outcome["why"]))
```

| Name | What it is |
|---|---|
| `decide(inputs, decision=None, explain="brief", allow_missing=False, now=None)` | Makes a decision. `inputs`: a dict with a value for each input, by name, as JSON gives them. Gives a dict with `decision`, `status` (`decided`, `needs-input` or `error`), `result`, `why`, `needs` and `problems`, as `decide` of the JavaScript package does ([js-package.md](js-package.md)). |
| `describe()` | The package, the identity, and the decisions with their inputs and results, each with a JSON Schema. |
| `IDENTITY` | The model (name, namespace, version, SHA-256), the decision service, the engine and the builder. Keep it with each decision that you record. |
| `json_text(value)` | JSON text of a result, with each number as its exact decimal digits. |

Numbers are `Decimal`, as in DMN: `0.1 + 0.2` is `0.3`. A date is ISO text, as in JSON.

From the command line:

```
python psd2_sca_exemptions.py decide examples/inputs.json
python psd2_sca_exemptions.py decide - --explain full --now 2026-12-11T10:00:00Z < case.json
python psd2_sca_exemptions.py describe
```

The command line reads and writes UTF-8 on each system, also on Windows when the input comes from a file or the
output goes to a file or another program (since `@trohde/dmn` 1.28.0). A byte order mark at the start of the input is
not part of the JSON.

The command line reads a number in the JSON of the inputs as the JavaScript package reads it: as a binary number
(`1e-400` is `0`, `1e400` is an error, `12345678901234567890` is `12345678901234567000`). To give a number exactly,
give it as text (`"12345678901234567890"`).

Exit code: `0` decided, `1` needs inputs or an error of the decision, `2` a wrong command line or file.

## Preview a case in DMN Workbench

Open **Export**, choose a decision service and select **Preview one case**. Choose a test case or edit
the invented inputs. All calls use the clock in the test file when it has one. Otherwise they use the
time when you opened the preview. Save your changes before you copy a build command. Run the command
in the folder of the model. It builds from your files. A temporary example stays in the preview.

The service test is the reference. It can use the facts behind an input decision and reads a missing
input as null. **Same** and **Different** compare each named result with that reference. A missing
result gives **No comparison**. These checks cover one case. They cannot establish that two builds
give the same answers for all inputs.

- **Worksheet** runs the form with its own decision and sidecar. It can ask for other inputs or show
  another decision. If the wizard uses guided mode or the form cannot run, the worksheet shows the
  service result when there is one. **Download for print** puts the displayed case in an offline HTML
  file. Check the values before you share it. The build command makes the interactive wizard.
- **JSON** shows the direct call to the JavaScript runtime. Give each input decision as a value.
- **Excel row** uses the workbook code to fill the cells. Workbench reads the cells back and runs the
  service with those inputs. If a row cannot keep a value, the preview says so. The result is a forecast.
  The browser does not run Python in Excel. Check the translated model at build time and the workbook in Excel.
- **Batch** gives one line of JSON inputs. The batch runner can calculate an input decision from its facts.

## Build the Excel workbook

```
npx @trohde/dmn build psd2-sca-exemptions.dmn --target excel --service "SCA check"
```

This writes `psd2-sca-exemptions.xlsx` next to the model. `--out <file.xlsx>` gives another file (a folder: the
workbook goes into it). The other options are those of `--target python`. The function is `buildExcelWorkbook`.

The workbook has these sheets:

| Sheet | What it holds |
|---|---|
| `Python` (hidden) | The program, one line in each cell, so that you can read it. Its first cell (`A1`) is the `=PY` cell that loads the program with `exec()`. The sheet is hidden (right-click a sheet tab, Unhide, to see it) and protected (with no password), and must stay the first sheet. |
| `Cases` | One row for each case. A column for each input, or for each field of an input structure (`Request.amount`), in blue cells, then `Status`, a column for each result, `Message` and `Why`. With more than one decision, each decision has a sheet of its own, with the name of the decision. |
| `Test cases` | Each test case of the model: its inputs (blue), the expected results (grey), and the results in Excel. `Check` is `pass` (green) or `fail` (red). The second row counts the test cases that pass, for example "85 of 85 test cases pass in Excel." When the test file has `now` (or the build has `--now`), the test cases use that time for `now()` and `today()`, as the build did. |
| `Test cases inside` | Only when test cases expect only the results of a decision inside the service: those test cases, in a part for each such decision, with its own inputs. |
| `About` | How to use the workbook, what each input column takes, where the data goes, and the identity of the model. |
| `Lists` (hidden) | The values of the drop-down lists of the input cells (since 1.25). Only when a list is needed. |

Select **Open guide** at the top left of a case or test sheet to go to `About`. Its index links to each visible
sheet. Select a case name to go to its status, or a test name to go to its check. The link stays with its row when
you sort the rows or insert a row. The name stays on the left as you scroll. The green result columns show what the model decided. On a test sheet, compare them with the grey
expected values. The test count stays at the top as you scroll.

The first rows of a sheet of cases are test cases of the model (at most 25: those that a row can hold exactly),
then 10 empty rows. For more rows, copy the last row down: the `=PY` cell goes with it. A row shows the first three
lines of the reason: make the row higher to see all of it. (The rows have a fixed height, because Excel makes a row
with wrapped text as high as all of its text when it saves the workbook.)

### The sheet of test cases

Each row runs a test case as `dmn test` runs it: a blank input is read as null, a structure is compared by the
fields that the test case gives, and a number at the precision of the expected number. The sheet has a part for
each decision of the workbook. A test case that expects only the result of a decision inside the service is on the
sheet `Test cases inside`, in a part of that decision, with its own inputs. In each part, the results in Excel,
`Message` and `Why` are in the same columns. A test case is not on a sheet when a row cannot hold its inputs or its
expected results exactly, or when it gives the facts of an input decision of the service in place of its value (at
most 500 rows); the third row says how many are not on it. The build runs all test cases in Python and in the
engine in any case.

### A saved workbook

Excel keeps the results when it saves the workbook, and a saved workbook opens with them: it does not calculate
again when it opens. A result that uses the date of today is calculated again with Ctrl+Alt+F9 (calculate all), or
when an input of its row changes. A new build is calculated when it opens.

### Type a case

| In a cell | The value |
|---|---|
| (blank) | The value is missing. A row with no values stays blank. |
| `#null` | null ("does not apply") |
| `TRUE`, `FALSE` | true and false |
| a number | a number |
| a number typed as text | a number, read as the engine reads a number in a text (34 digits; beyond `1e6000` an error) |
| `a;b;c` | a list of simple values (the separator is `;`) |
| `[...]` or `{...}` | a list or a structure, as JSON text |
| an Excel date, or `2026-12-11` | a date (an Excel date and time for a date and time input) |

The cells of a result show a number, a text, or true and false. A list or a structure is JSON text. `Status` is
`decided`, `needs input` (then `Message` names the inputs to give) or `error`.

### Help in the input cells

Since 1.25 each input cell helps the user (on the sheets of cases and on the sheets of test cases):

| The input | The cell |
|---|---|
| any | A note when the cell is selected: what to type, and the description of the input or field in the model (at most 255 characters; the sheet `About` has the whole text). |
| allowed values (texts or numbers) | A drop-down list of the allowed values. |
| a boolean | A drop-down list of `TRUE` and `FALSE`. |
| a number | A check that the value is a number, in the range of the type (`[1..60]`, `>= 0`). |
| a date, a time, a duration, a list, a structure | The note gives an example of the text to type, for a structure with the names of its fields. |

A value that is not in the list or fails the check gives a warning, not a stop: choose Yes to keep it (for example
`#null`, or a number as text), No to type it again. A text that Excel changes when it is typed (`12`, `1/2`, `TRUE`, a
text with no letter) is not put in a drop-down list: the note names the allowed values. The values of the lists are on
the hidden sheet `Lists`, with a name for each list (`DMN_list_1`). The sheet `About` lists each input column and what
it takes. Each sheet of cases and of test cases prints across the page (landscape, A4), made smaller to fit the width
of the pages across, but never smaller than three quarters of full size, so the text is at least about 8 points: a
wide sheet takes more pages across. Each page repeats the header row and the first column (the name of the case), and
has the sheet name and the page number at the foot.

### Why the program is in cells

Python in Excel runs the code of a `=PY` cell, but a formula of Excel has at most 8,192 characters, and the program
is much longer (about 360 KB for the PSD2 example). A cell holds at most 32,767 characters. So the program is on
the sheet `Python`, one line in each cell, and the first `=PY` cell joins the lines and runs them. All `=PY` cells
of a workbook share one Python namespace, so each row then calls `assess()` of the program.

Excel runs `=PY` cells row by row, sheet by sheet, also on a hidden sheet. That is why the sheet `Python` is the
first sheet.

### Where the data goes, and labels

- Python in Excel runs the code in the Microsoft cloud. The inputs of each case go to the Microsoft cloud to be
  calculated. Use the workbook only for data that your organisation allows there.
- If your organisation uses sensitivity labels, Excel does not calculate `=PY` cells until the workbook has a label:
  apply a label and save the workbook.
- Python in Excel needs a Microsoft 365 licence that includes it.

## Change the decision

Change the model in DMN Workbench, then build again. The README.md of the module and the sheet `About` of the
workbook give the command with the options of the last build. Do not change the module or the sheet `Python`: the
next build writes them again.
