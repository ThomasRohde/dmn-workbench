---
name: wizard-sidecar
description: Use when you write, change or correct the wizard sidecar file (name.wizard.yaml) of a DMN model in DMN Workbench, or when the user wants a questionnaire, form or wizard made from a DMN model. It gives the YAML format of the sidecar, how to check it, and how to build the HTML wizard.
---

# The wizard sidecar

A wizard is a questionnaire that is made from a DMN model. The user answers questions, and the
wizard shows the result of a decision with the reasons. The sidecar `name.wizard.yaml` is next to
`name.dmn`. It adds the wording, the order and the look. It has no business rules: the model has all
the logic. `build_wizard` makes `name.wizard.html`, one HTML file that runs alone.

## How to work

1. Call `get_wizard_sidecar`. It gives the sidecar text, the mode, the problems, **the names in the
   model that a sidecar can refer to**, and a short reference of the format. Use those names exactly.
   When the user talks about "this text" or "this question", call `get_selection` first: in the
   Wizard view, `wizard.picked` has each part that the user picked in the preview, with its text on
   the screen, its sidecar path and its lines. For a long sidecar, read one key with
   `get_wizard_sidecar {path}` or some lines with `{lines: "371-390"}`. To show the user a key, call
   `select {sidecarPath}`: it never changes the answers in the preview.
2. Write the sidecar text. Check it with `validate_wizard` and the input `sidecar` (your full text)
   before you propose it. Correct each error.
3. Propose it: for a first sidecar or a large change, give the full text in `sidecar` of
   `propose_change`. For a small change, use the operation `set_sidecar` with a `path` such as
   `steps[0].title`, and `remove_sidecar`. Comments in the file stay.
4. After the user accepted and saved, call `build_wizard`. It is refused while the workbench has
   unsaved changes.
5. When the user wants to try the built wizard, call `preview_wizard`. It opens the wizard in the
   browser of the user, inside a page that stands in for the real host page. For a wizard with
   Submit, that page shows the message that the wizard sends, and the user chooses what the host
   answers (saved, error, or no answer). Tell the user that the preview is open, and what to look
   at. Do not call it when the user did not ask to see the wizard: it opens a window. The user can
   also select "Preview" in the Wizard view.
6. When the wizard must run in a page that forbids inline scripts (SharePoint Online), call
   `build_wizard` with `scripts: "external"`. The engine and the wizard program are then two `.js`
   files next to the HTML file. Give `scriptBaseUrl` with the address of the folder that will hold
   them, when the user knows it. Tell the user to publish all three files.
7. When the wizard must run in a Confluence Cloud page with the macro HTML Just Add+, call
   `build_wizard` with `target: "confluence"`. That file has no Submit and no Print, and it has a
   "Copy for Confluence" button that copies the record as a table. Tell the user to paste the
   whole file into the macro with the source "Type your own" (see `docs/wizard-confluence.md`).

Do not edit the sidecar on disk while the workbench has the model open, and never edit the HTML file.

### A long sidecar (more than about 25,000 characters)

A host can refuse a large input or answer of one action call ("upload failed", "too large"). So:

- `get_wizard_sidecar` gives a map of the keys with their lines (`keys`), not the whole text. Read
  the keys that you need with `{path}` or `{lines}` (at most 400 lines in one answer).
- Change a long sidecar with `set_sidecar` and `remove_sidecar` operations, not with a full text.
  Put all the operations of one change in one `propose_change` call.
- When you must send a new full text, send it in parts of at most 25,000 characters, one call
  each: `propose_change {sidecar: "<lines of part 1>", sidecarPart: {part: 1, parts: 4}, title: "…"}`,
  then part 2, 3 and 4. Each part has whole lines, in order. The answer to each part says which part
  to send next. The user sees the proposal when the last part came. When an answer says that the
  workbench changed after part 1, read the sidecar again and send all the parts again.
- You need not check a long text with `validate_wizard` first: the answer of `propose_change` has
  `wizardWithThisChange` with the problems. When it has problems, tell the user. When the user
  accepts, propose the fixes with `set_sidecar`. `validate_wizard` also takes `sidecarPart`.
