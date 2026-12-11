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
npm run build     -w @dmn-workbench/wizard   # dist/ for plain Node: compile.mjs, cli.mjs, index.mjs, assets.json, decide.mjs
npm run examples  -w @dmn-workbench/wizard   # writes examples/out/*.html
npm run test:browser -w @dmn-workbench/wizard  # Playwright (global install) with Edge; screenshots in test/browser/out

node packages/wizard/dist/cli.mjs build <model.dmn> [--sidecar x.yaml] [--out x.html]   # the public command dmn-wizard (docs/wizard-compiler.md)

node packages/wizard/bin/build-wizard.mjs <sidecar.yaml> [-o out.html]   # the DMN file is model.file, next to the sidecar
node packages/wizard/bin/build-wizard.mjs <model.dmn>    [-o out.html]   # form wizard without a sidecar
node packages/wizard/bin/build-wizard.mjs <sidecar.yaml> --check         # only check
node packages/wizard/bin/build-wizard.mjs <sidecar.yaml> --scripts external --script-base https://example.sharepoint.com/sites/team/SiteAssets/wizard/   # no inline scripts
node packages/wizard/bin/build-wizard.mjs <sidecar.yaml> --target confluence   # for the Confluence macro HTML Just Add+
```

The CLI prints each problem as `file:line:column  error  path: message` and ends with code 1 when there is an error.

## The HTML file

One file. Inline style, inline engine script, inline wizard script, and the DMN XML and the checked
sidecar as JSON. The YAML parser is not in the file. No network, fonts, images or storage.
It runs from `file://` and inside `<iframe sandbox="allow-scripts">`. It does not need `allow-forms`.
With `export.submit` in the sidecar, a wizard in a frame can send its result to the parent page (see `docs/wizard-sidecar.md`, "Submit").

- With `scripts: 'external'` (`--scripts external`) the two scripts are files of their own, `dmn-wizard-engine.<hash>.js` and `dmn-wizard-runtime.<hash>.js`, for a host that forbids inline scripts. See `docs/wizard-embedding.md`.
- Content-Security-Policy: `default-src 'none'`, and only the three inline blocks are allowed by their SHA-256 hash. No `unsafe-inline`.
- With `target: 'confluence'` (`--target confluence`) the file has no policy tag, no Submit and no Print, and a "Copy for Confluence" button. The Confluence macro HTML Just Add+ must add its own script to set the frame height. See `docs/wizard-confluence.md`.
- The scripts have no raw control characters (they are written as `\u0001`), so the file can go into an XML page store.
- In a sandboxed frame the clipboard, downloads and print can be blocked. Copy then selects the record in a text area; Download shows the same text; Print is switched off with a note.
- The font is Inter when it is installed, else the system font. No font file is in this package. The built file names no font of a company.

## Public API

Browser-safe entry: `@dmn-workbench/wizard` (`src/index.ts`). The engine is always passed in
(`import * as engine from '@dmn-workbench/engine'`, or the `DmnEngine` global).

