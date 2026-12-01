# @dmn-workbench/wizard

Turns a DMN model into a guided questionnaire. A YAML file next to the model (the "sidecar") adds
the wording. The result is one self-contained HTML file, or a live preview inside the workbench
with the same code.

There are two modes.

| Mode | For | What the model does | What the sidecar does |
|---|---|---|---|
| **guided** | A model with an intake decision that returns `action: "ASK"` with a question, or a terminal action | Decides what to ask, which choices to offer and what the result is | Wording, controls, answer bindings, result guidance. Needed. |
| **form** | Any ordinary DMN model | Gives the steps (the inputs the decision needs), the fields (the item definitions), the input checks and the result with its reasons | Titles, order, labels, help, units, widget hints, text per result value. Every key is optional. No sidecar at all also works. |

No business rules live in the sidecar or in this package. The result is always marked **Proposed**:
it comes from declared answers and is not an approval.

## Commands

```
npm test          -w @dmn-workbench/wizard   # unit tests (vitest)
npm run typecheck -w @dmn-workbench/wizard
npm run build     -w @dmn-workbench/wizard   # dist/ for plain Node: compile.mjs, index.mjs, assets.json
npm run examples  -w @dmn-workbench/wizard   # writes examples/out/*.html
npm run test:browser -w @dmn-workbench/wizard  # Playwright (global install) with Edge; screenshots in test/browser/out

node packages/wizard/bin/build-wizard.mjs <sidecar.yaml> [-o out.html]   # the DMN file is model.file, next to the sidecar
node packages/wizard/bin/build-wizard.mjs <model.dmn>    [-o out.html]   # form wizard without a sidecar
node packages/wizard/bin/build-wizard.mjs <sidecar.yaml> --check         # only check
```

The CLI prints each problem as `file:line:column  error  path: message` and ends with code 1 when there is an error.

## The HTML file

One file. Inline style, inline engine script, inline wizard script, and the DMN XML and the checked
sidecar as JSON. The YAML parser is not in the file. No network, fonts, images or storage.
It runs from `file://` and inside `<iframe sandbox="allow-scripts">`.

- Content-Security-Policy: `default-src 'none'`, and only the three inline blocks are allowed by their SHA-256 hash. No `unsafe-inline`.
- In a sandboxed frame the clipboard, downloads and print can be blocked. Copy then selects the record in a text area; Download shows the same text; Print is switched off with a note.
- The font "Danske Text" is used when it is installed, else the system font. No font file is in this package.

## Public API

Browser-safe entry: `@dmn-workbench/wizard` (`src/index.ts`). The engine is always passed in
(`import * as engine from '@dmn-workbench/engine'`, or the `DmnEngine` global).

```ts
// 1. Check. Never throws. Problems have severity, path, message, line and column.
validateWizard(input: { sidecarText?: string; xml: string; fileName?: string }, engine: EngineApi)
  : { ok: boolean; mode: 'guided' | 'form'; sidecar?: Sidecar | null; problems: Problem[] }
loadSidecar(yamlText: string): { sidecar?: Sidecar; mode; problems: Problem[]; data?; positions }   // YAML and shape only
checkSidecarAgainstModel(sidecar: Sidecar | null, source: { xml: string; fileName?: string }, engine, positions?): Problem[]
formatProblems(problems: Problem[], fileName?: string): string

// 2. Live preview. Same code as in the HTML file.
mountWizard(container: HTMLElement, options: {
  sidecar?: Sidecar | null;        // from validateWizard; null gives a form wizard from the model alone
  dmnXml: string;
  engine: EngineApi;
  meta?: { modelFile?: string; sidecarFile?: string; builtAt?: string };
  styles?: 'inject' | 'none';      // 'inject' (default) adds WIZARD_CSS to the document once
  now?: () => Date;
  restore?: WizardState | null;    // answers to start with: what state() of an earlier wizard gave
}): { mode; wizard: GuidedWizard | FormWizard; record(): string; state(): WizardState; restored: { kept, dropped }; destroy(): void }

// 3. The state machines, without DOM
createGuidedEvaluator(engine, modelOrXml, sidecar): Evaluate
createGuidedWizard(sidecar: GuidedSidecar, evaluate: Evaluate): GuidedWizard
  // .events .cursor .steps .current .atResult .previousAnswer .fatal
  // .answer(idOrIds) .back() .goTo(index) .restart() .load(events) .subscribe(fn)
createFormWizard(engine, modelOrXml, sidecar?: FormSidecar | null): FormWizard
  // .plan .values .cursor .evaluation .setValue(input, segments, value) .addItem .removeItem
  // .next() .back() .goTo(index) .restart() .problemsOf(step) .result() .subscribe(fn)
buildFormPlan(engine, model, sidecar?): FormPlan
guidedRecord(wizard, { meta?, date? }): string      // Markdown, marked Proposed
formRecord(wizard, { meta?, date? }): string
questionView, answerTrail, designViews, resultView  // plain view data for other renderers
```