- Do not stop when a call fails because of the size: send the text in more, smaller parts.

## Which key for which need

Use only the keys that the user needs. Each key is optional, unless the mode says otherwise. Check each
change with `validate_wizard`.

| The user wants | Key | Short example |
|---|---|---|
| A guided wizard for any model | `model.contract: basic` | `model: {contract: basic, intakeDecision: Guide, intakeInput: intake}`; a question for each item: `bind: {op: setMapValue, field: receipts, keyFrom: question.item}` |
| A yes-no answer, or a number, a date or a text that the user writes (guided) | `control: yesno`, `number`, `date`, `text` with `unit`, `min`, `max`, `placeholder`, `multiline` | `control: number`, `unit: EUR`, `min: 0`, `bind: {op: set, field: total}` |
| Clear names in the route outline (guided) | `navigation.parts`, `repeat.title` | `parts: [{title: About the report, stages: [Scope, Handover]}]` |
| The designs so far as cards, and a warning before a changed answer removes answers (guided, contract review) | `repeat.display: hub` | `- {title: Designs, stages: [Designs], repeat: {display: hub}}` |
| Another text above the question (guided) | `navigation.progress` | `parts`, `answers`, `model` or `none` |
| The route above the question, at the left, or not at all (guided) | `navigation.style` | `board` (default), `band` (short routes, question high on the page), `outline` (many designs, the hub), `none` |
| The steps as tabs, columns, tiles, at the left, or not at all (form) | `navigation.style`, `navigation.progress` | `style: columns` (steps that use earlier steps), `overview` (steps in any order), `outline` (many sections), `progress: none` |
| A short explanation for some users | `tip` | `tip: Write it as a decimal number, **0.041** is 4.1 %.` |
| Words that users may not know | `glossary` | `payee: {text: The person who gets the money., source: Art. 4(9)}` |
| The help in "?" tips or in a side panel | `look.help` | `help: tips` or, guided only, `help: panel` |
| Choices as cards, tiles, chips, a bar or a list box | `display`, `icon`, `description` | `display: cards` and `{label: Remote, icon: globe, description: In an app.}` |
| Many fields on one step, or one input on more steps (form) | `inputs`, `only` | `- {input: Fleet, only: [vehicles]}` |
| Groups of fields on a long step (form) | `blocks` with `section` | `- {section: Money, fields: [monthly income]}` |
| A warning, a text, a quote of the policy, a picture | `blocks` with `note`, `text`, `quote`, `picture` | `- {quote: The amount does not exceed EUR 30, source: Art. 16(a)}` |
| A field only when it applies (form) | `showIf` (FEEL) | `showIf: employment = "Self-employed"` |
| A brand colour, a dark page, round corners, less room | `look.theme`, `look.density` | `theme: {accent: "#0B5A7A", mode: auto}` |
| Short fields two in a row, or one field in each row (form) | `look.fields` | `fields: single` (default `columns`: short fields two in a row in a wide card) |
| A logo above the title | `look.logo` | `logo: {file: logo.svg, alt: Example Bank}` |
| One question at a time, all on one page, or a chat log | `look.layout` | `focus` (phones, kiosks), `document` (forms to print) or `conversation` (short guided routes, chat apps) |
| The buttons of the result page (Copy, Download, Submit) in view without a scroll | `look.buttons` | `buttons: top` (under the result) or `end` (after the details); default `bar`: a bar at the bottom of the window |
| Other words on the buttons and headings | `labels`, `presentation` | `labels: {restart: Start a new check}` |
| The built-in words in another language | `language` | `en`, `da`, `sv`, `nb` or `de` |
| The result sent to the page that embeds the wizard | `export.submit` | `submit: {targetOrigin: 'https://example.sharepoint.com', timeoutMs: 20000}` |
| Completion and help in an editor (VS Code) | The schema line at the top | `# yaml-language-server: $schema=https://thomasrohde.github.io/dmn-workbench/schemas/wizard-sidecar.schema.json` |