```ts
// 1. Check. Never throws. Problems have severity, path, message, line and column.
validateWizard(input: { sidecarText?: string; xml: string; fileName?: string; imports?: WizardImports; sidecarOverrides?: unknown }, engine: EngineApi)
  : { ok: boolean; mode: 'guided' | 'form'; sidecar?: Sidecar | null; problems: Problem[] }
loadSidecar(yamlText: string | undefined, overrides?: unknown): { sidecar?: Sidecar; mode; problems: Problem[]; data?; positions }   // YAML and shape only; no YAML: the overrides are the sidecar
checkSidecarAgainstModel(sidecar: Sidecar | null, source: { xml: string; fileName?: string; imports?: WizardImports }, engine, positions?): Problem[]
formatProblems(problems: Problem[], fileName?: string): string

// 2. Live preview. Same code as in the HTML file.
mountWizard(container: HTMLElement, options: {
  sidecar?: Sidecar | null;        // from validateWizard; null gives a form wizard from the model alone
  dmnXml: string;
  engine: EngineApi;
  imports?: WizardImports;         // the models that the model imports: DMN XML texts or parsed models
  meta?: { modelFile?: string; sidecarFile?: string; builtAt?: string };
  styles?: 'inject' | 'none';      // 'inject' (default) adds WIZARD_CSS to the document once
  now?: () => Date;
  restore?: WizardState | null;    // answers to start with: what state() of an earlier wizard gave
  example?: { name?: string; values: Record<string, unknown> } | null;   // form mode: values for "Use example values"
}): { mode; wizard: GuidedWizard | FormWizard; record(): string; state(): WizardState; restored: { kept, dropped }; setExample(example | null): void; destroy(): void }

// 3. The state machines, without DOM
createGuidedEvaluator(engine, modelOrXml, sidecar): Evaluate
createGuidedWizard(sidecar: GuidedSidecar, evaluate: Evaluate): GuidedWizard
  // .events .cursor .steps .current .atResult .previousAnswer .fatal
  // .answer(idOrIds) .back() .goTo(index) .restart() .load(events) .subscribe(fn)
createFormWizard(engine, modelOrXml, sidecar?: FormSidecar | null): FormWizard
  // .plan .values .cursor .started .evaluation .setValue(input, segments, value)
  // .addItem .removeItem .duplicateItem .moveItem .start() .next() .back() .goTo(index) .restart()
  // .problemsOf(step) (by engine path) .result() (.headline .why .copyKey) .intro() .stepSummary(step)
  // .itemLine(field, item, index) .inputDisplay(step) .setExample(example) .useExample(step?) .subscribe(fn)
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
  imports?: string[];                           // DMN XML of the imported models; default: found next to dmnPath
  outPath?: string;                             // written only when given
  builtAt?: string; assets?: WizardAssets;
}): Promise<{ ok: boolean; mode; problems: Problem[]; html?: string; outPath?: string; bytes?: number }>
buildWizardHtml(bundle: WizardBundle, assets: WizardAssets): string   // pure
loadWizardAssets(): Promise<WizardAssets>
findImportedModels(dmnText: string, dmnPath: string, otherFiles?: string[]): string[]   // the imported models as XML texts
```

### Imported models

A DMN model can import other models (`<import name="rates" namespace="…" locationURI="rates.dmn"/>`) and use
their inputs, decisions, functions and types under qualified names (`rates.Customer`, `rates.tCustomer`).
The wizard does not read files in the browser, so the host gives the imported models:

```ts
const imports = [ratesXml];                       // also the models that the imported models import
validateWizard({ xml: quoteXml, imports }, engine);
mountWizard(el, { dmnXml: quoteXml, imports, engine });
```

- `imports` is optional everywhere. Without it, everything works as before.
- An input of an imported model is a step of the form like any other. Its name is the qualified name
  (`rates.Customer`): use that name for `steps[].input` in the sidecar. Its title is the name without the import name.
- `compileWizard` looks for the imported models itself when it has `dmnPath`: the file that `locationURI` names, seen
  from the folder of the model, else a `.dmn` file in that folder with the namespace of the import. The models go into
  the HTML file (`imports` in the embedded data), so the file still runs alone.
- `engineWithImports(engine, imports)` gives an engine that knows the imported models, for the state machines
  (`createFormWizard`, `createGuidedEvaluator`, `buildFormPlan`).
- Example: `examples/quote-with-rates.dmn` imports `examples/rates.dmn`
  (`node bin/build-wizard.mjs examples/quote-with-rates.dmn -o examples/out/quote-with-rates.html`).

## Guided mode

`model.intakeDecision` is a decision with one literal FEEL expression and one input
(`model.intakeInput`, a context that starts as `replay.initial`). It returns a context with
`action`, `question` (`key`, and maybe `candidateId`, `gateId`, `optionIds`), `modelVersion`,
`validation: "SELF_REPORTED"`, `placementApproval: "OUTSIDE_MODEL"`, `candidateFindings`,
`provisionalCandidateIds`, `basis`, `preferredCandidateId` and `comparisonLenses`, and optionally
`progress: {remaining}` (for `navigation.progress: model`).

The format that this package reads is in [docs/wizard-sidecar.md](../../docs/wizard-sidecar.md). The external specification that guided mode started from is in
[docs/background/wizard-sidecar-spec-external.md](../../docs/background/wizard-sidecar-spec-external.md).
[examples/example-report-delivery.wizard.yaml](examples/example-report-delivery.wizard.yaml)
uses every feature. In short:

