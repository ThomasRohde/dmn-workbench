# The wizard sidecar file

A wizard is a questionnaire that is made from a DMN model. The sidecar is a YAML file next to the model.
It adds the wording, the order and the look. It has no business rules: the model has all the logic.

This document describes the format that the code reads today.
The code is in `packages/wizard/src/sidecar.ts`, `validate.ts` and `types.ts`.

The file [background/wizard-sidecar-spec-external.md](background/wizard-sidecar-spec-external.md) is an external specification that inspired guided mode. It is not the format: where the two differ, this document and the code are right.

See also [packages/wizard/README.md](../packages/wizard/README.md). It describes what the wizard pages show.

## File name and place

| File         | Name                                     |
| ------------ | ---------------------------------------- |
| Model        | `<name>.dmn`                             |
| Sidecar      | `<name>.wizard.yaml`, in the same folder |
| Built wizard | `<name>.wizard.html`, in the same folder |

The workbench reads and writes `<name>.wizard.yaml`. The build in the extension also accepts `<name>.wizard.yml`.

## YAML rules

The sidecar is read with a safe loader. These rules apply:

- The file must be a map of keys.
- Each key must be text. Put a key such as `yes` or `123` in quotes.
- A key can be used only once in a map.
- Anchors and aliases (`&` and `*`) are not allowed.
- Merge keys and custom tags are not allowed.
- A value is text, a number, `true`, `false`, a list or a map.

A key that the wizard does not know gives a warning ("not used"). It is not an error.

## Two modes

| Mode     | For                                                                                                                                                                                               | Sidecar                                                                           |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `form`   | Any DMN model. The steps are the input data elements that the decision needs; the sidecar can put more inputs on one step, or a part of one input on a step. The fields come from the data types. | Optional. Each key is optional. A model with no sidecar also gives a form wizard. |
| `guided` | A model with an intake decision. That decision says which question comes next, or which result is reached.                                                                                        | Necessary. Many keys are necessary.                                               |

The mode is found in this order:

1. `mode: guided` or `mode: form`, when the key is present. Another value is an error.
2. `guided`, when `model` has the key `intakeDecision`.
3. `form`.

## Which key for which need

Each key is optional, unless the mode says otherwise. The examples in the repository show the keys
together: `examples/psd2-sca-exemptions` (guided), `examples/aws-disaster-recovery` (form, one page),
`packages/wizard/examples/travel-claim` (guided, contract `basic`) and
`packages/wizard/examples/fleet-insurance` (form).