Node entry: `@dmn-workbench/wizard/compile` (`src/compile.ts`). For plain Node without TypeScript, run
`npm run build` and import `packages/wizard/dist/compile.mjs`.

```ts
compileWizard(input: {
  sidecarPath?: string; sidecarText?: string;   // text wins over the file (an unsaved editor buffer)
  dmnPath?: string; dmnText?: string;           // default: model.file next to the sidecar
  outPath?: string;                             // written only when given
  builtAt?: string; assets?: WizardAssets;
}): Promise<{ ok: boolean; mode; problems: Problem[]; html?: string; outPath?: string; bytes?: number }>
buildWizardHtml(bundle: WizardBundle, assets: WizardAssets): string   // pure
loadWizardAssets(): Promise<WizardAssets>
```

## Guided mode

`model.intakeDecision` is a decision with one literal FEEL expression and one input
(`model.intakeInput`, a context that starts as `replay.initial`). It returns a context with
`action`, `question` (`key`, and maybe `candidateId`, `gateId`, `optionIds`), `modelVersion`,
`validation: "SELF_REPORTED"`, `placementApproval: "OUTSIDE_MODEL"`, `candidateFindings`,
`provisionalCandidateIds`, `basis`, `preferredCandidateId` and `comparisonLenses`.

The full contract is in `docs/wizard-sidecar-spec-external.md`. `examples/example-report-delivery.wizard.yaml`
uses every feature. In short:

- Options are assembled as `choices`, then the model's `optionIds`, then `extraChoices`.
- Controls: `single` (advances on selection) and `multiple-or-exclusive` (a confirmed list of model options, or one fixed choice).
- Bindings: `set`, `setConstant`, `addCandidate`, `setCandidate`, `setCandidateMapValue`.
- Each accepted answer is logged as `{ question: [key, candidateId, gateId], answer }` with option IDs only.
- Back keeps later answers. The same answer again keeps them. A changed answer removes them. An invalid answer or an invalid model result changes nothing.
- Object writes are guarded: `constructor`, `prototype` and `__proto__` are refused as field names and as check IDs.