- Options are assembled as `choices`, then the model's `optionIds`, then `extraChoices`.
- Controls: `single` (advances on selection) and `multiple-or-exclusive` (a confirmed list of model options, or one fixed choice).
- Bindings: `set`, `setConstant`, `addCandidate`, `setCandidate`, `setCandidateMapValue`.
- Each accepted answer is logged as `{ question: [key, candidateId, gateId], answer }` with option IDs only.
- Back keeps later answers. The same answer again keeps them. A changed answer removes them. An invalid answer or an invalid model result changes nothing.
- Object writes are guarded: `constructor`, `prototype` and `__proto__` are refused as field names and as check IDs.

The page shows, in this order: rationale and reference (from the check's guidance when the question
names a check), the conditions (check text, its conditions, shared recovery text, then the help),
the comparison criteria, the choices, and a closed "details and evidence" section. At its left (on a
narrow screen: a closed button above it): the route outline (`src/outline.ts`). Its parts come from
`stage`, each design is a group, and each answer is a line that goes back to its question.

### Check states

The page and the record read the state of a check from the model's finding for the design:
`failedGates` is failed, `unknownGates` is unknown, `skippedGates` is skipped, `mitigationGates` is
mitigated, other entries of `evidenceRequiredFor` are met. A check that the user selected or that
the model asks about, and that has no finding yet, is waiting (unanswered).

## Form mode

A form wizard needs no sidecar. From the model alone it makes:

- **A first screen**: the name of the model as the title, one sentence that says what is answered and in how many steps (the `question` of the decision is used when the model has one), what each step needs (the names of its fields), and one button, Start.
- **One step for each input** of the decision, with the step names in the progress line. Steps that were visited are links. Under the step: one line for each earlier step with what was entered, and Change.
- **Fields by type**: number (with a unit from the sidecar, and a hint such as "From 0 to 12" when the allowed values of the model are a simple range), date, time, date and time, text, true/false as a clear Yes/No pair, allowed values as radio cards (up to five) or a select. A structure is a group. An input without a type takes JSON or text.
- **Lists**: an empty list says "No vehicles yet" with "Add a vehicle". The word for one item comes from the list name (`vehicles` gives "vehicle") or the type name (`tVehicle`), when that is safe; else it is "item". A list of groups shows each item as one line ("t1 · truck" and its other values) that opens for editing, with Done, Move up, Move down, Duplicate and Remove. Alt+ArrowUp and Alt+ArrowDown move the item with the focus. A small flat group (up to six plain fields) is edited as rows of a table when the screen is wide enough. Lists inside items work the same way.
- **The result page**: the answer first. For a result that is a group of values, the field named `decision` (or `result`, `outcome`, `status`, `answer`) is shown large, a `title` field is the heading, and the other fields follow as rows. Then "Why": one line for each decision behind the answer with its value ("31 277.44", "18 rows"), opened on click, with the matched table rules; tables longer than 8 rows have "Show all". Then "Your inputs", closed at first, with Change for each step. The record actions are in a bar that stays at the bottom of the window.
- **Numbers and dates**: digit groups from five digits; a column of amounts that the model rounds to 2 decimals shows 2 decimals in every row; long tails are cut to 4 decimals (6 below 1); dates read "1 Mar 2026". The record keeps dates as the model gives them and has no digit groups.
- **The language of the system**: on a page, the marks of a number and the form of a date follow the languages of the browser, which come from the system. A Danish system shows `31.277,50` and `1. mar. 2026`, an American one `31,277.50` and `Mar 1, 2026`. A host page can choose: it sets `window.DMN_WORKBENCH_LOCALE` to a language tag such as `da-DK`, or to `neutral`, before the wizard starts. `neutral` is the fixed format `31 277.50` and `1 Mar 2026`, which is also what a tool outside a browser gets. `setFormatLocale(tag)` does the same from code: the language that it sets stays, also when a wizard mounts after it, until `setFormatLocale(null)`. Fields to type in and the numbers of the record keep the point.

Values go to the engine as typed text. The engine reads the numbers (exact decimals) and dates, and its messages are the validation messages. Each message is shown at its field: the engine gives the place in `path` (`Fleet.vehicles[3].kind`), and the wizard shows the label of the field in the message. A step with an input problem does not go on; a closed item with a problem inside is opened. A list that was left empty goes to the engine as an empty list.

