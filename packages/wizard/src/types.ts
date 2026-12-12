/**
 * Shared types of the wizard: the sidecar (as written in YAML), problems, and the small part of
 * the engine API that the wizard needs. The engine is always passed in, never imported, so the
 * same code runs in the workbench, in Node and inside the single HTML file.
 */
import { WORD_LISTS } from './words';

// ------------------------------------------------------------------ problems

export interface Problem {
  severity: 'error' | 'warning';
  /** Where in the sidecar, for example `questions.schedule-needed.bind.field`. Empty for the whole file. */
  path: string;
  /** Plain English: what is wrong and how to fix it. */
  message: string;
  /** 1-based place in the YAML text, when known. */
  line?: number;
  column?: number;
}

// ------------------------------------------------------------------ engine API (the part we use)

export interface EngineIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  elementId?: string;
  elementName?: string;
  /** For a problem with an input value: the field, for example `Applicant.age` or `Orders[2].amount` (the first item is 1). */
  path?: string;
}

export interface EngineItemDefinition {
  name: string;
  typeRef?: string;
  isCollection: boolean;
  allowedValues?: { text: string };
  typeConstraint?: { text: string };
  components: EngineItemDefinition[];
  label?: string;
  description?: string;
}

export interface EngineDrgElement {
  kind: string;
  id: string;
  name: string;
  label?: string;
  description?: string;
  question?: string;
  variable?: { name: string; typeRef?: string };
  informationRequirements?: { requiredInput?: string; requiredDecision?: string }[];
  expression?: {
    kind: string;
    hitPolicy?: string;
    aggregation?: string;
    inputs?: { label?: string; expression: { text: string } }[];
    outputs?: { name?: string; label?: string; typeRef?: string; outputValues?: { text: string }; defaultOutputEntry?: { text: string } }[];
    annotations?: { name: string }[];
    rules?: { inputEntries: { text: string }[]; outputEntries: { text: string }[]; annotationEntries: string[] }[];
    /** The FEEL text of a literal expression. */
    text?: string;
  };
}

export interface EngineModel {
  /** The name of the model (the `name` of `definitions`). */
  name: string;
  sourceVersion: string;
  itemDefinitions: EngineItemDefinition[];
  drgElements: EngineDrgElement[];
}

export interface EngineDecisionResult {
  id: string;
  name: string;
  value: unknown;
  json: unknown;
  issues: EngineIssue[];
  table?: { hitPolicy: string; matchedRules: number[]; selectedRules: number[]; usedDefault: boolean };
}

export interface EngineEvaluation {
  ok: boolean;
  decisions: Record<string, EngineDecisionResult>;
  values: Record<string, unknown>;
  issues: EngineIssue[];
}

export interface EngineInstance {
  evaluate(inputs: Record<string, unknown>, decisions?: string | string[]): EngineEvaluation;
  inputsOf(decision?: string): EngineDrgElement[];
}

/** The functions of `@dmn-workbench/engine` that the wizard calls. Pass the engine module or the `DmnEngine` global. */
export interface EngineApi {
  parseDmn(xml: string): { model?: any; issues: EngineIssue[] };
  /** `options.imports`: the imported models by namespace (see imports.ts). */
  createEngine(model: any, options?: any): EngineInstance;
  validateModel(model: any, options?: any): EngineIssue[];
  formatValue(value: any): string;
  /** Only on an engine from `engineWithImports`: the types of the imported models, by their qualified names (`rates.tCustomer`). */
  importedTypes?(model: any): EngineItemDefinition[];
  /** The version of the engine, when the engine says it. */
  ENGINE_VERSION?: string;
  /** Only on an engine from `engineWithImports`: the imported model with this namespace. */
  importedModel?(namespace: string): EngineModel | undefined;
  /** Evaluates a FEEL expression with the names of `context` and `options.names` (for `showIf`). */
  evaluateFeel?(text: string, context?: Record<string, unknown>, options?: { names?: Iterable<string> }): { value: unknown; issues: EngineIssue[] };
  /** The names in FEEL text that are not known, without a run: also in a branch that a run skips (for the check of `showIf`). */
  unknownNamesInFeel?(text: string, opts: { names: Iterable<string>; fields?: Iterable<string>; members?: (base: string) => Iterable<string> | undefined }): EngineIssue[];
}

// ------------------------------------------------------------------ guided sidecar

/**
 * How the user answers a guided question. `single`: one option. `multiple-or-exclusive`: options of the model,
 * or one other answer. Typed answers: `number`, `date` (a date as YYYY-MM-DD) and `text` give the value that
 * the user writes; `yesno` gives true or false, with the built-in words Yes and No.
 */