The page shows, in this order: rationale and reference (from the check's guidance when the question
names a check), the conditions (check text, its conditions, shared recovery text, then the help),
the comparison criteria, the choices, and a closed "details and evidence" section. Beside it: the
trace (answers, and the model's findings with the `gateStates` labels) and the route map.

### Check states

The page and the record read the state of a check from the model's finding for the design:
`failedGates` is failed, `unknownGates` is unknown, `skippedGates` is skipped, `mitigationGates` is
mitigated, other entries of `evidenceRequiredFor` are met. A check that the user selected or that
the model asks about, and that has no finding yet, is waiting (unanswered).

## Form mode

```yaml
schemaVersion: 1
mode: form                      # not needed when "model" has no intakeDecision
model: {file: loan-pre-approval.dmn, decision: Pre-approval}   # default decision: the top decision of the model
presentation: {title, intro, disclaimer, back, restart, next, showResult}
steps:                          # order and wording; inputs not listed follow in model order
  - input: Applicant            # name of an input data element
    title: The applicant
    intro: ...
    fields:                     # by field path, dots for nested fields (address.city); "value" for an input without fields
      age: {label: Age, unit: years, help: ..., placeholder: ..., widget: number}
      employment: {widget: radio, choices: {Self-employed: Works for themselves}}
results:
  title: Pre-approval
  reasonsTitle: Why this answer
  values:                       # by result value as text
    Approved: {tone: positive, title: ..., message: ...}      # tone: positive, caution, negative, neutral
  default: {tone: neutral}
  decisions: {Affordability: {label: Can pay}, Internal score: {hide: true}}
record: {title, sections: [result, reasons, inputs, problems], note}
export: {explicitActions: [print]}
```

- Fields: number, text, true/false, date, time, date and time; allowed values become choices (radio up to five, else a select); a structure is a group; a collection is a list with Add and Remove; an input without a type takes JSON or text.
- Values go to the engine as typed text. The engine reads the numbers (exact decimals) and dates, and its messages are the validation messages. A step with an input error does not go on.
- The result page shows the value with its tone and message, each decision behind it with its value and the matched table rules, the inputs, and the engine's problems.

## Differences from the sidecar specification

The specification is the base. These are the places where this package does something else or more.

| Topic | Specification | This package |
|---|---|---|
| Form mode | Not in the specification | Added: `mode: form`, `steps`, `results.values`, `record` (see above) |
| `mode` | Not there | Optional. Guided when `model.intakeDecision` is present, else form |
| `labels` | Not there | Optional map to change the built-in words (Confirm, Copy record, ...). Keys: see `DEFAULT_LABELS` |
| Name rule | "Field and model entry names" are plain names | Applied to `bind.field`, the keys of `replay.initial` and `model.intakeInput`. Decision names can be any text |
| Managed fields | Not said | `set` and `setConstant` cannot write `candidates`; `setCandidate` cannot write `candidateId`; `setCandidateMapValue` cannot write `candidateId` or `kind` |
| `multiple-or-exclusive` | A list of dynamic options or one fixed choice | The same, and the question must have `choicesFrom` |
| Option ID clash | Unique across the three sources | Also an error at build time when a fixed ID is an ID in the `labelsFrom` map |
| `optionIds` without `choicesFrom` | Not said | Rejected, so that offered options are never dropped without notice |
| `export` | "Supply `explicitActions` as a list" | The block is optional; when present it needs the list. Unknown actions give a warning |
| `model.formalInputs` | Documents the formal decision's inputs | Optional. A name that the formal decision does not use gives a warning |
| Design label for `labelsFrom: candidates` | "Looks up the design by ID" | The label is the kind label and the ID: `File export (c1)` |
| Status of a design | A model code | Shown with the text from `results.reasons[status]` when there is one |
| YAML | Safe loader, no duplicate or non-text keys | Also no anchors, aliases, merge keys or custom tags |
| Trace | Shows answers and findings | Each answer in the trace is also a button that goes back to that question (later answers are kept) |
| Answer log | Events | `GuidedWizard.load(events)` replays a saved log and rejects it as a whole when one event does not fit. The record includes the log as JSON |
| Unknown keys | Not said | A warning ("not used"); a wrong key inside `bind` is an error |

## Example

`examples/example-report-delivery.dmn` and `.wizard.yaml`: a fictional guide for report delivery
designs. Scope questions, several designs, extra checks per design, one question per check per
design, a comparison, four terminal actions (`REPORT_REVIEW`, `CLARIFY_FIRST`, `REDESIGN`,
`NO_DESIGN`), findings, basis, preferred design and comparison criteria. The intake decision
`reportIntake` is one FEEL expression; it uses two helper decisions and three BKMs (two are decision tables).

`examples/loan-pre-approval.dmn` with `.wizard.yaml`: the form mode example, with the test cases of the workbench sample.

## Limits

- The build probes only the first question. Walk the routes with tests, as `test/runtime.test.ts` does for the example.
- Nothing is saved between visits (a sandboxed frame has no storage). The answer log in the record can be replayed with `load`.
- A live preview can keep the answers when it mounts the wizard again: `mountWizard(el, { ..., restore: oldHandle.state() })`. Form values of inputs that are still there are kept. Of a guided answer log, the longest start that still fits is replayed.
- English words only for the built-in texts, unless `labels` replaces them.
- Form mode: engine messages name fields with the model names (`Loan request.rate`), not with the sidecar labels.