The record (Markdown) shows a list of groups as a table, a group as a list of "name: value" and a list of single values as a list. It has no FEEL text.

### Sidecar keys

Every key is optional. The sidecar only adds words and look: there is no logic in it.

```yaml
schemaVersion: 1
mode: form                      # not needed when "model" has no intakeDecision
model: {file: fleet-insurance.dmn, decision: Quote summary}   # default decision: the top decision of the model
presentation:
  title: Fleet insurance quote  # default: the name of the model
  intro: Enter the fleet ...    # the text on the first screen. Default: a sentence made from the model
  disclaimer: ...
  start: Start the quote        # also: back, restart, next, showResult
steps:                          # order and wording; inputs not listed follow in model order
  - input: Fleet                # name of an input data element
    title: The fleet
    intro: ...                  # shown on the step, and on the first screen as what the step needs
    tip: ...                    # a "?" tip next to the title (also on a field, a choice and a result value)
    fields:                     # by field path, dots for nested fields (address.city, drivers.claims.amount); "value" for an input without fields
      vehicles: {label: Vehicles, itemName: vehicle, item: '{id} · {kind}'}
      vehicles.value: {label: Value, unit: EUR, help: ..., placeholder: ..., widget: number}
      drivers.claims: {required: false}
      cover: {widget: radio, choices: {third party: Third party only}}
      vehicles.garaged: {showIf: 'mileage > 10000'}  # FEEL: the field shows only while it is true
  - inputs: [Policy, Company]   # more inputs on one step; a field key then starts with the name of the input
    fields: {Policy.excess: {unit: EUR}}
    blocks:                     # in order: sections (a heading with fields), notes, texts and quotes
      - note: Use the numbers of the **signed** policy.
        tone: caution           # info (default), caution or positive
      - section: Cover
        fields: [Policy.cover, Policy.excess]   # fields of the first level; the rest come after the blocks
      - quote: The excess is per claim.
        source: Terms, section 3
  # or one input over more steps: {input: Fleet, only: [vehicles]}, then {input: Fleet, only: [drivers]}
results:
  title: Quote
  reasonsTitle: Why this quote
  headline: [decision, first due, last due]
  values:
    Accept: {tone: positive, title: ..., message: ...}      # tone: positive, caution, negative, neutral
  default: {tone: neutral}
  why: [Quote decision, Gross premium, Payment schedule]
  decisions: {Quote decision: {label: Decision}, Fleet statistics: {hide: true}}
  format:
    Gross premium: {decimals: 2, unit: EUR}
    Payment schedule.amount: {decimals: 2, unit: EUR}
record: {title, sections: [result, reasons, inputs, problems], note}
export: {explicitActions: [print]}
```

