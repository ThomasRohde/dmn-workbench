/**
 * The sidecar format as data: which keys can stand where, what each key does, which values it
 * takes, and where a key or value is a name from the DMN model. The editor uses it for completion
 * and help, and the agent gets it as a short reference. The source is packages/wizard/README.md
 * and the checks in packages/wizard/src/validate.ts.
 */

import { CHOICE_DISPLAYS as WIZARD_DISPLAYS, DEFAULT_LABELS, ICON_NAMES, LABELS_THAT_CAN_BE_EMPTY, LANGUAGES } from '@dmn-workbench/wizard';

/** A place where the format refers to the model (or to another part of the sidecar) by name. */
export type Ref =
  | 'decision'      // name of a decision
  | 'input'         // name of an input data element
  | 'field'         // field path of the input of this step
  | 'allowedValue'  // a permitted value of this field
  | 'resultValue'   // a value that the answered decision can give
  | 'questionKey'   // key of a question that the model asks
  | 'action'        // terminal action of the intake decision
  | 'gate'          // ID of a check
  | 'candidateKind' // kind of a design
  | 'label';        // key of a built-in word

export interface KeyNode {
  doc: string;
  /** The value is a map with these keys. */
  keys?: Record<string, KeyNode>;
  /** The value is a map with free keys (for example one entry for each field). */
  each?: KeyNode;
  /** What the free keys are. */
  eachRef?: Ref;
  /** The value is a list with entries of this kind. */
  item?: KeyNode;
  /** The value is one of these texts. */
  values?: string[];
  /** The values are offered, and other texts are allowed too: an icon (a built-in name or a picture file), a language (da-DK counts as da). */
  openValues?: boolean;
  /** The value is a name from the model. */
  ref?: Ref;
  /** Needed in guided mode. */
  required?: boolean;
  kind?: 'text' | 'map' | 'list' | 'boolean' | 'number' | 'any';
  /** Keys that cannot stand next to this key: completion does not offer it when one of them is there. */
  notWith?: string[];
}

const text = (doc: string, more: Partial<KeyNode> = {}): KeyNode => ({ doc, kind: 'text', ...more });
const need = (doc: string, more: Partial<KeyNode> = {}): KeyNode => ({ doc, kind: 'text', required: true, ...more });
const map = (doc: string, keys: Record<string, KeyNode>, more: Partial<KeyNode> = {}): KeyNode => ({ doc, kind: 'map', keys, ...more });

export const WIDGETS = ['radio', 'select', 'toggle', 'textarea', 'number', 'text', 'date'];
export const CHOICE_DISPLAYS: string[] = [...WIZARD_DISPLAYS];
const DISPLAY_DOC = 'list (default): rows. cards: a grid of cards. tiles: squares with a large icon, for 2 to 8 choices. chips: small pills. segments: one bar, for 2 to 4 short choices and one answer. dropdown: a list box, for one answer. A display that does not fit shows as list.';
const iconNode: KeyNode = text('The name of a built-in line icon, for example globe or card, or a picture file next to the sidecar, for example icons/team.svg (PNG, SVG, JPEG, WebP or GIF; the build puts it into the HTML file). It shows with the displays list, cards, tiles and chips.', { values: ICON_NAMES, openValues: true });
export const TONES = ['positive', 'caution', 'negative', 'neutral'];
export const RECORD_SECTIONS = ['result', 'reasons', 'inputs', 'problems'];
export const EXPORT_ACTIONS = ['print', 'download-markdown', 'copy', 'submit', 'copy-confluence'];
/** The built-in words that `labels` can change: the keys of the English word list of the wizard. */
export const LABEL_KEYS: string[] = Object.keys(DEFAULT_LABELS);

const schemaVersion: KeyNode = { doc: 'The version of the sidecar format. Always the number 1, without quotes.', values: ['1'], kind: 'number' };
const mode: KeyNode = text('guided or form. Not needed: a sidecar with "model.intakeDecision" is guided, every other sidecar is form.', { values: ['form', 'guided'] });
const contentVersion = text('Your own version of the wording, for example \'1.2\'. It goes into the record.');
const language: KeyNode = text('The language of the built-in words (Next, Back, Copy record, ...). Default: en. Words in "labels" still win. Dates and numbers follow the system of the user.', { values: Object.keys(LANGUAGES), openValues: true });
const labels: KeyNode = { doc: 'Other words for the built-in buttons and headings, for example "next: Continue".', kind: 'map', each: text('The word to show.'), eachRef: 'label' };
const exportNode = (required: boolean) => map('Which export buttons the result page shows next to "Copy record".', {
  explicitActions: { doc: 'The list of export actions. Use [] for none. "submit" adds a Submit button and needs the "submit" key below. "copy-confluence" adds "Copy for Confluence": the record as a table, for a Confluence page.', kind: 'list', required, item: text('One export action.', { values: EXPORT_ACTIONS }) },
  submit: map('For a wizard that runs inside another page: the Submit button sends the result to that page (postMessage), and the page saves it. Needs "submit" in explicitActions.', {
    targetOrigin: need('The origin of the page that embeds the wizard, for example https://example.sharepoint.com (no path after the host). Use \'*\' for any page.'),
    label: text('The text of the button. Default: Submit.'),
    timeoutMs: { doc: 'How long the wizard waits for the answer of the page, in milliseconds: a whole number from 1000 to 600000. Default 15000. After that time the wizard says that the page did not answer.', kind: 'number' },
  }),
});

