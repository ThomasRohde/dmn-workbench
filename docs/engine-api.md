# Engine API

This document describes the public API of `@dmn-workbench/engine`.
The entry is `packages/engine/src/index.ts`. The result types are in `src/api.ts`, and the model types are in `src/model.ts`.

The package README has an overview, the commands and the known limits: [packages/engine/README.md](../packages/engine/README.md).

All examples in this document were run against the code.

## The example model

The examples use this small model. It has one input, one BKM and two decisions.

```ts
const xml = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/"
             id="shipping" name="Shipping" namespace="https://example.org/dmn/shipping">
  <inputData id="in_weight" name="Weight">
    <variable name="Weight" typeRef="number"/>
  </inputData>
  <businessKnowledgeModel id="bkm_rate" name="Rate per kg">
    <variable name="Rate per kg"/>
    <encapsulatedLogic>
      <formalParameter name="band" typeRef="string"/>
      <literalExpression><text>if band = "Light" then 2 else 1.5</text></literalExpression>
    </encapsulatedLogic>
  </businessKnowledgeModel>
  <decision id="d_band" name="Band">
    <variable name="Band" typeRef="string"/>
    <informationRequirement><requiredInput href="#in_weight"/></informationRequirement>
    <decisionTable hitPolicy="UNIQUE">
      <input><inputExpression typeRef="number"><text>Weight</text></inputExpression></input>
      <output name="Band" typeRef="string"/>
      <rule><inputEntry><text>&lt; 5</text></inputEntry><outputEntry><text>"Light"</text></outputEntry></rule>
      <rule><inputEntry><text>[5..20]</text></inputEntry><outputEntry><text>"Medium"</text></outputEntry></rule>
      <rule><inputEntry><text>&gt; 30</text></inputEntry><outputEntry><text>"Heavy"</text></outputEntry></rule>
    </decisionTable>
  </decision>
  <decision id="d_price" name="Price">
    <variable name="Price" typeRef="number"/>
    <informationRequirement><requiredInput href="#in_weight"/></informationRequirement>
    <informationRequirement><requiredDecision href="#d_band"/></informationRequirement>
    <knowledgeRequirement><requiredKnowledge href="#bkm_rate"/></knowledgeRequirement>
    <literalExpression><text>Rate per kg(Band) * Weight</text></literalExpression>
  </decision>
</definitions>`;
```

The table of `Band` has a gap on purpose: no rule covers a weight above 20 and up to 30.

## Read and write DMN

### parseDmn

```ts
parseDmn(xml: string): { model?: DmnModel; issues: Issue[] }
```

Reads DMN XML text, versions 1.1 to 1.6. It never throws.
`model` is present when the XML could be read, also when there are issues.

```ts
import { parseDmn } from '@dmn-workbench/engine';

const { model, issues } = parseDmn(xml);
issues;                 // []
model.sourceVersion;    // "1.6"
model.drgElements.map(e => e.kind + ':' + e.name);
// ["inputData:Weight", "bkm:Rate per kg", "decision:Band", "decision:Price"]

