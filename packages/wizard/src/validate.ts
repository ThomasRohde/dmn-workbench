/**
 * Checks the shape of a sidecar (plain data, already parsed) and checks it against the DMN model.
 * No YAML code here: `sidecar.ts` reads the YAML text and calls these functions.
 */
import { engineWithImports, type WizardImports } from './imports';
import {
  RESULT_RESERVED_KEYS,
  modeOf,
  type ChoiceDisplay,
  type EngineApi,
  type EngineDrgElement,
  type EngineIssue,
  type EngineItemDefinition,
  type EngineModel,
  type FormSidecar,
  type GuidedSidecar,
  type NoteTone,
  type QuestionDef,
  type Problem,
  type Sidecar,
  type WizardMode,
} from './types';
import type { AnswerEvent, Evaluate, Intake } from './runtime';
import { RESERVED_NAMES, applyBinding, assembleOptions, checkAsk, createGuidedEvaluator, isDateValue, readGuidedResult, resolveBinding, terminalActions, type Answer } from './runtime';
import { buildFormPlan, fieldNames, ownerOf, sectionFieldOf, type FormField, type FormPart } from './form';
import { BLOCK_KEYS, BLOCK_KINDS, NOTE_TONES, kindsOf } from './blocks';
import { templateFields } from './format';
import { linksIn } from './md';
import { DENSITIES, LAYOUTS, MAX_CORNERS, RESULT_BUTTONS, SURFACES, THEME_MODES, accentProblem, fontProblem } from './theme';
import { CHOICE_DISPLAYS, displayMisfit } from './choices';
import { ICON_NAMES, isIconName } from './icons';
import { imageNameProblem, isImageFile } from './images';
import { FORM_NAV_STYLES, GUIDED_NAV_STYLES, LABELS_THAT_CAN_BE_EMPTY, LANGUAGES, REPEAT_DISPLAYS, labelsOf, languageOf } from './types';
import { SUBMIT_TIMEOUT_MAX_MS, SUBMIT_TIMEOUT_MIN_MS, isTargetOrigin, isTimeout } from './submit';

/** Place of a path in the YAML text. */
export type Positions = Map<string, { line: number; column: number }>;
/** The mark for a path that has no place in the file (its value comes from the overrides of a build). Lines start at 1. */
export const NO_PLACE = Object.freeze({ line: 0, column: 0 });