The examples in the repository show these keys together: `examples/psd2-sca-exemptions` (guided: parts,
quotes, cards and icons, a help panel, a glossary), `examples/aws-disaster-recovery` (form, style
`overview`: sections, notes, tips, `showIf`, tiles), `examples/eu-bank-workload-placement` (form, style `columns`:
lists as tables, imported models), `packages/wizard/examples/travel-claim` (guided,
contract `basic`, a question for each item, yes-no, date, number and text answers) and
`packages/wizard/examples/fleet-insurance` (form: sections, segments, a glossary, lists).

## YAML rules

- The file is YAML 1.2. There, `yes` and `no` without quotes are text. A tool that reads YAML 1.1
  (for example PyYAML) reads them as true and false. So put `"yes"` and `"no"` in quotes when you
  mean the words.
- The file is a map. Each key is text: put a key such as `yes`, `no`, `true` or `123` in quotes.
- A key can be used only once in a map.
- No anchors, aliases, merge keys or tags.
- A key that the wizard does not know gives a warning ("not used"). Remove it.

## Two modes

| Mode | For | Sidecar |
|---|---|---|
| `form` | Any model. One step for each input data element that the decision needs. The fields come from the data types. | Optional. Each key is optional. |
| `guided` | A model with an intake decision that says which question comes next. | Necessary. |

Use **form** mode unless the model was made for guided mode (it has an intake decision, and the
existing sidecar has `model.intakeDecision`). For guided mode, start from the existing sidecar and
from the reference that `get_wizard_sidecar` returns: do not write one from memory.

A guided sidecar has a contract (`model.contract`): what the intake decision returns.

- `basic`: for any model. The intake decision returns `action`, `question` (`key`, and the loop
  `item` when the question is asked for each item of a list), `modelVersion`, and optional `progress`
  (`{remaining: 3}`) and `reason` (a code of `results.reasons`). Only `presentation.title` is
  necessary; `why`, `source` and `help` of a question are optional. A question for each item uses
  `title: Do you have a receipt for {item}?`, `mapLabel: '{item}'` and
  `bind: {op: setMapValue, field: receipts, keyFrom: question.item}`; `itemLabels` gives each item
  its label. Example: `packages/wizard/examples/travel-claim.wizard.yaml`.
- `review` (the default): a review of designs against checks, with `candidateKinds`, `gateLabels`,
  `gateGuidance` and the design bindings. In a question, let `title` name the design and the check
  with `{design}` and `{check}`, for example `Can the {design} meet the check “{check}”?`: a loop then
  does not show the same title many times.

For a new guided model, use `basic` unless the model reviews designs against checks.

The `control` of a guided question:

- `single`: one of the `choices` (or of the options of the model); the guide goes on at once.
- `multiple-or-exclusive`: some of the options of the model (`choicesFrom`), or one fixed choice.
- `yesno`: the answers Yes and No in the language of the wizard; the binding writes `true` or `false`.
  No `choices`. Prefer it to `choices: {yes: ..., no: ...}`.
- `number`, `date`, `text`: the user writes the answer in a box; the binding writes the number, the
  date (`'2026-03-02'`) or the text. No `choices`, `choicesFrom` or `display`; the model sends no
  `optionIds`. `number` takes `unit`, `min`, `max`; `date` takes `min`, `max` (`'YYYY-MM-DD'` in
  quotes); `text` takes `multiline: true`; all three take `placeholder`. Other answers such as
  "Not sure yet" go in `extraChoices` (bind a value that the model understands). Use `bind` with
  `set` (or `setMapValue` for a loop item).

```yaml
total:
  stage: About the claim
  title: What did the trip cost in total?
  control: number
  unit: EUR
  min: 0
  bind: {op: set, field: total}
```

Use `navigation.parts` to give the parts of the route outline clear names (each stage in one part, each part its own title),
and `repeat.title: '{kind}'` on the part that adds the designs when the IDs mean nothing to a user.
`repeat.display: hub` on that part makes the question that adds a design a hub: the designs so far as cards
(status, answers, checks met, Change), the options of the model as cards to add one more, and "No further
designs" as the main button. With a hub the page asks before a changed answer removes the later answers.
`navigation.progress` sets the small text above the question: `parts` (default: the part, and the design),
`answers` ("3 answers so far"), `model` ("About 4 questions left", from `progress.remaining` of the intake
decision) or `none`. `navigation.style` sets where the route shows: `board` (default: the parts as columns
above the question, with their answers; the band below 1080 px), `band` (the parts as one row, the answers of
one part as chips), `outline` (at the left; best for many designs and the hub) or `none`.

