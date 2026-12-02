# Wizard YAML sidecar specification

The sidecar pairs a Decision Model and Notation (DMN) model with a guided questionnaire. The **model** decides what to ask, which dynamic choices are available and what result follows. The **sidecar** supplies the wording, controls, answer bindings and result guidance. It does not contain business rules, branching expressions, scripts or HTML templates. This is an application contract, not part of the OMG DMN standard.

The questionnaire records declared answers. Its result is a proposal, not verified evidence or approval. A separate evidence review takes verified inputs through its own process. The sidecar does not call that review or convert answers into evidence.

All examples in this document are fictional. Contract field names and control and binding names are literal. The example model, checks, document references and result codes are illustrative.

## Top-level fields

| Field | Shape and use |
|---|---|
| `schemaVersion` | Integer `1`. Identifies the sidecar structure, not the DMN version. |
| `contentVersion` | Optional non-empty string. Identifies the wording revision and can appear in the exported record. |
| `model` | `file` is the basename of the paired DMN file. Use `specification: 'OMG DMN 1.6'`. `version` is a string that must match the model's `modelVersion` result. `intakeDecision` and `intakeInput` name a literal decision expression and its single input. `formalDecision` names a different decision in the model. `formalInputs` documents that decision's inputs; the questionnaire does not evaluate it. |
| `presentation` | Required non-empty text: `title`, `intro`, `disclaimer`, `helpDisclosure`, `whyTitle`, `sourceLabel`, `conditionsTitle`, `back` and `restart`. `audience` and interaction flags describe the intended experience; they do not enable new controls or change how the runtime works. |
| `replay` | `initial` is the starting input object. It must include `candidates: []`. Other entries describe replay; they do not configure branching. |
| `questions` | Non-empty map from stable model question keys to definitions. |
| `candidateKinds` | Map from model-supplied design kind IDs to display labels. Required for questions that use these labels. |
| `gateLabels`, `gateGuidance` | Maps from check IDs to labels and guidance. Supply both entries for each check in the map. A guidance entry has `why.matters`, `why.strategy`, `check`, `evidence` and `source` as non-empty strings. It can also have a non-empty `conditions` list and a Boolean `recovery` flag. |
| `recoveryGuidance` | Shared `check`, `evidence` and `source` text. Supply this block if a check uses `recovery: true`. That flag adds guidance; it does not make the check applicable. |
| `results` | Non-empty map. Each terminal action has a `title` and `next` message. `results.reasons` maps reason and basis codes to copy; `results.openItems` maps outstanding item codes to copy. `designConditionsFrom`, `gapsFrom`, `whyFrom` and `note` are descriptive, not field selectors or rule definitions. |
| `trace` | Optional. Supplies `inProgressTitle`, `resultTitle`, `boundary` and `gateStates` labels for `met`, `mitigated`, `failed`, `unknown`, `waiting` and `skipped`. `routeReasons`, if supplied, maps terminal actions to explanations. The trace shows the accepted answers and the model's findings. It does not verify them. |
| `routeMap` | Optional. Supplies `title`, `here`, `notApproved`, `empty`, `compared`, `preferred`, `mitigation` and `boundary`. Supply `nodes` labels for `scope`, `handover`, `requirements`, `roster`, `designs` and `comparison`. The map shows the route taken and connects only the designs the model offers for comparison. |
| `export` | Supply `explicitActions` as a list. Include `print` to show the Print action. The renderer offers Copy and Markdown download on a result. Other export fields describe the output; they do not define a template. |
| `adr` | Optional guidance for the Architecture Decision Record (ADR). If present, supply `scopeBoundary` and non-empty text lists for `decisionContext`, `tradeOffReview`, `deliveryReview`, `governanceReview` and `sources`. Optional `routeActions` maps a defined terminal action to a non-empty list of next steps. |
| `formalHandoff` | Descriptive only. Use it to explain the boundary to evidence review. It does not trigger a call or map answers to evidence. |

## Define a question

Each question needs `stage`, `title`, `control`, `bind`, `why.matters`, `why.strategy`, `source` and `help`. Use `why.matters` to say what the guide does with the answer. Use `why.strategy` to explain why the requirement or practice exists. Use `source` to name the applicable reference and section. Distinguish a requirement from a guide convention.

The renderer shows the rationale and reference before the conditions to answer and the choices. When a question identifies a check, the matching `gateGuidance` supplies its own rationale and reference. Without that guidance, use the question's rationale and reference. Show the check text and its `conditions` before the question's `help`. If `recovery: true`, include the shared recovery instructions there too. Keep evidence advice in the disclosure and include it in the proposed record where relevant.