const FIELD_NAME = /^[A-Za-z][A-Za-z0-9_]*$/;
const CONTROLS = ['single', 'multiple-or-exclusive', 'number', 'date', 'text', 'yesno'];
/** The keys of a question with a typed answer, and the controls that use each one. */
const TYPED_KEYS: Record<string, string[]> = { unit: ['number'], placeholder: ['number', 'date', 'text'], min: ['number', 'date'], max: ['number', 'date'], multiline: ['text'] };
const LABEL_SOURCES = ['candidateKinds', 'gateLabels', 'candidates'];
/** `labelsFrom` with the contract `basic`: the options of the model have their labels in `itemLabels`. */
const BASIC_LABEL_SOURCES = ['itemLabels'];
const CONTRACTS = ['review', 'basic'];
/** Keys of the contract `review` (designs and checks). With `contract: basic` they are not used. */
const REVIEW_ONLY_KEYS = ['candidateKinds', 'gateLabels', 'gateGuidance', 'recoveryGuidance'];
const GATE_STATES = ['met', 'mitigated', 'failed', 'unknown', 'waiting', 'skipped'];
const ROUTE_TEXTS = ['here', 'notApproved', 'empty', 'compared', 'preferred', 'mitigation'];
/** Keys of the route map of 1.6 and before. The route outline does not use them. */
const ROUTE_KEYS_NOT_USED = ['title', 'boundary', 'nodes'];
const PRESENTATION_TEXTS = ['title', 'intro', 'disclaimer', 'helpDisclosure', 'whyTitle', 'sourceLabel', 'conditionsTitle', 'back', 'restart'];
const ADR_LISTS = ['decisionContext', 'tradeOffReview', 'deliveryReview', 'governanceReview', 'sources'];
const EXPORT_ACTIONS = ['print', 'download-markdown', 'copy', 'submit', 'copy-confluence'];
const GUIDED_KEYS = [
  'schemaVersion', 'mode', 'contentVersion', 'model', 'presentation', 'replay', 'questions', 'candidateKinds', 'gateLabels',
  'gateGuidance', 'recoveryGuidance', 'results', 'trace', 'routeMap', 'export', 'adr', 'formalHandoff', 'labels', 'language', 'navigation', 'glossary', 'look',
  'itemLabels',
];
const GUIDED_PROGRESS = ['parts', 'answers', 'model', 'none'];
const FORM_KEYS = ['schemaVersion', 'mode', 'contentVersion', 'model', 'presentation', 'steps', 'results', 'record', 'export', 'labels', 'language', 'navigation', 'glossary', 'look'];
const TONES = ['positive', 'caution', 'negative', 'neutral'];
const WIDGETS = ['radio', 'select', 'toggle', 'textarea', 'number', 'text', 'date'];
const RECORD_SECTIONS = ['result', 'reasons', 'inputs', 'problems'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const quote = (items: readonly string[]) => items.map((s) => `"${s}"`).join(', ');
const join = (path: string, key: string) => (path ? `${path}.${key}` : key);

/** Collects problems and knows where each path is in the file. */
class Check {
  problems: Problem[] = [];
  constructor(private positions?: Positions) {}

  add(severity: Problem['severity'], path: string, message: string) {
    let pos: { line: number; column: number } | undefined;
    // Use the place of the nearest parent that is in the file (a missing key has no place of its own).
    for (let p = path; this.positions && !pos; p = p.replace(/(\.[^.[\]]+|\[\d+\])$/, '')) {
      pos = this.positions.get(p);
      if (!/[.[]/.test(p)) break;
    }
    if (pos && pos.line === 0) pos = undefined; // the value comes from the overrides: no line of the file
    else pos ??= this.positions?.get('');
    this.problems.push({ severity, path, message, ...(pos ? { line: pos.line, column: pos.column } : {}) });
  }
  error(path: string, message: string) {
    this.add('error', path, message);
  }
  warn(path: string, message: string) {
    this.add('warning', path, message);
  }

  /** A required or optional non-empty text. */
  text(o: Obj, key: string, path: string, required = true): string | undefined {
    const p = join(path, key);
    if (!has(o, key) || o[key] === undefined) {
      if (required) this.error(p, `"${key}" is missing. Add a text.`);
      return undefined;
    }
    const v = o[key];
    if (typeof v !== 'string') {
      this.error(p, `"${key}" must be text, but it is ${describe(v)}. If you mean text, put it in quotes.`);
      return undefined;
    }
    if (!v.trim()) {
      this.error(p, `"${key}" is empty. Add a text.`);
      return undefined;
    }
    return v;
  }

  /** A required or optional map. */
  map(o: Obj, key: string, path: string, required = true): Obj | undefined {
    const p = join(path, key);
    if (!has(o, key) || o[key] === undefined) {
      if (required) this.error(p, `"${key}" is missing. Add a map (key: value lines).`);
      return undefined;
    }
    if (!isObj(o[key])) {
      this.error(p, `"${key}" must be a map (key: value lines), but it is ${describe(o[key])}.`);
      return undefined;
    }
    return o[key] as Obj;
  }

  /** A map where every value is a non-empty text. */
  textMap(o: Obj, key: string, path: string, required = true): Record<string, string> | undefined {
    const m = this.map(o, key, path, required);
    if (!m) return undefined;
    for (const k of Object.keys(m)) this.text(m, k, join(path, key));
    return m as Record<string, string>;
  }

  /** A list of non-empty texts with at least one entry. */
  textList(o: Obj, key: string, path: string, required = true): string[] | undefined {
    const p = join(path, key);
    if (!has(o, key) || o[key] === undefined) {
      if (required) this.error(p, `"${key}" is missing. Add a list with at least one text.`);
      return undefined;
    }
    const v = o[key];
    if (!Array.isArray(v)) {
      this.error(p, `"${key}" must be a list, but it is ${describe(v)}.`);
      return undefined;
    }
    if (!v.length) this.error(p, `"${key}" is an empty list. Add at least one text, or remove the key.`);
    v.forEach((x, i) => {
      if (typeof x !== 'string' || !x.trim()) this.error(`${p}[${i}]`, `Entry ${i + 1} of "${key}" must be a non-empty text, but it is ${describe(x)}.`);
    });
    return v as string[];
  }

  /** A "?" tip: a text in the small part of Markdown. A link that is not safe to open is only words. */
  tip(o: Obj, path: string): string | undefined {
    return this.rich(o, 'tip', path, false);
  }

  /** A help text in the small part of Markdown. A link that is not safe to open gives a warning. */
  rich(o: Obj, key: string, path: string, required = true): string | undefined {
    const text = this.text(o, key, path, required);
    this.links(text, join(path, key));
    return text;
  }

  links(text: string | undefined, path: string) {
    for (const link of linksIn(text ?? '')) {
      if (!link.safe) this.warn(path, `The link to "${link.href}" does not open: a link must start with https://, http:// or mailto:. The page shows only its words.`);
    }
  }

  /**
   * The blocks of a form step or of a guided question. Each block is a map with one kind key: `section`
   * (form steps), `note`, `text`, `quote` or `picture`. Guided blocks can have `place`.
   */
  blocks(o: Obj, path: string, form: boolean) {
    if (!has(o, 'blocks')) return;
    const p = join(path, 'blocks');
    if (!Array.isArray(o.blocks)) return this.error(p, `"blocks" must be a list, but it is ${describe(o.blocks)}.`);
    const kinds = form ? BLOCK_KINDS : BLOCK_KINDS.filter((k) => k !== 'section');
    o.blocks.forEach((b, i) => {
      const bp = `${p}[${i}]`;
      if (!isObj(b)) return this.error(bp, `A block must be a map with one of ${kinds.join(', ')}, but it is ${describe(b)}.`);
      const found = kindsOf(b);
      if (!found.length) return this.error(bp, `A block needs one of the keys ${kinds.join(', ')}.`);
      if (found.length > 1) return this.error(bp, `A block has one of the keys ${kinds.join(', ')}, but this one has ${found.join(' and ')}. Make a block for each.`);
      const kind = found[0];
      if (kind === 'section' && !form) return this.error(`${bp}.section`, 'A section is for the steps of a form. A question shows its choices; use "note", "text", "quote" or "picture" here.');
      if (kind === 'section') {
        this.text(b, 'section', bp);
        const fields = this.textList(b, 'fields', bp, false);
        (fields ?? []).forEach((f, k) => {
          if (typeof f === 'string' && fields!.indexOf(f) !== k) this.error(`${bp}.fields[${k}]`, `"${f}" is in "fields" two times.`);
        });
      } else if (kind === 'quote') {
        this.rich(b, 'quote', bp);
        this.text(b, 'source', bp, false);
      } else if (kind === 'picture') {
        const file = this.text(b, 'picture', bp);
        const problem = file === undefined ? null : imageNameProblem(file);
        if (problem) this.error(`${bp}.picture`, problem);
        if (!has(b, 'alt')) this.error(`${bp}.alt`, 'A picture needs "alt": a short text that says what the picture shows, for people who cannot see it.');
        else this.text(b, 'alt', bp);
        this.text(b, 'caption', bp, false);
      } else this.rich(b, kind, bp);
      if (kind === 'note' && has(b, 'tone') && !NOTE_TONES.includes(b.tone as NoteTone)) this.error(`${bp}.tone`, `"${String(b.tone)}" is not a tone of a note. Use ${NOTE_TONES.join(', ')}.`);
      // a guided question places its blocks; a form step can hide a block with a condition
      const more = form ? ['showIf'] : ['place'];
      if (!form && has(b, 'place') && b.place !== 'above' && b.place !== 'below') this.error(`${bp}.place`, `"place" must be above or below, but it is ${describe(b.place)}.`);
      if (form) this.text(b, 'showIf', bp, false);
      this.unknownKeys(b, [...BLOCK_KEYS[kind], ...more], bp);
    });
  }

  /** Warns about keys that the wizard does not use. */
  unknownKeys(o: Obj, known: readonly string[], path: string) {
    for (const k of Object.keys(o)) if (!known.includes(k)) this.warn(join(path, k), `"${k}" is not a known key here, so it is not used. Known keys: ${known.join(', ')}.`);
  }
}

function describe(v: unknown): string {
  if (v === null) return 'empty (null)';
  if (Array.isArray(v)) return 'a list';
  if (typeof v === 'object') return 'a map';
  if (typeof v === 'string') return v ? `the text "${v}"` : 'an empty text';
  if (typeof v === 'boolean') return `the Boolean ${v}`;
  return `the ${typeof v} ${String(v)}`;
}

/** Null when the name is fine, else the reason in plain English. */
export function fieldNameProblem(name: unknown): string | null {
  if (typeof name !== 'string' || !name) return 'It must be a text.';
  if (RESERVED_NAMES.includes(name)) return `"${name}" is a reserved object name and is not allowed.`;
  if (!FIELD_NAME.test(name)) return `"${name}" is not a plain field name. Start with a letter and use only letters, digits and underscores (no dots, spaces or hyphens).`;
  return null;
}

export { RESERVED_NAMES, terminalActions };

// ------------------------------------------------------------------ shape

export interface ShapeResult {
  mode: WizardMode;
  problems: Problem[];
}

/** Checks the whole shape of a parsed sidecar. The data is not changed. */
export function validateSidecarShape(data: unknown, positions?: Positions): ShapeResult {
  const c = new Check(positions);
  if (!isObj(data)) {
    c.error('', `The sidecar must be a map of keys (schemaVersion, model, ...), but it is ${describe(data)}.`);
    return { mode: 'form', problems: c.problems };
  }
  if (has(data, 'mode') && data.mode !== 'guided' && data.mode !== 'form') c.error('mode', `"mode" must be guided or form, but it is ${describe(data.mode)}.`);
  const mode = modeOf(data as Sidecar);
  if (mode === 'guided') guidedShape(data, c);
  else formShape(data, c);
  return { mode, problems: c.problems };
}

function guidedShape(d: Obj, c: Check) {
  c.unknownKeys(d, GUIDED_KEYS, '');
  if (d.schemaVersion !== 1) c.error('schemaVersion', `"schemaVersion" must be the integer 1 (without quotes), but it is ${has(d, 'schemaVersion') ? describe(d.schemaVersion) : 'missing'}.`);
  c.text(d, 'contentVersion', '', false);

  // model
  const model = c.map(d, 'model', '');
  const contract = model && typeof model.contract === 'string' && CONTRACTS.includes(model.contract) ? (model.contract as 'review' | 'basic') : 'review';
  const basic = contract === 'basic';
  if (model) {
    if (has(model, 'contract') && (typeof model.contract !== 'string' || !CONTRACTS.includes(model.contract))) {
      c.error('model.contract', `"contract" must be review or basic, but it is ${describe(model.contract)}.`);
    }
    const file = c.text(model, 'file', 'model');
    if (file && /[\\/]/.test(file)) c.error('model.file', `"file" must be the file name only, without a folder: "${file.split(/[\\/]/).pop()}".`);
    const spec = c.text(model, 'specification', 'model');
    if (spec && spec !== 'OMG DMN 1.6') c.error('model.specification', `"specification" must be 'OMG DMN 1.6', but it is "${spec}".`);
    c.text(model, 'version', 'model');
    const intake = c.text(model, 'intakeDecision', 'model');
    const input = c.text(model, 'intakeInput', 'model');
    if (input && fieldNameProblem(input)) c.error('model.intakeInput', `"intakeInput" is not a valid name. ${fieldNameProblem(input)}`);
    // the formal decision belongs to a review; a basic wizard can name one too
    const formal = c.text(model, 'formalDecision', 'model', !basic);
    if (intake && formal && intake === formal) c.error('model.formalDecision', `"formalDecision" must name a different decision than "intakeDecision" ("${intake}").`);
    if (has(model, 'formalInputs')) c.textList(model, 'formalInputs', 'model');
  }

  // presentation
  // only the title is necessary: the other texts have built-in words
  const pres = c.map(d, 'presentation', '');
  if (pres) for (const k of PRESENTATION_TEXTS) c.text(pres, k, 'presentation', k === 'title');

  // replay
  const replay = c.map(d, 'replay', '');
  if (replay) {
    const initial = c.map(replay, 'initial', 'replay');
    if (initial) {
      // the designs of a review start empty; the contract basic has no designs
      if (!basic && (!Array.isArray(initial.candidates) || initial.candidates.length)) c.error('replay.initial.candidates', '"replay.initial" must include "candidates: []" (an empty list).');
      for (const k of Object.keys(initial)) {
        const why = fieldNameProblem(k);
        if (why) c.error(`replay.initial.${k}`, `The start value "${k}" is not a valid field name. ${why}`);
      }
    }
  }

  if (basic) {
    for (const k of REVIEW_ONLY_KEYS) if (has(d, k)) c.warn(k, `"${k}" is for the contract review (designs and checks). With "contract: basic" it is not used. Remove it, or use "itemLabels" for the labels of the loop items.`);
  }
  const itemLabels = c.textMap(d, 'itemLabels', '', false);
  if (itemLabels && !basic) c.warn('itemLabels', '"itemLabels" is for the contract basic (the loop items of "question.item"). With the contract review it is not used. Add "contract: basic" to "model", or use "candidateKinds" and "gateLabels".');
  for (const id of Object.keys(itemLabels ?? {})) if (RESERVED_NAMES.includes(id)) c.error(`itemLabels.${id}`, `"${id}" is a reserved object name and cannot be an item ID.`);
  const kinds = c.textMap(d, 'candidateKinds', '', false);
  const gateLabels = c.textMap(d, 'gateLabels', '', false);
  for (const id of Object.keys(gateLabels ?? {})) if (RESERVED_NAMES.includes(id)) c.error(`gateLabels.${id}`, `"${id}" is a reserved object name and cannot be a check ID.`);

  // gate guidance
  const guidance = c.map(d, 'gateGuidance', '', false);
  let usesRecovery = false;
  if (guidance) {
    for (const id of Object.keys(guidance)) {
      const p = `gateGuidance.${id}`;
      if (!gateLabels || !has(gateLabels, id)) c.error(p, `The check "${id}" has guidance but no label. Add "${id}" to "gateLabels" too.`);
      const g = c.map(guidance, id, 'gateGuidance');
      if (!g) continue;
      whyBlock(g, p, c);
      for (const k of ['check', 'evidence']) c.rich(g, k, p);
      c.text(g, 'source', p);
      if (has(g, 'conditions')) c.textList(g, 'conditions', p);
      if (has(g, 'recovery') && typeof g.recovery !== 'boolean') c.error(`${p}.recovery`, `"recovery" must be true or false (without quotes), but it is ${describe(g.recovery)}.`);
      if (g.recovery === true) usesRecovery = true;
    }
  }
  for (const id of Object.keys(gateLabels ?? {})) {
    if (!guidance || !has(guidance, id)) c.error(`gateLabels.${id}`, `The check "${id}" has a label but no guidance. Add "${id}" to "gateGuidance" too.`);
  }
  const recovery = c.map(d, 'recoveryGuidance', '', false);
  if (recovery) for (const k of ['check', 'evidence', 'source']) c.text(recovery, k, 'recoveryGuidance');
  else if (usesRecovery && !has(d, 'recoveryGuidance')) c.error('recoveryGuidance', 'A check uses "recovery: true", so "recoveryGuidance" is needed. Add it with "check", "evidence" and "source".');

  // questions
  const questions = c.map(d, 'questions', '');
  if (questions) {
    if (!Object.keys(questions).length) c.error('questions', '"questions" is empty. Add at least one question.');
    for (const key of Object.keys(questions)) questionShape(questions, key, { kinds, gateLabels, itemLabels, basic, yesNo: labelsOf(d as unknown as GuidedSidecar) }, c);
  }
  if (has(d, 'navigation')) guidedNavigation(d, questions, c);

  // results
  const results = c.map(d, 'results', '');
  let actions: string[] = [];
  if (results) {
    actions = Object.keys(results).filter((k) => !RESULT_RESERVED_KEYS.includes(k));
    if (!actions.length) c.error('results', '"results" has no terminal action. Add at least one, with "title" and "next".');
    for (const a of actions) {
      const r = c.map(results, a, 'results');
      if (!r) continue;
      c.text(r, 'title', `results.${a}`);
      c.rich(r, 'next', `results.${a}`);
      c.tip(r, `results.${a}`);
      if (a === 'ASK') c.error('results.ASK', '"ASK" is the action for a question. It cannot be a result.');
    }
    c.textMap(results, 'reasons', 'results', false);
    c.textMap(results, 'openItems', 'results', false);
  }

  // trace
  const trace = c.map(d, 'trace', '', false);
  if (trace) {
    for (const k of ['inProgressTitle', 'resultTitle', 'boundary']) c.text(trace, k, 'trace');
    const states = c.map(trace, 'gateStates', 'trace');
    if (states) {
      for (const k of GATE_STATES) c.text(states, k, 'trace.gateStates');
      c.unknownKeys(states, GATE_STATES, 'trace.gateStates');
    }
    const reasons = c.textMap(trace, 'routeReasons', 'trace', false);
    for (const a of Object.keys(reasons ?? {})) {
      if (results && !actions.includes(a)) c.error(`trace.routeReasons.${a}`, `"${a}" is not a terminal action in "results". The actions are: ${quote(actions)}.`);
    }
  }

  // route map
  const routeMap = c.map(d, 'routeMap', '', false);
  if (routeMap) {
    for (const k of ROUTE_TEXTS) c.text(routeMap, k, 'routeMap');
    for (const k of ROUTE_KEYS_NOT_USED) {
      if (has(routeMap, k)) c.warn(`routeMap.${k}`, `"${k}" is not used: the route outline takes its parts from "stage" of the questions, and its notes from "trace". Remove it.`);
    }
    c.unknownKeys(routeMap, [...ROUTE_TEXTS, ...ROUTE_KEYS_NOT_USED], 'routeMap');
  }

  // export
  const exp = c.map(d, 'export', '', false);
  if (exp) exportShape(exp, c, true);

  // adr
  const adr = c.map(d, 'adr', '', false);
  if (adr) {
    c.text(adr, 'scopeBoundary', 'adr');
    for (const k of ADR_LISTS) c.textList(adr, k, 'adr');
    const route = c.map(adr, 'routeActions', 'adr', false);
    for (const a of Object.keys(route ?? {})) {
      if (results && !actions.includes(a)) c.error(`adr.routeActions.${a}`, `"${a}" is not a terminal action in "results". The actions are: ${quote(actions)}.`);
      c.textList(route!, a, 'adr.routeActions');
    }
  }
  wordsShape(d, c, true);
  glossaryShape(d, c);
  lookShape(d, c, true);
}

const HELP_PLACES = ['inline', 'tips', 'panel'];
const FIELD_LAYOUTS = ['columns', 'single'];
/** navigation.style columns gives a warning from this many steps. */
const COLUMNS_WARN_FROM = 8;

/** The key `look`: how the page looks: the layout, where the help goes, the density, the fields, the theme and the logo. */
function lookShape(d: Obj, c: Check, guided: boolean) {
  const look = c.map(d, 'look', '', false);
  if (!look) return;
  c.unknownKeys(look, ['layout', 'help', 'density', 'fields', 'buttons', 'theme', 'logo'], 'look');
  const layout = c.text(look, 'layout', 'look', false);
  if (layout && !(LAYOUTS as readonly string[]).includes(layout)) c.error('look.layout', `"${layout}" is not a layout. Use ${LAYOUTS.join(', ')}.`);
  const help = c.text(look, 'help', 'look', false);
  if (help && !HELP_PLACES.includes(help)) c.error('look.help', `"${help}" is not a place for the help. Use inline, tips or panel.`);
  if (help === 'panel' && !guided) c.warn('look.help', 'The help panel is for guided wizards. A form shows the help in the page, as with "inline". Use "tips" to put the help of the fields into their "?" tips.');
  else if (help === 'panel' && (layout === 'focus' || layout === 'document' || layout === 'conversation')) c.warn('look.help', `The help panel is for the card layout. With the layout ${layout}, the help is in the page, as with "inline".`);
  if (layout === 'conversation' && !guided) c.warn('look.layout', 'The layout conversation is for guided wizards. A form shows as with the layout card. Use card, focus or document.');
  // the document layout shows all the parts in the page: there is no route to show or to hide.
  // In a form, "none" takes away the lines of the steps to come.
  const nav = d.navigation;
  if (layout === 'document' && nav && typeof nav === 'object' && !Array.isArray(nav) && has(nav as Obj, 'style')) {
    const style = (nav as Obj).style;
    if (guided) c.warn('navigation.style', 'The document layout shows all the parts in the page, so "style" has no effect. Remove it, or use the layout card or focus.');
    else if (style !== 'none') c.warn('navigation.style', `The document layout shows the steps in the page, so "style: ${String(style)}" has no effect. Use "none" to show only the steps that are done and the step on the page. Or use the layout card or focus.`);
  }
  // the conversation layout shows the answers as a log: there is no outline
  if (layout === 'conversation' && guided && nav && typeof nav === 'object' && !Array.isArray(nav) && has(nav as Obj, 'style')) {
    c.warn('navigation.style', 'The conversation layout shows the answers as a log, not as an outline, so "style" has no effect. Remove it, or use the layout card or focus.');
  }
  const density = c.text(look, 'density', 'look', false);
  if (density && !(DENSITIES as readonly string[]).includes(density)) c.error('look.density', `"${density}" is not a density. Use comfortable or compact.`);
  const fields = c.text(look, 'fields', 'look', false);
  if (fields && !FIELD_LAYOUTS.includes(fields)) c.error('look.fields', `"${fields}" is not a way to put the fields. Use columns or single.`);
  else if (fields && guided) c.warn('look.fields', 'The fields are for forms. A guided wizard has one question on each page, so "fields" has no effect. Remove it.');
  const buttons = c.text(look, 'buttons', 'look', false);
  if (buttons && !(RESULT_BUTTONS as readonly string[]).includes(buttons)) c.error('look.buttons', `"${buttons}" is not a place for the buttons. Use ${RESULT_BUTTONS.join(', ')}.`);
  themeShape(look, c);
  logoShape(look, c);
}

/** `look.logo`: a picture file next to the sidecar, or a map with `file` and `alt`. */
function logoShape(look: Obj, c: Check) {
  if (!has(look, 'logo')) return;
  const logo = look.logo;
  let file: string | undefined;
  let path = 'look.logo';
  if (typeof logo === 'string') file = c.text(look, 'logo', 'look');
  else if (isObj(logo)) {
    path = 'look.logo.file';
    file = c.text(logo, 'file', 'look.logo');
    c.text(logo, 'alt', 'look.logo', false);
    c.unknownKeys(logo, ['file', 'alt'], 'look.logo');
  } else return c.error('look.logo', `"logo" must be a picture file next to the sidecar, for example logo.svg, or a map with "file" and "alt", but it is ${describe(logo)}.`);
  const problem = file === undefined ? null : imageNameProblem(file);
  if (problem) c.error(path, problem);
}

/** `look.theme`: mode, accent (with the contrast check), surface, corners and font names. */
function themeShape(look: Obj, c: Check) {
  const theme = c.map(look, 'theme', 'look', false);
  if (!theme) return;
  const p = 'look.theme';
  c.unknownKeys(theme, ['mode', 'accent', 'surface', 'corners', 'font'], p);
  const mode = c.text(theme, 'mode', p, false);
  if (mode && !(THEME_MODES as readonly string[]).includes(mode)) c.error(`${p}.mode`, `"${mode}" is not a mode. Use light, dark or auto.`);
  if (has(theme, 'accent') && theme.accent === null) {
    // In YAML, # starts a comment: `accent: #0077A4` is an empty value.
    c.error(`${p}.accent`, 'The accent is empty. In YAML, "#" starts a comment: put the colour in quotes, for example accent: "#0077A4".');
  } else {
    const accent = c.text(theme, 'accent', p, false);
    const problem = accent === undefined ? null : accentProblem(accent);
    if (problem) c.error(`${p}.accent`, problem);
  }
  const surface = c.text(theme, 'surface', p, false);
  if (surface && !(SURFACES as readonly string[]).includes(surface)) c.error(`${p}.surface`, `"${surface}" is not a surface. Use sand or white.`);
  if (has(theme, 'corners') && theme.corners !== undefined) {
    const v = theme.corners;
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX_CORNERS) c.error(`${p}.corners`, `"corners" must be a whole number of pixels from 0 to ${MAX_CORNERS}, but it is ${describe(v)}.`);
  }
  if (has(theme, 'font') && theme.font !== undefined) {
    const v = theme.font;
    // a text can have more names, split by commas: "Inter, Segoe UI"
    const list: unknown[] = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [v];
    if (Array.isArray(v) && !v.length) c.error(`${p}.font`, '"font" is an empty list. Give one or more font names, or remove the key.');
    list.forEach((name, i) => {
      const at = Array.isArray(v) ? `${p}.font[${i}]` : `${p}.font`;
      if (typeof name === 'string' && !name.trim()) c.error(at, 'A font name is empty. Remove the extra comma, or write a name.');
      else if (typeof name !== 'string') c.error(at, `A font name must be a text, but it is ${describe(name)}.`);
      else {
        const problem = fontProblem(name.trim());
        if (problem) c.error(at, problem);
      }
    });
  }
}

/**
 * The key `glossary`: a map from a term to its meaning (a text), or to a map with `text`, `source` and
 * `also` (other forms of the term). A term or another form can be there only once, in any case.
 */
function glossaryShape(d: Obj, c: Check) {
  const g = c.map(d, 'glossary', '', false);
  if (!g) return;
  const seen = new Map<string, string>();
  const name = (n: string, term: string, path: string) => {
    const k = n.trim().replace(/\s+/g, ' ').toLowerCase();
    const other = seen.get(k);
    if (other !== undefined) c.error(path, other === term ? `"${n}" is two times in the entry "${term}".` : `"${n}" is already in the glossary, in the entry "${other}". A word can mark only one entry.`);
    else seen.set(k, term);
  };
  for (const term of Object.keys(g)) {
    const p = `glossary.${term}`;
    if (!term.trim()) {
      c.error(p, 'A term of the glossary is empty. Write the term as the key.');
      continue;
    }
    name(term, term, p);
    const v = g[term];
    if (typeof v === 'string') {
      if (!v.trim()) c.error(p, `The meaning of "${term}" is empty. Add a text.`);
      c.links(v, p);
    } else if (isObj(v)) {
      c.rich(v, 'text', p);
      c.text(v, 'source', p, false);
      c.textList(v, 'also', p, false)?.forEach((a, i) => typeof a === 'string' && a.trim() && name(a, term, `${p}.also[${i}]`));
      c.unknownKeys(v, ['text', 'source', 'also'], p);
    } else c.error(p, `An entry of the glossary must be a text, or a map with "text", "source" and "also", but it is ${describe(v)}.`);
  }
}

/** The keys `language` and `labels`: the built-in words of the wizard. */
function wordsShape(d: Obj, c: Check, guided: boolean) {
  const language = c.text(d, 'language', '', false);
  if (language) {
    const code = language.trim().toLowerCase().split(/[-_]/)[0];
    if (code !== 'en' && languageOf({ language } as never) === 'en') {
      c.warn('language', `There is no word list for the language "${language}", so the built-in words are English. The languages are: ${Object.keys(LANGUAGES).join(', ')}. Use "labels" for words in another language.`);
    }
  }
  const labels = c.map(d, 'labels', '', false);
  for (const k of Object.keys(labels ?? {})) {
    // a guided wizard leaves a heading or a note out when its label is an empty text
    if (guided && labels![k] === '' && (LABELS_THAT_CAN_BE_EMPTY as readonly string[]).includes(k)) continue;
    c.text(labels!, k, 'labels');
  }
}

function exportShape(exp: Obj, c: Check, required: boolean) {
  const p = 'export.explicitActions';
  if (!has(exp, 'explicitActions')) {
    if (required) c.error(p, '"explicitActions" is missing. Add a list, for example [print, download-markdown]. Use [] for no extra actions.');
    return;
  }
  const list = exp.explicitActions;
  if (!Array.isArray(list)) return c.error(p, `"explicitActions" must be a list, but it is ${describe(list)}.`);
  list.forEach((a, i) => {
    if (typeof a !== 'string') c.error(`${p}[${i}]`, `Entry ${i + 1} of "explicitActions" must be text, but it is ${describe(a)}.`);
    else if (!EXPORT_ACTIONS.includes(a)) c.warn(`${p}[${i}]`, `"${a}" is not a known export action, so it does nothing. Known actions: ${EXPORT_ACTIONS.join(', ')}.`);
  });
  submitShape(exp, list.includes('submit'), c);
}

/** `export.submit`: where the Submit button sends the result. */
function submitShape(exp: Obj, asked: boolean, c: Check) {
  const p = 'export.submit';
  if (!has(exp, 'submit') || exp.submit === undefined) {
    if (asked) c.error(p, '"explicitActions" has submit, but "export.submit" is missing. Add it with "targetOrigin": the origin of the page that embeds the wizard (for example https://example.sharepoint.com), or \'*\' for any page.');
    return;
  }
  const submit = c.map(exp, 'submit', 'export');
  if (!submit) return;
  if (!asked) c.warn(p, '"export.submit" is set, but "explicitActions" does not have submit, so there is no Submit button. Add submit to the list.');
  const origin = c.text(submit, 'targetOrigin', p);
  if (origin !== undefined && !isTargetOrigin(origin.trim())) c.error(`${p}.targetOrigin`, `"targetOrigin" must be an origin such as https://example.sharepoint.com (no path after the host), or '*' for any page. It is ${JSON.stringify(origin)}.`);
  c.text(submit, 'label', p, false);
  if (has(submit, 'timeoutMs') && !isTimeout(submit.timeoutMs)) c.error(`${p}.timeoutMs`, `"timeoutMs" must be a whole number of milliseconds from ${SUBMIT_TIMEOUT_MIN_MS} to ${SUBMIT_TIMEOUT_MAX_MS} (one second to ten minutes), but it is ${describe(submit.timeoutMs)}.`);
  c.unknownKeys(submit, ['targetOrigin', 'label', 'timeoutMs'], p);
}

function whyBlock(o: Obj, path: string, c: Check) {
  const why = c.map(o, 'why', path);
  if (!why) return;
  c.rich(why, 'matters', `${path}.why`);
  c.rich(why, 'strategy', `${path}.why`);
}

function questionShape(questions: Obj, key: string, maps: { kinds?: Obj; gateLabels?: Obj; itemLabels?: Obj; basic: boolean; yesNo: { yes: string; no: string } }, c: Check) {
  const p = `questions.${key}`;
  const q = c.map(questions, key, 'questions');
  if (!q) return;
  for (const k of ['stage', 'title']) c.text(q, k, p);
  // the why, the reference and the help are optional: a page without them is shorter
  c.text(q, 'source', p, false);
  c.rich(q, 'help', p, false);
  if (has(q, 'why')) whyBlock(q, p, c);

  const control = c.text(q, 'control', p);
  if (control && !CONTROLS.includes(control)) c.error(`${p}.control`, `"${control}" is not a control. Use single, multiple-or-exclusive, number, date, text or yesno.`);
  const typed = control === 'number' || control === 'date' || control === 'text';
  typedKeys(q, p, control, c);
  if (has(q, 'bind')) bindShape(q.bind, `${p}.bind`, c, maps.basic);
  else c.error(`${p}.bind`, '"bind" is missing. Say where the answer goes, for example {op: set, field: myField}.');

  // options
  const fixedIds = new Map<string, string>();
  for (const source of ['choices', 'extraChoices']) {
    const m = c.map(q, source, p, false);
    if (!m) continue;
    for (const id of Object.keys(m)) {
      const cp = `${p}.${source}.${id}`;
      if (fixedIds.has(id)) c.error(cp, `The option ID "${id}" is used in both "choices" and "extraChoices". Option IDs must be unique.`);
      fixedIds.set(id, source);
      choiceShape(m[id], cp, c, maps.basic);
    }
  }
  let dynamicIds: string[] | undefined;
  if (has(q, 'choicesFrom')) {
    if (q.choicesFrom !== 'question.optionIds') c.error(`${p}.choicesFrom`, `"choicesFrom" must be question.optionIds, but it is ${describe(q.choicesFrom)}.`);
    const from = c.text(q, 'labelsFrom', p);
    const sources = maps.basic ? BASIC_LABEL_SOURCES : LABEL_SOURCES;
    if (from && !sources.includes(from)) {
      c.error(`${p}.labelsFrom`, maps.basic && LABEL_SOURCES.includes(from)
        ? `"${from}" is for the contract review. With "contract: basic" the labels of the options of the model are in "itemLabels": use "labelsFrom: itemLabels".`
        : `"labelsFrom" must be ${sources.length > 1 ? `one of ${sources.join(', ')}` : sources[0]}, but it is "${from}".`);
    }
    if (from === 'itemLabels') dynamicIds = Object.keys(maps.itemLabels ?? {});
    if (from === 'candidateKinds') {
      if (!maps.kinds) c.error(`${p}.labelsFrom`, 'This question takes its labels from "candidateKinds", but the sidecar has no "candidateKinds" map.');
      dynamicIds = Object.keys(maps.kinds ?? {});
    }
    if (from === 'gateLabels') {
      if (!maps.gateLabels) c.error(`${p}.labelsFrom`, 'This question takes its labels from "gateLabels", but the sidecar has no "gateLabels" map.');
      dynamicIds = Object.keys(maps.gateLabels ?? {});
    }
  } else if (has(q, 'labelsFrom')) {
    c.error(`${p}.labelsFrom`, '"labelsFrom" is only used together with "choicesFrom: question.optionIds". Add "choicesFrom" or remove "labelsFrom".');
  }
  for (const id of dynamicIds ?? []) {
    if (fixedIds.has(id)) c.error(`${p}.${fixedIds.get(id)}.${id}`, `The option ID "${id}" is also an ID in "${q.labelsFrom}", which the model can offer here. Option IDs must be unique across "choices", the model's options and "extraChoices".`);
  }
  if (typed || control === 'yesno') {
    // the user writes the answer, or the answers are Yes and No: only other answers (extraChoices) can be added
    const own = control === 'yesno' ? 'has the answers Yes and No' : 'has no options: the user writes the answer';
    for (const k of ['choices', 'choicesFrom']) if (has(q, k)) c.error(`${p}.${k}`, `The control ${control} ${own}. Remove "${k}". Other answers, such as "Not sure yet", go in "extraChoices".`);
    if (control === 'yesno') for (const id of ['yes', 'no']) if (fixedIds.get(id) === 'extraChoices') c.error(`${p}.extraChoices.${id}`, `"${id}" is the ID of the built-in answer ${id === 'yes' ? 'Yes' : 'No'} of the control yesno. Use another ID.`);
  } else if (!fixedIds.size && !has(q, 'choicesFrom')) c.error(p, 'This question has no options. Add "choices", or "choicesFrom: question.optionIds" with "labelsFrom".');
  if (control === 'multiple-or-exclusive' && !has(q, 'choicesFrom')) {
    c.error(`${p}.control`, 'The control multiple-or-exclusive needs options from the model. Add "choicesFrom: question.optionIds" with "labelsFrom", or use the control single.');
  }
  if (typed && has(q, 'bind') && isObj(q.bind) && q.bind.op !== undefined && ['setConstant', 'addCandidate'].includes(q.bind.op as string)) {
    c.error(`${p}.bind.op`, `The binding "${String(q.bind.op)}" cannot take the value that the user writes. With the control ${control} use set${maps.basic ? ' or setMapValue' : ', setCandidate or setCandidateMapValue'}.`);
  }
  if (typed && has(q, 'display')) c.warn(`${p}.display`, `"display" is not used with the control ${control}: the answer is a box. Remove it.`);
  else displayShape(q, p, c, {
    multiple: control === 'multiple-or-exclusive',
    // the labels are known when all options are fixed; with more answers the display is for the options of the model
    labels: !has(q, 'choicesFrom') && control !== 'multiple-or-exclusive'
      ? [...(control === 'yesno' ? [maps.yesNo.yes, maps.yesNo.no] : []), ...['choices', 'extraChoices'].flatMap((k) => (isObj(q[k]) ? Object.values(q[k] as Obj) : [])).map((ch) => (typeof ch === 'string' ? ch : isObj(ch) && typeof ch.label === 'string' ? ch.label : ''))]
      : null,
    choices: ['choices', 'extraChoices'].flatMap((k) => (isObj(q[k]) ? Object.entries(q[k] as Obj).map(([id, ch]) => ({ path: `${p}.${k}.${id}`, choice: ch, model: false })) : [])),
  });

  // guidance
  const guidance = c.map(q, 'guidance', p, false);
  if (guidance) {
    if (has(guidance, 'consider')) c.textList(guidance, 'consider', `${p}.guidance`);
    c.text(guidance, 'example', `${p}.guidance`, false);
    c.unknownKeys(guidance, ['consider', 'example'], `${p}.guidance`);
  }
  if (maps.basic) {
    for (const k of ['helpByGate', 'displayContext', 'comparisonGuidance']) if (has(q, k)) c.warn(`${p}.${k}`, `"${k}" is for the contract review (designs and checks). With "contract: basic" it is not used. Remove it.`);
  }
  const helpByGate = c.textMap(q, 'helpByGate', p, false);
  for (const id of Object.keys(helpByGate ?? {})) {
    if (!maps.gateLabels || !has(maps.gateLabels, id)) c.error(`${p}.helpByGate.${id}`, `"${id}" is not a check in "gateLabels".`);
  }
  if (has(q, 'displayContext')) {
    const list = q.displayContext;
    if (!Array.isArray(list) || list.some((x) => x !== 'comparisonLenses')) c.error(`${p}.displayContext`, '"displayContext" must be the list [comparisonLenses]. No other context can be shown.');
  }
  c.textMap(q, 'comparisonGuidance', p, false);
  c.text(q, 'mapLabel', p, false);
  c.tip(q, p);
  c.blocks(q, p, false);
  if (has(q, 'mapSection')) c.warn(`${p}.mapSection`, '"mapSection" is not used: the route outline puts each answer in the part of its "stage". Remove it.');
  placeholders(q, p, c, maps.basic);
  c.unknownKeys(
    q,
    ['stage', 'title', 'control', 'bind', 'why', 'source', 'help', 'tip', 'guidance', 'helpByGate', 'displayContext', 'comparisonGuidance', 'mapLabel', 'mapSection', 'choices', 'choicesFrom', 'labelsFrom', 'extraChoices', 'display', 'blocks', ...Object.keys(TYPED_KEYS)],
    p,
  );
}

/** The keys of a typed answer: each one only with its controls, with values of the right kind, and min not after max. */
function typedKeys(q: Obj, p: string, control: string | undefined, c: Check) {
  for (const [k, controls] of Object.entries(TYPED_KEYS)) {
    if (!has(q, k)) continue;
    if (!control || !controls.includes(control)) {
      c.error(`${p}.${k}`, `"${k}" is for the control${controls.length > 1 ? 's' : ''} ${controls.join(', ').replace(/, ([^,]*)$/, ' and $1')}${control ? `, not for ${control}` : ''}. Remove it or change the control.`);
      continue;
    }
    if (k === 'unit' || k === 'placeholder') c.text(q, k, p);
    if (k === 'multiline' && typeof q[k] !== 'boolean') c.error(`${p}.${k}`, `"multiline" must be true or false, but it is ${describe(q[k])}.`);
    if ((k === 'min' || k === 'max') && control === 'number' && (typeof q[k] !== 'number' || !Number.isFinite(q[k]))) c.error(`${p}.${k}`, `"${k}" must be a number, but it is ${describe(q[k])}.`);
    if ((k === 'min' || k === 'max') && control === 'date' && !isDateValue(q[k])) {
      c.error(`${p}.${k}`, `"${k}" must be a date written as YYYY-MM-DD in quotes, for example '2026-01-31', but it is ${describe(q[k])}.`);
    }
  }
  const ok = (v: unknown) => (control === 'number' ? typeof v === 'number' && Number.isFinite(v) : control === 'date' && isDateValue(v));
  if (ok(q.min) && ok(q.max) && (q.min as number | string) > (q.max as number | string)) c.error(`${p}.min`, `"min" (${String(q.min)}) is after "max" (${String(q.max)}). No answer can fit.`);
}

function choiceShape(choice: unknown, path: string, c: Check, basic: boolean) {
  if (typeof choice === 'string') {
    if (!choice.trim()) c.error(path, 'The label of this option is empty.');
    return;
  }
  if (!isObj(choice)) return c.error(path, `An option must be a label (text) or a map with "label", but it is ${describe(choice)}.`);
  c.text(choice, 'label', path);
  c.text(choice, 'description', path, false);
  c.tip(choice, path);
  iconShape(choice, path, c);
  if (has(choice, 'bind')) bindShape(choice.bind, `${path}.bind`, c, basic);
  c.unknownKeys(choice, ['label', 'description', 'tip', 'icon', 'value', 'bind'], path);
}

/** `icon` of a choice: the name of a built-in icon, or a picture file next to the sidecar. */
function iconShape(choice: Obj, path: string, c: Check) {
  const name = c.text(choice, 'icon', path, false);
  if (name === undefined) return;
  if (isImageFile(name)) {
    const problem = imageNameProblem(name);
    if (problem) c.error(`${path}.icon`, problem);
  } else if (!isIconName(name)) c.error(`${path}.icon`, `"${name}" is not a built-in icon or a picture file (.png, .svg, .jpg, .webp or .gif). The icons are: ${ICON_NAMES.join(', ')}.`);
}

/**
 * `display` of a guided question or a form field. A display that does not fit gives a warning: the page
 * shows a list then. `labels` are the labels of the choices when they are known before the wizard runs.
 */
function displayShape(o: Obj, path: string, c: Check, about: { multiple: boolean; labels: string[] | null; choices: { path: string; choice: unknown }[]; checked?: boolean }) {
  // `checked`: the shape of the key was checked before (a form field: its shape, then its fit to the model)
  const display = about.checked ? (o.display as string) : c.text(o, 'display', path, false);
  if (display === undefined) return;
  if (!(CHOICE_DISPLAYS as string[]).includes(display)) {
    c.error(`${path}.display`, `"${display}" is not a display. Use one of: ${CHOICE_DISPLAYS.join(', ')}.`);
    return;
  }
  const d = display as ChoiceDisplay;
  const misfit = about.multiple ? displayMisfit(d, { labels: ['a', 'b'], multiple: true }) : about.labels ? displayMisfit(d, { labels: about.labels }) : null;
  if (misfit) c.warn(`${path}.display`, `${misfit} The page shows the choices as a list.`);
  if (misfit || (d !== 'segments' && d !== 'dropdown' && d !== 'chips')) return;
  // what a short display leaves out
  for (const { path: cp, choice } of about.choices) {
    if (!isObj(choice)) continue;
    if (d !== 'chips' && typeof choice.tip === 'string') c.warn(`${cp}.tip`, `A tip on a choice does not show with the display ${d}. Put the text in the tip of the question or the field, or use another display.`);
    if (d !== 'chips' && typeof choice.icon === 'string') c.warn(`${cp}.icon`, `An icon does not show with the display ${d}. Use cards, tiles, chips or list.`);
    if (typeof choice.description === 'string') c.warn(`${cp}.description`, `A description does not show with the display ${d}. Use cards, tiles or list, or put the text in a tip.`);
  }
}

/**
 * `navigation` of a guided wizard: the style, the progress text, and the parts of the route outline.
 * When `parts` is there, each stage of the questions must be in exactly one part.
 */
function guidedNavigation(d: Obj, questions: Obj | undefined, c: Check) {
  const nav = c.map(d, 'navigation', '');
  if (!nav) return;
  c.unknownKeys(nav, ['style', 'progress', 'parts'], 'navigation');
  const style = c.text(nav, 'style', 'navigation', false);
  if (style && !(GUIDED_NAV_STYLES as readonly string[]).includes(style)) c.error('navigation.style', `"${style}" is not a style of a guided wizard. Use ${GUIDED_NAV_STYLES.join(', ')}.`);
  const progress = c.text(nav, 'progress', 'navigation', false);
  if (progress && !GUIDED_PROGRESS.includes(progress)) c.error('navigation.progress', `"${progress}" is not a progress of a guided wizard. Use ${GUIDED_PROGRESS.join(', ')}.`);
  if (!has(nav, 'parts')) return;
  const parts = nav.parts;
  if (!Array.isArray(parts) || !parts.length) return c.error('navigation.parts', `"parts" must be a list with at least one part, but it is ${describe(parts)}.`);
  const defs = Object.values(questions ?? {}).filter(isObj);
  const stages: string[] = [];
  for (const q of defs) if (typeof q.stage === 'string' && !stages.includes(q.stage)) stages.push(q.stage);
  const placed = new Map<string, string>();
  const titles = new Set<string>();
  let repeats = 0;
  parts.forEach((part, i) => {
    const p = `navigation.parts[${i}]`;
    if (!isObj(part)) return c.error(p, `A part must be a map with "title" and "stages", but it is ${describe(part)}.`);
    c.unknownKeys(part, ['title', 'stages', 'repeat'], p);
    const title = c.text(part, 'title', p);
    if (title !== undefined) {
      if (titles.has(title)) c.error(`${p}.title`, `The title "${title}" is already the title of another part. Give each part its own title.`);
      titles.add(title);
    }
    const own = c.textList(part, 'stages', p) ?? [];
    for (const [j, stage] of own.entries()) {
      if (questions && !stages.includes(stage)) c.error(`${p}.stages[${j}]`, `"${stage}" is not a stage of a question. The stages are: ${quote(stages)}.`);
      else if (placed.has(stage)) c.error(`${p}.stages[${j}]`, `The stage "${stage}" is already in the part "${placed.get(stage)}". A stage can be in one part only.`);
      else placed.set(stage, title ?? String(i + 1));
    }
    if (!has(part, 'repeat')) return;
    repeats++;
    const repeat = c.map(part, 'repeat', p);
    if (!repeat) return;
    c.unknownKeys(repeat, ['title', 'display'], `${p}.repeat`);
    const display = c.text(repeat, 'display', `${p}.repeat`, false);
    if (display !== undefined && !(REPEAT_DISPLAYS as readonly string[]).includes(display)) c.error(`${p}.repeat.display`, `"${display}" is not a display of the designs. Use outline or hub.`);
    const itemTitle = c.text(repeat, 'title', `${p}.repeat`, false);
    for (const [, name] of (itemTitle ?? '').matchAll(/\{([^{}\s]*)\}/g)) {
      if (name !== 'kind' && name !== 'id') c.warn(`${p}.repeat.title`, `"{${name}}" is not filled in: the title of a design can use only {kind} and {id}.`);
    }
    const adds = defs.some((q) => own.includes(q.stage as string) && [q.bind, ...['choices', 'extraChoices'].flatMap((k) => (isObj(q[k]) ? Object.values(q[k] as Obj) : []).map((ch) => (isObj(ch) ? ch.bind : undefined)))].some((b) => isObj(b) && b.op === 'addCandidate'));
    if (questions && !adds) c.warn(`${p}.repeat`, `No question of the part "${title ?? i + 1}" adds a design (addCandidate), so the designs are not in this part. Put "repeat" on the part that adds them.`);
  });
  if (repeats > 1) c.error('navigation.parts', 'Only one part can have "repeat": the designs are one loop.');
  for (const stage of stages) if (!placed.has(stage)) c.error('navigation.parts', `The stage "${stage}" is in no part. Add it to the "stages" of a part.`);
}

/**
 * `{design}` and `{check}` in `title` and `mapLabel`. The model always sends a design for a question that
 * writes to a design, and a check for a question that writes an answer for a check. For another question
 * the page shows the word "Design" or "Check", so the check gives a warning.
 */
function placeholders(q: Obj, p: string, c: Check, basic: boolean) {
  const ops: unknown[] = [isObj(q.bind) ? q.bind.op : undefined];
  for (const k of ['choices', 'extraChoices']) {
    if (isObj(q[k])) for (const ch of Object.values(q[k] as Obj)) if (isObj(ch) && isObj(ch.bind)) ops.push(ch.bind.op);
  }
  if (basic) {
    // the contract basic has one name: the loop item of the question
    for (const key of ['title', 'mapLabel', 'tip']) {
      const text = q[key];
      if (typeof text !== 'string') continue;
      for (const [, name] of text.matchAll(/\{([^{}\s]*)\}/g)) {
        if (name !== 'item') c.warn(`${p}.${key}`, `"{${name}}" is not filled in: with "contract: basic" a question text can use only {item}.`);
        else if (!ops.includes('setMapValue')) c.warn(`${p}.${key}`, '"{item}" needs a question that writes an answer for a loop item (setMapValue). The model can ask this question with no item: then the page shows the word "Item".');
      }
    }
    return;
  }
  const hasDesign = ops.some((op) => op === 'setCandidate' || op === 'setCandidateMapValue');
  const hasCheck = ops.includes('setCandidateMapValue');
  for (const key of ['title', 'mapLabel', 'tip']) {
    const text = q[key];
    if (typeof text !== 'string') continue;
    for (const [, name] of text.matchAll(/\{([^{}\s]*)\}/g)) {
      if (name !== 'design' && name !== 'check') c.warn(`${p}.${key}`, `"{${name}}" is not filled in: a question text can use only {design} and {check}.`);
      else if (name === 'design' && !hasDesign) c.warn(`${p}.${key}`, '"{design}" needs a question that writes to a design (setCandidate or setCandidateMapValue). The model can ask this question with no design: then the page shows the word "Design".');
      else if (name === 'check' && !hasCheck) c.warn(`${p}.${key}`, '"{check}" needs a question that writes an answer for a check (setCandidateMapValue). The model can ask this question with no check: then the page shows the word "Check".');
    }
  }
}

function bindShape(bind: unknown, path: string, c: Check, basic = false) {
  if (!isObj(bind)) return c.error(path, `"bind" must be a map such as {op: set, field: myField}, but it is ${describe(bind)}.`);
  const op = bind.op;
  const field = (forbidden: string[]) => {
    if (!has(bind, 'field')) return c.error(`${path}.field`, `The binding "${op}" needs "field": the name of the field to write.`);
    const why = fieldNameProblem(bind.field);
    if (why) return c.error(`${path}.field`, `"field" is not a valid field name. ${why}`);
    if (forbidden.includes(bind.field as string)) c.error(`${path}.field`, `The field "${bind.field}" is managed by the guide and cannot be written by "${op}". Use another field name.`);
  };
  const only = (keys: string[]) => {
    for (const k of Object.keys(bind)) if (!keys.includes(k)) c.error(`${path}.${k}`, `The binding "${op}" does not use "${k}". It uses: ${keys.join(', ')}.`);
  };
  // each contract has its own operations: the designs of a review, or the loop items of basic
  const REVIEW_OPS = ['addCandidate', 'setCandidate', 'setCandidateMapValue'];
  if (basic && typeof op === 'string' && REVIEW_OPS.includes(op)) {
    return c.error(`${path}.op`, `The binding "${op}" is for the designs of the contract review. With "contract: basic" use set, setConstant or setMapValue (an answer for the loop item "question.item").`);
  }
  if (!basic && op === 'setMapValue') {
    return c.error(`${path}.op`, 'The binding "setMapValue" is for the loop items of the contract basic. Add "contract: basic" to "model", or use setCandidateMapValue for a check of a design.');
  }
  // the guide manages the list of designs of a review
  const managed = basic ? [] : ['candidates'];
  switch (op) {
    case 'set':
      field(managed);
      only(['op', 'field']);
      break;
    case 'setConstant':
      field(managed);
      if (!has(bind, 'value')) c.error(`${path}.value`, 'The binding "setConstant" needs "value": the constant to write.');
      only(['op', 'field', 'value']);
      break;
    case 'addCandidate':
      if (bind.list !== 'candidates') c.error(`${path}.list`, `The binding "addCandidate" needs "list: candidates"${has(bind, 'list') ? `, but "list" is ${describe(bind.list)}` : ''}.`);
      if (!Array.isArray(bind.fields) || bind.fields.length !== 2 || bind.fields[0] !== 'candidateId' || bind.fields[1] !== 'kind') {
        c.error(`${path}.fields`, 'The binding "addCandidate" needs "fields: [candidateId, kind]".');
      }
      only(['op', 'list', 'fields']);
      break;
    case 'setCandidate':
      field(['candidateId']);
      only(['op', 'field']);
      break;
    case 'setCandidateMapValue':
      field(['candidateId', 'kind']);
      if (bind.keyFrom !== 'question.gateId') c.error(`${path}.keyFrom`, `The binding "setCandidateMapValue" needs "keyFrom: question.gateId"${has(bind, 'keyFrom') ? `, but "keyFrom" is ${describe(bind.keyFrom)}` : ''}.`);
      only(['op', 'field', 'keyFrom']);
      break;
    case 'setMapValue':
      field([]);
      if (bind.keyFrom !== 'question.item') c.error(`${path}.keyFrom`, `The binding "setMapValue" needs "keyFrom: question.item"${has(bind, 'keyFrom') ? `, but "keyFrom" is ${describe(bind.keyFrom)}` : ''}.`);
      only(['op', 'field', 'keyFrom']);
      break;
    default:
      c.error(`${path}.op`, `${has(bind, 'op') ? `"${String(op)}" is not a binding operation` : '"op" is missing'}. Use ${basic ? 'set, setConstant or setMapValue' : 'set, setConstant, addCandidate, setCandidate or setCandidateMapValue'}.`);
  }
}

function formShape(d: Obj, c: Check) {
  c.unknownKeys(d, FORM_KEYS, '');
  if (has(d, 'schemaVersion') && d.schemaVersion !== 1) c.error('schemaVersion', `"schemaVersion" must be the integer 1 (without quotes), but it is ${describe(d.schemaVersion)}.`);
  c.text(d, 'contentVersion', '', false);
  const model = c.map(d, 'model', '', false);
  if (model) {
    const file = c.text(model, 'file', 'model', false);
    if (file && /[\\/]/.test(file)) c.error('model.file', `"file" must be the file name only, without a folder: "${file.split(/[\\/]/).pop()}".`);
    c.text(model, 'decision', 'model', false);
    c.text(model, 'version', 'model', false);
    c.unknownKeys(model, ['file', 'decision', 'version', 'specification'], 'model');
  }
  const nav = c.map(d, 'navigation', '', false);
  if (nav) {
    c.unknownKeys(nav, ['style', 'progress'], 'navigation');
    const style = c.text(nav, 'style', 'navigation', false);
    if (style === 'steps') c.error('navigation.style', '"steps" is now "tabs": the steps as tabs above the card, with what was entered. Use tabs (the default), columns, overview, outline or none.');
    else if (style && !(FORM_NAV_STYLES as readonly string[]).includes(style)) c.error('navigation.style', `"${style}" is not a style of a form. Use ${FORM_NAV_STYLES.join(', ')}.`);
    const progress = c.text(nav, 'progress', 'navigation', false);
    if (progress && !['steps', 'none'].includes(progress)) c.error('navigation.progress', `"${progress}" is not a progress of a form. Use steps or none.`);
  }
  const pres = c.map(d, 'presentation', '', false);
  if (pres) {
    const keys = ['title', 'intro', 'disclaimer', 'back', 'restart', 'next', 'showResult', 'start'];
    for (const k of keys) c.text(pres, k, 'presentation', false);
    c.unknownKeys(pres, keys, 'presentation');
  }
  if (has(d, 'steps')) {
    if (!Array.isArray(d.steps)) c.error('steps', `"steps" must be a list, but it is ${describe(d.steps)}.`);
    else {
      // Each input is on one step, or on steps that each show a part of it ("only").
      const whole = new Map<string, number>();
      const parts = new Map<string, Map<string, number>>();
      d.steps.forEach((s, i) => {
        const p = `steps[${i}]`;
        if (!isObj(s)) return c.error(p, `A step must be a map with "input" (or "inputs"), but it is ${describe(s)}.`);
        let names: string[] = [];
        if (has(s, 'inputs')) {
          if (has(s, 'input')) c.error(`${p}.input`, 'A step has "input" or "inputs", not both. Put all its inputs in "inputs".');
          const list = c.textList(s, 'inputs', p);
          names = (list ?? []).filter((n) => typeof n === 'string' && n.trim());
          names.forEach((n, k) => {
            if (names.indexOf(n) !== k) c.error(`${p}.inputs[${k}]`, `The input "${n}" is in "inputs" two times.`);
          });
          if (has(s, 'only')) c.error(`${p}.only`, '"only" is for a step with one "input". On a step with "inputs", each input shows all its fields.');
        } else {
          const input = c.text(s, 'input', p);
          if (input) names = [input];
        }
        const only = !has(s, 'inputs') && has(s, 'only') ? c.textList(s, 'only', p) : undefined;
        const input = names.length === 1 ? names[0] : null;
        if (only && input) {
          const own = parts.get(input) ?? new Map<string, number>();
          only.forEach((f, k) => {
            if (typeof f !== 'string') return;
            if (own.has(f)) c.error(`${p}.only[${k}]`, own.get(f) === i ? `"${f}" is in "only" two times.` : `The field "${f}" of "${input}" is on two steps: steps[${own.get(f)}] and this one.`);
            else own.set(f, i);
          });
          parts.set(input, own);
          if (whole.has(input)) c.error(`${p}.only`, `The input "${input}" has a step of its own (steps[${whole.get(input)}]), so it cannot also be on a step with "only". Use "only" on each step that shows a part of it.`);
        } else {
          for (const n of [...new Set(names)]) {
            const at = has(s, 'inputs') ? `${p}.inputs` : `${p}.input`;
            if (whole.has(n)) c.error(at, `The input "${n}" is on two steps. Put each input on one step, or use "only" to put a part of it on each step.`);
            else if (parts.has(n)) c.error(at, `The input "${n}" is on a step with "only", so it cannot also be on a step of its own. Use "only" on each step that shows a part of it.`);
            else whole.set(n, i);
          }
        }
        c.text(s, 'title', p, false);
        c.rich(s, 'intro', p, false);
        c.tip(s, p);
        if (has(s, 'required') && typeof s.required !== 'boolean') c.error(`${p}.required`, `"required" must be true or false, but it is ${describe(s.required)}.`);
        const fields = c.map(s, 'fields', p, false);
        for (const f of Object.keys(fields ?? {})) {
          const fp = `${p}.fields.${f}`;
          const copy = c.map(fields!, f, `${p}.fields`);
          if (!copy) continue;
          for (const k of ['label', 'unit', 'placeholder', 'item', 'itemName', 'showIf']) c.text(copy, k, fp, false);
          c.rich(copy, 'help', fp, false);
          c.tip(copy, fp);
          if (has(copy, 'required') && typeof copy.required !== 'boolean') c.error(`${fp}.required`, `"required" must be true or false, but it is ${describe(copy.required)}.`);
          if (typeof copy.item === 'string' && !/\{[^{}]+\}/.test(copy.item)) c.error(`${fp}.item`, `"item" needs a field name in braces, for example "{id} · {kind}", but it is "${copy.item}".`);
          const widget = c.text(copy, 'widget', fp, false);
          if (widget && !WIDGETS.includes(widget)) c.error(`${fp}.widget`, `"${widget}" is not a widget. Use one of: ${WIDGETS.join(', ')}.`);
          const choices = c.map(copy, 'choices', fp, false);
          for (const v of Object.keys(choices ?? {})) {
            const cp = `${fp}.choices.${v}`;
            const one = choices![v];
            if (typeof one === 'string') {
              if (!one.trim()) c.error(cp, `The label of the choice "${v}" is empty. Add a text.`);
            } else if (isObj(one)) {
              c.text(one, 'label', cp, false);
              c.text(one, 'description', cp, false);
              c.tip(one, cp);
              iconShape(one, cp, c);
              c.unknownKeys(one, ['label', 'description', 'tip', 'icon'], cp);
            } else c.error(cp, `A choice must be a label (text) or a map with one or more of "label", "description", "tip" and "icon", but it is ${describe(one)}.`);
          }
          const display = c.text(copy, 'display', fp, false);
          if (display && !(CHOICE_DISPLAYS as string[]).includes(display)) c.error(`${fp}.display`, `"${display}" is not a display. Use one of: ${CHOICE_DISPLAYS.join(', ')}.`);
          if (display && widget && (CHOICE_DISPLAYS as string[]).includes(display)) c.warn(`${fp}.widget`, `"display" wins over "widget" for the choices. Remove "widget: ${widget}".`);
          c.unknownKeys(copy, ['label', 'help', 'tip', 'unit', 'placeholder', 'widget', 'display', 'choices', 'item', 'itemName', 'required', 'showIf'], fp);
        }
        c.blocks(s, p, true);
        c.unknownKeys(s, ['input', 'inputs', 'only', 'title', 'intro', 'tip', 'required', 'fields', 'blocks'], p);
      });
    }
  }
  const results = c.map(d, 'results', '', false);
  if (results) {
    const copy = (o: Obj, key: string, path: string) => {
      const r = c.map(o, key, path);
      if (!r) return;
      const p = join(path, key);
      const tone = c.text(r, 'tone', p, false);
      if (tone && !TONES.includes(tone)) c.error(`${p}.tone`, `"${tone}" is not a tone. Use one of: ${TONES.join(', ')}.`);
      c.text(r, 'title', p, false);
      c.rich(r, 'message', p, false);
      c.tip(r, p);
      c.unknownKeys(r, ['tone', 'title', 'message', 'tip'], p);
    };
    c.text(results, 'title', 'results', false);
    c.text(results, 'reasonsTitle', 'results', false);
    const values = c.map(results, 'values', 'results', false);
    for (const k of Object.keys(values ?? {})) copy(values!, k, 'results.values');
    if (has(results, 'default')) copy(results, 'default', 'results');
    const decisions = c.map(results, 'decisions', 'results', false);
    for (const k of Object.keys(decisions ?? {})) {
      const dd = c.map(decisions!, k, 'results.decisions');
      if (!dd) continue;
      c.text(dd, 'label', `results.decisions.${k}`, false);
      if (has(dd, 'hide') && typeof dd.hide !== 'boolean') c.error(`results.decisions.${k}.hide`, `"hide" must be true or false, but it is ${describe(dd.hide)}.`);
    }
    for (const k of ['why', 'headline']) {
      if (!has(results, k)) continue;
      const list = results[k];
      if (!Array.isArray(list)) {
        c.error(`results.${k}`, `"${k}" must be a list of names, but it is ${describe(list)}.`);
        continue;
      }
      const seen = new Set<unknown>();
      list.forEach((name, i) => {
        if (typeof name !== 'string' || !name.trim()) c.error(`results.${k}[${i}]`, `An entry of "${k}" must be a name (text), but it is ${describe(name)}.`);
        else if (seen.has(name)) c.error(`results.${k}[${i}]`, `"${name}" is in "${k}" two times.`);
        seen.add(name);
      });
    }
    const format = c.map(results, 'format', 'results', false);
    for (const k of Object.keys(format ?? {})) {
      const f = c.map(format!, k, 'results.format');
      if (!f) continue;
      const fp = `results.format.${k}`;
      if (has(f, 'decimals') && !(typeof f.decimals === 'number' && Number.isInteger(f.decimals) && f.decimals >= 0 && f.decimals <= 10)) c.error(`${fp}.decimals`, `"decimals" must be a whole number from 0 to 10, but it is ${describe(f.decimals)}.`);
      c.text(f, 'unit', fp, false);
      if (!has(f, 'decimals') && !has(f, 'unit')) c.error(fp, 'A number format needs "decimals" or "unit".');
      c.unknownKeys(f, ['decimals', 'unit'], fp);
    }
    c.textMap(results, 'fields', 'results', false);
    c.unknownKeys(results, ['title', 'values', 'default', 'reasonsTitle', 'decisions', 'why', 'headline', 'format', 'fields'], 'results');
  }
  const record = c.map(d, 'record', '', false);
  if (record) {
    c.text(record, 'title', 'record', false);
    c.text(record, 'note', 'record', false);
    if (has(record, 'sections')) {
      const list = record.sections;
      if (!Array.isArray(list)) c.error('record.sections', `"sections" must be a list, but it is ${describe(list)}.`);
      else list.forEach((s, i) => {
        if (!RECORD_SECTIONS.includes(s as string)) c.error(`record.sections[${i}]`, `${describe(s)} is not a record section. Use: ${RECORD_SECTIONS.join(', ')}.`);
      });
    }
    c.unknownKeys(record, ['title', 'sections', 'note'], 'record');
  }
  const exp = c.map(d, 'export', '', false);
  if (exp) exportShape(exp, c, false);
  wordsShape(d, c, false);
  glossaryShape(d, c);
  lookShape(d, c, false);
}

// ------------------------------------------------------------------ against the model

export interface ModelSource {
  /** File name or path of the DMN file. Only the last part is compared with `model.file`. */
  fileName?: string;
  xml: string;
  /** The models that the model imports: DMN XML texts or parsed models. Models that those import must be in the list too. */
  imports?: WizardImports;
}

const baseName = (path: string) => path.split(/[\\/]/).pop() ?? path;

/**
 * Checks a sidecar with a valid shape against its DMN model: file name, decisions, inputs, and the
 * first question. This does not prove that every route works: walk the routes with tests.
 */
export function checkSidecarAgainstModel(sidecar: Sidecar | null, source: ModelSource, baseEngine: EngineApi, positions?: Positions): Problem[] {
  const c = new Check(positions);
  const engine = engineWithImports(baseEngine, source.imports);
  const parsed = engine.parseDmn(source.xml);
  for (const i of parsed.issues) if (i.severity === 'error') c.error('model.file', `The DMN file cannot be read: ${i.message}`);
  const model = parsed.model as EngineModel | undefined;
  if (!model) {
    if (!c.problems.length) c.error('model.file', 'The DMN file cannot be read.');
    return c.problems;
  }
  for (const i of engine.validateModel(model)) {
    if (i.severity === 'error') c.error('model.file', `The DMN model has an error${i.elementName ? ` in "${i.elementName}"` : ''}: ${i.message}`);
  }
  const wanted = sidecar?.model?.file;
  if (wanted && source.fileName && baseName(source.fileName) !== wanted) {
    c.error('model.file', `The sidecar is for the model file "${wanted}", but the DMN file is "${baseName(source.fileName)}".`);
  }
  if (c.problems.length) return c.problems;
  if (modeOf(sidecar) === 'guided') guidedModelCheck(sidecar as GuidedSidecar, model, engine, c);
  else formModelCheck(sidecar as FormSidecar | null, model, engine, c);
  return c.problems;
}

function guidedModelCheck(s: GuidedSidecar, model: EngineModel, engine: EngineApi, c: Check) {
  const decisions = model.drgElements.filter((e) => e.kind === 'decision');
  const names = quote(decisions.map((d) => d.name));
  const intake = decisions.find((d) => d.name === s.model.intakeDecision);
  if (!intake) c.error('model.intakeDecision', `The model has no decision with the name "${s.model.intakeDecision}". The decisions are: ${names}.`);
  const formal = s.model.formalDecision === undefined ? undefined : decisions.find((d) => d.name === s.model.formalDecision);
  if (s.model.formalDecision === undefined) {
    // no formal decision (the contract basic): nothing to check
  } else if (!formal) c.error('model.formalDecision', `The model has no decision with the name "${s.model.formalDecision}". The decisions are: ${names}.`);
  else {
    const inputs = engine.createEngine(model).inputsOf(formal.id).map((i) => i.name);
    const missing = (s.model.formalInputs ?? []).filter((n) => !inputs.includes(n));
    if (missing.length) c.warn('model.formalInputs', `"formalInputs" names ${quote(missing)}, but the decision "${formal.name}" does not use ${missing.length > 1 ? 'them' : 'it'}. Its inputs are: ${quote(inputs)}.`);
  }
  if (model.sourceVersion !== '1.6') c.warn('model.specification', `The sidecar says OMG DMN 1.6, but the DMN file is version ${model.sourceVersion}.`);
  if (!intake) return;

  if (intake.expression?.kind !== 'literal') {
    c.error('model.intakeDecision', `The decision "${intake.name}" must be a literal expression (FEEL text), but it is ${intake.expression ? `a ${intake.expression.kind}` : 'empty'}.`);
    return;
  }
  const direct = (intake.informationRequirements ?? []).filter((r) => r.requiredInput);
  const all = engine.createEngine(model).inputsOf(intake.id);
  if (direct.length !== 1 || all.length !== 1 || all[0].name !== s.model.intakeInput) {
    c.error('model.intakeInput', `The decision "${intake.name}" must have exactly one input, "${s.model.intakeInput}". In the model it uses: ${all.length ? quote(all.map((i) => i.name)) : 'no input'}${direct.length !== 1 ? ` (${direct.length} direct input links)` : ''}.`);
    return;
  }

  // Probe the first question.
  const evaluate = createGuidedEvaluator(engine, model, s);
  const out = evaluate(JSON.parse(JSON.stringify(s.replay.initial)));
  if (out.problem) return c.error('replay.initial', `The model cannot be evaluated with the start value: ${out.problem}`);
  const read = readGuidedResult(out.value, s);
  if (!read.result) {
    const where = /modelVersion/.test(read.problem ?? '') ? 'model.version' : /"results"/.test(read.problem ?? '') ? 'results' : /"questions"/.test(read.problem ?? '') ? 'questions' : 'replay.initial';
    return c.error(where, `The first evaluation of "${intake.name}" does not fit the sidecar: ${read.problem}`);
  }
  if (read.result.question) {
    const bad = checkAsk(read.result, s, s.replay.initial);
    if (bad) return c.error(`questions.${read.result.question.key}`, `The first question does not fit the sidecar: ${bad}`);
  }
  walkRoutes(s, evaluate, c);
}

/** The largest number of evaluations of the route walk. It keeps the check fast enough to run after each change. */
export const ROUTE_WALK_LIMIT = 100;

/**
 * Walks the routes of a guided wizard from the start value: it gives each option of a question as
 * the answer, one option at a time, and checks the next step against the sidecar. It goes on only
 * from the first way to each question, and it stops at ROUTE_WALK_LIMIT evaluations. So it finds
 * many faults that are some answers away, but not all: tests must still walk the routes.
 * Each fault is a warning that names the answers that lead to it. One warning for each question.
 */
function walkRoutes(s: GuidedSidecar, evaluate: Evaluate, c: Check) {
  interface Step { input: Intake; answers: string[] }
  const start = JSON.parse(JSON.stringify(s.replay.initial)) as Intake;
  const queue: Step[] = [{ input: start, answers: [] }];
  const seen = new Set<string>([JSON.stringify(start)]);
  const reported = new Set<string>();
  const expanded = new Set<string>();
  const after = (answers: string[]) => `After the answers ${answers.join(', ')}`;
  // Breadth first, so that the answers in a warning are a shortest way to the fault.
  for (let at = 0; at < queue.length; at++) {
    const { input, answers } = queue[at];
    const out = evaluate(JSON.parse(JSON.stringify(input)));
    const read = out.problem ? undefined : readGuidedResult(out.value, s);
    // The start value is checked before the walk, so a fault here always has answers before it.
    if (!read?.result) {
      if (!reported.has('')) c.warn('questions', `${after(answers)}, ${out.problem ? `the model cannot be evaluated: ${out.problem}` : `the result of the model does not fit the sidecar: ${read?.problem}`}`);
      reported.add('');
      continue;
    }
    const q = read.result.question;
    if (!q) continue;
    const bad = answers.length ? checkAsk(read.result, s, input) : null;
    if (bad) {
      if (!reported.has(q.key)) c.warn(`questions.${q.key}`, `${after(answers)}, the wizard stops, because the question does not fit the sidecar: ${bad}`);
      reported.add(q.key);
      continue;
    }
    // Only the first way to a question goes on, so that the walk gets to questions that are far from the start.
    const identity = JSON.stringify([q.key, q.candidateId, q.gateId]);
    if (expanded.has(identity)) continue;
    expanded.add(identity);
    const def = s.questions[q.key];
    // A model option of multiple-or-exclusive is a list with that one option. A typed answer gets sample values.
    const tries: { answer: Answer; label: string }[] = [
      ...typedSamples(def).map((value) => ({ answer: { value }, label: String(value) })),
      ...assembleOptions(s, q, input).options.map((o) => ({ answer: def.control === 'multiple-or-exclusive' && o.source === 'dynamic' ? [o.id] : o.id, label: o.label })),
    ];
    for (const o of tries) {
      if (queue.length >= ROUTE_WALK_LIMIT) break;
      const answer = o.answer;
      let next: Intake;
      try {
        const { bind, value } = resolveBinding(def, answer);
        next = applyBinding(input, bind, value, q);
      } catch (e) {
        // The wizard refuses this answer, so the user cannot go on with it.
        if (!reported.has(`bind ${q.key}`)) c.warn(`questions.${q.key}`, `${answers.length ? `${after(answers)}, the` : 'The'} answer "${o.label}" to the question "${q.key}" cannot be used: ${e instanceof Error ? e.message : String(e)}`);
        reported.add(`bind ${q.key}`);
        continue;
      }
      const key = JSON.stringify(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ input: next, answers: [...answers, `"${o.label}" ("${q.key}")`] });
    }
  }
}