parseDmn('<nope').issues[0];
// { severity: "error", code: "XML_SYNTAX",
//   message: "The file is not valid XML: The tag <nope> is not closed (line 1, column 1)." }
```

### serializeDmn

```ts
serializeDmn(model: DmnModel): string
```

Writes a model as DMN 1.6 XML text. The output is always DMN 1.6, also when the file that was read had an older version.
XML that the engine does not know, and the diagram positions, are kept.

### serializeDmnInPlace

```ts
serializeDmnInPlace(model: DmnModel, original: string, options?: { keepDiagram?: boolean }): string
```

Writes a model into the text of the file that it was read from. Only what is different changes.
`original` is the text of that file.

- A cell that changed is one line that changed. The layout of the file, its comments, the order of
  its attributes and its line ends stay.
- A new element is written with the indent of the file. An element that is gone is taken out.
- With `keepDiagram: true` the diagram (DMNDI) of the file stays as it is, and the positions in
  `model` are not written. Use it when your program made a layout by itself and the user did not
  move anything.
- A requirement that got an id only in memory gets that id in the file only when the diagram
  points to it.
- The new text is read again and compared with the model. When it is not the same, or the file is
  older than DMN 1.6, or the file does not use the usual names (a prefix for the DMN namespace),
  the result is the same as from `serializeDmn`: the whole file, new.

### createModel

```ts
createModel(name?: string): DmnModel
```

Makes a new empty DMN 1.6 model. The default name is `New model`.

```ts
const empty = createModel('My model');
empty.sourceVersion;        // "1.6"
empty.drgElements.length;   // 0
```

### DMN16

A constant with the four namespaces that `serializeDmn` writes: `model`, `dmndi`, `dc` and `di`.

## Check a model

### validateModel

```ts
validateModel(model: DmnModel, options?: EngineOptions): Issue[]
```

Checks the model without input values: FEEL syntax, names, links, loops and the shape of the tables.
The result is an empty list when all is fine.

```ts
validateModel(model);   // []
```

For a model that imports other models, give the imported models in `options.imports`. See [Imported models](#imported-models).

### modelNames

```ts
modelNames(model: DmnModel, options?: EngineOptions): string[]
```

Returns all names that FEEL text of the model can use: the elements, the fields of the types, the parameters, the keys of context literals, and the built-in functions.
Give the list to `checkFeel` or `renameInFeel`, so that names with spaces are read correctly.

### typeWarnings

```ts
typeWarnings(model: DmnModel, options?: EngineOptions): Issue[]
```

Returns the places in the logic where the types surely do not fit: a number that is compared with a string, a
field that the type does not have, a text in a column of numbers, a wrong type for a parameter.
Each issue has the severity `warning` and the code `TYPE`, with the element, the table cell and the place in the text.
The model still runs: FEEL gives null at such a place.
The list is apart from `validateModel`, and it says nothing where the type of a value is not known.

```ts
typeWarnings(model);   // []
```

### feelTypes and modelTypes

```ts
feelTypes(model: DmnModel, text: string, opts?: FeelTypesOptions, options?: EngineOptions): FeelTypes
modelTypes(model: DmnModel, options?: EngineOptions): ModelTypes
```

`feelTypes` reads the types of one FEEL text. `opts.element` names the decision or BKM that has the text: the
elements that it needs are then names with types. `opts.names` gives more names (a parameter, an entry of a context).
A name with no `typeRef` can have `valueText` (the FEEL text of its value) or `itemOf` (the FEEL text of the list
that it is one item of, for the item of a loop). Its type is then read from that text.
For unary tests, `opts.inputTypeRef` or `opts.inputText` says what value is tested.

The result has `type` (the type of the whole text), `warnings`, and `at(pos)` for the type of the smallest part
around a position. `typeText(type)` gives a type as words, and `fieldsOfType(type)` gives the fields that can come
after a dot.

```ts
const t = feelTypes(model, 'Weight + Band', { element: 'Price' });
t.warnings[0].message;                    // "+" cannot add a number and a string. The result is null.
typeText(t.at(0)!.type);                  // "number"
typeText(feelTypes(model, 'Rate per kg(Band) * Weight', { element: 'Price' }).type);   // "number"
fieldsOfType(feelTypes(model, 'today()').type).map((f) => f.name);   // ["year", "month", "day", "weekday"]
```

`modelTypes` gives the same for many questions about one model: `warnings()` and `feel(text, opts)`. An editor
that asks on each key makes it one time for a model.

## Evaluate decisions

### createEngine

```ts
createEngine(model: DmnModel, options?: EngineOptions): Engine
```

Makes an engine for one model.

| Option | What it does |
|---|---|
| `now` | A fixed `Date` for the FEEL functions `now()` and `today()`. Tests then give the same result each time. |
| `nowOffset` | Since 1.17.5. With `now`: the time zone offset of the clock, in seconds east of UTC (`3600` for `+01:00`). `now()` then has this offset, and `today()` is the date at this offset. Without it, `now()` is in UTC and `today()` is the date in the time zone of the computer. `parseClock(text)` reads ISO text such as `2026-12-09T10:00:00+01:00` into `{ now, nowOffset }`, or gives `{ error }` (also for a time with no offset). |
| `imports` | The imported models: a map by namespace, or a function that returns the model for an import. |

The engine has these members:

| Member | What it does |
|---|---|
| `model` | The model. |
| `evaluate(inputs, decisions?)` | Evaluates decisions. See below. |
| `validate()` | The same check as `validateModel`. |
| `inputsOf(decision?)` | The input data elements that a decision needs, directly or through other decisions. |
| `missingInputs(inputs, decisions?)` | The names of the inputs that a decision needs and that `inputs` gives no value. |
| `readInputs(inputs)` | Since 1.17.3. The values that `inputs` gives, as the engine reads them, by the name of `inputsOf`, the keys that no input reads, and (since 1.17.4) the problems of the values. See below. |
| `findType(typeRef, importName?)` | Finds a type by the name in a `typeRef`, also a type of an imported model. |
| `importIssues` | The problems with the imports. |
| `invoke(name, args, inputs?)` | Calls a BKM or a decision service. |

### evaluate

```ts
engine.evaluate(inputs: InputValues, decisions?: string | string[]): EvaluationResult
```

`inputs` has a value for each input data element, by name or by id. Plain JSON is accepted. The engine converts it to the declared types.
`decisions` names the decisions to evaluate, by name or by id. Without it, all decisions are evaluated.

```ts
import { createEngine } from '@dmn-workbench/engine';