export type Control = 'single' | 'multiple-or-exclusive' | 'number' | 'date' | 'text' | 'yesno';
/** The controls where the user writes the answer. */
export const TYPED_CONTROLS = ['number', 'date', 'text'] as const;
export type TypedControl = (typeof TYPED_CONTROLS)[number];
export const isTypedControl = (control: unknown): control is TypedControl => (TYPED_CONTROLS as readonly unknown[]).includes(control);
/** The longest text answer, in characters. */
export const MAX_TEXT_ANSWER = 2000;
/** How the loop of the designs shows: `outline` (default: a group for each design in the outline) or `hub`. */
export type RepeatDisplay = 'outline' | 'hub';
export const REPEAT_DISPLAYS: readonly RepeatDisplay[] = ['outline', 'hub'];
export type LabelsFrom = 'candidateKinds' | 'gateLabels' | 'candidates' | 'itemLabels';

/**
 * What the intake decision returns. `review` (default): the contract of a design review, with
 * `validation`, `placementApproval`, `candidateFindings` and the other review fields. `basic`: only
 * `action`, `question` (with `key`, an optional loop `item` and `optionIds`) and `modelVersion`, and
 * optional `progress` and `reason`. Any model can drive a guided wizard with `basic`.
 */
export type GuidedContract = 'review' | 'basic';
export type GateState = 'met' | 'mitigated' | 'failed' | 'unknown' | 'waiting' | 'skipped';

export type Bind =
  | { op: 'set'; field: string }
  | { op: 'setConstant'; field: string; value: unknown }
  | { op: 'addCandidate'; list: 'candidates'; fields: ['candidateId', 'kind'] }
  | { op: 'setCandidate'; field: string }
  | { op: 'setCandidateMapValue'; field: string; keyFrom: 'question.gateId' }
  /** Contract `basic`: writes the answer into the map `field`, under the loop item of the question. */
  | { op: 'setMapValue'; field: string; keyFrom: 'question.item' };

/**
 * How the choices of a question or a field show. `list` (rows) is the default. `cards`: a grid of cards.
 * `tiles`: square tiles with a large icon (2 to 8 choices). `chips`: small pills. `segments`: one bar
 * with 2 to 4 short choices (one answer only). `dropdown`: a list box (one answer only). A display that
 * does not fit the choices falls back to `list`.
 */
export type ChoiceDisplay = 'list' | 'cards' | 'tiles' | 'chips' | 'segments' | 'dropdown';

export interface ChoiceObject {
  label: string;
  description?: string;
  /** The name of a built-in line icon, for example `globe`. It shows with the displays list, cards, tiles and chips (not with segments and dropdown). */
  icon?: string;
  /** A "?" tip next to the choice. The small part of Markdown: bold, italic, lists, line breaks and links. */
  tip?: string;
  /** When the key is present (even with `false` or `null`), this value is bound instead of the choice ID. */
  value?: unknown;
  bind?: Bind;
}
export type Choice = string | ChoiceObject;

export interface Why {
  matters: string;
  strategy: string;
}

export interface QuestionDef {
  stage: string;
  title: string;
  control: Control;
  bind: Bind;
  /** Why the question matters. Optional: without it the page has no "why" section. */
  why?: Why;
  /** The reference for the question. Optional. */
  source?: string;
  /** The help text. Optional. */
  help?: string;
  /** A "?" tip next to the title of the question. The small part of Markdown: bold, italic, lists, line breaks and links. */
  tip?: string;
  guidance?: { consider?: string[]; example?: string };
  helpByGate?: Record<string, string>;
  displayContext?: 'comparisonLenses'[];
  comparisonGuidance?: Record<string, string>;
  mapLabel?: string;
  choices?: Record<string, Choice>;
  choicesFrom?: 'question.optionIds';
  labelsFrom?: LabelsFrom;
  extraChoices?: Record<string, Choice>;
  /** How the choices show. For a question with more answers, it is the look of the options of the model. */
  display?: ChoiceDisplay;
  /** Notes, texts and quotes on the page of the question, above the choices or below them (`place`). */
  blocks?: BlockCopy[];
  /** `control: number`: the unit after the box, for example EUR. */
  unit?: string;
  /** `control: number`, `date` or `text`: the example text in the empty box. */
  placeholder?: string;
  /** `control: number`: the smallest number. `control: date`: the first date (YYYY-MM-DD). */
  min?: number | string;
  /** `control: number`: the largest number. `control: date`: the last date (YYYY-MM-DD). */
  max?: number | string;
  /** `control: text`: a box with more lines. */
  multiline?: boolean;
}

/** The look of a note: `info` (default), `caution` or `positive`. */
export type NoteTone = 'info' | 'caution' | 'positive';