/** A way from the start to a place of a guided wizard: the answer log to replay, and the labels of its answers. */
export interface FoundRoute { events: AnswerEvent[]; labels: string[] }

/** The largest number of evaluations of `findRoutes`. It runs on demand, not after each change, so it may look further than the route walk. */
export const ROUTE_FIND_LIMIT = 1500;

/**
 * The shortest ways that a breadth-first walk finds to the questions, the checks and the results of a
 * guided wizard, by the keys `q:<question key>`, `g:<gate ID>` and `a:<action>`. It gives each option as the
 * answer, as the route walk of the check does. A first, quick walk tries each question once; a second walk
 * tries each new state of the answers, up to `limit` evaluations. With `want`, it stops as soon as it finds
 * that place. A place that it does not find needs answers that the walk did not try (a typed value), or
 * more evaluations.
 */
export function findRoutes(s: GuidedSidecar, evaluate: Evaluate, limit = ROUTE_FIND_LIMIT, want?: string): Map<string, FoundRoute> {
  const found = new Map<string, FoundRoute>();
  walkFor(s, evaluate, found, limit, want, true);
  if (!want || !found.has(want)) walkFor(s, evaluate, found, limit, want, false);
  return found;
}

function walkFor(s: GuidedSidecar, evaluate: Evaluate, found: Map<string, FoundRoute>, limit: number, want: string | undefined, quick: boolean) {
  interface Node { input: Intake; events: AnswerEvent[]; labels: string[] }
  const note = (key: string, n: Node) => { if (!found.has(key)) found.set(key, { events: n.events, labels: n.labels }); };
  const start = JSON.parse(JSON.stringify(s.replay.initial)) as Intake;
  const queue: Node[] = [{ input: start, events: [], labels: [] }];
  const seen = new Set<string>([JSON.stringify(start)]);
  const expanded = new Set<string>();
  for (let at = 0; at < queue.length && at < limit && !(want && found.has(want)); at++) {
    const n = queue[at];
    const out = evaluate(JSON.parse(JSON.stringify(n.input)));
    const read = out.problem ? undefined : readGuidedResult(out.value, s);
    if (!read?.result) continue;
    const q = read.result.question;
    if (!q) { note(`a:${read.result.action}`, n); continue; }
    if (n.events.length && checkAsk(read.result, s, n.input)) continue;
    note(`q:${q.key}`, n);
    if (q.gateId) note(`g:${q.gateId}`, n);
    // a question that comes again on one route (a loop: "add another design?") is tried 3 times at most;
    // the quick walk tries each question only once for each time that it comes on a route
    const id = JSON.stringify([q.key, q.candidateId, q.gateId]);
    const again = n.events.filter((e) => JSON.stringify(e.question) === id).length;
    if (again >= 3 || (quick && expanded.has(`${id}#${again}`))) continue;
    expanded.add(`${id}#${again}`);
    const def = s.questions[q.key];
    const tries: { answer: Answer; label: string }[] = [
      ...typedSamples(def).map((value) => ({ answer: { value }, label: String(value) })),
      ...assembleOptions(s, q, n.input).options.map((o) => ({ answer: def.control === 'multiple-or-exclusive' && o.source === 'dynamic' ? [o.id] : o.id, label: o.label })),
    ];
    for (const t of tries) {
      let next: Intake;
      try {
        const { bind, value } = resolveBinding(def, t.answer);
        next = applyBinding(n.input, bind, value, q);
      } catch {
        continue;
      }
      const key = JSON.stringify(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ input: next, events: [...n.events, { question: [q.key, q.candidateId, q.gateId], answer: t.answer }], labels: [...n.labels, t.label] });
    }
  }
}