const engine = createEngine(model);
const result = engine.evaluate({ Weight: 12 });

result.ok;        // true
result.values;    // { Band: "Medium", Price: 18 }
result.issues;    // []

engine.evaluate({ Weight: 3 }, 'Band').values;   // { Band: "Light" }
```

### Read the results

`EvaluationResult` has these fields:

| Field | What it has |
|---|---|
| `ok` | `true` when no decision reported an error. A warning does not make it `false`. |
| `values` | The results by decision name, as plain JSON. |
| `decisions` | The results by decision id, each as a `DecisionResult`. |
| `issues` | All issues of this run: input problems and decision problems. |
| `invocations` | Each call of a BKM or a decision service in this run, in call order. At most 500 are kept. |

`DecisionResult` has these fields:

| Field | What it has |
|---|---|
| `id`, `name` | The decision. |
| `value` | The FEEL value. `null` when the decision failed. |
| `json` | The value as plain JSON. Dates and durations are ISO text. |
| `issues` | The issues of this decision. |
| `table` | Only for a decision table: the trace. |
| `entries` | Only for a boxed context: the value of each entry, in order. |
| `qualifiedName`, `importName`, `modelNamespace` | Only for a decision of an imported model. |

### Traces

The trace of a decision table says why the result came out. Rule indexes start at 0.

```ts
result.decisions['d_band'].table;
// {
//   hitPolicy: "UNIQUE",
//   inputValues: [12],                     // the value of each input expression
//   matchedRules: [1],                     // rule 2 matched
//   selectedRules: [1],                    // the rules that give the result
//   cellMatches: [[false], [true], [false]],   // for each rule and each input column
//   usedDefault: false
// }
```

A cell in `cellMatches` is `null` when the cell had an error.
`usedDefault` is `true` when no rule matched.

The trace of the function calls is in `invocations`:

```ts
result.invocations;
// [{ elementId: "bkm_rate", elementName: "Rate per kg", callerId: "d_price",
//    arguments: { band: "Medium" }, value: 1.5, json: 1.5 }]
```

### Issues

An `Issue` is a problem that the engine found while it read, checked or evaluated a model.

| Field | What it has |
|---|---|
| `severity` | `error` or `warning`. |
| `code` | A stable code, for example `FEEL_SYNTAX`, `UNKNOWN_NAME`, `INPUT_TYPE`, `NO_RULE_MATCHED`. |
| `message` | Plain English: what is wrong and where. |
| `elementId`, `elementName` | The element that has the problem. |
| `cell` | The place in a decision table: `rule`, `column` (both from 0) and `part`. |
| `path` | For a problem with an input value: the field, for example `Applicant.age`. |
| `span`, `source` | The character range in the FEEL text, and that text. |
| `importName`, `modelNamespace` | Only for an element of an imported model. |

A weight in the gap of the table gives a warning, and `ok` stays `true`:

```ts
const gap = engine.evaluate({ Weight: 25 });
gap.ok;        // true
gap.values;    // { Band: null, Price: 37.5 }
gap.issues;
// [{ severity: "warning", code: "NO_RULE_MATCHED",
//    message: "No rule of \"Band\" matches these inputs (Weight = 25), so the result is null.",
//    elementId: "d_band", elementName: "Band" }]
```

An input value of the wrong type gives an error, and `ok` is `false`:

```ts
const bad = engine.evaluate({ Weight: 'heavy' });
bad.ok;          // false
bad.issues[0];
// { severity: "error", code: "INPUT_TYPE",
//   message: "The input \"Weight\" must be of type number, but the value is \"heavy\".",
//   elementId: "in_weight", elementName: "Weight", path: "Weight" }
```

### inputsOf

```ts
engine.inputsOf(decision?: string): EngineInput[]
```

```ts
engine.inputsOf('Price').map(i => [i.name, i.variable.typeRef]);
// [["Weight", "number"]]
```

### readInputs

```ts
engine.readInputs(inputs: InputValues): { values: Record<string, unknown>; unknown: string[]; issues: Issue[] }
```

An input can get its value by name, by id, by `namespace#id`, by its qualified name (`rates.Customer`) or nested
under the import name (`{ rates: { Customer: {...} } }`). `values` has the value of each input that got one, by
its name in `inputsOf`, as it was given (not converted to its type). `unknown` has the keys that no input reads:
`evaluate` gives a warning for each of them. `issues` (since 1.17.4) has the problems of the given values, as
`evaluate` reports them: a value that does not fit its type or its allowed values (an error), and a field that the
type does not have (a warning). Each one has the `elementId` of its input as `inputsOf` gives it, and `path`. The
decision script of an APM package uses it to find the fields that a structure leaves out, and to name the wrong
values also when it does not decide because a value is missing.