/**
 * A block on a page. Each block has one of the keys `section` (form steps only: a heading with fields),
 * `note` (a short text in a box), `text` (text) or `quote` (a quote from the source, with `source`).
 * The texts can use the small part of Markdown.
 */
export interface BlockCopy {
  /** A heading. The fields of the section come under it. Form steps only. */
  section?: string;
  /** The fields of a section, by name. On a step with `inputs`, a name starts with the name of the input. */
  fields?: string[];
  note?: string;
  tone?: NoteTone;
  text?: string;
  quote?: string;
  /** A picture file next to the sidecar (PNG, SVG, JPEG, WebP or GIF). The build puts it into the HTML file. */
  picture?: string;
  /** For a picture: a short text that says what the picture shows, for a screen reader. */
  alt?: string;
  /** For a picture: a line under it. */
  caption?: string;
  /** The reference of a quote. */
  source?: string;
  /** Guided questions: `above` the choices (default) or `below` them. */
  place?: 'above' | 'below';
  /** Form steps: a FEEL condition on the answers. The block shows only when it is true; a hidden section hides its fields. */
  showIf?: string;
}

export interface GateGuidance {
  why: Why;
  check: string;
  evidence: string;
  source: string;
  conditions?: string[];
  recovery?: boolean;
}

export interface ResultCopy {
  title: string;
  next: string;
  /** A "?" tip next to the title of the result. */
  tip?: string;
  [descriptive: string]: unknown;
}

export interface GuidedSidecar {
  schemaVersion: 1;
  mode?: 'guided';
  contentVersion?: string;
  model: {
    file: string;
    specification: string;
    version: string;
    intakeDecision: string;
    intakeInput: string;
    /** What the intake decision returns: `review` (default) or `basic`. */
    contract?: GuidedContract;
    /** The decision that the wizard does not evaluate (the formal decision). Necessary with the contract `review`. */
    formalDecision?: string;
    formalInputs?: string[];
  };
  /** Only `title` is necessary. A text that is not there comes from the built-in words (see `presentationOf`). */
  presentation: {
    title: string;
    intro?: string;
    disclaimer?: string;
    helpDisclosure?: string;
    whyTitle?: string;
    sourceLabel?: string;
    conditionsTitle?: string;
    back?: string;
    restart?: string;
    [descriptive: string]: unknown;
  };
  replay: { initial: Record<string, unknown>; [descriptive: string]: unknown };
  questions: Record<string, QuestionDef>;
  /** Contract `basic`: the labels of the loop items (`question.item`) and of the options of the model (`labelsFrom: itemLabels`). */
  itemLabels?: Record<string, string>;
  candidateKinds?: Record<string, string>;
  gateLabels?: Record<string, string>;
  gateGuidance?: Record<string, GateGuidance>;
  recoveryGuidance?: { check: string; evidence: string; source: string };
  /** Terminal actions by code, plus the reserved keys `reasons` and `openItems` (see RESULT_RESERVED_KEYS). */
  results: Record<string, unknown>;
  trace?: {
    inProgressTitle: string;
    resultTitle: string;
    boundary: string;
    gateStates: Record<GateState, string>;
    routeReasons?: Record<string, string>;
  };
  /** Words of the route outline and of the result. (`title`, `boundary` and `nodes` of 1.6 are not used.) */
  routeMap?: {
    here: string;
    notApproved: string;
    empty: string;
    compared: string;
    preferred: string;
    mitigation: string;
  };
  export?: { explicitActions: string[]; [descriptive: string]: unknown };
  adr?: {
    scopeBoundary: string;
    decisionContext: string[];
    tradeOffReview: string[];
    deliveryReview: string[];
    governanceReview: string[];
    sources: string[];
    routeActions?: Record<string, string[]>;
  };
  formalHandoff?: unknown;
  /** The language of the built-in words: `en` (default), `da`, `sv`, `nb` or `de`. */
  language?: string;
  /** Addition to the spec: other words for the built-in buttons and headings (see DEFAULT_LABELS). */
  labels?: Record<string, string>;
  /** How the route shows: the outline, its parts, and the progress text above the question. */
  navigation?: GuidedNavigation;
  /** Terms and what they mean. The page marks a term the first time it is on a page. */
  glossary?: Record<string, string | GlossaryCopy>;
  /** How the page looks. */
  look?: LookCopy;
}

/** Where the help of a question or a field goes. */
export type HelpPlace = 'inline' | 'tips' | 'panel';

/** How the page is laid out: `card` (default), `focus`, `document` or `conversation` (guided wizards only; a form shows as `card`). */
export type WizardLayout = 'card' | 'focus' | 'document' | 'conversation';