```yaml
navigation:
  progress: parts
  parts:
    - title: About the report
      stages: [Scope, Handover, Requirements]
    - title: Designs
      stages: [Designs]
      repeat:
        title: '{kind}'
        display: hub
```

Put a short explanation that only some users need in `tip`: a "?" button next to a question, a choice, a
result, a step or a field opens it. Keep `help` for what every user must read. A tip can use **bold**,
*italic*, lists (`- `), line breaks and links (`[words](https://…)`); use a block text (`tip: |`) for more
than one line. Only `https`, `http` and `mailto` links open. The help texts (intro, why, help, field help,
result message) can use the same Markdown.

Put the words that a user may not know in `glossary`, with a short meaning in plain words and its
`source`: `payee: The person or company that is to get the money.` The page marks a term (any case,
whole words) the first time it is on a page. Add other forms (plural, singular) in `also`.

`look.help` sets where the longer help goes: `inline` (default, in the page), `tips` (into the "?" tips;
good for users who know the subject) or, in guided mode only, `panel` (a panel at the side on a wide
screen; good for long guidance that users read while they answer).

`display` on a question or a field sets how the choices show: `cards` (choices with a description),
`tiles` (2 to 8 choices, each with an `icon`), `chips` (short labels; also the model options of a question
with more answers), `segments` (2 to 4 short labels, one answer, such as Yes / No / Not sure yet) or
`dropdown` (many choices). Keep `list` (the default) for long labels. `icon` on a choice is the name of a
built-in icon (`globe`, `card`, `contactless`, `bank`, `person`, `team`, `building`, `shield`, `document`,
`calendar` and more; the check lists them all), or a picture file next to the sidecar (`icons/team.svg`).
Segments and dropdown show no tip, icon or description. A choice of a guided question and of a form field
can have `description`: a second line under the label (with radio buttons, `list`, `cards` and `tiles`).

Pictures: `look.logo: logo.svg` (or `{file, alt}`) shows a logo above the title, and a block
`picture: images/process.png` with `alt` (necessary: what the picture shows) and `caption` shows a picture
on a page. The files are next to the sidecar (PNG, SVG, JPEG, WebP or GIF, at most 512 KB each and 2 MB
together); the build puts them into the HTML file. Use them only for a picture that the user has: do not
make up a file name.

`look.theme` sets the colours: `mode` (`light`, `dark`, or `auto` to follow the system), `accent` (the
colour of the main button and the links, `"#RRGGBB"` IN QUOTES, because `#` starts a YAML comment; white
text on it must have a contrast of 4.5 to 1, so use a dark or middle colour), `surface` (`sand` or
`white`), `corners` (0 to 16 pixels) and `font` (font names that the users have, before the default
fonts). `look.density: compact` gives less room, for long forms. Keep the default look unless the user
asks for a brand colour or a dark page.

`language` sets the language of the built-in words (buttons, headings, hints): `en` (default), `da`, `sv`,
`nb` or `de`. Write the texts of the sidecar in the same language. `labels` changes one built-in word.

`look.layout` sets the layout: `card` (default), `focus` (one question, large, in the middle, with the
route behind a button; for phones and kiosks) or `document` (all parts on one long page, a part that is
done folds to one line; for forms that people print) or `conversation` (guided only: the questions and
answers so far as a chat log, the question card after it; for short routes and chat apps). Use `focus`,
`document` or `conversation` only when the user says where the wizard runs or how it is used. The help
panel is only for `card`.

`look.buttons` sets where the buttons of the result page are: `bar` (default: a bar at the bottom of the window
that stays in view), `top` (under the result, above the reasons and the details) or `end` (at the end of the
page). Use `top` when users must find Submit or Copy at once, for example in a frame that is not high.

## Form mode

A good form sidecar for the sample model `loan-pre-approval.dmn`:

```yaml
# yaml-language-server: $schema=https://thomasrohde.github.io/dmn-workbench/schemas/wizard-sidecar.schema.json
schemaVersion: 1
mode: form
contentVersion: '1.0'

model:
  file: loan-pre-approval.dmn
  decision: Pre-approval

presentation:
  title: Loan pre-approval
  intro: Answer a few questions about the loan and the applicant.
  disclaimer: The answer is a proposal. It is not a credit decision.
  start: Start
  showResult: Show the answer

steps:
  - input: Loan request
    title: The loan
    intro: Use the numbers from the loan request.
    fields:
      amount: {label: Loan amount, unit: DKK, placeholder: '180000', required: true}
      rate: {label: Yearly interest rate, help: 'Write it as a decimal number: 0.041 is 4.1 %.'}
      months: {label: Term, unit: months}
  - input: Applicant
    title: The applicant
    fields:
      age: {label: Age, unit: years}
      monthly income: {label: Monthly income, unit: DKK}
      employment:
        label: Employment
        widget: radio
        choices:
          Self-employed: Works for themselves

results:
  title: Pre-approval
  reasonsTitle: Why this answer
  values:
    Approved: {tone: positive, title: The loan can be pre-approved, message: You can continue with the application.}
    Referred: {tone: caution, title: A person must review this loan}
  default: {tone: neutral}
  why: [Affordability, Credit risk category]
  decisions:
    Affordability: {label: Can pay the monthly instalment}
    Credit risk category: {label: Credit risk}

record:
  title: Loan pre-approval record
  sections: [result, reasons, inputs]

export:
  explicitActions: [print]
```

### The keys

| Key | What it does |
|---|---|
| `schemaVersion` | The integer `1`. |
| `mode` | `form`. |
| `contentVersion` | Text: the version of the wording. |
| `model.file` | The file name of the model, without a folder. It must be the name of the DMN file. |
| `model.decision` | The decision that the wizard answers. Give it when the model has more than one top decision. |
| `presentation` | Optional texts: `title`, `intro`, `disclaimer`, `start`, `next`, `showResult`, `back`, `restart`. |
| `steps` | A list. Each entry is one page: one input data element, more inputs (`inputs`), or a part of one input (`only`). |
| `results` | The wording of the result page. |
| `record` | `title`, `sections` (from `result`, `reasons`, `inputs`, `problems`) and `note`. |
| `export.explicitActions` | `[print]` adds a Print button. `[submit]` adds a Submit button; it needs `export.submit`. `[copy-confluence]` adds "Copy for Confluence", which copies the record as a two-column table (a build with `target: "confluence"` adds it). |
| `export.submit` | `targetOrigin` (the origin of the page that embeds the wizard, or `'*'`), `label?` and `timeoutMs?` (how long to wait for the answer of the page, default 15000). The wizard then sends its result to the parent page with `postMessage` when the user clicks Submit. Use it only when the user asks for it. |
| `labels` | Other words for the built-in texts, for example `restart`, `copy`, `yes`, `no`. |

### steps

| Key | What it does |
|---|---|
| `input` | The name of an input data element that the decision uses. Each step has `input` or `inputs`. |
| `inputs` | More inputs on one step, for example `[Loan request, Applicant]`. Use it when the inputs are short and belong together. |
| `only` | With `input`: the fields of the input that this step shows, for example `[vehicles]`. Use it to put a large input on more steps, each with its own `only`. Each field must be on one step. |
| `title`, `intro` | The title and a text of the step. |
| `fields` | A map from a field path to the wording of that field. |
| `blocks` | Sections, notes, texts and quotes on the step, in order. See below. |

A field path is the name of the field, exactly as in the data type. Use dots for nested fields:
`address.city`. For an input without fields, use the path `value`. On a step with `inputs`, the path
starts with the name of the input: `Applicant.monthly income`. A path that the input does not have is
an error. An input is on one step, or on steps that each have `only`; never both.

Keys of a field: `label`, `help`, `unit`, `placeholder`, `widget`, `choices` (a label for each
allowed value), `required` (`true`: the step waits while the field is empty), `showIf` (see below),
and for a list `itemName` and `item`.