```ts
engine.readInputs({ Amount: 1000, rates: { Customer: { region: 'North' } }, Extra: 1 });
// { values: { Amount: 1000, 'rates.Customer': { region: 'North' } }, unknown: ['Extra'], issues: [] }
```

### invoke

```ts
engine.invoke(name: string, args: unknown[] | Record<string, unknown>, inputs?: InputValues): InvokeResult
// InvokeResult: { value: FeelValue; json: unknown; issues: Issue[]; invocations: InvocationTrace[];
//                 decisions?: Record<string, DecisionResult> }
```

Calls a BKM or a decision service. The arguments are a list, or values by parameter name.

Since 1.19, for a decision service, `decisions` has the result of each decision that ran inside the call (by id,
as `decisions` of `evaluate`, with the table traces), so that a caller can say why the service gave its result.
The result of a decision service is in the type of the service (its `variable` typeRef): a value of another type
gives null and a `TYPE_MISMATCH` issue, as for a decision.

```ts
engine.invoke('Rate per kg', ['Light']).json;             // 2
engine.invoke('Rate per kg', { band: 'Medium' }).json;    // 1.5
```

## Analyze a decision table

### analyzeTable

```ts
analyzeTable(model: DmnModel, elementId: string, options?: EngineOptions): TableAnalysis
```

Checks one decision table for gaps and overlaps. `elementId` is the id of the decision or BKM that has the table.

| Field | What it has |
|---|---|
| `status` | `complete`: no gaps, and no overlaps that break the hit policy. `problems`: see `gaps` and `overlaps`. `unknown`: the table cannot be checked, see `reason`. |
| `summary` | A short text for the status. |
| `reason` | Only with `unknown`: why the table cannot be checked. |
| `gaps` | Input values that no rule covers. Each has `description`, `example` and `cells`. |
| `overlaps` | Input values that more than one rule covers. Each has `rules` (from 0), `conflict`, `description`, `example` and `cells`. |