/** Where the buttons of the result page are: `bar` (default), `top` or `end`. */
export type ResultButtons = 'bar' | 'top' | 'end';

export interface LookCopy {
  /**
   * `card` (default): a card, with the route at the side on a wide screen. `focus`: one question, large, in the
   * middle, and the route behind a button (for phones and kiosks). `document`: all parts on one long page, and a
   * part that is done folds to one line (for forms that people print).
   */
  layout?: WizardLayout;
  /**
   * `inline` (default): the help is in the page. `tips`: the longer help goes into the "?" tips.
   * `panel` (guided mode): the help of a question is in a panel at the side on a wide screen.
   */
  help?: HelpPlace;
  /** `comfortable` (default) or `compact`: less room around the questions and the fields. */
  density?: 'comfortable' | 'compact';
  /**
   * Form mode. `columns` (default): short fields (numbers, dates, yes or no, a short choice list, a one-line text)
   * are two in a row when the card is wide enough. `single`: one field in each row.
   */
  fields?: 'columns' | 'single';
  /**
   * Where the buttons of the result page are: Back, Copy, Download, Print, Submit and "Copy for Confluence".
   * `bar` (default): in a bar at the bottom of the window, which stays in view when the user scrolls. `top`: under
   * the result, above the reasons and the details. `end`: at the end of the page, after the details.
   */
  buttons?: ResultButtons;
  /** The colours, the corners and the font. */
  theme?: ThemeCopy;
  /** A picture file next to the sidecar (PNG, SVG, JPEG, WebP or GIF) before the title, or a map with `file` and `alt`. */
  logo?: string | { file: string; alt?: string };
}

export interface ThemeCopy {
  /** `light` (default), `dark`, or `auto` (follows the setting of the system of the user). */
  mode?: 'light' | 'dark' | 'auto';
  /** The colour of the main button, the links and the selected option: `#RRGGBB` or `#RGB`. White text on it must have a contrast of 4.5 to 1 or more. */
  accent?: string;
  /** The page behind the card: `sand` (default) or `white`. */
  surface?: 'sand' | 'white';
  /** The radius of the card corners in pixels, 0 to 16 (default 8). Boxes and fields get less. */
  corners?: number;
  /** Font names to use before the default fonts, for example `Segoe UI`. The font must be on the computer of the user. */
  font?: string | string[];
}

export interface GlossaryCopy {
  /** What the term means. The small part of Markdown. */
  text: string;
  /** Where the meaning comes from. */
  source?: string;
  /** Other forms of the term that are marked too. */
  also?: string[];
}

export interface GuidedNavigation {
  /**
   * `board` (default): the parts of the route as columns above the question, each with its answers; in a wizard
   * less than 1080 px wide it is the band. `band`: the parts as one row, and the answers of one part as chips under
   * it. `outline`: the route outline at the left (best for many designs and the hub). `none`: no route.
   */
  style?: GuidedNavStyle;
  /**
   * The text above the question. `parts` (default): the part and the design. `answers`: "14 answers so far".
   * `model`: "About 9 questions left", from `progress.remaining` of the intake decision. `none`: nothing.
   */
  progress?: 'parts' | 'answers' | 'model' | 'none';
  /**
   * The parts of the outline, in order. Each stage of the questions is in exactly one part. `repeat` is for the part that adds the designs: `title` names each design,
   * `display: hub` shows the question that adds a design as a hub: the designs so far as cards, the kinds as
   * tiles to add one more, and a warning before a changed answer removes later answers.
   */
  parts?: { title: string; stages: string[]; repeat?: { title?: string; display?: RepeatDisplay } }[];
}

/** Keys of `results` that are not terminal actions. */
export const RESULT_RESERVED_KEYS = ['reasons', 'openItems', 'designConditionsFrom', 'gapsFrom', 'whyFrom', 'note'];

// ------------------------------------------------------------------ form sidecar (every key is optional)

export type Tone = 'positive' | 'caution' | 'negative' | 'neutral';

export interface FormFieldCopy {
  label?: string;
  help?: string;
  /** A "?" tip next to the label. The small part of Markdown: bold, italic, lists, line breaks and links. */
  tip?: string;
  unit?: string;
  placeholder?: string;
  /** How to show the field: `radio`, `select`, `toggle`, `textarea`, `number`, `text`, `date`. */
  widget?: string;
  /** How the allowed values of a choice field show. It wins over `widget`. */
  display?: ChoiceDisplay;
  /** Labels for the allowed values, by value. A choice with a tip: `{ label: Low, tip: … }` (the tip shows with the widget `radio`). */
  choices?: Record<string, string | FormChoiceCopy>;
  /** For a list of groups: the label of one item, with field names in braces: `{id} · {kind}`. */
  item?: string;
  /** For a list: the word for one item, for example `vehicle`. Used in "Add a vehicle". */
  itemName?: string;
  /** `true`: the step does not go on while the field is empty. `false`: the field is marked "optional". */
  required?: boolean;
  /**
   * A FEEL condition on the answers. The field shows only when it is true. A hidden field sends null to the
   * model, and `required` counts only while the field shows.
   */
  showIf?: string;
}