/**
 * The values that the route walk gives to a typed question: the limits of the question when it has them,
 * else 0 for a number, a fixed date and a short text. The walk does not find every route of a typed answer.
 */
function typedSamples(def: QuestionDef): (number | string)[] {
  if (def.control === 'number') {
    const min = typeof def.min === 'number' && Number.isFinite(def.min) ? def.min : undefined;
    const max = typeof def.max === 'number' && Number.isFinite(def.max) ? def.max : undefined;
    const out = min !== undefined || max !== undefined ? [min, max].filter((x): x is number => x !== undefined) : [0];
    return [...new Set(out)];
  }
  if (def.control === 'date') {
    const out = [def.min, def.max].filter((x): x is string => isDateValue(x));
    return out.length ? [...new Set(out)] : ['2026-01-01'];
  }
  if (def.control === 'text') return ['Text'];
  return [];
}

/** An answer with no values: a group has its fields (empty), a list is empty, a value is null. */
function emptyOf(f: FormField): unknown {
  if (f.list) return [];
  if (f.kind !== 'group') return null;
  const out: Record<string, unknown> = {};
  for (const c of f.children) Object.defineProperty(out, c.name, { value: emptyOf(c), enumerable: true, writable: true, configurable: true });
  return out;
}

/** The groups whose fields a condition of a field can name: the input, and the item of each list around the field. */
function scopesOf(root: FormField, target: FormField): FormField[] {
  const find = (f: FormField, around: FormField[]): FormField[] | null => {
    if (f === target) return around;
    for (const c of f.children) {
      const hit = find(c, f.list && f.kind === 'group' ? [...around, f] : around);
      if (hit) return hit;
    }
    return null;
  };
  return [root, ...(find(root, []) ?? [])];
}