The check uses the allowed values of an input column and of its type. A list such as `0, >= 1` or
`[0..10], > 100` allows each of its entries, and `not(...)` allows all other values. A gap or an
overlap is reported only for values that are allowed. When the allowed values use other values or
have a syntax error, and the table has a gap or an overlap, the status is `unknown`: the check
cannot tell if the problem is inside the allowed values.

`conflict` is `true` when the rules of the overlap give different outputs.
`cells` has one unary test text for each input column. You can use it as the input cells of a new rule.

```ts
import { analyzeTable } from '@dmn-workbench/engine';

analyzeTable(model, 'd_band');
// {
//   status: "problems",
//   summary: "1 gap",
//   gaps: [{ description: "No rule matches when Weight in (20..30].",
//            example: { Weight: 25 }, cells: ["(20..30]"] }],
//   overlaps: []
// }

analyzeTable(model, 'd_price');
// { status: "unknown", summary: "Cannot be checked",
//   reason: "This element has no decision table.", gaps: [], overlaps: [] }
```

### tableLimits

```ts
tableLimits(model: DmnModel, elementId: string, options?: EngineOptions): TableLimits | undefined
```

Since 1.28.0. The number limits of each input column of the decision table of a decision. The workbench uses it
for the review of a change: it makes cases just below, on and just above a limit that a change moves. `undefined`
when the element is not a decision with a decision table.

| Field | What it has |
|---|---|
| `hitPolicy` | The hit policy of the table. |
| `columns` | One entry for each input column: `text` (the input expression), `label`, `numbers` (the numbers that the cells compare with, from low to high; empty when a cell uses other values), `whole` (the value is always a whole number, for example a count), `path` (for a column that reads input data of this model: the name of the input data and its fields) and `source` (`input` or `computed`). |

```ts
tableLimits(model, 'd_rto').columns[0];
// { text: "Workload.RTO minutes", label: "RTO (minutes)", numbers: [1, 15, 240, 1440],
//   whole: false, path: ["Workload", "RTO minutes"], source: "input" }
```

### tableColumns

```ts
tableColumns(model: DmnModel, elementId: string, options?: EngineOptions): TableColumn[] | undefined
```

What the gap check (`analyzeTable`) knows about each input column of the decision table of a decision or a BKM.
`dmn prove` uses it, so that its Lean proofs make the same assumptions as the gap check. `undefined` when the
element has no decision table.

| Field | What it has |
|---|---|
| `title` | The name of the column in the examples of `analyzeTable`: the input expression, else the label. |
| `text` | The input expression. |
| `baseType` | The simple type after named types, for example `number`, `string` or `Any`: the type of the input data, decision, parameter or field that the column reads, else the type that a calculation surely gives (boolean for a comparison, a test or a quantifier, number for a count, a sum or a calculation on typed numbers, the result type of a BKM that the engine checks). Not the typeRef of the input expression: the engine does not check it. `list` when the column reads a list, also through a path (`Rows.amount` of a list of rows). Left out when it is not known. |
| `allowed` | The allowed values as unary tests texts: the input values of the column, then the allowed values and the constraint of its type (also of a type from an imported model). |
| `min0`, `whole` | The value is never below 0, or always a whole number (for example a count). |
| `source` | `input` or `computed`, as in `tableLimits`. |

```ts
tableColumns(model, 'd_etv');
// [{ title: "Request.instrument", text: "Request.instrument", baseType: "string",
//    allowed: ['"Card", "Credit transfer", "Other"'], min0: false, whole: false, source: "input" }, …]
```

### fixedOutputs

```ts
fixedOutputs(model: DmnModel, elementId: string, options?: EngineOptions): ({ value: FeelValue } | undefined)[][] | undefined
```