/** The text of a "?" tip. The same words for each place that can have one. */
const tipNode = (where: string): KeyNode => text(`A "?" tip ${where}. It opens on a click and floats next to it. Markdown: **bold**, *italic*, lists (- or 1.), line breaks and links [words](https://…).`);

/** A condition in FEEL that shows a field or a block of a form. */
const SHOW_IF = (what: string): KeyNode =>
  text(`${what} shows only while this FEEL condition is true, for example employment = "Self-employed". It can name the inputs (Applicant.employment) and the fields of the same input or list item (employment). A hidden field sends null to the model, and "required" counts only while it shows.`);

/** The blocks of a page. Each block has one kind key; the other kind keys cannot stand next to it. */
const MARKDOWN = 'Markdown: **bold**, *italic*, lists (- or 1.), line breaks and links [words](https://…).';
const blocksNode = (form: boolean): KeyNode => {
  const kinds = form ? ['section', 'note', 'text', 'quote', 'picture'] : ['note', 'text', 'quote', 'picture'];
  const others = (...own: string[]) => kinds.filter((k) => !own.includes(k));
  return {
    doc: form
      ? 'Sections, notes, texts, quotes and pictures on the step, in order. A section is a heading with fields. The fields that no section names come after the blocks.'
      : 'Notes, texts, quotes and pictures on the page of the question, above the options (default) or below them ("place").',
    kind: 'list',
    item: map(`One block. It has one of the keys ${kinds.join(', ')}.`, {
      ...(form
        ? {
            section: text('The heading of a section. The fields in "fields" come under it.', { notWith: others('section') }),
            fields: {
              doc: 'The fields of the section, by name: fields of the first level of the input ("value" for an input without fields). On a step with "inputs", the name starts with the name of the input. A field is in one section only.',
              kind: 'list', item: text('The name of a field of this step.', { ref: 'field' }), notWith: others('section'),
            } satisfies KeyNode,
          }
        : {}),
      note: text(`A short text in a box. ${MARKDOWN}`, { notWith: others('note') }),
      tone: text('The look of the note: info (default), caution or positive.', { values: ['info', 'caution', 'positive'], notWith: others('note') }),
      text: text(`A text on the page. ${MARKDOWN}`, { notWith: others('text') }),
      quote: text(`A quote, for example from the policy. ${MARKDOWN}`, { notWith: others('quote') }),
      source: text('Where the quote comes from, for example a law and its article.', { notWith: others('quote') }),
      picture: text('A picture file next to the sidecar, for example images/process.png: PNG, SVG, JPEG, WebP or GIF, at most 512 KB. The build puts it into the HTML file.', { notWith: others('picture') }),
      alt: text('Necessary for a picture: a short text that says what the picture shows, for people who cannot see it.', { notWith: others('picture') }),
      caption: text('A line under the picture.', { notWith: others('picture') }),
      ...(form ? { showIf: SHOW_IF('The block') } : { place: text('above (default): over the options. below: under the options.', { values: ['above', 'below'] }) }),
    }),
  };
};

const glossary: KeyNode = {
  doc: 'Terms and what they mean. The page marks a term with a dotted line the first time it is on a page, and a click shows the meaning. A term matches in any case, as a whole word.',
  kind: 'map',
  each: {
    doc: 'What the term means: a text, or a map with "text", "source" and "also".', kind: 'any',
    keys: {
      text: need('What the term means. Markdown: **bold**, *italic*, lists (- or 1.), line breaks and links [words](https://…).'),
      source: text('Where the meaning comes from, for example a law and its article. It shows under the meaning.'),
      also: { doc: 'Other forms of the term that are marked too, for example the singular.', kind: 'list', item: text('One other form of the term.') },
    },
  },
};