- Use `guidance.consider` for a non-empty list of extra points and `guidance.example` for an optional example. `helpByGate`, if used, maps check IDs to short overrides for `help`.
- Use `displayContext: [comparisonLenses]` to show model-supplied comparison criteria. The optional `comparisonGuidance` map adds an explanation to each exact criterion label. It cannot add, reorder or score criteria.
- Use `mapLabel` for a short label in the route map. For a question outside a particular design, `mapSection` can be `scope`, `handover`, `requirements`, `roster` or `comparison`. These fields affect presentation only.

Write short sentences in plain English. Keep the rationale, instructions and evidence advice separate. Use one term for each concept. Keep machine IDs and typed values unchanged when you edit a label.

## Assemble choices and bind answers

Assemble options in this order: `choices`, the dynamic options, then `extraChoices`. To receive dynamic options, set `choicesFrom: question.optionIds`. Set `labelsFrom` to `candidateKinds`, `gateLabels` or `candidates`. The last value looks up the design by ID in the current intake state. Option IDs must be unique across all three sources.

A fixed choice can be a text label or an object with `label`, optional `description`, optional typed `value` and optional `bind`. Unless `value` is present, bind the choice ID. An explicit `false` is not a missing value. A fixed choice's `bind` overrides the question's binding. Dynamic options use the question's binding and supply the selected ID or IDs.

| Control | Accepted answer |
|---|---|
| `single` | One offered option ID. The guide advances on selection. |
| `multiple-or-exclusive` | A confirmed, non-empty list of distinct dynamic option IDs, **or** one fixed choice. For example, an explicit `none` choice can bind `[]`, while an `unknown` choice binds a string. An empty checkbox selection is not an answer. |

| `bind.op` | Parameters and effect |
|---|---|
| `set` | `field`: set a top-level input field to the effective answer value. |
| `setConstant` | `field`, `value`: set a top-level input field to the given constant, independent of the selected ID. |
| `addCandidate` | `list: candidates`, `fields: [candidateId, kind]`: append a design with the next ID (`c1`, `c2`, and so on) and the selected kind. |
| `setCandidate` | `field`: set a field on the design identified by the current question's `candidateId`. |
| `setCandidateMapValue` | `field`, `keyFrom: question.gateId`: set an entry in a design's answer map, keyed by the current check ID. This requires both a design ID and a check ID. |

Use plain field names for bindings, not property paths or expressions. Field and model entry names start with a letter and contain only letters, digits and underscores; reserved object names such as `constructor` and `prototype` are not allowed. Parse YAML with a safe loader. Reject duplicate or non-string mapping keys. Quote keys and values such as `'yes'`, `'no'` and `'1.0'` when they must remain strings. Leave `true` and `false` unquoted when they are Boolean values.

## Evaluate and replay

The model returns `action: ASK` with a `question` object, or a terminal action with `question: null`. A question has a required `key` and can carry `candidateId`, `gateId` and `optionIds`. `ASK` must refer to a key in `questions`. A terminal action must refer to a `results` entry.

The guided result also carries `modelVersion`, `validation: SELF_REPORTED`, `placementApproval: OUTSIDE_MODEL`, `candidateFindings`, `provisionalCandidateIds`, `basis`, `preferredCandidateId` and `comparisonLenses`. `basis` and `preferredCandidateId` can be `null`; lists can be empty. A candidate finding carries `candidateId`, `kind`, `status`, a nullable `blockingReason`, and the lists `scenarioOptions`, `failedGates`, `unknownGates`, `openItems`, `mitigationGates`, `evidenceRequiredFor` and `skippedGates`. These are model outputs, not sidecar rules.

Record each accepted answer as `{ question: [key, candidateId, gateId], answer }`. Use `null` for missing IDs. Record the selected option ID or list of IDs, not the label or the value assigned by the binding.

1. Start from `replay.initial`. Before you apply each event, evaluate the current model input. The question identity and the available options must still match the event.
2. Resolve and apply the binding, then evaluate the model again. Reject an invalid event or result without replacing accepted answers.
3. Back moves the cursor to an earlier answer without deleting later answers. Reconfirming an unchanged answer preserves later answers. Compare scalar answers exactly and compare multi-select answers without regard to order.
4. If the user changes an answer, discard the later answers and let the model compute the new route. Do not reuse answers just because the next question has the same visible wording.

The exported record is **Proposed**. Keep the answer trail and model and guidance provenance. Distinguish unanswered, uncertain, skipped and failed checks. Keep proposed mitigations separate from evidence that they work. Neither a sole remaining design nor a stated preference is an approval.