export interface FormChoiceCopy {
  label?: string;
  /** A second line under the label. It shows with radio buttons and the displays list, cards and tiles. */
  description?: string;
  /** The name of a built-in line icon. It shows with the displays list, cards, tiles and chips (not with segments and dropdown). */
  icon?: string;
  /** A "?" tip next to the choice. It shows when the field has radio buttons (widget `radio`). */
  tip?: string;
}

/** How to show a number of a result. */
export interface FormNumberFormat {
  /** Fixed number of decimals, 0 to 10. */
  decimals?: number;
  /** A unit after the value, for example `DKK`. */
  unit?: string;
}

export interface FormStepCopy {
  /** Name of the input data element in the model. Use `inputs` for a page with more than one input. */
  input?: string;
  /** Names of more input data elements, shown on one page. The field keys then start with the name of the input: `Applicant.employment`. */
  inputs?: string[];
  /** With `input`: the fields of the input that this page shows, by name. The input can then be on more than one page. */
  only?: string[];
  title?: string;
  intro?: string;
  /** A "?" tip next to the title of the step. */
  tip?: string;
  /**
   * `true`: each field of the step is needed, as if it had `required: true`. A field with `required: false` stays
   * optional. Lists and yes/no switches are not included: say `required: true` on them when they are needed.
   */
  required?: boolean;
  /**
   * By field path inside the input, with dots for nested fields: `address.city`. Use `value` for an input without fields.
   * On a page with `inputs`, the path starts with the name of the input: `Applicant.address.city`, or `Applicant` for an input without fields.
   */
  fields?: Record<string, FormFieldCopy>;
  /** Sections, notes, texts and quotes on the page, in order. Fields that no section names follow after the blocks. */
  blocks?: BlockCopy[];
}

export interface FormResultCopy {
  tone?: Tone;
  title?: string;
  message?: string;
  /** A "?" tip next to the title of the result. */
  tip?: string;
}

export interface FormSidecar {
  schemaVersion?: 1;
  mode?: 'form';
  contentVersion?: string;
  model?: { file?: string; decision?: string; version?: string };
  presentation?: {
    title?: string;
    intro?: string;
    disclaimer?: string;
    back?: string;
    restart?: string;
    next?: string;
    showResult?: string;
    /** The text of the button on the first screen. */
    start?: string;
  };
  steps?: FormStepCopy[];
  results?: {
    title?: string;
    /** Copy for each result value, by the value as text (`Approved`, `true`, `42`). */
    values?: Record<string, FormResultCopy>;
    /** Copy when no entry in `values` fits. */
    default?: FormResultCopy;
    reasonsTitle?: string;
    /** Labels for the sub-decisions in the reasons list, by decision name. `hide: true` leaves one out. */
    decisions?: Record<string, { label?: string; hide?: boolean }>;
    /** The decisions to show under "Why", by name, in this order. Default: all decisions behind the result. */
    why?: string[];
    /** For a result that is a group of values: the fields to show large, in this order. The first one is the answer. */
    headline?: string[];
    /** Number format by decision name, or by decision name and field: `Gross premium`, `Payment schedule.amount`. */
    format?: Record<string, FormNumberFormat>;
    /**
     * Labels for the fields of a result that is a group of values or a list of groups, by the name of the field:
     * `monthlyPayment: Monthly payment`. With the name of the decision first, the label is for that decision
     * only: `Payment schedule.amount: Amount to pay`.
     */
    fields?: Record<string, string>;
  };
  record?: { title?: string; sections?: ('result' | 'reasons' | 'inputs' | 'problems')[]; note?: string };
  export?: { explicitActions?: string[]; submit?: { targetOrigin?: string; label?: string; timeoutMs?: number } };
  /** The language of the built-in words: `en` (default), `da`, `sv`, `nb` or `de`. */
  language?: string;
  labels?: Record<string, string>;
  /**
   * `style`: the steps as tabs above the card (`tabs`, default), as columns next to the card (`columns`), as tiles
   * on a first page that can be done in any order (`overview`), at the left (`outline`), or none. In the document
   * layout, `none` takes away the rows of the steps to come. `progress`: "Step 2 of 3" (`steps`, default) or none.
   */
  navigation?: { style?: FormNavStyle; progress?: 'steps' | 'none' };
  /** Terms and what they mean. The page marks a term the first time it is on a page. */
  glossary?: Record<string, string | GlossaryCopy>;
  /** How the page looks. `look.help: panel` is for guided mode: a form shows its help in the page. */
  look?: LookCopy;
}

