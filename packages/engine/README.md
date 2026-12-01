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
- Not evaluated yet: imported models, Java and PMML functions, and the boxed expressions
  conditional, for, every, some and filter (the same logic works as FEEL text). They are kept in the file.
- The engine is not yet run against the DMN TCK. `feelin` is used in the tests as a second check only.
- DMN 1.6 uses the model namespace `https://www.omg.org/spec/DMN/20240513/MODEL/`. The diagram
  namespace stays at the DMN 1.5 value, as in the OMG files.
