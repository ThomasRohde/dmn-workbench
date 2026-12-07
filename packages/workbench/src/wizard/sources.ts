/**
 * "Where each part comes from": for the page that the wizard preview shows, which wording and
 * which behaviour come from the model and which come from the sidecar. Also the names in the
 * sidecar that are links to the model (the editor shows them in bold). No UI here.
 */
import type { FormWizard, GuidedWizard, FormField, FormSidecar, GuidedSidecar, Sidecar } from '@dmn-workbench/wizard';
import type { DmnModel } from '../engine';
import { decisionsOf, inputsOf } from '../model-ops';
import { fieldsOfInput, modelFacts, resultValues } from './facts';

export interface SourceRow {
  from: 'model' | 'sidecar';
  /** What part of the page, for example "Step" or "Label of age". */
  part: string;
  /** Where it comes from, for example `input data "Applicant"` or `steps[1].title`. */
  source: string;
  /** For a sidecar row: the path to show in the editor. */
  path?: string;
  /** For a model row: the element to show in Focus. */
  elementId?: string;
  /** For a model row: open the data types. */
  types?: boolean;
}

const has = (o: unknown, k: string): boolean => typeof o === 'object' && o !== null && Object.prototype.hasOwnProperty.call(o, k);

export function formSources(wizard: FormWizard, sidecar: FormSidecar | null, model: DmnModel): SourceRow[] {
  const rows: SourceRow[] = [];
  const decision = decisionsOf(model).find(d => d.name === wizard.plan.decision.name);
  const side = (part: string, path: string) => rows.push({ from: 'sidecar', part, source: path, path });
  const fromModel = (part: string, source: string, more: Partial<SourceRow> = {}) => rows.push({ from: 'model', part, source, ...more });

  if (sidecar?.presentation?.title) side('Title of the wizard', 'presentation.title');
  else if (wizard.plan.modelName) fromModel('Title of the wizard', 'the name of the model');
  if (!wizard.started) {
    // the first screen
    if (sidecar?.presentation?.intro) side('Intro text', 'presentation.intro');
    else fromModel('Intro text', wizard.plan.decision.question ? `the question of decision “${wizard.plan.decision.name}”` : `made from the decision “${wizard.plan.decision.name}” and the number of steps`, { elementId: decision?.id });
    wizard.plan.steps.forEach(step => {
      const index = step.copyIndex ?? -1;
      const copy = index >= 0 ? sidecar?.steps?.[index] : undefined;
      const input = inputsOf(model).find(i => i.name === step.input);
      if (copy?.title) side(`Step “${step.title}”`, `steps[${index}].title`); else fromModel(`Step “${step.title}”`, `input data “${step.input}”`, { elementId: input?.id });
      if (copy?.intro) side(`What “${step.title}” needs`, `steps[${index}].intro`); else fromModel(`What “${step.title}” needs`, 'the names of its fields', { types: !!input?.variable.typeRef });
    });
    if (sidecar?.presentation?.start) side('Start button', 'presentation.start');
    if (sidecar?.presentation?.disclaimer) side('Note at the bottom', 'presentation.disclaimer');
    return rows;
  }
  if (wizard.atResult) {
    const result = wizard.result();
    fromModel('Result', `decision “${result.decision}”`, { elementId: decision?.id });
    if (sidecar?.results?.title) side('Heading', 'results.title');
    // for a result that is a group of values, the text for the result is picked by its headline field
    const key = result.copyKey || result.valueText;
    if (result.value !== null && has(sidecar?.results?.values, key)) side(`Title, tone and message for “${key}”`, `results.values.${key}`);
    else if (result.value !== null && sidecar?.results?.default) side(`Tone and message for “${key}”`, 'results.default');
    else fromModel('Result text', result.value === null ? 'the model gave no value' : 'the value as the model gives it');
    if (result.headline?.fields.length) { if (sidecar?.results?.headline) side('Fields shown large', 'results.headline'); else fromModel('Fields shown large', 'found by their names in the result'); }
    if (sidecar?.results?.why) side('Decisions under “Why”', 'results.why'); else fromModel('Decisions under “Why”', 'all decisions behind the result');
    if (sidecar?.results?.format) side('Number formats', 'results.format');
    fromModel('Reasons', 'the rules that matched, from the engine');
    for (const r of result.reasons) if (has(sidecar?.results?.decisions, r.name) && sidecar!.results!.decisions![r.name].label) side(`Label of “${r.name}”`, `results.decisions.${r.name}`);
    if (sidecar?.record) side('Record', 'record');
    return rows;
  }
  const step = wizard.step;
  if (!step) return rows;
  const index = step.copyIndex ?? -1;
  const copy = index >= 0 ? sidecar?.steps?.[index] : undefined;
  const several = step.parts.length > 1;
  for (const part of step.parts) {
    const input = inputsOf(model).find(i => i.name === part.input);
    fromModel(several ? `Input “${part.input}”` : 'Step', `input data “${part.input}”`, { elementId: input?.id });
  }
  if (index >= 0) side('Place in the sequence', `steps[${index}]`); else fromModel('Place in the sequence', 'the order of the inputs in the model');
  if (copy?.title) side('Step title', `steps[${index}].title`); else fromModel('Step title', several ? 'the names of the input data' : 'the name of the input data');
  if (copy?.intro) side('Step intro', `steps[${index}].intro`);
  if (copy?.only) side('Fields on this step', `steps[${index}].only`);
  if (copy?.blocks?.length) side('Sections, notes, texts and quotes', `steps[${index}].blocks`);
  for (const part of step.parts) {
    const input = inputsOf(model).find(i => i.name === part.input);
    if (input?.variable.typeRef) fromModel(several ? `Fields of “${part.input}”` : 'Fields', `type ${input.variable.typeRef}`, { types: true });
    // On a step with more than one input, a field key starts with the name of the input.
    const keyOf = (path: string) => (several ? (path === 'value' ? part.input : `${part.input}.${path}`) : path);
    const walk = (f: FormField, top = false) => {
      if (f.kind === 'group') {
        f.children.filter(c => !top || !part.only || part.only.includes(c.name)).forEach(c => walk(c));
        if (f.path === 'value') return;
      }
      const key = keyOf(f.path);
      const c = copy?.fields && has(copy.fields, key) ? copy.fields[key] : undefined;
      const name = f.path === 'value' ? part.input : several ? key : f.path;
      if (c) {
        const parts = Object.keys(c).filter(k => ['label', 'help', 'unit', 'placeholder', 'widget', 'choices'].includes(k));
        side(`${parts.includes('label') ? 'Label' : 'Wording'} of “${name}”${parts.filter(k => k !== 'label').length ? ` (and ${parts.filter(k => k !== 'label').join(', ')})` : ''}`, `steps[${index}].fields.${key}`);
      }
      if (!c?.label && f.kind !== 'group') fromModel(`Label of “${name}”`, 'the field name in the model');
      if (f.choices?.length) fromModel(`Choices of “${name}”`, 'the permitted values of the type', { types: true });
    };
    walk(part.root, true);
  }
  fromModel('Checks of the values', 'the data types, checked by the engine');
  return rows;
}