| Key | What it does |
|---|---|
| `presentation.intro` | The text on the first screen, in place of the sentence made from the model. |
| `presentation.start` | The text of the Start button. |
| `steps[].fields.<list>.item` | The label of one item of a list of groups, with field names in braces: `'{id} · {kind}'`. A part with no value is left out. Default: the first text field and the first field with allowed values. The names must be fields of the item. |
| `steps[].fields.<list>.itemName` | The word for one item (`vehicle`), for "Add a vehicle" and "Vehicle 3". |
| `steps[].inputs` | More inputs on one step, each with a heading. A field key of the step starts with the name of the input: `Policy.excess`. |
| `steps[].only` | With `input`: the fields of the input that the step shows. The input can then be on more steps, each with its own `only`. The check warns about a field that is on no step. |
| `steps[].blocks` | Sections, notes, texts, quotes and pictures on the step, in order. `section` with `fields` puts fields of the first level under a heading; each field is in one section; the fields that no section names come after the blocks. `note` (with `tone`: `info`, `caution`, `positive`), `text` and `quote` (with `source`) can use Markdown. `picture` is a picture file next to the sidecar, with `alt` (necessary) and `caption`. A guided question can have `note`, `text`, `quote` and `picture` too, with `place: above` (default) or `below` the options. |
| `steps[].fields.<field>.showIf`, `steps[].blocks[].showIf` | A FEEL condition on the answers: the field or block shows only while it is true. It names the inputs (`Applicant.employment`), the fields of the same input or list item alone (`employment`). A hidden field sends null to the model and is not in the record; `required` counts only while it shows. The check reads each condition with the engine. |
| `navigation` | `style`: `tabs` (default: tabs above the card, with what was entered), `columns` (each step a column, the card the wide one), `overview` (all steps as tiles, in any order), `outline` (the steps at the left, with what was entered and the sections of the page) or `none`. `progress`: `steps` ("Step 2 of 3") or `none`. In guided mode: `style` is `board` (default: the parts of the route as columns above the question; the band below 1080 px), `band` (the parts as one row, with the answers of one part as chips), `outline` (at the left) or `none`. |
| `steps[].required` | `true`: each field of the step is needed, unless the field says `required: false`. Lists and yes/no switches are not included. |
| `steps[].fields.<field>.required` | `true`: the field has a mark and the step waits with "Fill in this field." while it is empty. `false`: the field is marked "optional". Without the key there is no mark: a DMN model does not say which values are needed. |
| `tip` | A "?" tip: on a step, a field (`steps[].fields.<field>.tip`), a choice (`choices: {Student: {label: Student, tip: …}}`, with radio buttons) and a result value. A small part of Markdown: bold, italic, lists, line breaks and `https` links. See the part about "?" tips in `docs/wizard-sidecar.md`. |
| `glossary` | Terms and their meaning: `{payee: The person …}` or `{term: {text, source, also: [other forms]}}`. The page marks a term the first time it is on a page; a click shows the meaning. Help texts (intro, step intro, field help, result message) can use the same small part of Markdown as a tip. |
| `look.help` | Where the help goes. `inline` (default): under the field. `tips`: the help of a field, a group or a list goes into its "?" tip. In guided mode also `panel`: the help of a question is in a panel at the side on a wide screen. |
| `look.theme` | The colours, the corners and the font: `mode` (`light`, `dark`, `auto`), `accent` (`"#RRGGBB"` or `"#RGB"` in quotes; white text on it needs a contrast of 4.5 to 1), `surface` (`sand`, `white`), `corners` (0 to 16 pixels), `font` (font names before the default fonts). |
| `display` (question or field) | How the choices show: `list` (default), `cards`, `tiles` (2 to 8), `chips`, `segments` (2 to 4 short choices, one answer) or `dropdown`. A display that does not fit shows as `list`. A choice can have `icon`: the name of a built-in line icon, or a picture file next to the sidecar. |
| `look.logo` | A logo above the title: a picture file next to the sidecar (`logo.svg`), or `{file, alt}`. PNG, SVG, JPEG, WebP or GIF, at most 512 KB a file and 2 MB together. The build puts the logo, the pictures and the icon files into the HTML file. |
| `look.density` | `comfortable` (default) or `compact`: less room around the questions and the fields. |
| `results.headline` | For a result that is a group of values: the fields to show large, in this order. The first one is the answer. |
| `results.values` | Tone, title and message by result value. For a group of values the key is the value of the answer field (the first headline field). |
| `results.why` | The decisions to show under "Why", by name, in this order. Default: all decisions behind the result. Each name must be a decision behind the result. |
| `results.decisions` | A label for a decision, or `hide: true`. |
| `results.fields` | A label for a field of a group result or a column of a list of groups, by field name (`amount`) or by decision name and field (`Payment schedule.amount`). Used on the page and in the record. |
| `language` | The language of the built-in words: `en` (default), `da`, `sv`, `nb`, `de`. Words in `labels` still win. Dates and numbers follow the system. |
| `results.format` | Number format (`decimals` 0 to 10, `unit`) by decision name, or by decision name and field (`Payment schedule.amount`, `Quote summary.company age`). Used on the page and in the record. |

`examples/fleet-insurance.wizard.yaml` uses all of them.

### Example values

A host page can hand in example values, and the wizard then shows "Use example values" on the first screen (fills all steps) and on each step (fills that step):

```ts
const handle = mountWizard(el, { dmnXml, engine, sidecar, example: { name: 'Mixed fleet', values: { Fleet: {...}, Policy: {...} } } });
handle.setExample({ name, values });   // when another test case is selected; null removes the button
```

`values` is a map by input name, as in a test case of the workbench (`inputs`).

## Differences from the sidecar specification

The specification is the base. These are the places where this package does something else or more.