/** The key `look`: how the page looks. */
const look = (guided: boolean): KeyNode =>
  map('How the page looks. All keys are optional.', {
    layout: guided
      ? text('How the page is laid out. card (default): a card, with the route as navigation.style says (board, band, outline or none). focus: one question, large, in the middle; the route is behind a button in the header (for phones and kiosks); the help is under the answers, in the disclosure. document: all parts of the route on one long page; a part that is done is one line, and the question is in its part (for people who print the page). conversation: the answers so far as a log, as in a chat (the question at the left, the answer at the right, with Change), and the question after them; for short routes. The help panel (help: panel) is only for card.', { values: ['card', 'focus', 'document', 'conversation'] })
      : text('How the page is laid out. card (default): a card, with the steps as navigation.style says (tabs, columns, overview, outline or none). focus: one step, large, in the middle; the outline of the steps is behind a button in the header (for phones and kiosks). document: all steps on one long page; a step that is done is one line with what was entered, and a click goes back to it (for forms that people print).', { values: ['card', 'focus', 'document'] }),
    help: guided
      ? text('Where the help of a question goes. inline (default): in the card. tips: "Why we ask" and its source go into the "?" tip of the title. panel: "Why we ask", "Before you answer", the lenses and the details are in a panel at the right of the card when the wizard is 1280 pixels wide or more; a narrower wizard shows them as inline.', { values: ['inline', 'tips', 'panel'] })
      : text('Where the help of a field goes. inline (default): under the field. tips: the help text of a field, a group or a list goes into its "?" tip; a format hint stays under the field.', { values: ['inline', 'tips'] }),
    density: text('How much room there is around the questions and the fields. comfortable (default) or compact.', { values: ['comfortable', 'compact'] }),
    ...(guided ? {} : { fields: text('How the fields of a step are put. columns (default): short fields (a number, a date, yes or no, a short choice list, a one-line text) are two in a row when the card is wide enough. single: each field has a row of its own.', { values: ['columns', 'single'] }) }),
    buttons: text('Where the buttons of the result page are: Back, Copy, Download, Print, Submit and "Copy for Confluence". bar (default): in a bar at the bottom of the window, which stays in view when the user scrolls. top: under the result, above the reasons and the details, so that the user sees them at once. end: at the end of the page, after the details.', { values: ['bar', 'top', 'end'] }),
    theme: map('The colours, the corners and the font. All keys are optional.', {
      mode: text('light (default), dark, or auto: auto follows the light or dark setting of the system of the user. A printed record is always light.', { values: ['light', 'dark', 'auto'] }),
      accent: text('The colour of the main button, the links and the selected option, as "#RRGGBB" or "#RGB" in quotes (in YAML, # starts a comment). White text on it must have a contrast of 4.5 to 1 or more, so use a dark or middle colour. The light and dark tints are made from it.'),
      surface: text('The page behind the card. sand (default) or white.', { values: ['sand', 'white'] }),
      corners: { doc: 'The radius of the card corners in pixels: a whole number from 0 (square) to 16. Default 8. Boxes and fields get three quarters and half of it.', kind: 'number' },
      font: { doc: 'Font names, split by commas, or a list of font names, to use before the default fonts. For example: Segoe UI, Arial. The font must be on the computer of the user: the file does not contain fonts.', kind: 'any' },
    }),
    logo: {
      doc: 'A logo above the title: a picture file next to the sidecar, for example logo.svg (PNG, SVG, JPEG, WebP or GIF, at most 512 KB), or a map with "file" and "alt". The build puts it into the HTML file. It shows 32 pixels high.',
      kind: 'any',
      keys: {
        file: need('The picture file of the logo, next to the sidecar, for example logo.svg.'),
        alt: text('What the logo says, for people who cannot see it, for example the name of the company. Without it, the logo is decoration.'),
      },
    },
  });

const resultCopy = (doc: string) => map(doc, {
  tip: tipNode('next to the title of this result'),
  tone: text('The colour of the result: positive (green), caution (amber), negative (red) or neutral.', { values: TONES }),
  title: text('The heading for this result. Default: the value itself.'),
  message: text('One or two sentences under the heading that say what to do now.'),
});