export function guidedSources(wizard: GuidedWizard, sidecar: GuidedSidecar, model: DmnModel): SourceRow[] {
  const rows: SourceRow[] = [];
  const side = (part: string, path: string) => rows.push({ from: 'sidecar', part, source: path, path });
  const intake = decisionsOf(model).find(d => d.name === sidecar.model.intakeDecision);
  const step = wizard.current;
  if (!step) return rows;
  const q = step.result.question;
  if (!q) {
    rows.push({ from: 'model', part: 'Result', source: `action ${step.result.action} from decision “${sidecar.model.intakeDecision}”`, elementId: intake?.id });
    if (has(sidecar.results, step.result.action)) side('Heading and next step', `results.${step.result.action}`);
    if (has(sidecar.results, 'reasons')) side('Texts of the reasons', 'results.reasons');
    if (sidecar.trace) side('Words of the trace', 'trace');
    rows.push({ from: 'model', part: 'Findings and open points', source: 'the result of the intake decision', elementId: intake?.id });
    return rows;
  }
  rows.push({ from: 'model', part: 'Which question comes now', source: `decision “${sidecar.model.intakeDecision}” asks for “${q.key}”`, elementId: intake?.id });
  side('Question, help and control', `questions.${q.key}`);
  const def = sidecar.questions[q.key];
  if (q.optionIds && def?.choicesFrom) {
    rows.push({ from: 'model', part: 'Which options are offered', source: `${q.optionIds.length} option ${q.optionIds.length === 1 ? 'ID' : 'IDs'} from the model`, elementId: intake?.id });
    if (def.labelsFrom === 'candidateKinds' || def.labelsFrom === 'gateLabels') side('Labels of the options', def.labelsFrom);
  }
  if (def?.choices) side('Fixed options', `questions.${q.key}.choices`);
  if (def?.extraChoices) side('Extra options', `questions.${q.key}.extraChoices`);
  if (def?.blocks?.length) side('Notes, texts and quotes', `questions.${q.key}.blocks`);
  if (def?.bind) side('Where the answer goes', `questions.${q.key}.bind`);
  if (q.gateId) {
    rows.push({ from: 'model', part: 'Which check it is about', source: `check ${q.gateId}`, elementId: intake?.id });
    if (has(sidecar.gateGuidance, q.gateId)) side('Guidance for the check', `gateGuidance.${q.gateId}`);
  }
  if (sidecar.routeMap) side('Words of the route outline', 'routeMap');
  return rows;
}