The outputs of each rule (a list for each rule, one entry for each output column) of the decision table of a
decision or a BKM that are fixed values: `{ value }`, else `undefined`. A fixed value needs no input and gives the
same value each time: literals, lists and contexts of them, calculations on them (`1 + 0`), and `date`, `time`,
`date and time` and `duration` of fixed text. A name, a loop, the clock (`today()`, `now()`), another function, a
function that the model gives another meaning (an element named `date`) and an output that gives a problem
(`1 / 0`) are not fixed. The value is fitted to the type of its output column first, as the engine does when it
runs the table: `[1]` in a column of type number is `1`. A value that does not fit the type (the engine makes it
null) and a type whose allowed values read the clock (`>= today()`) are not fixed. The gap check compares the outputs of hit policy ANY with it, by value, as the engine does
when it runs the table, and `dmn prove` does too. `undefined` when the element has no decision table.

```ts
fixedOutputs(model, 'd_fee');
// [[{ value: 2 }], [undefined]]   rule 1 gives 1 + 1, rule 2 gives Amount * 0.01
```

## Evaluate FEEL text

### evaluateFeel

```ts
evaluateFeel(text: string, context?: Record<string, unknown>, options?: EvaluateOptions): FeelResult
```

Evaluates one FEEL expression. `context` gives the variables.
The result has `value` (the FEEL value), `json` (plain JSON) and `issues`.

```ts
import { evaluateFeel, formatValue, typeOf } from '@dmn-workbench/engine';

evaluateFeel('sum([1, 2, 3]) * rate', { rate: 0.5 }).json;   // 3
evaluateFeel('0.1 + 0.2').json;                              // 0.3

const due = evaluateFeel('date("2026-03-01") + duration("P10D")');
due.json;                  // "2026-03-11"
formatValue(due.value);    // 'date("2026-03-11")'
typeOf(due.value);         // "date"

evaluateFeel('today()', {}, { now: new Date('2026-01-31T10:00:00Z') }).json;   // "2026-01-31"
```

A name with spaces is one name only when the engine knows it. The engine knows the names in `context`,
also the fields of its contexts. When a value is null or an empty list now, give its field names in
`options.names`:

```ts
evaluateFeel('Applicant.credit score = null', { Applicant: null }, { names: ['credit score'] }).json;   // true
```

A syntax error or an unknown name gives `null` and an issue. The function does not throw for them.

```ts
evaluateFeel('1 +').issues[0];
// { severity: "error", code: "FEEL_SYNTAX", message: "A value is expected here, but the text ends.",
//   span: { start: 3, end: 3 }, source: "1 +" }

evaluateFeel('x + 1').issues[0].code;   // "UNKNOWN_NAME"
```

Numbers have 34 significant digits. `json` is a JavaScript number, and `formatValue` shows all digits:

```ts
const third = evaluateFeel('1 / 3');
third.json;                  // 0.3333333333333333
formatValue(third.value);    // "0.3333333333333333333333333333333333"
```

### evaluateUnaryTests

```ts
evaluateUnaryTests(text: string, input: unknown, context?: Record<string, unknown>, options?: EvaluateOptions)
  : { matches: boolean | null; issues: Issue[] }
```

Evaluates unary tests against one input value. Unary tests are the text of an input cell of a decision table.
`matches` is `null` when the text has a syntax error.

```ts
evaluateUnaryTests('[18..65)', 30).matches;                    // true
evaluateUnaryTests('"Gold", "Silver"', 'Bronze').matches;      // false
evaluateUnaryTests('> limit', 5, { limit: 3 }).matches;        // true
```

### checkFeel

```ts
checkFeel(text: string, opts?: { mode?: 'expression' | 'unaryTests'; names?: string[] }): Issue[]
```

Checks the syntax of FEEL text. It is made for an editor. The result is an empty list when the text is fine.
`names` are the known names. A name with spaces is read correctly only when it is known.

```ts
checkFeel('Applicant.age >= 18');                               // []
checkFeel('< 5, > 10', { mode: 'unaryTests' });                 // []
checkFeel('if x then')[0].message;                              // "A value is expected here, but the text ends."
checkFeel('credit score + 1').length;                           // 1
checkFeel('credit score + 1', { names: ['credit score'] });     // []
```

### unknownNamesInFeel

```ts
unknownNamesInFeel(text: string, opts: { names: Iterable<string>; fields?: Iterable<string>; members?: (base: string) => Iterable<string> | undefined; mode?: 'expression' | 'unaryTests' }): Issue[]
```

