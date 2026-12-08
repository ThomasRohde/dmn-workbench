/**
 * "Create sidecar": a first sidecar text made from the model. The form starter has a step for each
 * input of the top decision and a label for each field. The guided starter is for a model with an
 * intake decision: it has every block the format needs, with the names found in the model and
 * texts to replace.
 */
import * as engine from '../engine';
import type { DmnModel } from '../engine';
import { decisionsOf, inputsOf, linksOf } from '../model-ops';
import { fieldsOfType, modelFacts, resultValues } from './facts';
import { SIDECAR_SCHEMA_ID } from './json-schema';

/** `monthly income` becomes "Monthly income"; `creditScore` becomes "Credit score". */
export function sentence(name: string): string {
  const s = name.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_]+/g, ' ').trim();
  if (!s) return name;
  return s[0].toUpperCase() + (s === s.toUpperCase() ? s.slice(1) : s.slice(1).replace(/ ([A-Z])(?=[a-z])/g, (_, c: string) => ` ${c.toLowerCase()}`));
}

/** A text as a YAML scalar: plain when that is safe, else in single quotes. */
export function yamlText(value: string): string {
  const plain = /^[A-Za-z_][A-Za-z0-9_ ./()+-]*$/.test(value) && !/\s$/.test(value) && !/^(true|false|null|yes|no|on|off|~)$/i.test(value) && !value.includes(' #') && !value.includes(': ');
  return plain ? value : `'${value.replace(/'/g, "''")}'`;
}

/**
 * The input data elements that a decision needs, directly or through other decisions, in model order.
 * After them: the inputs of imported models that the decisions of the model need (`rates.Customer`). The
 * wizard asks for them too, so they get a step of their own.
 */
export function inputsFor(model: DmnModel, decisionName: string | undefined) {
  const start = decisionsOf(model).find(d => d.name === decisionName);
  const own = new Set(inputsOf(model).map(i => i.id));
  const imported = engine.inputsFor(model).filter(i => !own.has(i.id));
  if (!start) return [...inputsOf(model), ...imported];
  const links = linksOf(model).filter(l => l.kind === 'information');
  const seen = new Set<string>();
  const walk = (id: string) => { if (seen.has(id)) return; seen.add(id); for (const l of links) if (l.target === id) walk(l.source); };
  walk(start.id);
  return [...inputsOf(model).filter(i => seen.has(i.id)), ...imported];
}

/** For another editor with a YAML extension: completion and help from the JSON Schema of the sidecar. */
const SCHEMA_LINE = `# yaml-language-server: $schema=${SIDECAR_SCHEMA_ID}`;

export function formStarter(model: DmnModel, fileName: string): string {
  const facts = modelFacts(model);
  const decision = facts.topDecision;
  const title = sentence((model.name || fileName.replace(/\.dmn$/i, '')).replace(/-/g, ' '));
  const out: string[] = [
    `# Wizard sidecar for ${fileName} (form mode).`,
    SCHEMA_LINE,
    '# The model gives the steps (its input data, and the inputs of imported models that it needs), the fields (its data types) and the result.',
    '# This file only adds wording and look. Every key is optional: remove what you do not need.',
    'schemaVersion: 1',
    'mode: form',
    '',
    'model:',
    `  file: ${yamlText(fileName)}`,
  ];
  if (decision) out.push(`  decision: ${yamlText(decision)}   # the decision that the wizard answers`);
  out.push('', 'presentation:', `  title: ${yamlText(title)}`, '  # intro: One or two sentences that say what the wizard is for.', '  # disclaimer: What the answer is, and what it is not.', '');
  const inputs = inputsFor(model, decision);
  if (inputs.length) {
    out.push('# One step for each input data element. Change the order here to change the order of the steps.', 'steps:');
    for (const input of inputs) {
      out.push(`  - input: ${yamlText(input.name)}`, `    title: ${yamlText(sentence(input.name))}`, '    # intro: A sentence above the fields of this step.');
      const fields = fieldsOfType(model, input.variable.typeRef);
      if (fields.length) {
        out.push('    fields:   # for each field you can set: label, help, unit, placeholder, widget, choices');
        for (const f of fields) {
          const label = sentence(f.path === 'value' ? input.name : f.path.split('.').pop()!);
          const hint = f.allowed.length ? `   # permitted values from the model: ${f.allowed.slice(0, 6).join(', ')}${f.allowed.length > 6 ? ', …' : ''}` : '';
          out.push(`      ${yamlText(f.path)}: {label: ${yamlText(label)}}${hint}`);
        }
      }
    }
    out.push('');
  }
  const values = resultValues(model, decision);
  out.push('results:');
  if (decision) out.push(`  title: ${yamlText(sentence(decision))}`);
  out.push('  # reasonsTitle: Why this answer');
  if (values.length) {
    out.push('  values:   # one entry for each result value. tone: positive, caution, negative or neutral');
    for (const v of values.slice(0, 12)) out.push(`    ${yamlText(v)}: {tone: neutral, title: ${yamlText(v)}}   # add "message": what the user does now`);
  } else {
    out.push('  # values:', '  #   Approved: {tone: positive, title: The heading for this result, message: What the user does now.}');
  }
  out.push('', '# record: {title: Record, sections: [result, reasons, inputs, problems]}', '# export: {explicitActions: [print]}', '');
  return out.join('\n');
}