export interface RefPath { path: string; value?: boolean }

/** The places of the sidecar that name something that exists in the model. */
export function modelLinks(sidecar: Sidecar | null | undefined, data: unknown, model: DmnModel): RefPath[] {
  const d = (sidecar ?? data) as Record<string, any> | null;
  if (!d || typeof d !== 'object') return [];
  const facts = modelFacts(model);
  const out: RefPath[] = [];
  const value = (path: string, name: unknown, known: string[]) => { if (typeof name === 'string' && known.includes(name)) out.push({ path, value: true }); };
  const keys = (path: string, map: unknown, known: string[]) => { if (map && typeof map === 'object' && !Array.isArray(map)) for (const k of Object.keys(map)) if (known.includes(k)) out.push({ path: `${path}.${k}` }); };
  /** The fields in the sections of a step. */
  const sections = (i: number, s: any, paths: string[]) => {
    if (Array.isArray(s.blocks)) s.blocks.forEach((b: any, j: number) => {
      if (Array.isArray(b?.fields)) b.fields.forEach((n: unknown, k: number) => value(`steps[${i}].blocks[${j}].fields[${k}]`, n, paths));
    });
  };
  for (const k of ['decision', 'intakeDecision', 'formalDecision']) value(`model.${k}`, d.model?.[k], facts.decisions);
  value('model.intakeInput', d.model?.intakeInput, facts.inputs);
  if (Array.isArray(d.steps)) d.steps.forEach((s: any, i: number) => {
    value(`steps[${i}].input`, s?.input, facts.inputs);
    if (Array.isArray(s?.inputs)) {
      // on a step with "inputs", a field key starts with the name of the input
      s.inputs.forEach((n: unknown, k: number) => value(`steps[${i}].inputs[${k}]`, n, facts.inputs));
      const names = s.inputs.filter((n: unknown): n is string => typeof n === 'string');
      const paths = names.flatMap((n: string) => fieldsOfInput(model, n).map(f => (f.path === 'value' ? n : `${n}.${f.path}`)));
      keys(`steps[${i}].fields`, s.fields, paths);
      sections(i, s, paths);
    } else if (typeof s?.input === 'string') {
      const paths = fieldsOfInput(model, s.input).map(f => f.path);
      keys(`steps[${i}].fields`, s.fields, paths);
      if (Array.isArray(s.only)) s.only.forEach((n: unknown, k: number) => value(`steps[${i}].only[${k}]`, n, paths));
      sections(i, s, paths);
    }
  });
  if (d.model?.intakeDecision !== undefined) {
    keys('questions', d.questions, facts.questionKeys);
    keys('results', d.results, facts.actions);
    keys('gateLabels', d.gateLabels, facts.gateIds);
    keys('gateGuidance', d.gateGuidance, facts.gateIds);
  } else {
    keys('results.decisions', d.results?.decisions, facts.decisions);
    keys('results.values', d.results?.values, resultValues(model, typeof d.model?.decision === 'string' ? d.model.decision : facts.topDecision));
  }
  return out;
}