/** Why a name in "fields" of a section fits no field of the step. */
function sectionProblem(name: string, parts: FormPart[], several: boolean): string {
  const owner = several ? ownerOf(name, parts.map((p) => p.input)) : parts[0]?.input;
  const part = parts.find((p) => p.input === owner);
  if (!part) return `"${name}" does not start with the name of an input of this step. The inputs are: ${quote(parts.map((p) => p.input))}.`;
  const rest = several ? name.slice(part.input.length + 1) : name;
  const r = part.root;
  if (r.kind !== 'group' || r.list) return `"${part.input}" has no fields, so a section takes it whole: write ${several ? `"${part.input}"` : '"value"'}.`;
  const names = r.children.filter((f) => !part.only || part.only.includes(f.name)).map((f) => f.name);
  const prefix = several ? `${part.input}.` : '';
  if (!rest || rest === 'value') return `A section takes fields of "${part.input}" by name: ${quote(names.map((n) => prefix + n))}.`;
  if (r.children.some((f) => f.name === rest)) return `The field "${rest}" is not on this step, because "only" lists ${quote(part.only ?? [])}.`;
  if (r.children.some((f) => rest.startsWith(`${f.name}.`))) return `A section takes fields of the first level of the input, not "${rest}". Name the group: ${quote(names.filter((n) => rest.startsWith(`${n}.`)).map((n) => prefix + n))}.`;
  return `The input "${part.input}" has no field "${rest}". The fields on this step are: ${quote(names.map((n) => prefix + n))}.`;
}