Finds the names in FEEL text that are not known, without a run: also in a branch that a run skips.
`names` are the known names. A built-in function is always known. `fields` are more names with spaces that are
only fields of values, so that the text is read correctly. `members(base)` gives the fields of a known name:
then `base.field` with another field is an issue `UNKNOWN_FIELD`. The test of a filter (`list[...]`) is not
read, because the fields of the items are names there. A syntax error gives its one issue.

```ts
unknownNamesInFeel('if a = null then true else salary > 1', { names: ['a'] })[0].message;
// 'The name "salary" is not known here.'
unknownNamesInFeel('Applicant.credit score > 5', { names: ['Applicant'], fields: ['credit score'] });   // []
```

### renameInFeel

```ts
renameInFeel(text: string, from: string, to: string, opts?: { mode?: FeelMode; names?: string[] }): string | null
```

Renames a name in FEEL text. It changes the name only where the name means the thing from outside.
It does not change a name that the text defines itself, and it does not change a field of another value.
The result is `null` when the text has a syntax error.

```ts
renameInFeel('Rate per kg(Band) * Weight', 'Weight', 'Parcel weight', { names: modelNames(model) });
// "Rate per kg(Band) * Parcel weight"
```

### BUILTIN_NAMES

The names of the built-in FEEL functions, as a list.

## FEEL values

A `FeelValue` is `null`, a boolean, a number, a string, a list, a context, or one of the value classes below.
A number is a JavaScript number when that is exact enough. A number that needs more digits is a decimal object.
Do not look inside a value. Use the functions below.

| Export | What it is |
|---|---|
| `FeelDate`, `FeelTime`, `FeelDateTime` | A date, a time, a date and time. |
| `FeelYMDuration`, `FeelDTDuration` | A years and months duration, a days and time duration. |
| `FeelRange` | A range, for example `[1..10)`. |
| `FeelFunction` | A function value. |
| `formatValue(value)` | Shows a value as FEEL text: `"Medium"`, `1100.26`, `date("2026-01-01")`, `[1, 2]`. |
| `toJson(value)` | Converts a FEEL value to plain JSON. Dates, times and durations become ISO text. |
| `fromJson(value)` | Converts a JavaScript value to a FEEL value. A plain object becomes a context. |
| `typeOf(value)` | The FEEL type name of a value, for example `number`, `date`, `context`. |
| `feelEquals(a, b)` | FEEL equality. `null` when the two values are of different kinds. |

```ts
import { fromJson, toJson, formatValue, feelEquals } from '@dmn-workbench/engine';

const value = fromJson({ a: [1, 'x'] });
formatValue(value);     // '{a: [1, "x"]}'
toJson(value);          // { a: [1, "x"] }
feelEquals(1, 1);       // true
feelEquals(1, 'a');     // null
```

## Imported models

A model can import other models. The engine does not read files.
The host loads the imported models and gives them to the engine.

The examples use two files of the repository: `packages/wizard/examples/quote-with-rates.dmn` imports `packages/wizard/examples/rates.dmn` under the name `rates`.

### listImports

```ts
listImports(model: DmnModel): DmnImport[]
```

Returns the imports of a model that are DMN models.

```ts
listImports(quote).map(i => [i.name, i.namespace, i.locationURI]);
// [["rates", "https://example.org/dmn/rates", "rates.dmn"]]
```

### resolveImports and resolveImportsAsync

```ts
resolveImports(model: DmnModel, load: ImportLoader): { imports: Record<string, DmnModel>; issues: Issue[] }
resolveImportsAsync(model: DmnModel, load: AsyncImportLoader): Promise<{ imports; issues }>
```

Loads all models that a model imports, and the models that those import.
`load(locationURI, namespace, context)` returns the DMN XML text or a model. It returns `undefined` when it has no such file.
The result has the models by namespace, and the problems with loading. The functions never throw.

```ts
import { parseDmn, resolveImports, validateModel, createEngine } from '@dmn-workbench/engine';

const files = { 'rates.dmn': ratesXml };
const quote = parseDmn(quoteXml).model;

const { imports, issues } = resolveImports(quote, uri => (uri ? files[uri] : undefined));
Object.keys(imports);   // ["https://example.org/dmn/rates"]
issues;                 // []
```