/** The values of `navigation.style` in a form. */
export const FORM_NAV_STYLES = ['tabs', 'columns', 'overview', 'outline', 'none'] as const;
/** The values of `navigation.style` in a guided wizard. */
export const GUIDED_NAV_STYLES = ['board', 'band', 'outline', 'none'] as const;
export type GuidedNavStyle = (typeof GUIDED_NAV_STYLES)[number];
export type FormNavStyle = (typeof FORM_NAV_STYLES)[number];

export type Sidecar = GuidedSidecar | FormSidecar;
export type WizardMode = 'guided' | 'form';

export function modeOf(sidecar: Sidecar | undefined | null): WizardMode {
  if (!sidecar) return 'form';
  if (sidecar.mode === 'guided' || sidecar.mode === 'form') return sidecar.mode;
  const model = (sidecar as GuidedSidecar).model;
  return model && typeof model === 'object' && 'intakeDecision' in model ? 'guided' : 'form';
}

/** Facts about the build that go into the exported record. */
export interface WizardMeta {
  /** File name of the DMN model. */
  modelFile?: string;
  /** File name of the sidecar. */
  sidecarFile?: string;
  /** The build time (ISO text): by default the newest change time of the model file and the sidecar file. Left out when the build has none. */
  builtAt?: string;
  /** `version` of the service file of the model (since 1.19). `model.version` of the sidecar wins. */
  modelVersion?: string;
  /** The SHA-256 of the model text with LF line ends (since 1.19). */
  modelSha256?: string;
  /** Each imported model: its name, namespace and SHA-256 (since 1.19). */
  imports?: { name?: string; namespace: string; sha256: string }[];
}

/** Everything a wizard needs to run. This is what the compiler embeds in the HTML file as JSON. */
export interface WizardBundle {
  mode: WizardMode;
  sidecar: Sidecar | null;
  dmnXml: string;
  /** The DMN XML of the models that the model imports (and that those import). Left out when there are none. */
  imports?: string[];
  /** The picture files that the sidecar names (logo, pictures, icons), by file name, as data addresses. Left out when there are none. */
  images?: Record<string, string>;
  meta: WizardMeta;
}

// ------------------------------------------------------------------ built-in words