export const FORM_SCHEMA: KeyNode = map('A form mode sidecar. The model gives the steps, the fields and the result. This file only adds wording and look. Every key is optional.', {
  schemaVersion, mode, contentVersion,
  model: map('Which model and which decision this wizard is for.', {
    file: text('The file name of the DMN model, without a folder. It must be the model next to this file.'),
    decision: text('The decision that the wizard answers. Default: the top decision of the model.', { ref: 'decision' }),
    version: text('Your version of the model, for the record.'),
    specification: text('The DMN version, for example \'OMG DMN 1.6\'. For information only.'),
  }),
  presentation: map('The words at the top of the wizard and on its buttons.', {
    title: text('The title of the wizard. Default: the name of the model.'),
    intro: text('One or two sentences on the first screen that say what the wizard is for. Default: a sentence made from the model.'),
    start: text('The words on the button of the first screen. Default: Start.'),
    disclaimer: text('A short note that says what the answer is and what it is not.'),
    back: text('The word on the Back button.'),
    restart: text('The words on the Start again button.'),
    next: text('The word on the Next button.'),
    showResult: text('The words on the button of the last step. Default: Show result.'),
  }),
  steps: {
    doc: 'The order and the wording of the steps. A step shows one input data element of the model, more of them ("inputs"), or a part of one ("only"). Inputs that are not listed follow in model order, one step for each.',
    kind: 'list',
    item: map('One step (one page of the form).', {
      input: { ...text('The name of the input data element in the model. Each step has "input" or "inputs".', { ref: 'input' }), notWith: ['inputs'] },
      inputs: { doc: 'Names of more input data elements, shown on one step. The field keys then start with the name of the input: Applicant.employment.', kind: 'list', item: text('The name of an input data element.', { ref: 'input' }), notWith: ['input', 'only'] },
      only: { doc: 'With "input": the fields of the input that this step shows, by name. The input can then be on more than one step. Each field must be on one of them.', kind: 'list', item: text('The name of a field of the input.', { ref: 'field' }), notWith: ['inputs'] },
      title: text('The heading of the step. Default: the name of the input.'),
      intro: text('A sentence under the heading.'),
      tip: tipNode('next to the heading of the step'),
      required: { doc: 'true: each field of this step is needed. A field with "required: false" stays optional. Lists and yes/no switches are not included.', kind: 'boolean', values: ['true', 'false'] },
      fields: {
        doc: 'Wording for the fields of this input, by field name. Use dots for nested fields (address.city) and "value" for an input without fields. On a step with "inputs", the key starts with the name of the input (Applicant.address.city, or Applicant for an input without fields).',
        kind: 'map', eachRef: 'field',
        each: map('Wording and look of one field. The type and the permitted values stay in the model.', {
          label: text('The label of the field. Default: the field name as a sentence.'),
          help: text('A hint under the field.'),
          tip: tipNode('next to the label of the field'),
          unit: text('A unit after the field, for example DKK or months.'),
          placeholder: text('An example value that shows in the empty field.'),
          widget: text('How the field looks. Permitted values: radio or select. Yes or no: toggle or radio. Other fields: text, textarea, number or date.', { values: WIDGETS }),
          display: text(`How the permitted values show. It wins over widget. ${DISPLAY_DOC}`, { values: CHOICE_DISPLAYS }),
          choices: {
            doc: 'Labels for the permitted values of the field, by value. Values that are not listed show as they are.', kind: 'map', eachRef: 'allowedValue',
            each: { doc: 'The label for this value, or a map with one or more of "label", "description", "tip" and "icon".', kind: 'any', keys: { label: text('The label for this value.'), description: text('A second line under the label, with radio buttons and the displays list, cards and tiles.'), tip: tipNode('next to this choice. It shows with radio buttons (widget radio) and with the displays list, cards, tiles and chips'), icon: iconNode } },
          },
          item: text('For a list of groups: the label of one item, with field names in braces, for example "{id} · {kind}".'),
          itemName: text('For a list: the word for one item, for example vehicle. Used in "Add a vehicle".'),
          required: { doc: 'true: the step waits while the field is empty. false: the field is marked "optional".', kind: 'boolean', values: ['true', 'false'] },
          showIf: SHOW_IF('The field'),
        }),
      },
      blocks: blocksNode(true),
    }),
  },
  results: map('The wording of the result page.', {
    title: text('The heading of the result page. Default: the name of the decision.'),
    reasonsTitle: text('The heading above the reasons. Default: Why this result.'),
    values: { doc: 'Wording for each result value, by the value as text (Approved, Yes, 42).', kind: 'map', each: resultCopy('Tone, title and message for this result value.'), eachRef: 'resultValue' },
    default: resultCopy('Wording for a result value that has no entry in "values".'),
    headline: { doc: 'For a result that is a group of values: the fields to show large, in this order. The first one is the answer.', kind: 'list', item: text('The name of a field of the result.') },
    why: { doc: 'The decisions to show under "Why", in this order. Default: all decisions behind the result.', kind: 'list', item: text('The name of a decision.', { ref: 'decision' }) },
    fields: { doc: 'Labels for the fields of a result that is a group of values or a list of groups, by field name (amount) or by decision name and field (Payment schedule.amount).', kind: 'map', each: text('The label instead of the field name.') },
    format: {
      doc: 'Number formats, by decision name, or by decision name and field (Payment schedule.amount).', kind: 'map',
      each: map('How the numbers of this decision or field show.', {
        decimals: { doc: 'A fixed number of decimals, 0 to 10.', kind: 'number' },
        unit: text('A unit after the number, for example EUR.'),
      }),
    },
    decisions: {
      doc: 'Labels for the decisions in the list of reasons, by decision name.', kind: 'map', eachRef: 'decision',
      each: map('How this decision shows in the reasons.', {
        label: text('The label instead of the decision name.'),
        hide: { doc: 'true leaves this decision out of the reasons.', kind: 'boolean', values: ['true', 'false'] },
      }),
    },
  }),
  record: map('The record that the user can copy at the end.', {
    title: text('The heading of the record.'),
    sections: { doc: 'Which parts the record has, in this order.', kind: 'list', item: text('One part of the record.', { values: RECORD_SECTIONS }) },
    note: text('A note at the end of the record.'),
  }),
  export: exportNode(false),
  language,
  labels,
  glossary,
  look: look(false),
  navigation: map('How the steps show, and the text "Step 2 of 3". Both keys are optional.', {
    style: text('tabs (default): the steps as tabs above the card, with what was entered. columns: each step is a column, the step on the page is the wide one, and a step that is done shows its answers (for 3 to 6 steps where a later step uses an earlier one). overview: all steps as tiles on a first page, done in any order; "Show the result" is on when each step is done. outline: the steps at the left, with what was entered and the sections of the page. none: no steps; "Your answers so far" is under the card; in the document layout, none takes away the rows of the steps to come. A wizard less than 480 pixels wide has one button that opens the steps from the bottom.', { values: ['tabs', 'columns', 'overview', 'outline', 'none'] }),
    progress: text('steps (default): "Step 2 of 3" above the title of a step. none: no text.', { values: ['steps', 'none'] }),
  }),
});