| You want                                                                         | Key                                        | Mode                               | See                                                                                    |
| -------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------- | -------------------------------------------------------------------------------------- |
| A guided wizard for any model, also with a question for each item of a list      | `model.contract: basic`                    | Guided                             | [The contract](#the-contract-what-the-intake-decision-returns)                         |
| A yes-no answer, or a number, a date or a text that the user writes              | `control: yesno`, `number`, `date`, `text` | Guided                             | [Typed answers](#typed-answers-yesno-number-date-and-text)                             |
| Clear names for the parts of the route outline                                   | `navigation.parts`, `repeat.title`         | Guided                             | [navigation](#navigation)                                                              |
| The designs so far as cards, with a warning before a change removes answers      | `repeat.display: hub`                      | Guided                             | [The hub](#the-hub-repeatdisplay-hub)                                                  |
| Another text above the question                                                  | `navigation.progress`                      | Both                               | [navigation](#navigation), [The steps of a form](#the-steps-of-a-form-navigationstyle) |
| The steps as tabs, columns, tiles, at the left, or not at all                    | `navigation.style`                         | Form                               | [The steps of a form](#the-steps-of-a-form-navigationstyle)                            |
| More inputs on one step, or one input on more steps                              | `inputs`, `only`                           | Form                               | [steps](#steps)                                                                        |
| A short explanation that only some users need                                    | `tip`                                      | Both                               | ["?" tips](#-tips)                                                                     |
| Words that users may not know                                                    | `glossary`                                 | Both                               | [Glossary](#glossary)                                                                  |
| Groups of fields, a warning, a text, a quote, a picture                          | `blocks`                                   | Both                               | [Blocks on a page](#blocks-on-a-page)                                                  |
| A field or a block only when it applies                                          | `showIf`                                   | Form                               | [showIf](#show-a-field-only-when-it-applies-showif)                                    |
| Choices as cards, tiles, chips, a bar or a list box, with icons and descriptions | `display`, `icon`, `description`           | Both                               | [How choices show](#how-choices-show-display-and-icon)                                 |
| The help in "?" tips or in a panel at the side                                   | `look.help`                                | Both (panel: guided)               | [Where the help goes](#where-the-help-goes-lookhelp)                                   |
| A brand colour, a dark page, other corners, less room                            | `look.theme`, `look.density`               | Both                               | [The theme and the density](#the-theme-and-the-density-looktheme-lookdensity)          |
| Short fields two in a row, or one field in each row                              | `look.fields`                              | Form                               | [The fields of a step](#the-fields-of-a-step-lookfields)                               |
| A logo above the title, or picture files as icons                                | `look.logo`, `picture`, `icon`             | Both                               | [Pictures and a logo](#pictures-and-a-logo-picture-looklogo-and-icon-files)            |
| One question at a time, all parts on one page, or a chat log                     | `look.layout`                              | Both (`conversation`: guided only) | [The layout](#the-layout-looklayout)                                                   |
| The built-in words in another language, or other words                           | `language`, `labels`                       | Both                               | [language](#language), [labels](#labels)                                               |
| The result sent to the page that embeds the wizard                               | `export.submit`                            | Both                               | [Submit](#submit-send-the-result-to-the-page-that-embeds-the-wizard)                   |
| Completion and help in another editor                                            | The `$schema` line at the top              | Both                               | [The JSON Schema](#completion-in-another-editor-the-json-schema)                       |

## Check a sidecar

There are three ways to check a sidecar:

- The Wizard view of the workbench shows the problems while you type.
- The command line: `node packages/wizard/bin/build-wizard.mjs <sidecar.yaml> --check`.
- In code: `validateWizard({ sidecarText, xml, fileName }, engine)` from `@dmn-workbench/wizard`.

Each problem has a severity (`error` or `warning`), a path in the sidecar, a message, and a line and a column.
A wizard with an error is not built.

### Completion in another editor: the JSON Schema

[wizard-sidecar.schema.json](schemas/wizard-sidecar.schema.json) is the format as a JSON Schema
(draft 2020-12), at `https://thomasrohde.github.io/dmn-workbench/schemas/wizard-sidecar.schema.json`.
An editor with a YAML extension, for example VS Code with the YAML extension of Red Hat, uses it for
completion, help on hover and marks wrong values. Put this line at the top of the sidecar:

```yaml
# yaml-language-server: $schema=https://thomasrohde.github.io/dmn-workbench/schemas/wizard-sidecar.schema.json
```

The schema knows both modes: guided mode when `mode` is `guided`, or when `model.intakeDecision` is there and `mode` is not. It does not know the model, so it cannot check names of decisions, inputs and fields, and it gives no warning for a key that is not used. The check above is the full check. The workbench makes the schema from the same description of the format as its own completion, and a test keeps the file up to date.

The check has three steps: the YAML, the shape of the sidecar, and the sidecar against the model.
For both modes, the check against the model reports an error when the DMN file cannot be read or has an error, and when `model.file` is not the name of the DMN file.

## Form mode

### Smallest example

<!-- example: smallest -->

```yaml
presentation:
  title: Loan pre-approval
```

### Full small example

This sidecar is valid for `packages/wizard/examples/loan-pre-approval.dmn`.

<!-- example: form -->

```yaml
schemaVersion: 1
mode: form
contentVersion: "1.0"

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
      amount:
        { label: Loan amount, unit: DKK, placeholder: "180000", required: true }
      rate:
        {
          label: Yearly interest rate,
          help: "Write it as a decimal number: 0.041 is 4.1 %.",
        }
      months: { label: Term, unit: months }
  - input: Applicant
    title: The applicant
    fields:
      age: { label: Age, unit: years }
      monthly income: { label: Monthly income, unit: DKK }
      employment:
        label: Employment
        widget: radio
        choices:
          Self-employed: Works for themselves

results:
  title: Pre-approval
  reasonsTitle: Why this answer
  values:
    Approved:
      {
        tone: positive,
        title: The loan can be pre-approved,
        message: You can continue with the application.,
      }
    Referred: { tone: caution, title: A person must review this loan }
  default: { tone: neutral }
  why: [Affordability, Credit risk category]
  decisions:
    Affordability: { label: Can pay the monthly instalment }
    Credit risk category: { label: Credit risk }

record:
  title: Loan pre-approval record
  sections: [result, reasons, inputs]
  note: Made with a sample model.

export:
  explicitActions: [print]

labels:
  restart: Start a new check
```

### Top-level keys

| Key              | Type            | What it does                                                                                                                                                                                                                         | Default                                                      |
| ---------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `schemaVersion`  | The integer `1` | The version of the sidecar format. Another value is an error.                                                                                                                                                                        | Can be left out.                                             |
| `mode`           | `form`          | Sets the mode.                                                                                                                                                                                                                       | See [Two modes](#two-modes).                                 |
| `contentVersion` | Text            | The version of the wording. The record shows it as "Guidance version".                                                                                                                                                               | None.                                                        |
| `model`          | Map             | Names the model file and the decision.                                                                                                                                                                                               | See below.                                                   |
| `presentation`   | Map             | The texts of the first screen and the buttons.                                                                                                                                                                                       | See below.                                                   |
| `steps`          | List            | The order and the wording of the steps and fields.                                                                                                                                                                                   | The steps are in model order, with the names from the model. |
| `results`        | Map             | The wording of the result page.                                                                                                                                                                                                      | See below.                                                   |
| `record`         | Map             | The record that the user can copy, download or print.                                                                                                                                                                                | See below.                                                   |
| `export`         | Map             | The export actions.                                                                                                                                                                                                                  | No Print button.                                             |
| `labels`         | Map of texts    | Other words for the built-in texts.                                                                                                                                                                                                  | The built-in English words.                                  |
| `navigation`     | Map             | `style`: `tabs`, `columns`, `overview`, `outline` or `none` (in the document layout: no rows for the steps to come). `progress`: `steps` ("Step 2 of 3") or `none`. See [The steps of a form](#the-steps-of-a-form-navigationstyle). | `tabs` and `steps`.                                          |
| `glossary`       | Map             | Terms and what they mean. See [Glossary](#glossary).                                                                                                                                                                                 | None.                                                        |
| `look`           | Map             | `help`: `inline` or `tips`. See [Where the help goes](#where-the-help-goes-lookhelp).                                                                                                                                                | `inline`.                                                    |

### model

| Key             | What it does                                                                                                          | Default                                                                                                                      |
| --------------- | --------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `file`          | The file name of the DMN model, without a folder. The check reports an error when it is not the name of the DMN file. | Not checked.                                                                                                                 |
| `decision`      | The decision that the wizard answers, by name or id. It must be a decision of the model.                              | The first top decision: a decision that no other decision reads. With more than one top decision, the check gives a warning. |
| `version`       | Text. The record shows it as "Model version".                                                                         | None.                                                                                                                        |
| `specification` | Accepted. Form mode does not use it.                                                                                  | None.                                                                                                                        |

### presentation

All keys are optional texts.

| Key          | What it does                                        | Default                                                                                       |
| ------------ | --------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `title`      | The title of the wizard.                            | The name of the model.                                                                        |
| `intro`      | The text on the first screen.                       | A sentence that is made from the model.                                                       |
| `disclaimer` | A disclaimer text. The page and the record show it. | The built-in note: "This result is a proposal. It is not verified and it is not an approval." |
| `start`      | The text of the Start button.                       | `Start`                                                                                       |
| `next`       | The text of the Next button.                        | `Next`                                                                                        |
| `showResult` | The text of the button that shows the result.       | `Show result`                                                                                 |
| `back`       | The text of the Back button.                        | `Back`                                                                                        |
| `restart`    | The text of the restart button.                     | `Start again`                                                                                 |

### steps

`steps` is a list. Each entry is one page of the form. Usually a step shows one input data element.
A step can also show more inputs (`inputs`), or a part of one input (`only`).
Inputs that are not in the list follow after the listed ones, in model order, one step for each.

| Key        | What it does                                                                                                                                                                                                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `input`    | The name of the input data element. The decision must use this input. An input of an imported model has a qualified name, for example `rates.Customer`. Each step has `input` or `inputs`.                                                                                                           |
| `inputs`   | A list of input data elements that the step shows together, for example `[Loan request, Applicant]`. Each input gets a heading on the page. A field key of the step then starts with the name of the input: `Applicant.employment`.                                                                  |
| `only`     | With `input`: the fields of the input that this step shows, by name, for example `[vehicles]`. The input can then be on more than one step: each step lists its fields. Each field of the input must be on one of the steps, else the check gives a warning: the model gets no value for that field. |
| `title`    | The title of the step. Default: the name of the input. With `inputs`: the names of the inputs.                                                                                                                                                                                                       |
| `intro`    | A text on the step. The first screen also shows it.                                                                                                                                                                                                                                                  |
| `tip`      | A ["?" tip](#-tips) next to the title of the step.                                                                                                                                                                                                                                                   |
| `required` | `true`: each field of the step is needed, as if it had `required: true`. A field with `required: false` stays optional. Lists and yes/no switches are not included: give them `required: true` when they are needed.                                                                                 |
| `fields`   | A map from a field path to the wording of that field.                                                                                                                                                                                                                                                |
| `blocks`   | Sections, notes, texts and quotes on the step, in order. See [Blocks on a page](#blocks-on-a-page).                                                                                                                                                                                                  |

A field path is the name of the field. Use dots for nested fields: `address.city`, `drivers.claims.amount`.
For an input without fields, use the path `value`.
On a step with `inputs`, the path starts with the name of the input: `Applicant.address.city`. For an input without fields, use the name of the input alone.
The check reports an error when the input has no field with that path.

An input is on one step, or on steps that each show a part of it with `only`. The check reports an error when an
input is on two steps without `only`, when a field is in `only` of two steps, and when a step has `input` and `inputs`.

```yaml
steps:
  # two inputs on one page
  - inputs: [Loan request, Applicant]
    title: The loan and you
    fields:
      Loan request.amount: { label: Loan amount, unit: DKK }
      Applicant.monthly income: { label: Income each month }
  # one input on two pages
  - input: Fleet
    title: Vehicles
    only: [vehicles]
  - input: Fleet
    title: Drivers
    only: [drivers]
```

#### The steps of a form: `navigation.style`

`navigation.style` sets how the steps of a form show in the card layout. Each style uses the width of the page.

| Value            | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Good for                                                                                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `tabs` (default) | The steps are tabs across the width, above the card. A tab that is done shows what was entered (one line, two in a wizard of 1080 pixels or more), and a click goes back to that step. The last tab is the result. The card is up to 1120 pixels wide. From 480 to 719 pixels, or when a tab would get less than 110 pixels, the tabs scroll sideways and the tab of the page stays in view.                                                                                                                                                                                                                                 | Most forms, with any number of steps.                                                                            |
| `columns`        | Each step is a column. The step on the page is the wide column with the card. A step that is done is a column of 200 pixels with what was entered (5 answers, then "3 more"), and a click goes back to it. A step to come is a narrow column with its title. The page is up to 1440 pixels wide. The card keeps 600 pixels or more: first the steps to come fold to thin bars with the title written upwards, then the oldest steps that are done. Less than 720 pixels, or when the thin bars leave less than 360 pixels for the card (many steps): the steps are rows above and below the card, as in the document layout. | Forms of 3 to 6 steps where a later step uses what an earlier step gave. The check gives a warning from 8 steps. |
| `overview`       | After Start, a page shows all steps as tiles, with their state ("Done", "Up next", "Not started") and what was entered or what the step needs. A click opens the step. Next goes to the next step that is not done, or to the result when all are done. A bar above the step and "All steps" (in place of Back) go back to the tiles. "Show the result" is on when each step is done. A step is done when Next accepted it, or when it has values and no problems. 3 tiles in a row from 1080 pixels, 2 from 720 pixels, 1 below that.                                                                                       | Forms whose steps do not depend on one another, and that more people fill in, in any order.                      |
| `outline`        | The steps at the left of the card, with what was entered and the sections of the step on the page. See below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Long steps with sections.                                                                                        |
| `none`           | No steps. "Your answers so far" is under the card.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Forms of one or two steps.                                                                                       |

`steps` (the bar of names of earlier versions) is no longer a style: the check gives an error that names `tabs`.

In a wizard less than 480 pixels wide, `tabs`, `columns` and `outline` are one button above the card (see [Narrow wizards](#narrow-wizards)); `overview` keeps its bar. In the focus layout, each style except `none` is the button in the header, and `overview` keeps its tiles. In the document layout the steps are in the page: there `none` takes away the rows of the steps to come, and the other styles have no effect.

The outline (`navigation.style: outline`):

- Each step that is done shows what was entered. A click goes back to that step.
- The step on the page lists its sections (see [Blocks on a page](#blocks-on-a-page)). A click goes to the section.
  A section with `showIf` is in the list only while it shows.
- The last line is the result.
- On a screen less than 960 pixels wide, the outline is a closed button above the card. In a wizard less than 480 pixels wide, it is one button that opens the outline from the bottom (see [Narrow wizards](#narrow-wizards)).
- `navigation.progress: none` removes "Step 2 of 3" from the title of the step and from the outline.

```yaml
navigation:
  style: outline
```

Each field can have these keys:

| Key           | Type              | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `label`       | Text              | The label of the field.                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `help`        | Text              | A help text below the field.                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `tip`         | Text              | A ["?" tip](#-tips) next to the label.                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `unit`        | Text              | A unit after the value, for example `DKK`.                                                                                                                                                                                                                                                                                                                                                                                                               |
| `placeholder` | Text              | An example in the empty field.                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `widget`      | Text              | How the field is shown. See the table below.                                                                                                                                                                                                                                                                                                                                                                                                             |
| `display`     | Text              | How the allowed values show: `list`, `cards`, `tiles`, `chips`, `segments` or `dropdown`. It wins over `widget`. See [How choices show](#how-choices-show-display-and-icon).                                                                                                                                                                                                                                                                             |
| `choices`     | Map               | A label for each allowed value, by value. A value with no entry shows as it is. An entry can also be a map with one or more of `label`, `description`, `tip` and `icon`. The description is a second line under the label, and the tip shows next to the choice, when the field has radio buttons (widget `radio`, or the displays `list`, `cards` and `tiles`; `chips` show the tip but no description). With another widget the check gives a warning. |
| `required`    | `true` or `false` | `true`: the step waits while the field is empty. `false`: the field is marked "optional". Without the key, the field follows `required` of its step. When the step has no `required` too, the field has no mark and an empty field does not stop the step.                                                                                                                                                                                               |
| `itemName`    | Text              | Only for a list: the word for one item, for example `vehicle`.                                                                                                                                                                                                                                                                                                                                                                                           |
| `item`        | Text              | Only for a list of groups: the label of one item, with field names in braces, for example `'{id} · {kind}'`. Each name must be a field of the item.                                                                                                                                                                                                                                                                                                      |
| `showIf`      | Text              | A FEEL condition. The field shows only while it is true. See [Show a field only when it applies](#show-a-field-only-when-it-applies-showif).                                                                                                                                                                                                                                                                                                             |

The widgets are `radio`, `select`, `toggle`, `textarea`, `number`, `text` and `date`. Another word is an error.
A widget is used only when it fits the type of the field. If it does not fit, the default is used.

| Field type                  | Widgets that fit                     | Default                                      |
| --------------------------- | ------------------------------------ | -------------------------------------------- |
| A field with allowed values | `radio`, `select`                    | `radio` for up to five values, else `select` |
| Boolean                     | `toggle`, `radio`                    | `toggle`                                     |
| Number                      | `number`, `text`, `textarea`, `date` | `number`                                     |
| Date                        | `date`, `text`, `textarea`, `number` | `date`                                       |
| A field with no type        | `textarea`, `text`, `number`, `date` | `textarea`                                   |
| Other single values         | `text`, `textarea`, `number`, `date` | `text`                                       |

### results

| Key            | Type          | What it does                                                                                                                                                                                                                                                      | Default                                                                                                                                |
| -------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `title`        | Text          | The title of the result page.                                                                                                                                                                                                                                     | The name of the decision.                                                                                                              |
| `reasonsTitle` | Text          | The heading above the reasons.                                                                                                                                                                                                                                    | `Why this result`                                                                                                                      |
| `values`       | Map           | The wording for each result value. The key is the value as text: `Approved`, `true`, `42`. For a result that is a group of values, the key is the value of the answer field.                                                                                      | None.                                                                                                                                  |
| `default`      | Map           | The wording when no entry of `values` fits.                                                                                                                                                                                                                       | Tone `neutral`.                                                                                                                        |
| `why`          | List of names | The decisions to show under the reasons, in this order. Each name must be a decision behind the result, and a name can be there only once.                                                                                                                        | All decisions behind the result.                                                                                                       |
| `decisions`    | Map           | For each decision name: `label` (another name) or `hide: true` (leave it out).                                                                                                                                                                                    | The names from the model.                                                                                                              |
| `headline`     | List of names | For a result that is a group of values: the fields to show large, in this order. The first one is the answer.                                                                                                                                                     | The wizard guesses the answer field from its name: `decision`, `result`, `outcome`, `status`, `answer`, `verdict` or `recommendation`. |
| `format`       | Map           | A number format, by decision name (`Gross premium`) or by decision name and field (`Payment schedule.amount`).                                                                                                                                                    | The built-in number format.                                                                                                            |
| `fields`       | Map of texts  | A label for a field of a result that is a group of values, or for a column of a list of groups. The key is the field name (`amount`), or the decision name and the field (`Payment schedule.amount`). The longer key wins. The page and the record use the label. | The name from the model, as words: `company age` shows as "Company age".                                                               |

An entry of `values`, and `default`, can have these keys:

| Key       | What it does                                                              |
| --------- | ------------------------------------------------------------------------- |
| `tone`    | `positive`, `caution`, `negative` or `neutral`. Another word is an error. |
| `title`   | A title for this result.                                                  |
| `message` | A text for this result.                                                   |
| `tip`     | A ["?" tip](#-tips) next to the title.                                    |

An entry of `format` needs one or both of these keys:

| Key        | What it does                                         |
| ---------- | ---------------------------------------------------- |
| `decimals` | A whole number from 0 to 10: the number of decimals. |
| `unit`     | A unit after the value.                              |

### record

| Key        | Type | What it does                                                                                           | Default                                              |
| ---------- | ---- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| `title`    | Text | The title of the record. The file name of the download is made from it.                                | `presentation.title`, else the name of the decision. |
| `sections` | List | The sections of the record, in this order. The words are `result`, `reasons`, `inputs` and `problems`. | All four, in that order.                             |
| `note`     | Text | A note in the record.                                                                                  | None.                                                |

### export

| Key               | Type          | What it does                                                                                         |
| ----------------- | ------------- | ---------------------------------------------------------------------------------------------------- |
| `explicitActions` | List of texts | The known words are `print`, `download-markdown`, `copy` and `submit`. Another word gives a warning. |
| `submit`          | Map           | Necessary when `explicitActions` has `submit`. See "Submit" below.                                   |

The renderer reads `print` and `submit` from this list. With `print`, the result page has a Print button.
With `submit`, it has a Submit button. The Copy and Download buttons do not depend on this list.

#### Submit: send the result to the page that embeds the wizard

A built wizard can run inside another page, in an `<iframe>`. With this setting, the result page has a
Submit button. A click sends the result to the parent page, and the parent page saves it, for example
to a SharePoint list. The setting works in form mode and in guided mode.

```yaml
export:
  explicitActions: [submit]
  submit:
    targetOrigin: https://example.sharepoint.com # or '*'
    label: Submit assessment
```

| Key            | Type         | What it does                                                                                                                                                                                | Default  |
| -------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| `targetOrigin` | Text         | Necessary. The origin of the parent page: scheme and host, with no path. Only a page from this origin gets the result. `'*'` sends it to any parent page.                                   | None.    |
| `label`        | Text         | The text of the button.                                                                                                                                                                     | `Submit` |
| `timeoutMs`    | Whole number | How long the wizard waits for the answer of the parent page, in milliseconds. From `1000` to `600000` (one second to ten minutes). Give more time when the save is slow. Since version 1.6. | `15000`  |

Without the setting, the wizard is the same as before: no button, and nothing is sent.

- Nothing is sent until the user clicks Submit.
- The wizard uses `window.parent.postMessage`. It makes no network request, so the
  Content-Security-Policy of the built file does not change.
- When the file is open in its own tab, the button is off and a note says why.

The wizard sends this message:

```js
{
  type: 'dmn-wizard:submit',
  version: 1,
  id: '3f6c…',                        // one id for one set of answers
  model: 'loan-pre-approval.dmn',     // file name of the model, or null
  contentVersion: '1.0',              // contentVersion of the sidecar, or null
  decision: 'Pre-approval',           // the decision that the wizard answers
  result: 'Approved',                 // its value, as JSON
  decisions: { 'Pre-approval': 'Approved', 'Credit risk category': 'Medium', Affordability: true },
  inputs: { Applicant: { age: 34, … }, 'Loan request': { amount: 180000, … } },   // by input data name
  record: '# Loan pre-approval record…',   // the Markdown record
  fields: {                           // since 1.6: the type and the label of each input and decision
    inputs: {
      Applicant: { label: 'The applicant', type: 'structure', typeRef: 'tApplicant', fields: {
        age: { label: 'Age', type: 'number', typeRef: 'number', unit: 'years' },
        employment: { label: 'Employment', type: 'choice', typeRef: 'tEmployment', allowedValues: ['Employed', 'Self-employed', 'Student', 'Retired'] },
        …
      } },
      …
    },
    decisions: {
      'Pre-approval': { label: 'Pre-approval', type: 'string', typeRef: 'string' },
      'Credit risk category': { label: 'Credit risk', type: 'choice', typeRef: 'tRisk', allowedValues: ['Low', 'Medium', 'High'] },
      Affordability: { label: 'Can pay the monthly instalment', type: 'boolean', typeRef: 'boolean' }
    }
  },
  about: {                            // since 1.6: the model and the versions
    modelName: 'Loan pre-approval',
    modelNamespace: 'https://example.org/dmn/loan-pre-approval',
    modelVersion: null,               // model.version of the sidecar, or null
    workbenchVersion: '1.6.0',        // the DMN Workbench version that built the wizard
    engineVersion: '1.6.0',           // the decision engine in the wizard
    builtAt: '2026-12-01T09:30:00.000Z'   // the build time of the file, or null
  },
  completedAt: '2026-12-04T10:00:00.000Z'
}
```

In guided mode, `decision` is the intake decision, `result` is the action of the result (for example
`NO_DESIGN`), `decisions` has the full answer of the intake decision, and `inputs` has the intake.

##### The types and labels: `fields`

`fields.inputs` and `fields.decisions` have one entry for each entry of `inputs` and of `decisions`,
under the same name. A parent page can make a column of the right kind from it, with a title for people,
and does not need to guess from the first value.

| Key             | What it is                                                                                                                                                                                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `label`         | The name for people. For an input: the `title` of its step. For a field of an input: its `label` in the sidecar. For a decision: `results.decisions.<name>.label`. For a field of a decision: `results.fields`. Without a text in the sidecar, the label comes from the model. |
| `type`          | `number`, `string`, `boolean`, `date`, `time`, `dateTime`, `duration`, `choice` (a value from a fixed list), `structure` (a value with fields) or `any` (the model gives no type).                                                                                             |
| `list`          | `true` when the value is a list of such values. Left out for one value.                                                                                                                                                                                                        |
| `typeRef`       | The type name in the model, when the model gives one.                                                                                                                                                                                                                          |
| `allowedValues` | For `choice`: the values that the model allows.                                                                                                                                                                                                                                |
| `unit`          | The unit from the sidecar.                                                                                                                                                                                                                                                     |
| `fields`        | For `structure`: the fields, by their names in the value. Each one has the same keys.                                                                                                                                                                                          |

- The types come from the model, not from the values. A decision without a type in the model has
  `type: 'any'`. Give the decision a type in the model (the type of its variable) to get a better entry.
- In guided mode the labels come from the model: the sidecar of a guided wizard has no labels for the
  intake.
- A wizard that was built before version 1.6 does not send `fields` and `about`.

##### JSON Schema

The message and the answer have a JSON Schema (draft 2020-12):

- [wizard-submit.schema.json](schemas/wizard-submit.schema.json), at
  `https://thomasrohde.github.io/dmn-workbench/schemas/wizard-submit.schema.json`
- [wizard-submitted.schema.json](schemas/wizard-submitted.schema.json), at
  `https://thomasrohde.github.io/dmn-workbench/schemas/wizard-submitted.schema.json`

A later 1.x version can add a field, so the schema allows fields that it does not name.

The parent page answers with one of these:

```js
{ type: 'dmn-wizard:submitted', id, ok: true }
{ type: 'dmn-wizard:submitted', id, ok: false, message: 'The list is not there.' }
```

- With `ok: true` the button shows "Submitted" and stays off. The same answers are not sent twice,
  also when the user goes to a step and comes back.
- With `ok: false` the wizard shows the message, and the user can try again. A second try of the same
  answers has the same `id`, so the parent page can see it.
- Other answers get a new `id` and can be sent.
- When no answer comes in 15 seconds (or in `timeoutMs`), the wizard says so, and the user can try again.
- With a `targetOrigin` other than `'*'`, the wizard reads an answer only from that origin.

A parent page with the wizard in a sandboxed frame:

```js
const frame = document.querySelector("iframe"); // <iframe sandbox="allow-scripts" srcdoc="…">
window.addEventListener("message", async (event) => {
  // The origin of a sandboxed frame is "null". The frame is known by its window.
  if (event.source !== frame.contentWindow) return;
  const m = event.data;
  if (m?.type !== "dmn-wizard:submit" || m.version !== 1) return;
  try {
    await save(m); // your code. Use m.id to see a second try.
    event.source.postMessage(
      { type: "dmn-wizard:submitted", id: m.id, ok: true },
      "*",
    );
  } catch (e) {
    event.source.postMessage(
      {
        type: "dmn-wizard:submitted",
        id: m.id,
        ok: false,
        message: String(e.message ?? e),
      },
      "*",
    );
  }
});
```

The parent page must answer with the target `'*'`, because a sandboxed frame has no origin.
A frame with `sandbox="allow-scripts"` is enough. The wizard does not need `allow-forms`.
[wizard-embedding.md](wizard-embedding.md) says all that a page that embeds a wizard must know: the
sandbox flags, what is off in a sandboxed frame, and the build for a page that forbids inline scripts.

#### Try Submit without the real page

You do not need the real parent page to try this. Build the HTML file, and select **Preview** in the
line that shows the built file. The workbench opens a preview page in your browser:

- On the left, the built wizard runs in a frame, inside a page that stands in for the parent page.
- "1 Message to the host" shows what the wizard sends: the result, the answers, the record and the
  technical details. **JSON** shows the message as it is sent. **Copy JSON** copies it, for example
  for the person who writes the parent page.
- "2 Answer of the host" is what the stand-in page answers: **Saved**, **Error** with your text, or
  **No answer**. With **Ask me each time**, the wizard waits until you choose.
- When the user sends the same answers again, the id is the same. The preview marks that message as
  a second try. A real parent page must not save the same id twice.

The preview gets the message also when `targetOrigin` names the real page. For the frame, the
workbench makes a copy of the built file in memory, in which only that setting is `*`. The built
file is not changed, and "Technical details" shows the address that it sends to. Nothing leaves the
computer.

### labels

`labels` is a map of texts. It replaces the built-in words of the wizard, for example `confirm`, `back`, `restart`, `copy`, `download`, `print`, `yes` and `no`.
The keys are the keys of `DEFAULT_LABELS` in `packages/wizard/src/types.ts`. A key that is not in that list is not used.

For `back`, `restart`, `next`, `showResult` and `start` (and in guided mode `helpDisclosure`, `whyTitle`, `sourceLabel` and `conditionsTitle`), a text in `labels` wins over the text in `presentation`.

In guided mode a heading or a note can be an empty text: `noChecks: ''`. The page then leaves that line out.
This works for `noChecks`, `noAnswers`, `noPreferred`, `kept`, `selectHint`, `proposedNote`, `nextStep`, `reasons`, `openItems`, `designs`, `answers` and `findings`.
A button always needs its word: an empty text for another key is an error. In form mode an empty text is an error for every key.

### language

`language` sets the language of the built-in words: the buttons, the headings, the hints and the sentences of the first screen.

```yaml
language: da
```

| Value | Language                                      |
| ----- | --------------------------------------------- |
| `en`  | English. This is the default.                 |
| `da`  | Danish                                        |
| `sv`  | Swedish                                       |
| `nb`  | Norwegian (`no` and `nn` give the same words) |
| `de`  | German                                        |

A region is allowed and is not used: `da-DK` is `da`. For a language that has no word list the check gives a warning, and the words are English.

What the key does not change:

- The texts that you write in the sidecar, and the names from the model. Write them in the language of your users.
- Words in `labels`. They still win, so you can change one word of a word list.
- Dates and numbers. They follow the system of the user, as before.
- The messages of the engine about a wrong value. They are in English.

The word for one item of a list ("Add a vehicle") is found from the English name of the list. In another language, set `itemName` on the field.

Each word list is one file in `packages/wizard/src/words`. To add a language, copy a file, translate the texts, and add it to `words/index.ts` and to `LANGUAGES` in `types.ts`. A test checks that the list has every word.

## Guided mode

In guided mode the model drives the questions.
The decision `model.intakeDecision` gets the answers so far as one input. It returns a context with `action` and other fields.
The action `ASK` means: ask the question in `question`. Each other action is a terminal action: the wizard shows the result for it.

The sidecar says how each question looks, where each answer goes, and what each result says.

Two full examples are in `packages/wizard/examples/`:

- `travel-claim.wizard.yaml`, with the model `travel-claim.dmn`: a short guide with the contract `basic`. Start from this one for a new model.
- `example-report-delivery.wizard.yaml`, with the model `example-report-delivery.dmn`: the contract `review` with designs and checks. It uses each key of this section.

### The contract: what the intake decision returns

`model.contract` says which fields the intake decision returns. There are two contracts.

| Contract           | For                                                                      | The intake decision returns                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `basic`            | Any model that asks questions one at a time, also in a loop.             | `action`, `question` and `modelVersion`. Optional: `progress` and `reason`.                                                                                                |
| `review` (default) | A review of designs against checks, such as the report delivery example. | The fields of `basic`, and also `validation`, `placementApproval`, `candidateFindings`, `provisionalCandidateIds`, `basis`, `preferredCandidateId` and `comparisonLenses`. |

With the contract `basic` the result of the intake decision has these fields:

| Field          | Necessary  | What it is                                                                                                                                                                                                                                                      |
| -------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `action`       | Yes        | `ASK`, or a terminal action: a key of `results`.                                                                                                                                                                                                                |
| `question`     | With `ASK` | A context: `key` (a key of `questions`), `item` (optional: the loop item, see below) and `optionIds` (optional: the options of the model). `null` for a terminal action.                                                                                        |
| `modelVersion` | Yes        | Text. It must be equal to `model.version`.                                                                                                                                                                                                                      |
| `progress`     | No         | `{remaining: 3}`: the questions still to ask. See [navigation](#navigation).                                                                                                                                                                                    |
| `reason`       | No         | A code of `results.reasons`. The result page and the record show its text as "Why this result". With `action: "ASK"` the page shows the text above the answers: so the model can ask a question again and say why, for example after a value that does not fit. |

`question.item` is the loop item: the thing that the question is about, for example one cost of a trip. A question that the model asks for each item writes its answer into a map with the binding `setMapValue`, by item. The title shows the item with `{item}`, and `itemLabels` gives each item a label:

```yaml
model:
  contract: basic
  ...
itemLabels:
  hotel: Hotel
  meals: Meals
questions:
  receipt:
    stage: Receipts
    title: Do you have a receipt for {item}?
    mapLabel: '{item}'
    control: single
    bind: {op: setMapValue, field: receipts, keyFrom: question.item}
    choices:
      'yes': {label: 'Yes', value: true}
      'no': {label: 'No', value: false}
```

After two answers the intake input is `{receipts: {hotel: true, meals: false}}`. The FEEL of the model finds the next item with `get value(receipts, item) = null`.

With the contract `basic`:

- `question.candidateId` and `question.gateId` stop the wizard with an error that names `question.item`.
- `formalDecision` is optional, and `replay.initial` can be empty (`{}`).
- The keys of the review (`candidateKinds`, `gateLabels`, `gateGuidance`, `recoveryGuidance`, and `helpByGate`, `displayContext` and `comparisonGuidance` on a question) give a warning: they are not used.
- The bindings of designs (`addCandidate`, `setCandidate`, `setCandidateMapValue`) are errors. `setMapValue` with the contract `review` is an error too.
- The record has no "Approval" line and no designs. The Submit message sends the fields of `basic` only.

### Top-level keys

| Key                | Necessary | What it does                                                                                                           |
| ------------------ | --------- | ---------------------------------------------------------------------------------------------------------------------- |
| `schemaVersion`    | Yes       | Must be the integer `1`.                                                                                               |
| `mode`             | No        | `guided`. Not necessary when `model.intakeDecision` is present.                                                        |
| `contentVersion`   | No        | Text. The version of the wording. The record shows it as "Guidance version".                                           |
| `model`            | Yes       | Names the model and its decisions.                                                                                     |
| `presentation`     | Yes       | The fixed texts of the page. Only `title` is necessary.                                                                |
| `replay`           | Yes       | The start value of the answers.                                                                                        |
| `questions`        | Yes       | The questions, by question key. At least one.                                                                          |
| `results`          | Yes       | The results, by terminal action. At least one.                                                                         |
| `itemLabels`       | No        | Contract `basic`: a map from a loop item (or an option of the model) to its label.                                     |
| `candidateKinds`   | No        | Contract `review`: a map from a design kind id to its label.                                                           |
| `gateLabels`       | No        | A map from a check id to its label.                                                                                    |
| `gateGuidance`     | No        | The guidance for each check.                                                                                           |
| `recoveryGuidance` | Sometimes | Shared text for checks with `recovery: true`. Necessary when a check uses `recovery: true`.                            |
| `trace`            | No        | The texts of the route outline and of the trace in the record.                                                         |
| `routeMap`         | No        | The mark for the question on the page, and words of the result.                                                        |
| `navigation`       | No        | The route outline: its parts, a title for each design, and the text above the question. See [navigation](#navigation). |
| `glossary`         | No        | Terms and what they mean. See [Glossary](#glossary).                                                                   |
| `look`             | No        | `help`: `inline` (default), `tips` or `panel`. See [Where the help goes](#where-the-help-goes-lookhelp).               |
| `export`           | No        | The export actions.                                                                                                    |
| `adr`              | No        | Texts for the record.                                                                                                  |
| `formalHandoff`    | No        | Accepted. The check does not look inside it.                                                                           |
| `labels`           | No        | Other words for the built-in texts. See [labels](#labels).                                                             |

### model

| Key              | Necessary     | What it does                                                                                                    |
| ---------------- | ------------- | --------------------------------------------------------------------------------------------------------------- |
| `contract`       | No            | `review` (default) or `basic`. See [The contract](#the-contract-what-the-intake-decision-returns).              |
| `file`           | Yes           | The file name of the DMN model, without a folder.                                                               |
| `specification`  | Yes           | Must be the text `OMG DMN 1.6`. The check gives a warning when the DMN file has another version.                |
| `version`        | Yes           | Text. It must be equal to the `modelVersion` that the intake decision returns.                                  |
| `intakeDecision` | Yes           | The name of the intake decision. It must be a literal FEEL expression with exactly one input.                   |
| `intakeInput`    | Yes           | The name of that one input. It must be a plain name.                                                            |
| `formalDecision` | With `review` | The name of another decision of the model. It must not be the intake decision. The wizard does not evaluate it. |
| `formalInputs`   | No            | A list of input names. A name that the formal decision does not use gives a warning.                            |

A plain name starts with a letter and has only letters, digits and underscores.
The names `constructor`, `prototype` and `__proto__` are not allowed.

### presentation

Only `title` is necessary. The other texts are optional:

| Key               | Default                                     |
| ----------------- | ------------------------------------------- |
| `intro`           | No text below the title.                    |
| `disclaimer`      | No note.                                    |
| `helpDisclosure`  | "More help", in the language of the wizard. |
| `whyTitle`        | "Why we ask".                               |
| `sourceLabel`     | "Source".                                   |
| `conditionsTitle` | "Before you answer".                        |
| `back`            | "Back".                                     |
| `restart`         | "Start again".                              |

The defaults come from the [language](#language) of the wizard (Danish, Swedish, Norwegian and German have their own words). A text in `presentation` wins over the default. A word in [labels](#labels) wins over both, as for all built-in words: `labels: {back: Previous}` changes the Back button also when `presentation.back` is there.
Other keys in `presentation` are accepted and not used.

### replay

| Key       | What it does                                                                                                                                                                                                      |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `initial` | Necessary. A map: the value of the intake input before the first answer. With the contract `review` it must include `candidates: []`. With `basic` it can be empty: `initial: {}`. Each key must be a plain name. |

Other keys in `replay` are accepted and not used.
The check evaluates the intake decision with `initial` and checks that the first question fits the sidecar. A first question that does not fit is an error.

Then the check walks the routes: it gives each option of a question as the answer, one option at a time, and checks the next question against the sidecar. A question that does not fit gives a warning that names the answers that lead to it, because the wizard stops there. The walk has a limit (100 evaluations of the model), and it goes on only from the first way to each question. Thus it finds many faults, but it does not prove that every route works. Write tests that walk the routes that are important.

### questions

`questions` is a map. Each key is a question key that the model returns in `question.key`.

| Key                  | Necessary          | What it does                                                                                                                                             |
| -------------------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stage`              | Yes                | Text: the stage that the question belongs to. Each stage is a part of the [route outline](#the-route-outline).                                           |
| `title`              | Yes                | The question text. It can name the design, the check or the loop item: see [Names in a question text](#names-in-a-question-text).                        |
| `why`                | No                 | A map with two necessary texts: `matters` and `strategy`. The page shows them under `presentation.whyTitle`.                                             |
| `source`             | No                 | Text: the reference for the question.                                                                                                                    |
| `help`               | No                 | The help text.                                                                                                                                           |
| `tip`                | No                 | A ["?" tip](#-tips) next to the title. It can have `{design}` and `{check}`, as the title can.                                                           |
| `control`            | Yes                | `single`, `multiple-or-exclusive`, `yesno`, `number`, `date` or `text`. See [Typed answers](#typed-answers-yesno-number-date-and-text).                  |
| `bind`               | Yes                | Where the answer goes. See [Bindings](#bindings).                                                                                                        |
| `choices`            | See below          | A map from an option id to a choice. These are fixed options.                                                                                            |
| `choicesFrom`        | See below          | Must be `question.optionIds`: the model gives the options.                                                                                               |
| `labelsFrom`         | With `choicesFrom` | Where the labels of the model options come from. Contract `basic`: `itemLabels`. Contract `review`: `candidateKinds`, `gateLabels` or `candidates`.      |
| `extraChoices`       | No                 | More fixed options. They come after the options of the model.                                                                                            |
| `display`            | No                 | How the options show: `list` (default), `cards`, `tiles`, `chips`, `segments` or `dropdown`. See [How choices show](#how-choices-show-display-and-icon). |
| `guidance`           | No                 | A map with `consider` (a list of texts) and `example` (a text).                                                                                          |
| `helpByGate`         | No                 | A map from a check id to a help text. Each id must be in `gateLabels`.                                                                                   |
| `displayContext`     | No                 | Only the list `[comparisonLenses]` is allowed.                                                                                                           |
| `comparisonGuidance` | No                 | A map of texts.                                                                                                                                          |
| `mapLabel`           | No                 | The short label of the question in the route outline. The default is `title`. A question about a check shows the label of the check.                     |
| `blocks`             | No                 | Notes, texts and quotes on the page of the question, above the options or below them. See [Blocks on a page](#blocks-on-a-page).                         |
| `unit`               | No                 | `control: number`: the unit after the box, for example `EUR`.                                                                                            |
| `placeholder`        | No                 | `control: number`, `date` or `text`: an example in the empty box.                                                                                        |
| `min`, `max`         | No                 | `control: number`: the smallest and the largest number. `control: date`: the first and the last date, written `'YYYY-MM-DD'` in quotes.                  |
| `multiline`          | No                 | `control: text`: `true` gives a box with more lines.                                                                                                     |

#### Names in a question text

`title`, `mapLabel` and `tip` can have placeholders. The page fills them in for the question on the page:

| Placeholder | Contract | Becomes                                                                                               |
| ----------- | -------- | ----------------------------------------------------------------------------------------------------- |
| `{item}`    | `basic`  | The label of the loop item (`question.item`, label from `itemLabels`), for example "Hotel".           |
| `{design}`  | `review` | The label of the design that the question is about, for example "File export (c1)".                   |
| `{check}`   | `review` | The label of the check that the question is about (from `gateLabels`), for example "Delivery window". |

`{item}` needs a question that writes an answer for the loop item (`setMapValue`); another question gives a warning. With the contract `basic`, `{design}` and `{check}` give a warning, because they are not filled in.

```yaml
gate-feasibility:
  title: Can the {design} meet the check “{check}”?
```

Thus a loop does not show the same title for each check and each design. When the title names the design or the check, the page does not show it again below the title, and the record does not add it in brackets.

The model always sends a design for a question that writes to a design (`setCandidate`, `setCandidateMapValue`), and a check for a question that writes an answer for a check (`setCandidateMapValue`). For another question, `{design}` or `{check}` gives a warning: when the model sends no design or no check, the page shows the word "Design" or "Check". Another name in braces, for example `{kind}`, is not filled in and gives a warning.

Rules for the options:

- A question needs options: `choices`, or `choicesFrom` with `labelsFrom`. A question with a [typed answer](#typed-answers-yesno-number-date-and-text) needs none.
- The options show in this order: `choices`, then the options of the model, then `extraChoices`.
- An option id must be unique across `choices`, `extraChoices` and the map that `labelsFrom` names.
- `labelsFrom` is allowed only together with `choicesFrom`.
- The model can send `question.optionIds` only with a question that has `choicesFrom`. When the model sends a list with options for a question without `choicesFrom`, the wizard stops with an error, so that an option is never dropped without notice. An empty list (`optionIds: []`) offers no options, so it is permitted: the wizard shows the fixed choices, as if there was no list.
- A question with `choicesFrom` needs `optionIds` from the model. The list can be empty when the question has `choices` or `extraChoices`.
- With `labelsFrom: candidateKinds` the sidecar must have `candidateKinds`. With `labelsFrom: gateLabels` it must have `gateLabels`. With `labelsFrom: itemLabels` it must have `itemLabels`.
- The control `multiple-or-exclusive` needs `choicesFrom`. The user selects a list of model options, or one fixed choice.
- The control `single` goes on when the user selects one option.

#### Typed answers: `yesno`, `number`, `date` and `text`

With these controls the user does not choose from your options:

| `control` | The page shows                                                                                                                       | The value that the binding writes                  |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| `yesno`   | The answers Yes and No, in the language of the wizard. The default `display` is `segments`.                                          | `true` or `false`.                                 |
| `number`  | A box for a number, with `unit` after it. The user can write `1250.50` or `1250,50`, as the language of the computer writes numbers. | The number.                                        |
| `date`    | A date box.                                                                                                                          | The date as text: `'2026-03-02'`.                  |
| `text`    | A box for one line, or more lines with `multiline: true`. At most 2000 characters.                                                   | The text, without spaces at the start and the end. |

```yaml
total:
  stage: About the claim
  title: What did the trip cost in total?
  control: number
  unit: EUR
  min: 0
  bind: { op: set, field: total }
```

Rules:

- `yesno` has no `choices` and no `choicesFrom`. The ids `yes` and `no` are its own; `extraChoices` can add other answers.
- `number`, `date` and `text` have no `choices`, `choicesFrom` or `display`. The model sends no `optionIds` for them. Other answers, such as "Not sure yet", go in `extraChoices`: they show as buttons under the box.
- `unit` is only for `number`, `multiline` only for `text`, `min` and `max` only for `number` and `date`. `min` must not be after `max`.
- The page checks the value before it goes on: an empty box, a number that is not a number, or a value outside `min` and `max` gives a message in the language of the wizard.
- The model can check more: it asks the same question again with a `reason` (contract `basic`), and the page shows the text of the reason above the box. The travel claim example does this for a total of 0.
- The bindings `setConstant` and `addCandidate` cannot take a typed value.
- An answer with a typed value is `{ value: ... }` in the answer log. The record shows the value as the user reads it ("2 Mar 2026", "850.50 EUR"), with the value that went to the model.
- The check walks the routes with sample values: `min` and `max` when they are there, else 0, a fixed date or a short text. So it does not find every route that a typed answer can take.

A choice is a label (text), or a map with these keys:

| Key           | What it does                                                                                                  |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| `label`       | Necessary. The text of the option.                                                                            |
| `description` | A text below the label.                                                                                       |
| `tip`         | A ["?" tip](#-tips) next to the option.                                                                       |
| `icon`        | The name of a built-in icon, for example `globe`. See [How choices show](#how-choices-show-display-and-icon). |
| `value`       | The value that is written in place of the option id. It can be any value, also `false` or an empty list.      |
| `bind`        | A binding for this choice. It replaces the binding of the question.                                           |

### Bindings

A binding says where an answer goes in the value of the intake input.
`bind` is a map with `op` and the keys of that operation. Another key in `bind` is an error.

| `op`                   | Other keys                                        | Rule                                                                                                                                                          |
| ---------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `set`                  | `field`                                           | The field must not be `candidates`.                                                                                                                           |
| `setConstant`          | `field`, `value`                                  | The field must not be `candidates`.                                                                                                                           |
| `setMapValue`          | `field`, `keyFrom: question.item`                 | Contract `basic` only. Writes the answer into the map `field`, with the loop item as the key: `receipts: {hotel: true}`. The model must send `question.item`. |
| `addCandidate`         | `list: candidates`, `fields: [candidateId, kind]` | Both keys must have exactly these values.                                                                                                                     |
| `setCandidate`         | `field`                                           | The field must not be `candidateId`.                                                                                                                          |
| `setCandidateMapValue` | `field`, `keyFrom: question.gateId`               | The field must not be `candidateId` or `kind`.                                                                                                                |

Each `field` must be a plain name. `addCandidate`, `setCandidate` and `setCandidateMapValue` are for the contract `review` only.

The answer log (the saved answers, and the identity of each answer in the record) has `[key, item, null]` for the contract `basic`, and `[key, design, check]` for `review`.

### candidateKinds, gateLabels and gateGuidance

These keys are for the contract `review`. With `basic` they give a warning: use `itemLabels`.

`candidateKinds` and `gateLabels` are maps of texts.
Each check in `gateLabels` must have an entry in `gateGuidance`, and each entry in `gateGuidance` must have a label in `gateLabels`.

An entry of `gateGuidance` has these keys:

| Key          | Necessary | What it does                                                                       |
| ------------ | --------- | ---------------------------------------------------------------------------------- |
| `why`        | Yes       | A map with the texts `matters` and `strategy`.                                     |
| `check`      | Yes       | Text: what to check.                                                               |
| `evidence`   | Yes       | Text: what evidence to bring.                                                      |
| `source`     | Yes       | Text: the reference.                                                               |
| `conditions` | No        | A list of texts, with at least one entry.                                          |
| `recovery`   | No        | `true` or `false`. With `true`, the page also shows the shared `recoveryGuidance`. |

`recoveryGuidance` has three necessary texts: `check`, `evidence` and `source`.

### results

`results` is a map. Each key is a terminal action that the model can return, except the reserved keys.

| Key                                                   | What it is                                                                                                                                |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| A terminal action, for example `REPORT_REVIEW`        | A map with two necessary texts: `title` and `next`. `tip` is a ["?" tip](#-tips) next to the title. Other keys are accepted and not used. |
| `reasons`                                             | A map of texts, by reason code.                                                                                                           |
| `openItems`                                           | A map of texts, by code.                                                                                                                  |
| `designConditionsFrom`, `gapsFrom`, `whyFrom`, `note` | Reserved keys. They are not terminal actions.                                                                                             |

`ASK` cannot be a result.

### The route outline

The page of a guided wizard has a route outline: at the left of the question on a wide screen, and as a closed button above the question on a narrower screen. In a wizard less than 480 pixels wide (for example Teams on a phone), it is one button that opens the route from the bottom (see [Narrow wizards](#narrow-wizards)). It needs no key. The wizard makes it from what it already knows:

- **Parts.** Each `stage` is a part, in the order of `questions`. A stage whose questions all write to a design (`setCandidate`, `setCandidateMapValue`) joins the part where the designs are added (`addCandidate`). A part is done, now, later, or skipped ("Not needed") when the route did not need it.
- **Designs.** In a part that adds designs, each design is a group with its status. "More can follow" shows while the user is in that part. A design that is done closes by itself.
- **Loop items (contract `basic`).** When only one question writes for each item, each answer is a line, with the label of the item (`mapLabel: '{item}'`). When two or more questions write for each item (`setMapValue`), each item is a group, as a design is.
- **Lines.** Each answer is one line, with the label of the question (`mapLabel`, or the label of the check) and the answer. A line is a button: it goes back to that question. The checks of a design that the user selected, or that the model names, show as lines before they have an answer. The outline never guesses a route.
- **Back.** After Back, the answers after the page stay in the outline with the mark "Kept from before" until an answer changes.

The heading of the card shows the part, and the design when the question is about one: "Designs · File export (c1)". There is no "Step 4 of 5": in a guided wizard the number of questions can change.

### navigation

`navigation` is optional. Without it, the wizard makes the outline as above. With it, you choose the parts and their names, how a design is named, and the text above the question. All keys are optional.

```yaml
navigation:
  style: outline # outline | none
  progress: parts # parts | answers | model | none
  parts:
    - title: About the report
      stages: [Scope, Handover, Requirements]
    - title: Designs
      stages: [Designs]
      repeat:
        title: "{kind}" # "File export", not "File export (c1)"
        display: hub # outline | hub
    - title: Your choice
      stages: [Comparison]
```

| Key              | What it does                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `style`          | `outline` (default): the route outline. `none`: no outline; the question is in one column.                                                                                                                                                                                                                                                                                                                                      |
| `progress`       | The text above the question. `parts` (default): the part and the design, "Designs · File export (c1)". `answers`: "First question", "1 answer so far", "14 answers so far". `model`: "About 9 questions left", from `progress.remaining` of the intake decision (see below); without it, the text of `parts`. `none`: no text. No setting shows "Step 4 of 7", because that number can change.                                  |
| `parts`          | The parts of the outline, in this order. Each part has a `title` (its own: no two parts can have the same title) and `stages` (a list of the `stage` names of the questions). Each stage must be in exactly one part. A design stays in the part where it was added, also when a question about it has a stage of another part.                                                                                                 |
| `parts[].repeat` | Only on one part: the part that adds the designs. `title` is the name of each design, with `{kind}` (the label from `candidateKinds`) and `{id}` (for example `c1`). The default is `{kind} ({id})`. The name shows in the outline, above the question, in `{design}`, in the options of the model and in the record. Use `{id}` when two designs can have the same kind. `display`: see [The hub](#the-hub-repeatdisplay-hub). |

With `progress: model`, the intake decision can return `progress: {remaining: 9}`: the number of questions that it expects still to ask, with the question on the page. The wizard shows "About 9 questions left", and "Probably the last question" for 1. The number is the estimate of the model: the wizard does not check it. A `progress` that is not a context with a number of 0 or more stops the wizard, as other faults of the result do.

The check gives an error for a stage that is in no part, in two parts, or that no question has; for two parts with the same title; for a second `repeat`; for a `repeat.display` that is not `outline` or `hub`; and for a style or progress that a guided wizard does not have. It gives a warning for another name in braces in `repeat.title`, and for `repeat` on a part that adds no design.

#### The hub: `repeat.display: hub`

With `display: hub` on the part that adds the designs, the question that adds a design (`addCandidate`) is a hub:

- "Added so far": each design so far is a card with its name, its status, the number of answers, how many checks are met, and a Change button. Change goes back to the answer that added the design.
- "Add one more" (or "Add the first one"): the options of the model are cards. A click adds that design. `display: tiles` on the question gives tiles.
- The other answers of the question (for example "No further designs") are the main buttons under the cards.

A changed answer removes all later answers (the model computes a new route from it). With a hub, the page asks first: "This change removes the 5 later answers. It also removes File export (c1)." The user chooses "Change and remove" or "Keep my answers". This is for each question of the wizard, not only for the hub. The same answer as before keeps the later answers, as always.

`display: outline` (the default) shows each design as a group in the outline and the question as usual. The report example (`example-report-delivery.wizard.yaml`) uses the hub.

### trace

`trace` is optional. When it is present, these keys are necessary:

| Key                              | What it is                                                                                                                          |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `inProgressTitle`, `resultTitle` | Texts: the heading of the route outline while the guide runs, and on the result page. Without `trace`, the heading is "Your route". |
| `boundary`                       | Text: a note under the route outline.                                                                                               |
| `gateStates`                     | A map with a text for each of these states: `met`, `mitigated`, `failed`, `unknown`, `waiting`, `skipped`.                          |

`routeReasons` is an optional map of texts. Each key must be a terminal action in `results`.

### routeMap

`routeMap` is optional. When it is present, these keys are necessary:

| Key                                                           | What it is                                                                                              |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `here`                                                        | Text: the mark of the question on the page in the route outline. Without `routeMap`, the mark is "Now". |
| `notApproved`, `empty`, `compared`, `preferred`, `mitigation` | Texts of the result page and the record.                                                                |

Up to version 1.6 the wizard had a route map with six fixed parts. The route outline replaces it. The keys `routeMap.title`, `routeMap.boundary`, `routeMap.nodes` and `mapSection` of a question are not used: they give a warning.

### export

When `export` is present in guided mode, `explicitActions` is necessary. Use `[]` for no extra actions.
The `submit` setting is the same as in form mode: see "Submit" in the form mode part.
The known words and the effect are the same as in form mode: see [export](#export).

### adr

`adr` is optional. When it is present, these keys are necessary:

| Key                                                                                  | What it is                                    |
| ------------------------------------------------------------------------------------ | --------------------------------------------- |
| `scopeBoundary`                                                                      | Text.                                         |
| `decisionContext`, `tradeOffReview`, `deliveryReview`, `governanceReview`, `sources` | Lists of texts, each with at least one entry. |

`routeActions` is an optional map from a terminal action to a list of texts. Each key must be a terminal action in `results`.

## "?" tips

A tip is a short help text behind a "?" button. The user clicks or taps the "?" (or presses Enter or Space on it), and the text floats next to it. Escape, a click outside the tip or its × button closes it. Only one tip is open at a time. Hover does not open a tip, because a touch screen has no hover.

The key `tip` can be in these places:

| Mode   | Place                                               | The "?" is next to                                                                       |
| ------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Guided | `questions.<key>.tip`                               | The title of the question.                                                               |
| Guided | `tip` of a choice in `choices` or `extraChoices`    | The option.                                                                              |
| Guided | `results.<action>.tip`                              | The title of the result.                                                                 |
| Form   | `steps[n].tip`                                      | The title of the step.                                                                   |
| Form   | `steps[n].fields.<path>.tip`                        | The label of the field, the heading of a group or a list, or the column of a row editor. |
| Form   | `steps[n].fields.<path>.choices.<value>.tip`        | The choice, with radio buttons.                                                          |
| Form   | `results.values.<value>.tip`, `results.default.tip` | The title of the result.                                                                 |

The text of a tip can use a small part of Markdown:

| Write                               | To get                                                |
| ----------------------------------- | ----------------------------------------------------- |
| `**words**`                         | Bold words.                                           |
| `*words*` or `_words_`              | Italic words.                                         |
| Lines that start with `- ` or `1. ` | A list.                                               |
| A new line                          | A line break. An empty line starts a new paragraph.   |
| `[words](https://example.com/page)` | A link. An address alone (`https://…`) is a link too. |
| `\*`                                | A star that is not a mark.                            |

A link must start with `https://`, `http://` or `mailto:`. Another address gives a warning, and the tip shows only the words. A link opens in a new tab. In a sandboxed frame that cannot open a new tab (Microsoft Teams, a SharePoint web part with `sandbox="allow-scripts"`), the tip shows the address and a Copy button.

The tip floats below or above the thing it explains, and it does not cover it. A screen reader reads the tip when it opens. The tips do not go into the record, and print does not show them.

Use a block text in YAML for a tip with more than one line:

```yaml
questions:
  trusted-beneficiary:
    title: Is the payee on a list of trusted beneficiaries of the payer?
    tip: |
      A payment to a trusted beneficiary is exempt.
      **SCA** is applied when the payer creates or changes the list.
```

```yaml
steps:
  - input: Loan request
    fields:
      rate: { label: Yearly interest rate, tip: "Write **0.041** for 4.1 %." }
```

## Glossary

The top-level key `glossary` (both modes) is a map from a term to what it means. The page marks a term with a dotted line the first time it is on a page. A click, a tap, Enter or Space on the term opens a tip with the term, its meaning and its source. The tip works as a ["?" tip](#-tips).

```yaml
glossary:
  payee: The person or company that is to get the money of the payment.
  trusted beneficiaries:
    text: A list of payees that the payer made or confirmed before.
    source: Art. 13 of Regulation (EU) 2018/389
    also: [trusted beneficiary]
```

An entry is a text, or a map with these keys:

| Key      | What it does                                                                                |
| -------- | ------------------------------------------------------------------------------------------- |
| `text`   | Necessary. What the term means. It can use the small part of Markdown.                      |
| `source` | Where the meaning comes from. The tip shows "Glossary · " and the source under the meaning. |
| `also`   | A list of other forms of the term that are marked too, for example the singular.            |

Rules:

- A term matches without regard to case, and only as a whole word: `payee` does not mark "payees". Put that form in `also`.
- A longer term wins over a shorter one: "trusted beneficiaries" before "beneficiaries".
- A term or another form can be in the glossary only once. Two entries with the same word give an error.
- The page marks the terms in titles and help texts: the title of a question, a step or a result, the
  texts of "Why we ask", "Before you answer" and the details, the intro, the help of a field and the
  message of a result. It does not mark the words of a choice, a label of a field, a link or a tip.

## Blocks on a page

`blocks` is a list of blocks on a step of a form or on a guided question. The blocks show in the order of the list. Each block has one of these keys:

| Key       | Where      | What it shows                                                                                                                                       | More keys                                                                                                     |
| --------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `section` | Form steps | A heading. The fields in `fields` come under it.                                                                                                    | `fields`: the fields of the section, by name.                                                                 |
| `note`    | Both       | A short text in a box with an icon.                                                                                                                 | `tone`: `info` (default, blue), `caution` (amber) or `positive` (green).                                      |
| `text`    | Both       | A text on the page.                                                                                                                                 |                                                                                                               |
| `quote`   | Both       | A quote, for example from the policy that the wizard follows.                                                                                       | `source`: where the quote comes from. It shows under the quote.                                               |
| `picture` | Both       | A picture file next to the sidecar, for example a process drawing. See [Pictures and a logo](#pictures-and-a-logo-picture-looklogo-and-icon-files). | `alt` (necessary): what the picture shows, for people who cannot see it. `caption`: a line under the picture. |

On a guided question, each block can have `place`: `above` (default) puts it above the options, `below` puts it below them. A question has no sections: it shows its options.

On a form step, each block can have `showIf`: the block shows only while the condition is true. A section that is hidden hides its fields too. See [Show a field only when it applies](#show-a-field-only-when-it-applies-showif).

The texts of `note`, `text` and `quote` can use [Markdown](#markdown-in-help-texts), and the [glossary](#glossary) marks its terms in them.

The fields of a section:

- A section takes fields of the first level of the input, for example `monthly income` or `address` (a group with its fields). A nested field such as `address.city` is an error: name the group.
- For an input without fields, use `value`. On a step with `inputs`, a name starts with the name of the input: `Applicant.monthly income`, or `Amount` for an input without fields.
- With `only`, a section can take only the fields that `only` lists.
- A field is in one section only. The check reports an error for a field in two sections.
- The fields that no section names come after the blocks, in model order. So a step can have sections for some fields and leave the rest as they are.

A section changes only where a field is on the page. The values, the checks of the engine, the record and the Submit message stay the same.

```yaml
steps:
  - input: Applicant
    title: The applicant
    blocks:
      - note: Use the numbers of the **signed** loan request.
        tone: caution
      - section: Money
        fields: [monthly income, credit score]
      - quote: A loan must fit the income of the applicant.
        source: Lending policy, section 4.2
      - section: About you
        fields: [age]
    # "employment" is in no section: it comes after the blocks

questions:
  personal-data:
    # ...
    blocks:
      - quote: Personal data means any information relating to an identified or identifiable natural person.
        source: GDPR, Article 4(1)
      - note: Not sure? Ask the data protection officer.
        place: below
```

## Pictures and a logo: `picture`, `look.logo` and icon files

A wizard can show picture files that are next to the sidecar: a logo above the title, a picture block on a page, and an icon of a choice that is a file and not a built-in icon.

```yaml
look:
  logo: logo.svg # or {file: logo.svg, alt: Example Bank}
steps:
  - input: Applicant
    blocks:
      - picture: images/process.png
        alt: The loan process in four steps, from the request to the answer
        caption: How we decide on a loan
    fields:
      employment:
        display: tiles
        choices:
          Employed: { label: Employed, icon: icons/office.svg }
```

- A file name is a path from the folder of the sidecar: `logo.svg` or `images/logo.svg`. No drive, no address, no `..` and no `\`. A link that leads out of the folder is refused.
- The files can be PNG, SVG, JPEG, WebP or GIF, at most 512 KB each and 2 MB together. The build looks at the content too: a file whose content is not the kind of its extension is refused.
- The build puts each file into the HTML file as a data address. So the wizard still needs no network and no other files. A larger picture makes the file larger by about a third more than the picture.
- `look.logo` shows 32 pixels high, at most 160 pixels wide, above the title. Without `alt` it is decoration, and a screen reader skips it. Give `alt` when the logo says something that the title does not, for example the name of the company.
- A `picture` block shows the picture as wide as the page or less, at most 480 pixels high. `alt` is necessary.
- An icon that is a file shows at the size of a built-in icon in that display, with the same place. Use a square picture.
- The Wizard view of the workbench reads the files from the folder of the model, also in a chat app (ChatGPT or Claude). A file that cannot be used shows as its file name in a box. The built file has the pictures.
- The decision record and the Submit message do not contain the pictures.

## Show a field only when it applies: `showIf`

A field of a form step (`steps[].fields.<field>.showIf`) and a block of a form step (`steps[].blocks[].showIf`) can have a condition in FEEL. The field or the block shows only while the condition is `true`. When the condition is `false` or `null` (for example because an answer is not given yet), it is hidden.

```yaml
steps:
  - input: Applicant
    fields:
      years in business:
        unit: years
        showIf: employment = "Self-employed"
    blocks:
      - note: Use the numbers of your last tax return, not of this year.
        tone: caution
        showIf: employment = "Self-employed"
```

The names in a condition:

- Each input of the decision, by its name: `Applicant.employment = "Self-employed"`, `Loan request.amount > 100000`.
- In the condition of a field: the fields of the same input alone, `employment`. In a list, also the fields of the same item: `mileage > 10000` for a field of a vehicle.
- In the condition of a block: on a step with one input, the fields of that input alone. On a step with `inputs`, the inputs only.
- A name of a field wins over the name of an input.

A condition reads the answers as the user gives them. A number field is a number. A date is a text such as `"2026-03-01"`: compare it with another text in the same form (`start date >= "2026-01-01"`), or use `date(start date)`. A field with no answer is null, so `monthly income = null` is true until the user gives the income.

The rules of a hidden field:

- A condition only shows or hides. It never sets a value, and it never reads a decision.
- A hidden field sends null to the model: it is not given. The record, the Submit message and "Your answers" do not show it. The value that the user typed stays, so the field has it again when it shows again.
- `required` counts only while the field shows.
- `value.showIf` on an input with fields hides the whole input: on each of its pages (with `only`), also its fields in sections.
- A hidden field (or input) reads as null for each condition. So a field whose condition names a hidden field is hidden too, when its condition is not true with null. The order of the fields on the pages does not matter.
- Do not let two conditions read each other (`a` shows when `b` is empty, `b` shows when `a` is empty): then both fields are hidden.
- The model must work when a hidden field is null. Test the model with the field empty.

The check reads each condition with the engine: a text that is not FEEL, a name that is not an answer and a field that the input does not have are errors. A rename in the model changes the names of the inputs in a condition, and the fields of the input (or of the list item) that it names alone.

## Markdown in help texts

These texts can use the same small part of Markdown as a tip (bold, italic, lists, line breaks and links):

| Mode   | Texts                                                                                                                                                                                                                                                                                                        |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Guided | `presentation.intro`; `why.matters` and `why.strategy`; `help` and `helpByGate`; `guidance.consider` and `guidance.example`; `comparisonGuidance`; `check`, `evidence` and `conditions` of `gateGuidance`; `recoveryGuidance`; `next` of a result; `results.reasons`; `note`, `text` and `quote` of a block. |
| Form   | `presentation.intro`; `intro` of a step; `help` of a field; `message` of a result value; `note`, `text` and `quote` of a block.                                                                                                                                                                              |

A list item, a condition and a point to consider are one line: they can have bold, italic and links, but no list. A title, a label and the words of a choice do not use Markdown. The check gives a warning for a link that does not open in a help text, as for a tip.

## How choices show: `display` and `icon`

The key `display` sets how the choices of a guided question, or the allowed values of a form field, show on the page. The answer is the same with each display: only the look changes.

```yaml
# guided mode
questions:
  channel:
    display: tiles # list | cards | tiles | chips | segments | dropdown
    choices:
      contactless: { label: Contactless at a point of sale, icon: contactless }
      remote: { label: Remote, icon: globe }
  trusted:
    display: segments
# form mode
steps:
  - input: Applicant
    fields:
      employment:
        display: chips
        choices:
          Employed: { label: Employed, icon: building }
```

| Display          | How it looks                                                                    | For                                                                           |
| ---------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `list` (default) | One row for each choice, with its description.                                  | Every question and field.                                                     |
| `cards`          | A grid of cards: the icon, the label and the description.                       | Choices that need a description, or 3 to 9 choices of the same weight.        |
| `tiles`          | Square tiles with a large icon above the label.                                 | 2 to 8 choices that an icon makes easy to see.                                |
| `chips`          | Small pills in a line that wraps. No description.                               | Short labels; also the options of a question with more answers.               |
| `segments`       | One bar with the choices side by side. No description, no icon, no tip.         | 2 to 4 short choices (24 characters or fewer), one answer: Yes, No, Not sure. |
| `dropdown`       | A list box, with a Next button in guided mode. No description, no icon, no tip. | Many choices, one answer.                                                     |

- A display that does not fit the choices falls back to `list`, as a `widget` does. The check gives a warning when it can see this before the wizard runs: tiles with more than 8 choices, segments with long labels, segments or a dropdown on a question with more answers.
- A guided question with `control: multiple-or-exclusive` uses the display for the options of the model (`list`, `cards`, `tiles` or `chips`). The other answers (the fixed choices) stay rows.
- In a form, `display` is for a field with allowed values (not a list). It wins over `widget`: `dropdown` is a list box, the other displays are radio buttons with another look. In a row of a table (a list shown as rows), a field always has a list box.
- The keyboard works as before: Tab goes to the choices, and the arrow keys move between them (also Left and Right).
- With `segments` and `dropdown` the check warns about a `tip`, an `icon` or a `description` of a choice: the display has no room for them. With `chips` it warns about a `description`.

An `icon` is the name of a built-in line icon, or a picture file next to the sidecar (see [Pictures and a logo](#pictures-and-a-logo-picture-looklogo-and-icon-files)). The built-in icons are in the wizard file: no icon files and no network. The icon shows before the label in `list` and `chips`, above it in `cards` and larger in `tiles`. Another name is an error. The icons are:

`person`, `team`, `id-card`, `building`, `bank`, `home`, `store`, `location`, `globe`, `card`, `contactless`, `banknote`, `coins`, `transfer`, `receipt`, `percent`, `tag`, `chart`, `trend-up`, `trend-down`, `phone`, `laptop`, `kiosk`, `mail`, `chat`, `link`, `cloud`, `database`, `robot`, `upload`, `lock`, `unlock`, `shield`, `shield-check`, `key`, `eye`, `search`, `scale`, `clipboard`, `check-circle`, `cross-circle`, `question-circle`, `alert`, `warning`, `ban`, `flag`, `document`, `folder`, `calendar`, `lightning`, `truck`, `car`, `heart`, `leaf`, `sliders`, `chevron`, `back`, `check`, `cross`, `question`, `dash`, `clock`, `wrench`, `plus`, `copy`, `download`, `print`, `restart`, `info`, `star`, `up`, `down`, `trash`, `wand`, `text`, `send`.

## Where the help goes: `look.help`

The key `look.help` sets where the longer help goes. The texts are the same; only their place changes.

```yaml
look:
  help: tips # inline (default) | tips | panel
```

| Value              | Guided mode                                                                                                                                                                                                                                                              | Form mode                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inline` (default) | "Why we ask", "Before you answer" and the lenses are in the card, above the choices. The details are in a closed section under the choices.                                                                                                                              | The help of a field is under the field.                                                                                                           |
| `tips`             | "Why we ask" and its source go into the "?" tip of the title, after the `tip` of the question. The card keeps "Before you answer", the lenses, the choices and the details.                                                                                              | The help of a field, a group or a list goes into its "?" tip, before its `tip`. A format hint (for example "Write a date") stays under the field. |
| `panel`            | In a wizard that is 1280 pixels wide or more, "Why we ask", "Before you answer", the lenses and the details are in a panel at the right of the card, and the page is wider. The card keeps the title and the choices. On a narrower screen the page is as with `inline`. | Not for forms: the check gives a warning, and the page is as with `inline`.                                                                       |

The glossary does not mark terms in a tip. With `tips`, the terms in "Why we ask" are not marked.

The column of a row editor (a list shown as a table) has no room for help text. Its "?" tip shows the help of the field and its `tip`, with each value of `look.help`.

## The theme and the density: `look.theme`, `look.density`

The keys `look.theme` and `look.density` set the colours, the corners, the font and the room around the questions. All keys are optional. Without them, the wizard has the Nordic light look.

```yaml
look:
  density: compact # comfortable (default) | compact
  theme:
    mode: auto # light (default) | dark | auto
    accent: "#2E7D4F" # in quotes: in YAML, # starts a comment
    surface: white # sand (default) | white
    corners: 12 # 0 to 16 pixels, default 8
    font: Segoe UI, Arial # names split by commas, or a list
```

| Key       | What it does                                                                                                                                                                                                                                                                                                                                                                                         |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mode`    | `light` (default) or `dark`. `auto` follows the light or dark setting of the system of the user, and changes when that setting changes. A printed record is always light.                                                                                                                                                                                                                            |
| `accent`  | The colour of the main button, the links, the focus ring and the selected option, as `#RRGGBB` (or `#RGB`). The wizard makes the darker shade and the light tints from it, and a lighter text colour for dark mode. White text is on the main button, so the contrast of white on the accent must be 4.5 to 1 or more (WCAG AA). The check refuses a lighter colour and gives the contrast it found. |
| `surface` | The page behind the card: `sand` (default, a warm light grey) or `white`. In dark mode, `white` makes the page the same colour as the card.                                                                                                                                                                                                                                                          |
| `corners` | The radius of the card corners in pixels, a whole number from 0 (square) to 16. Default 8. Boxes, options and buttons get three quarters of it, fields and small controls half.                                                                                                                                                                                                                      |
| `font`    | Font names, split by commas, or a list of font names, that the page uses before its default fonts (Inter, the system font). The file does not contain font files: the font must be on the computer of the user, else the next name or the default is used. A name can have letters, digits, spaces, hyphens and underscores.                                                                         |
| `density` | `compact` gives less room around the questions and the fields: lower options, buttons and fields, and smaller gaps. Good for a long form or for a user who knows the subject. Touch targets stay 36 pixels or more.                                                                                                                                                                                  |

The built file has no style text that it makes while it runs: the page puts the colours, the corners and the font as CSS variables on the wizard when it starts, which the content security policy of the file allows. The page behind the wizard (`html` and `body`) follows the surface and the mode in the style of the file.

## The fields of a step: `look.fields`

Form mode. The key `look.fields` sets how the fields of a step are put in the card.

```yaml
look:
  fields: single # columns (default) | single
```

| Value               | What it does                                                                                                                                                                                                                                                                                   |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `columns` (default) | Short fields are two in a row when the card is wide enough: a number, a date, a time, yes or no and a choice list from a card of about 490 pixels; a one-line text from a card of 700 pixels. A field with more content (options as cards, a text area, a list, a group) has a row of its own. |
| `single`            | Each field has a row of its own. A short field is at most 560 pixels wide.                                                                                                                                                                                                                     |

In a guided wizard the check gives a warning: a guided wizard has one question on each page.

## Narrow wizards

The wizard measures its own width, not the width of the screen. In a frame this is the width of the frame: a SharePoint column, the Teams meeting panel or the preview of the workbench. There are four width classes:

| Width of the wizard  | Typical place                                                                          |
| -------------------- | -------------------------------------------------------------------------------------- |
| 1080 pixels or more  | A browser, a full-width SharePoint section, a Teams tab on a large screen.             |
| 720 to 1079 pixels   | A SharePoint two-thirds column, a Teams tab on a laptop.                               |
| 480 to 719 pixels    | A SharePoint two-column section, a tablet held upright.                                |
| Less than 480 pixels | Teams on a phone, the Teams meeting panel (280 pixels), a SharePoint one-third column. |

In a wizard less than 480 pixels wide, the navigation of the card layout is one button above the card, for each `navigation.style` except `none`. The button shows where the user is: the step and "Step 4 of 5" with a small bar of the steps (form), or the part and the number of answers (guided). It opens the outline from the bottom of the screen. A row in it goes back to that step or answer, and closes it. The route dialog of the focus layout also comes from the bottom. The document layout keeps its rows: they are the page.

## The layout: `look.layout`

The key `look.layout` sets how the page is laid out. The questions, the answers, the record and the Submit message are the same in each layout.

```yaml
look:
  layout: focus # card (default) | focus | document | conversation
```

| Value            | Guided mode                                                                                                                                                                                                                                                                                    | Form mode                                                                                                                                                                                                                                                                                                                                                                                                                                                         | For                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `card` (default) | A card, with the route outline at the left on a screen of 960 pixels or more.                                                                                                                                                                                                                  | A card, with the steps as tabs, columns, tiles or an outline at the left (`navigation.style`).                                                                                                                                                                                                                                                                                                                                                                    | Most wizards.                                                                                 |
| `focus`          | One question, large, in the middle. The route is behind a button in the header ("Your route · 3 answers"): the button opens the route in a dialog at the left. "Why we ask", "Before you answer" and the lenses go into the closed section under the choices, with the details.                | One step, large, in the middle. The button in the header opens the outline of the steps (with `overview`, the tiles stay).                                                                                                                                                                                                                                                                                                                                        | Phones, tablets and kiosks.                                                                   |
| `document`       | All parts of the route, one below the other, on one long page. A part that is done is one line with its answers in short; a click opens it, and an answer in it goes back to its question. The part of the question is open, and the question card is in it. The result comes after the parts. | All steps on one long page, up to 1120 pixels wide. A step that is done is a row with its title, what was entered and "Change"; a click goes back to it. In a wizard less than 720 pixels wide, what was entered is under the title. The step where the user is holds the card. Each step that follows is a row with its title and what it needs (its `intro`, or the names of its fields, in two lines at most); `navigation.style: none` takes these rows away. | Forms that people print, or read from top to bottom.                                          |
| `conversation`   | The questions and the answers so far are a log, as in a chat: each question is a bubble at the left with its part, and each answer is a bubble at the right with "Change". The question card comes after the log. "Change" goes back to that question, as an answer in the outline does.       | Not for forms: a form shows as with `card`, and the check gives a warning.                                                                                                                                                                                                                                                                                                                                                                                        | Short guided routes that the user answers in one go, for example in a chat app or on a phone. |

Rules:

- `navigation.style: none` takes the route button away in the focus layout.
- The document layout shows all parts in the page. In a form, `navigation.style: none` takes away the lines of the steps to come: the page shows the steps that are done and the card. The other styles have no effect there, and in a guided wizard `navigation.style` has no effect. The check gives a warning for a style that has no effect. `navigation.progress` still sets the line above the title.
- The help panel (`look.help: panel`) is only for the card layout. With `focus`, `document` or `conversation`, the check gives a warning, and the help is in the page, as with `inline`.
- The conversation layout has no outline: the log takes its place. `navigation.style` has no effect there, and the check gives a warning when it is set. `navigation.progress` still sets the line above the title. An answer that the model has not used yet (after Back, until the same answer comes again) is not in the log.
- The dialog of the route is a `<dialog>` element: Escape closes it, and the focus goes back to the button. A sandboxed frame allows it (it is not one of the dialogs that need `allow-modals`).
- A printed page has no buttons. In the document layout the parts that are done print as lines, with their answers in short.

## Sidecars in the workbench

- The Wizard view can make a first sidecar from the model: a form sidecar, or a guided sidecar when the model has an intake decision.
- Above the sidecar, `Look` shows the keys of `look` as buttons and fields: the layout, the help, the density, the fields (form), the theme and the logo. It also shows `language`, `navigation.style` and `navigation.progress` (the group Navigation: the choices fit the mode and the layout), and the Print button (`print` in `export.explicitActions`). A change goes into the sidecar text, and the preview shows it. A default value is not written.
- When you rename an element in the model, the workbench also changes the name in the sidecar text.
- Copilot changes the sidecar only through a proposal: the full text in `sidecar`, or the operations `set_sidecar` and `remove_sidecar`. See [copilot-actions.md](copilot-actions.md).