export const DEFAULT_LABELS = {
  confirm: 'Confirm',
  next: 'Next',
  showResult: 'Show result',
  back: 'Back',
  restart: 'Start again',
  step: 'Step',
  of: 'of',
  result: 'Result',
  proposed: 'Proposed',
  proposedNote: 'This result is a proposal. It is not verified and it is not an approval.',
  selectHint: 'Select all that apply, or choose one of the other answers.',
  or: 'Or',
  kept: 'Kept from before',
  route: 'Your route',
  now: 'Now',
  notNeeded: 'Not needed',
  answerCount: '{count} answers',
  oneAnswer: '1 answer',
  moreCanFollow: 'More can follow',
  answersSoFar: '{count} answers so far',
  oneAnswerSoFar: '1 answer so far',
  firstQuestion: 'First question',
  questionsLeft: 'About {count} questions left',
  lastQuestion: 'Probably the last question',
  change: 'Change',
  changeAnswer: 'Change this answer',
  answers: 'Your answers',
  noAnswers: 'No answers yet.',
  design: 'Design',
  check: 'Check',
  checks: 'Checks',
  noChecks: 'No checks yet.',
  openItems: 'Open points',
  reasons: 'Why this result',
  nextStep: 'What to do next',
  designs: 'Designs',
  preferredDesign: 'Preferred design',
  noPreferred: 'No preferred design.',
  notAnApproval: 'A preference is not an approval.',
  lenses: 'Compare the designs on',
  evidence: 'Evidence to bring',
  recovery: 'If it goes wrong',
  consider: 'Points to consider',
  example: 'Example',
  record: 'Record',
  copy: 'Copy record',
  copied: 'Copied.',
  copyManual: 'Copy is blocked here. The text below is selected: press Ctrl+C (or Cmd+C) to copy it.',
  copyConfluence: 'Copy for Confluence',
  copiedConfluence: 'Copied as a table. Paste it into a Confluence page.',
  download: 'Download Markdown',
  downloadBlocked: 'If the download does not start, copy the text below.',
  print: 'Print',
  printBlocked: 'Print is not available in this embedded view. Open the file in its own tab to print.',
  submit: 'Submit',
  submitting: 'Sending…',
  submitted: 'Submitted',
  submittedNote: 'Submitted. The page has saved the result.',
  submitFailed: 'The result was not saved.',
  submitNoAnswer: 'The page did not answer, so the result may not be saved. Try again.',
  submitNoParent: 'Submit works only when this guide runs inside another page.',
  recordText: 'Record text',
  close: 'Close',
  help: 'Help',
  glossary: 'Glossary',
  copyAddress: 'Copy address',
  copyAddressManual: 'The address is selected: press Ctrl+C (or Cmd+C) to copy it.',
  rejected: 'This answer cannot be used.',
  modelProblem: 'The guide cannot continue',
  unanswered: 'Not answered',
  uncertain: 'Uncertain',
  inputs: 'Your inputs',
  notGiven: 'not given',
  problems: 'Problems',
  add: 'Add',
  remove: 'Remove',
  yes: 'Yes',
  no: 'No',
  choose: 'Choose',
  rule: 'Rule',
  noRule: 'No rule matched.',
  noResult: 'No result yet',
  noResultMessage: 'The model gave no value. Check the inputs and the problems below.',
  fixFirst: 'Check the marked fields first.',
  optional: 'optional',
  item: 'Item',
  start: 'Start',
  useExample: 'Use example values',
  exampleFilled: 'Example values are filled in. Change what you like.',
  youNeed: 'What you will need',
  youGet: 'What you get',
  soFar: 'Your answers so far',
  nothingEntered: 'Nothing entered yet',
  noItems: 'No {items} yet',
  addItem: 'Add {item}',
  edit: 'Edit',
  done: 'Done',
  duplicate: 'Duplicate',
  moveUp: 'Move up',
  moveDown: 'Move down',
  required: 'Fill in this field.',
  hasProblem: 'Check this',
  details: 'Details',
  rows: 'rows',
  row: 'row',
  values: 'values',
  value: 'value',
  showAll: 'Show all {count} rows',
  showFewer: 'Show fewer',
  recordActions: 'Record',
  anyHint: 'Write a number or a text.',
  search: 'Search',
  noMatch: 'Nothing matches.',
  shownOf: '{count} of {total}',
  dragToMove: 'Drag to move',
  and: 'and',
  more: '{count} more',
  oneStep: 'one step',
  steps: '{count} steps',
  introNoInput: 'This gives a proposed answer for "{answer}". It needs no input.',
  introQuestion: 'Answer {steps} and get a proposed answer, with the reasons behind it.',
  introAnswer: 'Answer {steps} and get a proposed answer for "{answer}", with the reasons behind it.',
  notNamed: 'not {name}',
  hintFromTo: 'From {min} to {max}',
  hintMoreLess: 'More than {min}, less than {max}',
  hintMoreTo: 'More than {min} to {max}',
  hintFromLess: 'From {min}, less than {max}',
  hintOrMore: '{value} or more',
  hintMoreThan: 'More than {value}',
  hintOrLess: '{value} or less',
  hintLessThan: 'Less than {value}',
  whyTitle: 'Why we ask',
  sourceLabel: 'Source',
  helpDisclosure: 'More help',
  conditionsTitle: 'Before you answer',
  answerEmpty: 'Write your answer first.',
  answerNotNumber: 'Write a number.',
  answerNotDate: 'Write a full date.',
  answerAtLeast: 'The answer must be {value} or more.',
  answerAtMost: 'The answer must be {value} or less.',
  dateAtLeast: 'The date must be {value} or later.',
  dateAtMost: 'The date must be {value} or earlier.',
  answerTooLong: 'The answer is too long. Use at most {count} characters.',
  hintOrLater: '{value} or later',
  hintOrEarlier: '{value} or earlier',
  hubAdded: 'Added so far',
  hubAdd: 'Add one more',
  hubAddFirst: 'Add the first one',
  hubOneAnswer: '1 answer',
  hubAnswers: '{count} answers',
  hubChecks: '{met} of {total} checks met',
  removesOne: 'This change removes the later answer.',
  removesMany: 'This change removes the {count} later answers.',
  removesItems: 'It also removes {items}.',
  removeGoOn: 'Change and remove',
  removeKeep: 'Keep my answers',
  allSteps: 'All steps',
  stepDone: 'Done',
  stepUpNext: 'Up next',
  stepNotStarted: 'Not started',
  fillIn: 'Fill in',
  overviewLead: 'Fill in the steps in any order. {done} of {count} done.',
  oneStepToGo: 'One step to go. The button is on when each step is done.',
  stepsToGo: '{count} steps to go. The button is on when each step is done.',
  allStepsDone: 'All steps are done.',
  partLater: 'Later',
  partLaterNote: 'Later. The route decides if this part is needed.',
  partNotNeeded: 'Not needed: the route did not need this part.',
  showLess: 'Show less',
} as const;

