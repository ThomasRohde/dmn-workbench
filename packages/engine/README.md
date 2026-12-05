# @dmn-workbench/engine

The decision engine of the DMN Workbench. TypeScript, no dependencies. The same code runs in the
workbench and inside a self-contained HTML wizard.

## What it does

- Reads DMN XML, versions 1.1 to 1.6. Writes DMN 1.6. Unknown XML (vendor extensions, diagram
  details, boxed expressions it does not know) is kept and written back.
- Evaluates FEEL: numbers, text, lists, contexts, dates, times, durations, ranges, functions,
  `if`, `for`, `some`, `every`, filters, `instance of`, and more than 80 built-in functions.
- Evaluates decision tables with all hit policies: UNIQUE, FIRST, PRIORITY, ANY, COLLECT
  (with SUM, MIN, MAX, COUNT), RULE ORDER and OUTPUT ORDER.
- Evaluates BKMs, boxed context, invocation, list and relation, and decision services.
- Evaluates models that import other models: imported inputs, decisions, BKMs, decision services and types.
- Walks the decision requirements graph and says why each result came out, with every BKM call.
- Checks a decision table for gaps and overlaps (`analyzeTable`).
- Gives clear problems with a code, a plain text, the element, the table cell and the place in the text.

## Use

```ts
import { parseDmn, createEngine, serializeDmn, validateModel } from '@dmn-workbench/engine';

const { model, issues } = parseDmn(xmlText);      // never throws
const problems = validateModel(model);            // syntax, links, names, loops, table shape

const engine = createEngine(model);
const result = engine.evaluate({
  'Loan request': { amount: 100000, rate: 0.05, months: 120 },
  Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668 },
});

result.values['Pre-approval'];                    // "Approved"
result.decisions['d_risk'].table.matchedRules;    // [1]  (rule 2 matched)
result.issues;                                    // [] when all is fine

const xml = serializeDmn(model);                  // DMN 1.6
```

Other functions: `evaluateFeel(text, context)`, `evaluateUnaryTests(text, input, context)`,
`checkFeel(text, { mode, names })`, `formatValue(value)`, `toJson(value)`, `createModel(name)`.

The types are in `src/model.ts` (the DMN model) and `src/api.ts` (the results).

## Imported models

A model can import other models and use their elements: `<import name="rates" namespace="https://example.org/dmn/rates"
locationURI="rates.dmn"/>`. A requirement line to an imported element is `href="<namespace>#<id>"`. FEEL uses the
qualified name (`rates.Base rate`, `rates.Loyalty discount(5)`), and a type is `rates.tCustomer`. An import with an
empty name (DMN 1.5 and later) puts the names into the model as they are.

The engine does not read files. The host loads the imported models and gives them to the engine:

```ts
import { parseDmn, resolveImports, createEngine, validateModel } from '@dmn-workbench/engine';

const { model } = parseDmn(quoteXml);
// load(locationURI, namespace) returns the DMN XML text or a model, or undefined. Nested imports are followed.
const { imports, issues } = resolveImports(model, (locationURI) => files[locationURI]);
// With files that are read with a promise: await resolveImportsAsync(model, async (uri) => (await fetch(uri)).text())

const problems = validateModel(model, { imports });     // also: IMPORT_MISSING, IMPORT_NAMESPACE_MISMATCH, ...
const engine = createEngine(model, { imports });        // a map by namespace, or a function (import) => model

engine.inputsOf('Quote');                               // Amount and "rates.Customer" (type "rates.tCustomer")
const result = engine.evaluate({
  Amount: 1000,
  'rates.Customer': { name: 'Ann', region: 'South', 'loyalty years': 6 },   // or nested: rates: { Customer: {...} }
});
result.values['Quote'];                                 // 63
result.values['rates.Base rate'];                       // 0.07
result.decisions['https://example.org/dmn/rates#d_base_rate'].importName;   // "rates"
```

- An element of an imported model has the id `namespace#id` in the results (`decisions`, `invocations`, issues and
  `inputsOf`), and the fields `importName` and `modelNamespace` say which model it belongs to. A nested import has
  the name `outer.inner`. The keys of `values` are the qualified names.
- The value of an imported input is given under its qualified name, nested under the import name, or as
  `"<namespace>#<name>"`. `engine.findType('rates.tCustomer')` gives the type definition for a form.
- A model that is imported twice (under two names, or through two other models) is one model: its inputs have one
  value and its decisions one result. Both names work. The DMN TCK tests it this way (OMG issue DMN16-50: one
  binding for an input data is enough).
- Problems have these codes: `IMPORT_MISSING` (the model was not given; the text has the name, namespace and file),
  `IMPORT_NAMESPACE_MISMATCH`, `IMPORT_UNREADABLE` (only from `resolveImports`), `IMPORT_ELEMENT_MISSING` (a
  requirement line to an id that the imported model does not have), `IMPORT_CYCLE` (a warning: models that import each
  other still evaluate) and `IMPORT_NAME_CLASH`. `validateModel(model, { imports })` checks the model itself; check an
  imported model with a call of its own.
- `analyzeTable(model, id, { imports })` and `modelNames(model, { imports })` take the same option.
- `listImports(model)` gives the imports of a model that are DMN models.

## Commands

```
npm test          # unit tests (vitest)
npm run typecheck
npm run build     # dist/dmn-engine.js (ES module) and dist/dmn-engine.iife.js (one script, global DmnEngine)
```

## Known limits

- Numbers have 34 significant decimal digits, as the standard asks. `sqrt`, `log`, `exp`, `stddev`,
  `median` and powers that are not whole numbers work with 15 digits. The plain JSON value of a
  result (`json`, `values`) is a JavaScript number; `formatValue(value)` shows all digits.
- A name with spaces is read correctly when it is known: a DRG element, a field of a type, a
  parameter, or a name that the expression defines itself.
- Not evaluated yet: Java and PMML functions. They are kept in the file.
- Imports: a type of an imported model is written `importName.typeName`. The DMN 1.1 way (a type name with an XML
  prefix for the imported namespace) is kept in the file but not resolved. A value that is given as input for an
  imported decision does not replace the result of that decision.
- DMN TCK (the official test suite, run on 5 December 2026): compliance level 2: 126 of 126 pass.
  Compliance level 3: 3377 of 3397 pass (99 %), with 36 of the 37 tests with imported models; 18 more are skipped
  because they call a BKM or decision service directly. Numbers are compared on 9 digits, because many expected values
  of the suite come from binary arithmetic. To run it: clone https://github.com/dmn-tck/tck into
  `packages/engine/tck` and run `npm test`. The 20 that still fail: 14 need Java functions, 4 ask that a
  context with a missing field does not fit its type (the engine takes a missing field as null, on purpose), 1
  gives a value as input for an imported decision, and 1 expects `exp(-1)` with 8 digits only.
- DMN 1.6 uses the model namespace `https://www.omg.org/spec/DMN/20240513/MODEL/`. The diagram
  namespace stays at the DMN 1.5 value, as in the OMG files.