`showIf` (on a field or on a block of a form step) is a FEEL condition on the answers. The field or
block shows only while it is true. It can name the inputs (`Applicant.employment = "Self-employed"`)
and, in a field, the fields of the same input or list item alone (`employment`). A hidden field sends
null to the model, and `required` counts only while it shows. Use it only to hide a question that does
not apply; the business rules stay in the model. Make sure the model works when the field is empty.

`blocks` is a list. Each block has one of these keys: `section` (a heading, with `fields`: the
fields under it), `note` (a short text in a box, with `tone`: `info`, `caution` or `positive`), `text`,
`quote` (with `source`) or `picture` (a file, with `alt` and `caption`). Use a section to put the fields of a long step in groups that the user
knows, a note for a warning before the fields, and a quote for the words of the policy. A section takes
fields of the first level of the input (`address`, not `address.city`); on a step with `inputs` the name
starts with the name of the input. A field is in one section only. The fields that no section names
come after the blocks. A guided question can have `note`, `text` and `quote` blocks too, with
`place: above` (default) or `below` the options.

`navigation.style` of a form: `tabs` (default: the steps as tabs above the card, with what was entered),
`columns` (each step a column, the step on the page the wide one: for 3 to 6 steps where a later step uses
an earlier one), `overview` (all steps as tiles, done in any order: for steps that do not depend on one
another, filled in by more people), `outline` (at the left, with the sections of the step: for long steps
with sections) or `none`. `steps` is no longer a style: use `tabs`. A wizard less than 480 pixels wide has
one button that opens the steps from the bottom. In the document layout the steps are in the page: there
`none` takes away the rows of the steps to come.
`navigation.progress: none` takes "Step 2 of 3" away.

```yaml
steps:
  - input: Applicant
    blocks:
      - note: Use the numbers of the **signed** loan request.
        tone: caution
      - section: Money
        fields: [monthly income, credit score]
      - quote: A loan must fit the income of the applicant.
        source: Lending policy, section 4.2
```

The widgets are `radio`, `select`, `toggle`, `textarea`, `number`, `text` and `date`. A widget is
used only when it fits the type of the field:

| Field type | Widgets that fit | Default |
|---|---|---|
| A field with allowed values | `radio`, `select` | `radio` for up to five values, else `select` |
| Boolean | `toggle`, `radio` | `toggle` |
| Number | `number`, `text`, `textarea`, `date` | `number` |
| Date | `date`, `text`, `textarea`, `number` | `date` |
| Other single values | `text`, `textarea`, `number`, `date` | `text` |

### results

| Key | What it does |
|---|---|
| `title`, `reasonsTitle` | The title of the page and the heading above the reasons. |
| `values` | The wording for each result value. The key is the value as text: `Approved`, `"true"`, `"42"`. |
| `default` | The wording when no entry of `values` fits. |
| `why` | The decisions to show under the reasons, in this order. Each must be a decision behind the result. |
| `decisions` | For each decision name: `label` (another name) or `hide: true`. |
| `headline` | For a result that is a group of values: the fields to show large. The first is the answer. |
| `format` | A number format by decision name: `decimals` (0 to 10) and `unit`. |

An entry of `values`, and `default`, has `tone` (`positive`, `caution`, `negative` or `neutral`),
`title` and `message`.

## Wording

- Write for the person who answers, not for the modeller. "Monthly income", not "Applicant.monthly income".
- Give a unit and a placeholder to each number, and say in `help` how to write a rate or a percent.
- Give each result value a `tone`, a `title` and a `message` that says what happens next.
- Give each value of `results.values` for each value that the decision can return. Read them from
  the model (`get_element` on the decision, or the allowed values of its type).
- Keep the business rules out of the texts. A text that repeats a limit ("under 720") is wrong when
  the model changes.

## The usual mistakes

`validate_wizard` reports each of these as an error:

- a step for an input that the decision does not use;
- a field path with a wrong name, or with another upper or lower case than in the data type;
- a name in `why` that is not a decision behind the result;
- `model.file` with a folder, or with another name than the DMN file;
- a key such as `yes:` or `no:` without quotes in `choices` or `values`;
- another word for `tone` or `widget` than the words above.