const why = map('Why the guide asks this.', {
  matters: need('Why this matters for the user.'),
  strategy: need('Which rule, policy or strategy is behind it.'),
});
const bind: KeyNode = map('Where the answer goes in the input of the intake decision.', {
  op: need('set: write the answer to a field. setConstant: write a fixed value. setMapValue (contract basic): write to a map, by the loop item of the question. addCandidate: add a design. setCandidate: write to the current design. setCandidateMapValue: write to a map of the current design, by check ID. The last three are for the contract review.', { values: ['set', 'setConstant', 'setMapValue', 'addCandidate', 'setCandidate', 'setCandidateMapValue'] }),
  field: text('The name of the field to write. A plain name: letters, digits and underscores.'),
  value: { doc: 'The fixed value for setConstant.', kind: 'any' },
  list: text('For addCandidate: always candidates.', { values: ['candidates'] }),
  fields: { doc: 'For addCandidate: always [candidateId, kind].', kind: 'list', item: text('candidateId, then kind.', { values: ['candidateId', 'kind'] }) },
  keyFrom: text('For setMapValue: always question.item. For setCandidateMapValue: always question.gateId.', { values: ['question.item', 'question.gateId'] }),
});
const choice: KeyNode = {
  doc: 'One option: a label, or a map with "label" and more.', kind: 'any',
  keys: {
    label: need('The text of the option.'),
    description: text('A second line under the label. Not with the displays chips, segments and dropdown.'),
    tip: tipNode('next to this option'),
    icon: iconNode,
    value: { doc: 'The value to write instead of the option ID. It can be true, false, a number or text.', kind: 'any' },
    bind: { ...bind, doc: 'A binding for this option only, instead of the binding of the question.' },
  },
};
const question: KeyNode = map('The wording and the control of one question. The key is the question key that the model asks for.', {
  stage: need('The name of the stage this question belongs to. It shows above the title.'),
  title: need('The question, as the user reads it. With the contract review, {design} and {check} become the labels of the design and the check that the question is about. With the contract basic, {item} becomes the label of the loop item.'),
  control: need(
    'single: one option, and the guide goes on at once. multiple-or-exclusive: a list of options from the model to confirm, or one fixed choice. number, date and text: the user writes the answer in a box (a date is written YYYY-MM-DD); the bound value is the number, the date or the text. yesno: the answers Yes and No, bound as true and false. With number, date, text and yesno, other answers such as "Not sure yet" go in extraChoices.',
    { values: ['single', 'multiple-or-exclusive', 'number', 'date', 'text', 'yesno'] },
  ),
  bind: { ...bind, required: true },
  why,
  source: text('The reference for this question, for example a policy and its section.'),
  help: text('Help text in the closed "details" part.'),
  tip: tipNode('next to the title of the question. {design} and {check} work here too'),
  guidance: map('More help in the "details" part.', {
    consider: { doc: 'Points to consider, as a list.', kind: 'list', item: text('One point.') },
    example: text('An example.'),
  }),
  helpByGate: { doc: 'Help text for a check, by check ID. Used when the question is about that check.', kind: 'map', each: text('The help text for this check.'), eachRef: 'gate' },
  displayContext: { doc: 'Extra context to show. Only [comparisonLenses] is possible.', kind: 'list', item: text('comparisonLenses', { values: ['comparisonLenses'] }) },
  comparisonGuidance: { doc: 'A text for each comparison criterion, by criterion.', kind: 'map', each: text('The text for this criterion.') },
  mapLabel: text('The short name of this question in the route outline.'),
  choices: { doc: 'Fixed options, by option ID. They come first.', kind: 'map', each: choice },
  choicesFrom: text('Take options from the model. Always question.optionIds.', { values: ['question.optionIds'] }),
  labelsFrom: text('Where the labels of the model options come from. Needed with choicesFrom. itemLabels is for the contract basic; the others are for the contract review.', { values: ['itemLabels', 'candidateKinds', 'gateLabels', 'candidates'] }),
  extraChoices: { doc: 'Fixed options that come after the options from the model, by option ID.', kind: 'map', each: choice },
  display: text(`How the options show. With multiple-or-exclusive it is the look of the options of the model. With yesno the default is segments. Not used with number, date and text. ${DISPLAY_DOC}`, { values: CHOICE_DISPLAYS }),
  blocks: blocksNode(false),
  unit: text('control: number. The unit after the box, for example EUR or km.'),
  placeholder: text('control: number, date or text. An example in the empty box, for example "Paris, customer visit".'),
  min: { doc: 'control: number: the smallest number. control: date: the first date, written YYYY-MM-DD in quotes.', kind: 'any' },
  max: { doc: 'control: number: the largest number. control: date: the last date, written YYYY-MM-DD in quotes.', kind: 'any' },
  multiline: { doc: 'control: text. true: a box with more lines. The answer can have at most 2000 characters.', kind: 'boolean', values: ['true', 'false'] },
});
const terminal = map('The wording for one result (terminal action) of the model.', {
  title: need('The heading of this result.'),
  next: need('What the user does next.'),
  tip: tipNode('next to the heading of this result'),
});