/** A type of the model that is a list, also through the types that it is made from. */
function isListType(typeRef: string | undefined, types: readonly EngineItemDefinition[], depth = 0): boolean {
  const name = typeRef?.trim().replace(/^feel:/, '');
  const type = name ? types.find((t) => t.name === name) : undefined;
  if (!type || depth > 8) return false;
  return type.isCollection || isListType(type.typeRef, types, depth + 1);
}

const FEEL_STRING = /"((?:[^"\\]|\\.)*)"/g;
/**
 * The text of a FEEL string literal, or undefined when the text is not one string. A FEEL escape that JSON does not
 * have (\' or \U01F600) also gives undefined: the check then does not guess the text.
 */
function stringLiteral(text: string): string | undefined {
  const t = text.trim();
  if (!/^"(?:[^"\\]|\\.)*"$/.test(t)) return undefined;
  try {
    return JSON.parse(t) as string;
  } catch {
    return undefined;
  }
}

type FeelToken = { kind: 'string' | 'word' | 'other'; value: string };
/** The parts of a FEEL text: strings (with their value), words and other signs. Comments are left out, but not in a string. */
function feelTokens(text: string): FeelToken[] {
  const out: FeelToken[] = [];
  for (let i = 0; i < text.length; ) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      const value = j < text.length ? stringLiteral(text.slice(i, j + 1)) : undefined;
      out.push(value === undefined ? { kind: 'other', value: text.slice(i) } : { kind: 'string', value });
      i = j + 1;
    } else if (text.startsWith('//', i)) {
      const j = text.indexOf('\n', i);
      i = j < 0 ? text.length : j;
    } else if (text.startsWith('/*', i)) {
      const j = text.indexOf('*/', i + 2);
      i = j < 0 ? text.length : j + 2;
    } else if (/\s/.test(c)) i++;
    else {
      const word = /^[A-Za-z_]\w*/.exec(text.slice(i))?.[0];
      out.push(word ? { kind: 'word', value: word } : { kind: 'other', value: c });
      i += word ? word.length : 1;
    }
  }
  return out;
}