export type Labels = Record<keyof typeof DEFAULT_LABELS, string>;

/**
 * The labels that a guided sidecar can set to an empty text. They are headings and notes: with an empty
 * text the page leaves the line out. A button always needs its word.
 */
export const LABELS_THAT_CAN_BE_EMPTY: readonly (keyof typeof DEFAULT_LABELS)[] = [
  'noChecks', 'noAnswers', 'noPreferred', 'kept', 'selectHint', 'proposedNote', 'nextStep', 'reasons', 'openItems', 'designs', 'answers', 'moreCanFollow',
];

/** The texts of `presentation` of a guided wizard, complete: a text that the sidecar does not give comes from the built-in words. */
export interface GuidedPresentation {
  title: string;
  intro: string;
  disclaimer: string;
  helpDisclosure: string;
  whyTitle: string;
  sourceLabel: string;
  conditionsTitle: string;
  back: string;
  restart: string;
}

/** The contract of the intake decision of a guided sidecar: `basic` or `review` (the default). */
export const contractOf = (sidecar: GuidedSidecar): GuidedContract => (sidecar.model?.contract === 'basic' ? 'basic' : 'review');

/**
 * The texts of `presentation`, with the built-in words for the texts that the sidecar does not give.
 * `intro` and `disclaimer` are empty then: the page leaves them out. For the words (whyTitle, back, ...) the
 * order is the same as for every built-in word: the word list of the language, then `presentation`, then `labels`.
 */
export function presentationOf(sidecar: GuidedSidecar): GuidedPresentation {
  const L = labelsOf(sidecar);
  const p = (sidecar.presentation ?? {}) as Record<string, unknown>;
  const text = (k: string) => (typeof p[k] === 'string' ? (p[k] as string) : '');
  return {
    title: text('title'),
    intro: text('intro'),
    disclaimer: text('disclaimer'),
    helpDisclosure: L.helpDisclosure,
    whyTitle: L.whyTitle,
    sourceLabel: L.sourceLabel,
    conditionsTitle: L.conditionsTitle,
    back: L.back,
    restart: L.restart,
  };
}

/** The languages that have a word list, with their names. English is the default. */
export const LANGUAGES: Record<string, string> = { en: 'English', da: 'Danish', sv: 'Swedish', nb: 'Norwegian', de: 'German' };

/**
 * The language of the built-in words: the key `language` of the sidecar. `da-DK` counts as `da`, and `no` and
 * `nn` count as `nb`. A language with no word list gives English.
 */
export function languageOf(sidecar: Sidecar | null | undefined): string {
  const raw = (sidecar as { language?: unknown } | null | undefined)?.language;
  if (typeof raw !== 'string') return 'en';
  const code = raw.trim().toLowerCase().split(/[-_]/)[0];
  const known = code === 'no' || code === 'nn' ? 'nb' : code;
  return Object.prototype.hasOwnProperty.call(LANGUAGES, known) ? known : 'en';
}

/**
 * The built-in words for a wizard. First the word list of the language, then the texts of `presentation`
 * for the main buttons, then `labels`: a label of the sidecar always wins.
 */
/** Built-in words that `presentation` can give too. A word in `labels` wins over the text in `presentation`. */
const PRESENTATION_WORDS = ['back', 'restart', 'next', 'showResult', 'start', 'helpDisclosure', 'whyTitle', 'sourceLabel', 'conditionsTitle'];

export function labelsOf(sidecar: Sidecar | null | undefined): Labels {
  const out: Record<string, string> = { ...DEFAULT_LABELS, ...(WORD_LISTS[languageOf(sidecar)] ?? {}) };
  const p = (sidecar?.presentation ?? {}) as Record<string, unknown>;
  for (const k of PRESENTATION_WORDS) if (typeof p[k] === 'string' && p[k]) out[k] = p[k] as string;
  const own = sidecar?.labels;
  const guided = modeOf(sidecar) === 'guided';
  if (own && typeof own === 'object') {
    for (const k of Object.keys(own)) {
      if (!(k in DEFAULT_LABELS) || typeof own[k] !== 'string') continue;
      // an empty text: a guided wizard leaves the heading or the note out
      if (own[k] || (guided && (LABELS_THAT_CAN_BE_EMPTY as readonly string[]).includes(k))) out[k] = own[k];
    }
  }
  return out as Labels;
}