export const GUIDED_SCHEMA: KeyNode = map('A guided mode sidecar. The intake decision of the model decides what to ask and what the result is. This file has the wording, the controls, the answer bindings and the result texts.', {
  schemaVersion: { ...schemaVersion, required: true }, mode, contentVersion,
  model: map('Which model this guide is for, and which decisions it uses.', {
    contract: text('What the intake decision returns. review (default): designs and checks, with validation and approval fields. basic: only action, question and modelVersion, for any model.', { values: ['review', 'basic'] }),
    file: need('The file name of the DMN model, without a folder.'),
    specification: need('Always \'OMG DMN 1.6\'.', { values: ["'OMG DMN 1.6'"] }),
    version: need('The model version. It must be the same text as "modelVersion" in the result of the intake decision.'),
    intakeDecision: need('The decision that returns the next question or the result. One FEEL expression with one input.', { ref: 'decision' }),
    intakeInput: need('The name of the one input data element of the intake decision.', { ref: 'input' }),
    formalDecision: text('The decision for the formal review that comes after the guide. Not the intake decision. Needed with the contract review.', { ref: 'decision' }),
    formalInputs: { doc: 'The inputs of the formal decision, for information.', kind: 'list', item: text('The name of an input data element.', { ref: 'input' }) },
  }, { required: true }),
  presentation: map('The words at the top of the guide and on its fixed parts. Only the title is needed: the other words come from the language of the wizard.', {
    title: need('The title of the guide.'),
    intro: text('One or two sentences under the title.'),
    disclaimer: text('A short note that says what the answers are and what they are not.'),
    helpDisclosure: text('The words on the closed "details" part. Default: More help.'),
    whyTitle: text('The heading above the reason for a question. Default: Why we ask.'),
    sourceLabel: text('The word before a reference. Default: Source.'),
    conditionsTitle: text('The heading above the conditions. Default: Before you answer.'),
    back: text('The word on the Back button. Default: Back.'),
    restart: text('The words on the Start again button. Default: Start again.'),
  }, { required: true }),
  replay: map('The start value of the intake input.', {
    initial: { doc: 'The value that the intake input starts with. With the contract review it must include "candidates: []". Keys are plain field names.', kind: 'map', required: true, each: { doc: 'A start value.', kind: 'any' } },
  }, { required: true }),
  questions: { doc: 'One entry for each question that the model can ask, by question key.', kind: 'map', required: true, each: question, eachRef: 'questionKey' },
  itemLabels: { doc: 'Contract basic: a label for each loop item (question.item) and each option of the model, by ID.', kind: 'map', each: text('The label for this item.') },
  candidateKinds: { doc: 'The kinds of design, by kind ID, with a label for each.', kind: 'map', each: text('The label for this kind.'), eachRef: 'candidateKind' },
  gateLabels: { doc: 'A label for each check, by check ID. Every check here needs an entry in "gateGuidance" too.', kind: 'map', each: text('The label for this check.'), eachRef: 'gate' },
  gateGuidance: {
    doc: 'The guidance for each check, by check ID. Every check here needs an entry in "gateLabels" too.', kind: 'map', eachRef: 'gate',
    each: map('The guidance for one check.', {
      why: { ...why, required: true },
      check: need('What the user checks.'),
      evidence: need('What the user brings to the review.'),
      source: need('The reference for this check.'),
      conditions: { doc: 'Conditions to read before the answer, as a list.', kind: 'list', item: text('One condition.') },
      recovery: { doc: 'true adds the shared text from "recoveryGuidance" to this check.', kind: 'boolean', values: ['true', 'false'] },
    }),
  },
  recoveryGuidance: map('One shared text for checks with "recovery: true".', {
    check: need('What the user checks.'),
    evidence: need('What the user brings.'),
    source: need('The reference.'),
  }),
  results: {
    doc: 'One entry for each result (terminal action) of the model, with "title" and "next". Also "reasons" and "openItems": texts by code.', kind: 'map', required: true, each: terminal, eachRef: 'action',
    keys: {
      reasons: { doc: 'A text for each reason code or status code of the model.', kind: 'map', each: text('The text for this code.') },
      openItems: { doc: 'A text for each open point code of the model.', kind: 'map', each: text('The text for this code.') },
    },
  },
  trace: map('The words of the route outline and of the trace in the record.', {
    inProgressTitle: need('The heading of the route outline while the guide is running.'),
    resultTitle: need('The heading of the route outline on the result page.'),
    boundary: need('A note under the route outline that says it is not verified.'),
    gateStates: map('A word for each state of a check. All six are needed.', {
      met: need('The check is met.'), mitigated: need('The check is met with a mitigation.'), failed: need('The check failed.'),
      unknown: need('The answer was "do not know".'), waiting: need('Not answered yet.'), skipped: need('The check was not asked.'),
    }, { required: true }),
    routeReasons: { doc: 'One sentence for each result that says how the guide got there, by terminal action.', kind: 'map', each: text('The sentence for this result.'), eachRef: 'action' },
  }),
  routeMap: map('Words of the route outline and of the result. All texts are needed when the block is there.', {
    here: need('The mark for the question that is now on the page.'), notApproved: need('A note that a preference is not an approval.'),
    empty: need('The text when there is no design yet.'), compared: need('The word for designs that were compared.'), preferred: need('The word for the preferred design.'),
    mitigation: need('The word for a mitigation.'),
  }),
  navigation: map('How the route shows: the route outline, its parts, a title for each design, and the text above the question. All keys are optional.', {
    style: text('board (default): the parts of the route as columns above the question, each with its answers (4, then "2 more"); a click on an answer goes back to it; in a wizard less than 1080 pixels wide it is the band. band: the parts as one row above the question, and the answers of one part as chips under it; a click on a part shows its answers. outline: the route outline at the left, with the designs (best for many designs and the hub). none: no route. A wizard less than 480 pixels wide has one button that opens the route from the bottom.', { values: ['board', 'band', 'outline', 'none'] }),
    progress: text('The text above the question. parts (default): the part and the design. answers: "14 answers so far". model: "About 9 questions left", from progress.remaining of the intake decision. none: no text.', { values: ['parts', 'answers', 'model', 'none'] }),
    parts: {
      doc: 'The parts of the route outline, in order. Each stage of the questions must be in exactly one part.',
      kind: 'list',
      item: map('One part of the route outline.', {
        title: need('The name of the part. Each part has its own title.'),
        stages: { doc: 'The stages of the questions that belong to this part.', kind: 'list', required: true, item: text('The stage of one or more questions.') },
        repeat: map('Only on the part that adds the designs: how each design is named and how the loop shows.', {
          title: text('The name of each design, with {kind} and {id}. Default: {kind} ({id}).'),
          display: text('outline (default): each design is a group in the outline. hub: the question that adds a design shows the designs so far as cards (status, answers, checks, Change), the kinds to add one more as cards, and the other answers as main buttons; the page asks before a changed answer removes later answers.', { values: ['outline', 'hub'] }),
        }),
      }),
    },
  }),
  look: look(true),
  export: exportNode(true),
  adr: map('Texts for the decision record.', {
    scopeBoundary: need('What the record covers and what it does not.'),
    decisionContext: { doc: 'Lines for the context part.', kind: 'list', required: true, item: text('One line.') },
    tradeOffReview: { doc: 'Lines for the trade-off part.', kind: 'list', required: true, item: text('One line.') },
    deliveryReview: { doc: 'Lines for the delivery part.', kind: 'list', required: true, item: text('One line.') },
    governanceReview: { doc: 'Lines for the governance part.', kind: 'list', required: true, item: text('One line.') },
    sources: { doc: 'The references.', kind: 'list', required: true, item: text('One reference.') },
    routeActions: { doc: 'Next actions for each result, by terminal action.', kind: 'map', eachRef: 'action', each: { doc: 'The actions for this result, as a list.', kind: 'list', item: text('One action.') } },
  }),
  formalHandoff: { doc: 'Free information about the handover to the formal decision. The guide does not use it.', kind: 'any' },
  glossary,
  language,
  labels: { ...labels, doc: `${labels.doc} A heading or a note can be an empty text (""): then the page leaves it out. That works for: ${LABELS_THAT_CAN_BE_EMPTY.join(', ')}.` },
});