/**
 * The texts that a decision can give, when the model says them all: a decision table with one output whose cells
 * are strings (or its output values), or a literal expression that is a string or an if with a string in each
 * branch. Else undefined: the check then cannot tell. For the keys of `results.values` (a second black box test,
 * 2026-12-12: a typo in a key gave no problem).
 */
export function answersOf(decision: EngineDrgElement, types: readonly EngineItemDefinition[] = []): string[] | undefined {
  const x = decision.expression;
  if (!x) return undefined;
  // a type that is a list makes a list of one text ("A" gives ["A"]): no texts to compare
  if (isListType(decision.variable?.typeRef, types) || (x.kind === 'decisionTable' && isListType(x.outputs?.[0]?.typeRef, types))) return undefined;
  if (x.kind === 'decisionTable') {
    // COLLECT, RULE ORDER and OUTPUT ORDER give a list, not one text
    if (x.outputs?.length !== 1 || ['COLLECT', 'RULE ORDER', 'OUTPUT ORDER'].includes(x.hitPolicy ?? '')) return undefined;
    // the default output is given when no rule matches, also when it is not in the output values
    const fallback = x.outputs[0].defaultOutputEntry ? [stringLiteral(x.outputs[0].defaultOutputEntry.text)] : [];
    const listed = x.outputs[0].outputValues?.text.trim();
    if (listed) {
      const values = [...[...listed.matchAll(FEEL_STRING)].map((m) => stringLiteral(m[0])), ...fallback];
      return values.length && values.every((v) => v !== undefined) && !listed.replace(FEEL_STRING, '').replace(/[\s,]/g, '') ? [...new Set(values as string[])] : undefined;
    }
    const values = [...(x.rules ?? []).map((r) => stringLiteral(r.outputEntries[0]?.text ?? '')), ...fallback];
    return values.length && values.every((v) => v !== undefined) ? [...new Set(values as string[])] : undefined;
  }
  if (x.kind !== 'literal' || typeof x.text !== 'string') return undefined;
  const t = feelTokens(x.text);
  if (t.length === 1 && t[0].kind === 'string') return [t[0].value];
  const is = (k: FeelToken | undefined, word: string) => k?.kind === 'word' && k.value === word;
  if (!is(t[0], 'if')) return undefined;
  // each branch (after then, and after an else that is not "else if") must be a string alone
  const values: string[] = [];
  for (let k = 0; k < t.length; k++) {
    if (!is(t[k], 'then') && !is(t[k], 'else')) continue;
    if (is(t[k], 'else') && is(t[k + 1], 'if')) continue;
    if (t[k + 1]?.kind !== 'string' || (k + 2 < t.length && !is(t[k + 2], 'else'))) return undefined;
    values.push(t[k + 1].value);
  }
  return values.length ? [...new Set(values)] : undefined;
}