A model that is not found gives an issue with the code `IMPORT_MISSING`:

```ts
resolveImports(quote, () => undefined).issues[0].code;   // "IMPORT_MISSING"
```

### Use the imported models

Give `imports` to `validateModel`, `createEngine`, `analyzeTable` and `modelNames`.

```ts
validateModel(quote, { imports });     // []
validateModel(quote)[0].code;          // "IMPORT_MISSING"

const engine = createEngine(quote, { imports });

engine.inputsOf('Price').map(i => [i.name, i.variable.typeRef]);
// [["Order", "tOrder"], ["rates.Customer", "rates.tCustomer"]]

const result = engine.evaluate({
  Order: { amount: 1000, express: true },
  'rates.Customer': { name: 'Ann', region: 'South', 'loyalty years': 6 },
});
result.values;
// { Discount: 0.1, "rates.Base rate": 0.07, Price: 978, "Customer band": "Gold" }

const base = result.decisions['https://example.org/dmn/rates#d_base_rate'];
base.qualifiedName;         // "rates.Base rate"
base.importName;            // "rates"
base.table.matchedRules;    // [1]

engine.findType('rates.tCustomer').type.components.map(c => c.name);
// ["name", "region", "loyalty years"]
```

- An element of an imported model has the id `namespace#id` in the results.
- The keys of `values` are the qualified names, for example `rates.Base rate`.
- You can give the value of an imported input in three ways: under its qualified name (`'rates.Customer'`), nested under the import name (`rates: { Customer: ... }`), or by namespace (`'<namespace>#Customer'`).

The package README has more rules and the issue codes for imports.

## Types

| Type | Where | What it is |
|---|---|---|
| `DmnModel` | `model.ts` | The whole model: `imports`, `itemDefinitions`, `drgElements`, `artifacts`, `diagrams`. Plain data. |
| `DrgElement` | `model.ts` | `InputData`, `Decision`, `BusinessKnowledgeModel`, `DecisionService` or `KnowledgeSource`. The field `kind` says which. |
| `ItemDefinition` | `model.ts` | A data type: a simple type (`typeRef`), or a structure (`components`). It can have `allowedValues`. |
| `Expression` | `model.ts` | The logic: `literal`, `decisionTable`, `function`, `context`, `invocation`, `list`, `relation` or `unsupported`. |
| `DecisionTable` | `model.ts` | `hitPolicy`, `aggregation`, `inputs`, `outputs`, `annotations`, `rules`. |
| `Issue` | `model.ts` | A problem. See [Issues](#issues). |
| `ParseDmnResult` | `api.ts` | The result of `parseDmn`. |
| `InputValues` | `api.ts` | Input values by input data name or id. |
| `EvaluationResult`, `DecisionResult` | `api.ts` | The result of `evaluate`. |
| `TableTrace`, `InvocationTrace` | `api.ts` | The traces. |
| `FeelResult` | `api.ts` | The result of `evaluateFeel`. |
| `EvaluateOptions`, `EngineOptions` | `api.ts` | The options `now`, `names` and `imports`. |
| `ImportSource`, `ImportLoader`, `AsyncImportLoader`, `ResolvedImports` | `api.ts` | The types for imported models. |
| `EngineInput`, `FoundType` | `api.ts` | The results of `inputsOf` and `findType`. |
| `TableAnalysis` | `api.ts` | The result of `analyzeTable`. |
| `TableLimits` | `api.ts` | The result of `tableLimits`. |
| `TableColumn` | `api.ts` | One entry of the result of `tableColumns`. |
| `Engine` | `engine.ts` | The object that `createEngine` returns. |
| `FeelValue`, `FeelContext`, `FeelTypeName`, `FeelMode` | `feel/` | The FEEL value types. |
| `XmlElement`, `XmlNode`, `XmlText`, `XmlComment` | `xml.ts` | Raw XML that the model keeps. |

`ENGINE_VERSION` is the version of the engine as text.