## Fictional example: report delivery

This example shows the structure of a sidecar for a matching fictional DMN. It does not supply the model or prescribe the order in which the model asks questions.

```yaml
schemaVersion: 1
contentVersion: '1.0'
model:
  file: example-report-delivery.dmn
  specification: 'OMG DMN 1.6'
  version: '1.0'
  intakeDecision: reportIntake
  intakeInput: intake
  formalDecision: reportEvidenceReview
  formalInputs: [report, evidence]

presentation:
  title: Report delivery guide
  intro: Describe one report delivery design at a time.
  disclaimer: Answers are declarations, not verified evidence or approval.
  helpDisclosure: Details and evidence
  whyTitle: Why we ask
  sourceLabel: Reference
  conditionsTitle: Before you answer
  back: Back
  restart: Start again

replay:
  initial:
    candidates: []

candidateKinds:
  file: File export
  dashboard: Dashboard

gateLabels:
  REQUIRED-COLUMNS: Required columns

gateGuidance:
  REQUIRED-COLUMNS:
    why:
      matters: Recipients need the specified columns to use the report.
      strategy: The example report brief defines the required columns.
    source: Example report brief, columns
    check: Compare the sample report with the required column list.
    conditions:
      - Use sample data, not a live report.
    evidence: Bring the sample report and the expected column list to review.

questions:
  schedule-needed:
    stage: Scope
    title: Does the report need a schedule?
    why:
      matters: This answer records whether someone must start each report.
      strategy: The example report brief distinguishes scheduled and on-demand delivery.
    source: Example report brief, timing
    help: Choose Yes if the report must run without a manual start.
    control: single
    bind: {op: set, field: scheduleRequired}
    choices:
      'yes': {label: 'Yes', value: true}
      'no': {label: 'No', value: false}
      unknown: Not sure yet
  delivery-design:
    stage: Designs
    title: Which design do you want to assess?
    why:
      matters: The guide records checks separately for each design.
      strategy: The example report brief lets the team test more than one delivery method.
    source: Example report brief, delivery
    help: Choose the method that this design uses.
    control: single
    choicesFrom: question.optionIds
    labelsFrom: candidateKinds
    bind: {op: addCandidate, list: candidates, fields: [candidateId, kind]}
    extraChoices:
      done:
        label: No further designs
        bind: {op: setConstant, field: designsEntered, value: true}
  report-checks:
    stage: Checks
    title: Which additional checks apply to this design?
    why:
      matters: The guide asks about applicable checks for this design.
      strategy: The example report brief lists checks for different delivery methods.
    source: Example report brief, checks
    help: Select the checks that apply. If you cannot confirm them, choose Not sure yet.
    control: multiple-or-exclusive
    choicesFrom: question.optionIds
    labelsFrom: gateLabels
    bind: {op: setCandidate, field: applicableScenarios}
    extraChoices:
      none: {label: No additional checks, value: []}
      unknown: {label: Not sure yet, value: unknown}
  gate-feasibility:
    stage: Checks
    title: Can this design meet the check?
    why:
      matters: The answer records what the design is expected to meet.
      strategy: The example report brief requires teams to review their sample outputs.
    source: Example report brief, sample review
    help: Answer for this design. If something is not known, say so.
    control: single
    bind: {op: setCandidateMapValue, field: declaredOutcomes, keyFrom: question.gateId}
    choices:
      met: Yes, as designed
      mitigated:
        label: Yes, if the planned change works
        description: You can name a change that would close the gap. It still needs validation.
      not-met: No, this design cannot meet it
      unknown: Not sure yet

results:
  REPORT_REVIEW:
    title: Take the report design to review
    next: Check the sample output and record any open checks.

export:
  explicitActions: [print, download-markdown]
```

In this example, choosing `'no'` records the ID `no` and assigns Boolean `false` to `scheduleRequired`. Choosing `file` appends a design such as `{ candidateId: 'c1', kind: 'file' }`. On `report-checks`, selecting `REQUIRED-COLUMNS` writes the list `['REQUIRED-COLUMNS']` to that design; choosing `none` writes `[]`. For a check question with `candidateId: c1` and `gateId: REQUIRED-COLUMNS`, selecting `met` sets that design's `declaredOutcomes['REQUIRED-COLUMNS']` to `'met'`.

## Compatibility checks

A successful build checks the sidecar's shape and probes the model's initial question. It does not prove that every route is usable. Exercise the later question, option, check and result mappings with the matching model. Confirm that replay rejects unavailable choices and removes later answers when an earlier answer changes. New binding operations, controls or configurable export sections require a runtime change, not just another YAML key.