function formModelCheck(s: FormSidecar | null, model: EngineModel, engine: EngineApi, c: Check) {
  const decisions = model.drgElements.filter((e) => e.kind === 'decision');
  if (!decisions.length) return c.error('model.decision', 'The model has no decision, so there is nothing to answer.');
  const wanted = s?.model?.decision;
  if (wanted && !decisions.some((d) => d.name === wanted || d.id === wanted)) {
    return c.error('model.decision', `The model has no decision with the name "${wanted}". The decisions are: ${quote(decisions.map((d) => d.name))}.`);
  }
  const plan = buildFormPlan(engine, model, s);
  for (const note of plan.notes) c.warn('model.decision', note);
  // a key of results.values that the decision cannot give is a typo: the wizard would never show its words
  const values = s?.results && isObj(s.results as unknown) && isObj((s.results as { values?: unknown }).values) ? Object.keys((s.results as { values: Obj }).values) : [];
  const element = decisions.find((d) => d.id === plan.decision.id);
  const answers = values.length && element ? answersOf(element, model.itemDefinitions) : undefined;
  if (answers) {
    for (const k of values) if (!answers.includes(k)) c.warn(join('results.values', k), `The decision "${plan.decision.name}" does not give "${k}", so these words never show. It gives: ${quote(answers)}. A key of "values" is a result value, as the model writes it.`);
  }
  // columns: with many steps, most columns are thin bars
  if (s?.navigation?.style === 'columns' && plan.steps.length >= COLUMNS_WARN_FROM) c.warn('navigation.style', `The form has ${plan.steps.length} steps. With columns, most of them are thin bars. Use tabs or outline for a form with ${COLUMNS_WARN_FROM} steps or more.`);
  if (!plan.steps.length) c.warn('model.decision', `The decision "${plan.decision.name}" needs no input, so the wizard only shows the result.`);
  const inputs = plan.inputs.map((p) => p.input);
  const notInDecision = (at: string, name: string) => {
    const exists = model.drgElements.some((e: EngineDrgElement) => e.kind === 'inputData' && e.name === name);
    c.error(at, exists
      ? `The decision "${plan.decision.name}" does not use the input "${name}". It uses: ${quote(inputs)}.`
      : `The model has no input data with the name "${name}". The decision "${plan.decision.name}" uses: ${quote(inputs)}.`);
  };
  /** The field of a group that a key names: the longest name wins, so that a field name with a dot is found. */
  const topOf = (root: FormField, key: string) => {
    let best: FormField | undefined;
    for (const f of root.children) if ((key === f.name || key.startsWith(`${f.name}.`)) && (!best || f.name.length > best.name.length)) best = f;
    return best;
  };
  /**
   * Checks a showIf with the engine: the text must be FEEL, and each name must be an answer. The values are
   * empty here, so only faults of the text and of the names are reported.
   */
  // the field names of each input: the values here are empty, so the engine finds no names in the lists
  let names: string[] | undefined;
  const condition = (at: string, text: string, scopes: FormField[]) => {
    if (!text.trim() || !engine.evaluateFeel) return;
    names ??= fieldNames(plan);
    const context: Record<string, unknown> = {};
    const put = (target: Record<string, unknown>, key: string, value: unknown) => Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
    for (const p of plan.inputs) {
      const dot = p.input.indexOf('.');
      if (dot > 0) {
        const ns = p.input.slice(0, dot);
        const box = isObj(context[ns]) ? (context[ns] as Record<string, unknown>) : {};
        put(box, p.input.slice(dot + 1), emptyOf(p.root));
        put(context, ns, box);
      } else put(context, p.input, emptyOf(p.root));
    }
    for (const f of scopes) {
      const v = emptyOf({ ...f, list: false });
      if (isObj(v)) for (const k of Object.keys(v)) put(context, k, v[k]);
    }
    let issues: EngineIssue[] = [];
    try {
      issues = engine.evaluateFeel(text, context, { names }).issues;
      // the run skips a branch (`if ... then ... else`) and the items of an empty list: the names there are read too
      if (engine.unknownNamesInFeel) {
        const members = (base: string) => (has(context, base) && isObj(context[base]) ? Object.keys(context[base] as Record<string, unknown>) : undefined);
        issues = [...issues, ...engine.unknownNamesInFeel(text, { names: Object.keys(context), fields: names, members })];
      }
    } catch (e) {
      issues = [{ severity: 'error', code: 'FEEL_SYNTAX', message: e instanceof Error ? e.message : String(e) }];
    }
    const fault = issues.find((x) => x.severity === 'error' || ['FEEL_SYNTAX', 'UNKNOWN_NAME', 'UNKNOWN_FIELD'].includes(x.code));
    if (fault) c.error(at, `The condition cannot be used: ${fault.message} A condition can name the inputs (${quote(inputs.slice(0, 4))}${inputs.length > 4 ? ', …' : ''})${scopes.length ? ' and the fields next to it' : ''}.`);
  };
  (s?.steps ?? []).forEach((step, i) => {
    if (!isObj(step as unknown)) return;
    const several = Array.isArray(step.inputs);
    const names = several ? step.inputs!.filter((n): n is string => typeof n === 'string') : typeof step.input === 'string' ? [step.input] : [];
    const missing = names.filter((n) => !inputs.includes(n));
    for (const n of missing) notInDecision(several ? `steps[${i}].inputs[${step.inputs!.indexOf(n)}]` : `steps[${i}].input`, n);
    const planStep = plan.steps.find((st) => st.copyIndex === i);
    if (!planStep) return;
    const only = Array.isArray(step.only) ? step.only.filter((n): n is string => typeof n === 'string') : null;
    if (only && !several) {
      const part = planStep.parts[0];
      const r = part.root;
      if (r.kind !== 'group' || r.list) c.error(`steps[${i}].only`, `"only" needs an input with fields, but "${part.input}" is ${r.list ? 'a list' : 'one value'}. Remove "only".`);
      else {
        const fieldNames = r.children.map((f) => f.name);
        only.forEach((n, k) => {
          if (!fieldNames.includes(n)) c.error(`steps[${i}].only[${k}]`, `The input "${part.input}" has no field "${n}". Its fields are: ${quote(fieldNames)}.`);
        });
      }
    }
    // The fields of a section: of the first level of an input, on this step, and in one section only.
    const inSections = new Map<string, number>();
    (Array.isArray(step.blocks) ? step.blocks : []).forEach((b, j) => {
      if (!isObj(b as unknown) || !Array.isArray(b.fields) || typeof b.section !== 'string') return;
      b.fields.forEach((name, k) => {
        if (typeof name !== 'string') return;
        const at = `steps[${i}].blocks[${j}].fields[${k}]`;
        const f = sectionFieldOf(name, planStep.parts, several);
        if (!f) return c.error(at, sectionProblem(name, planStep.parts, several));
        const key = `${f.input}\u0000${f.segments.join('.')}`;
        if (inSections.has(key) && inSections.get(key) !== j) c.error(at, `"${name}" is in two sections of this step. Put each field in one section.`);
        inSections.set(key, j);
      });
    });
    for (const f of Object.keys(step.fields ?? {})) {
      const fp = `steps[${i}].fields.${f}`;
      // On a step with "inputs", a key starts with the name of the input.
      const owner = several ? ownerOf(f, planStep.parts.map((p) => p.input)) : planStep.input;
      const part = planStep.parts.find((p) => p.input === owner);
      if (!part) {
        const example = planStep.parts[0];
        c.error(fp, `"${f}" does not start with the name of an input of this step. On a step with "inputs", a field key starts with the name of the input, for example "${example.input}${example.paths.length ? `.${example.paths[0]}` : ''}". The inputs are: ${quote(planStep.parts.map((p) => p.input))}.`);
        continue;
      }
      const path = several ? (f === part.input ? 'value' : f.slice(part.input.length + 1)) : f;
      const paths = part.paths;
      if (!paths.includes(path) && !(path === 'value' && part.root.path === 'value')) {
        c.error(fp, `The input "${part.input}" has no field "${path}". Its fields are: ${quote(paths)}.`);
        continue;
      }
      if (part.only && path !== 'value') {
        const top = topOf(part.root, path);
        if (top && !part.only.includes(top.name)) c.warn(fp, `The field "${top.name}" is not on this step, because "only" lists ${quote(part.only)}. Put the text on the step that shows the field.`);
      }
      // The keys for lists only work on a list, and an item label can only name fields of the item.
      const copy = step.fields![f];
      const walk = (x: FormField): FormField | undefined => (x.path === path ? x : x.children.map(walk).find(Boolean));
      const field = walk(part.root);
      if (!field) continue;
      for (const k of ['item', 'itemName'] as const) {
        if (copy[k] !== undefined && !field.list) c.error(`${fp}.${k}`, `"${k}" is for a list, but the field "${path}" of "${part.input}" is not a list.`);
      }
      const displayed = typeof copy.display === 'string' && (CHOICE_DISPLAYS as string[]).includes(copy.display);
      if (displayed && (field.kind !== 'choice' || field.list)) c.warn(`${fp}.display`, `"display" is for a field with allowed values to choose one from, and "${path}" is not such a field. Remove it.`);
      else if (displayed) {
        // the labels are known now: the same check as for a guided question
        const choices = Object.entries(copy.choices ?? {}).map(([v, one]) => ({ path: `${fp}.choices.${v}`, choice: one as unknown }));
        displayShape(copy as unknown as Obj, fp, c, { multiple: false, labels: field.choices!.map((x) => x.label), choices, checked: true });
      }
      const choiceTips = Object.entries(copy.choices ?? {}).filter(([, one]) => one && typeof one === 'object' && typeof one.tip === 'string').map(([v]) => v);
      // with a display, the check of the display says where a tip does not show
      if (choiceTips.length && !(displayed && field.kind === 'choice' && !field.list) && (field.kind !== 'choice' || field.widget !== 'radio' || field.list)) {
        c.warn(`${fp}.choices.${choiceTips[0]}.tip`, field.kind === 'choice' && !field.list
          ? `A tip on a choice shows only with radio buttons, but "${path}" shows a list to choose from (widget ${field.widget}). Add "widget: radio", or put the text in the tip of the field.`
          : `A tip on a choice shows only with radio buttons, and "${path}" has none. Put the text in the tip of the field.`);
      }
      if (typeof copy.item === 'string' && field.list) {
        if (field.kind !== 'group') c.error(`${fp}.item`, `"item" is for a list of groups, but "${path}" is a list of single values.`);
        else {
          const itemNames = field.children.map((x) => x.name);
          for (const name of templateFields(copy.item)) if (!itemNames.includes(name)) c.error(`${fp}.item`, `The item label names the field "${name}", but an item of "${path}" has no such field. Its fields are: ${quote(itemNames)}.`);
        }
      }
      // A condition of a field can name the inputs, the fields of its input, and the fields of the item of a list around it.
      if (typeof copy.showIf === 'string') condition(`${fp}.showIf`, copy.showIf, field === part.root ? [] : scopesOf(part.root, field));
    }
    // A condition of a block can name the inputs, and on a step with one input the fields of that input.
    (Array.isArray(step.blocks) ? step.blocks : []).forEach((b, j) => {
      if (isObj(b as unknown) && typeof b.showIf === 'string') condition(`steps[${i}].blocks[${j}].showIf`, b.showIf, planStep.parts.length === 1 && planStep.parts[0].root.kind === 'group' && !planStep.parts[0].root.list ? [planStep.parts[0].root] : []);
    });
  });
  // An input that is on steps with "only": each of its fields must be on one of them, or the model gets no value for it.
  for (const part of plan.inputs) {
    const onPages = plan.steps.flatMap((st) => st.parts.filter((p) => p.input === part.input && p.only));
    if (!onPages.length || part.root.kind !== 'group' || part.root.list) continue;
    const shown = new Set(onPages.flatMap((p) => p.only!));
    const left = part.root.children.map((f) => f.name).filter((n) => !shown.has(n));
    const first = plan.steps.find((st) => st.parts.some((p) => p.input === part.input && p.only));
    if (left.length) c.warn(`steps[${first?.copyIndex ?? 0}].only`, `${left.length === 1 ? `The field ${quote(left)} of "${part.input}" is` : `The fields ${quote(left)} of "${part.input}" are`} on no step, so the model gets no value for ${left.length === 1 ? 'it' : 'them'}. Add ${left.length === 1 ? 'it' : 'them'} to "only" of a step.`);
  }
  const known = Object.values(engine.createEngine(model).evaluate({}, plan.decision.id).decisions).map((d) => d.name);
  for (const k of Object.keys(s?.results?.decisions ?? {})) {
    if (!known.includes(k)) c.warn(`results.decisions.${k}`, `"${k}" is not a decision behind "${plan.decision.name}". The decisions are: ${quote(known)}.`);
  }
  (s?.results?.why ?? []).forEach((k, i) => {
    if (typeof k === 'string' && !known.includes(k)) c.error(`results.why[${i}]`, `"${k}" is not a decision behind "${plan.decision.name}". The decisions are: ${quote(known)}.`);
    else if (typeof k === 'string' && s?.results?.decisions?.[k]?.hide) c.warn(`results.why[${i}]`, `"${k}" is in "why", but "results.decisions.${k}.hide" is true, so it is not shown.`);
  });
  for (const k of Object.keys(s?.results?.format ?? {})) {
    if (!known.some((name) => k === name || k.startsWith(`${name}.`))) c.warn(`results.format.${k}`, `"${k}" does not start with the name of a decision behind "${plan.decision.name}". The decisions are: ${quote(known)}.`);
  }
}