export function guidedStarter(model: DmnModel, fileName: string): string {
  const facts = modelFacts(model);
  const intake = facts.intake;
  if (!intake) return formStarter(model, fileName);
  const formal = facts.decisions.find(d => d !== intake.decision);
  const title = sentence((model.name || fileName.replace(/\.dmn$/i, '')).replace(/-/g, ' '));
  const keys = facts.questionKeys.length ? facts.questionKeys : ['first-question'];
  const actions = facts.actions.length ? facts.actions : ['DONE'];
  const out: string[] = [
    `# Wizard sidecar for ${fileName} (guided mode).`,
    SCHEMA_LINE,
    `# The decision "${intake.decision}" decides what to ask and what the result is.`,
    '# This file has the wording, the controls, the answer bindings and the result texts.',
    '# The names below were found in the FEEL text of the model. Replace every text that starts with TODO.',
    'schemaVersion: 1',
    '',
    'model:',
    `  file: ${yamlText(fileName)}`,
    "  specification: 'OMG DMN 1.6'",
    `  version: '${(intake.version ?? '1.0').replace(/'/g, "''")}'   # the same text as modelVersion in the result of the intake decision`,
    `  intakeDecision: ${yamlText(intake.decision)}`,
    `  intakeInput: ${yamlText(intake.input)}`,
    formal ? `  formalDecision: ${yamlText(formal)}   # the decision for the formal review after the guide` : '  formalDecision: TODO   # the model needs a second decision for the formal review',
    '',
    'presentation:',
    `  title: ${yamlText(title)}`,
    '  intro: TODO One or two sentences that say what the guide is for.',
    '  disclaimer: Answers are declarations, not verified evidence or approval.',
    '  helpDisclosure: Details and evidence',
    '  whyTitle: Why we ask',
    '  sourceLabel: Reference',
    '  conditionsTitle: Before you answer',
    '  back: Back',
    '  restart: Start again',
    '',
    'replay:',
    '  initial:',
    '    candidates: []',
    '',
    '# One entry for each question key that the model can ask for.',
    'questions:',
  ];
  for (const key of keys) {
    const field = key.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()).replace(/[^A-Za-z0-9_]/g, '') || 'answer';
    out.push(
      `  ${yamlText(key)}:`,
      '    stage: TODO Stage name',
      `    title: TODO The question for "${key}"`,
      '    control: single',
      `    bind: {op: set, field: ${field}}   # the field of "${intake.input}" that the model reads`,
      '    why:',
      '      matters: TODO Why this matters for the user.',
      '      strategy: TODO The rule or policy behind the question.',
      '    source: TODO Reference',
      '    help: TODO Help text.',
      '    choices:',
      '      yes: {label: \'Yes\', value: true}',
      '      no: {label: \'No\', value: false}',
    );
  }
  out.push('', '# One entry for each result (terminal action) of the model.', 'results:');
  for (const a of actions) out.push(`  ${yamlText(a)}:`, `    title: TODO Heading for ${a}`, '    next: TODO What the user does next.');
  out.push('', 'export:', '  explicitActions: [print]', '');
  return out.join('\n');
}