export type SidecarPath = (string | number)[];

/** Is the text a guided sidecar? Works on text that is not valid YAML (yet). */
export function looksGuided(sidecarText: string | null | undefined): boolean {
  if (!sidecarText) return false;
  const m = /^mode:\s*['"]?(guided|form)\b/m.exec(sidecarText);
  if (m) return m[1] === 'guided';
  return /^\s+intakeDecision\s*:/m.test(sidecarText);
}
export const schemaFor = (sidecarText: string | null | undefined) => (looksGuided(sidecarText) ? GUIDED_SCHEMA : FORM_SCHEMA);

/** The node for a path, for example ['steps', 0, 'fields', 'age', 'label']. */
export function nodeAt(root: KeyNode, path: SidecarPath): KeyNode | undefined {
  let node: KeyNode | undefined = root;
  for (const part of path) {
    if (!node) return undefined;
    if (typeof part === 'number') node = node.item;
    else node = (node.keys && Object.prototype.hasOwnProperty.call(node.keys, part) ? node.keys[part] : undefined) ?? node.each;
  }
  return node;
}

/** The format as a short text, for the agent. */
export function formatReference(mode: 'form' | 'guided'): string {
  const lines: string[] = [mode === 'form'
    ? 'Sidecar format, form mode (<name>.wizard.yaml next to <name>.dmn). Every key is optional. The model gives the steps (input data), the fields (data types) and the result; the sidecar only adds wording and look. No business rules in the sidecar.'
    : 'Sidecar format, guided mode (<name>.wizard.yaml next to <name>.dmn). The intake decision of the model returns {action: "ASK", question: {key, ...}} or a terminal action; the sidecar has the wording, controls, bindings and result texts. Keys marked (needed) must be there.'];
  const walk = (node: KeyNode, name: string, depth: number) => {
    const shape = node.item ? ' (list)' : node.each ? ` (map by ${node.eachRef ? REF_WORDS[node.eachRef] : 'key'})` : node.values ? ` (${node.values.join(' | ')})` : node.ref ? ` (${REF_WORDS[node.ref]})` : '';
    lines.push(`${'  '.repeat(depth)}${name}${node.required ? ' (needed)' : ''}${shape}: ${node.doc}`);
    if (depth > 3) return;
    for (const [k, child] of Object.entries(node.keys ?? {})) walk(child, k, depth + 1);
    const inner = node.item ?? node.each;
    if (inner?.keys) for (const [k, child] of Object.entries(inner.keys)) walk(child, k, depth + 1);
  };
  for (const [k, child] of Object.entries((mode === 'form' ? FORM_SCHEMA : GUIDED_SCHEMA).keys!)) walk(child, k, 0);
  return lines.join('\n');
}

export const REF_WORDS: Record<Ref, string> = {
  decision: 'decision name', input: 'input data name', field: 'field name', allowedValue: 'permitted value', resultValue: 'result value',
  questionKey: 'question key', action: 'terminal action', gate: 'check ID', candidateKind: 'kind of design', label: 'built-in word',
};