| Topic | Specification | This package |
|---|---|---|
| Form mode | Not in the specification | Added: `mode: form`, `steps`, `results` (`values`, `why`, `headline`, `format`, `fields`), `record` (see above) |
| `language` | Not there | Optional. The language of the built-in words: `en`, `da`, `sv`, `nb` or `de`. One file for each language in `src/words` |
| `mode` | Not there | Optional. Guided when `model.intakeDecision` is present, else form |
| `labels` | Not there | Optional map to change the built-in words (Confirm, Copy record, ...). Keys: see `DEFAULT_LABELS`. In guided mode a heading or a note can be an empty text, and the page leaves it out |
| Name rule | "Field and model entry names" are plain names | Applied to `bind.field`, the keys of `replay.initial` and `model.intakeInput`. Decision names can be any text |
| Managed fields | Not said | `set` and `setConstant` cannot write `candidates`; `setCandidate` cannot write `candidateId`; `setCandidateMapValue` cannot write `candidateId` or `kind` |
| `multiple-or-exclusive` | A list of dynamic options or one fixed choice | The same, and the question must have `choicesFrom` |
| Option ID clash | Unique across the three sources | Also an error at build time when a fixed ID is an ID in the `labelsFrom` map |
| `optionIds` without `choicesFrom` | Not said | A list with options is rejected, so that offered options are never dropped without notice. An empty list is the same as no list |
| `export` | "Supply `explicitActions` as a list" | The block is optional; when present it needs the list. Unknown actions give a warning |
| `model.formalInputs` | Documents the formal decision's inputs | Optional. A name that the formal decision does not use gives a warning |
| Design label for `labelsFrom: candidates` | "Looks up the design by ID" | The label is the kind label and the ID: `File export (c1)` |
| Status of a design | A model code | Shown with the text from `results.reasons[status]` when there is one |
| YAML | Safe loader, no duplicate or non-text keys | Also no anchors, aliases, merge keys or custom tags |
| Trace | Shows answers and findings | Each answer in the trace is also a button that goes back to that question (later answers are kept) |
| Answer log | Events | `GuidedWizard.load(events)` replays a saved log and rejects it as a whole when one event does not fit. The record includes the log as JSON, as its last part under "Technical details" |
| Unknown keys | Not said | A warning ("not used"); a wrong key inside `bind` is an error |

## Example

`examples/example-report-delivery.dmn` and `.wizard.yaml`: a fictional guide for report delivery
designs. Scope questions, several designs, extra checks per design, one question per check per
design, a comparison, four terminal actions (`REPORT_REVIEW`, `CLARIFY_FIRST`, `REDESIGN`,
`NO_DESIGN`), findings, basis, preferred design and comparison criteria. The intake decision
`reportIntake` is one FEEL expression; it uses two helper decisions and three BKMs (two are decision tables).

`examples/loan-pre-approval.dmn` with `.wizard.yaml`: the form mode example, with the test cases of the workbench sample.

`examples/fleet-insurance.dmn` (a copy of the workbench sample) with `.wizard.yaml` and `.tests.yaml`: a large
model with lists of vehicles and drivers, claims inside drivers, and results that are lists and groups
of values. The browser test builds it with and without the sidecar.

## Limits

- The build probes the first question, and then it walks the routes up to a limit (one option at a time, 100 evaluations). A later question that does not fit gives a warning with the answers that lead to it. This does not prove every route: walk the routes with tests, as `test/runtime.test.ts` does for the example.
- Nothing is saved between visits (a sandboxed frame has no storage). The answer log in the record can be replayed with `load`.
- A live preview can keep the answers when it mounts the wizard again: `mountWizard(el, { ..., restore: oldHandle.state() })`. Form values of inputs that are still there are kept. Of a guided answer log, the longest start that still fits is replayed.
- English words only for the built-in texts, unless `labels` replaces them.
- Form mode: an engine message shows the label of its own field, but other names in the message stay as the model has them.
- Form mode: a DMN model does not say which values are needed. Say it in the sidecar: `required: true` on a step for all its fields, or on one field.
- Form mode: the row editor of a list has Duplicate and Remove buttons; rows are moved with Alt+ArrowUp and Alt+ArrowDown, or with a drag of the row number (mouse or finger). A list with 10 items or more has a search box. On a phone the Print button is left out of the bar on the result page.
- The first screen is part of the state: `state()` has `started`. A state without it (from an older version) goes on at its step.
