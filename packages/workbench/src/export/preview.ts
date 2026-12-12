/** Follow one case through the interfaces of a build. No file or build is needed for the preview. */
import { createFormWizard, engineWithImports, type FormResultView, type FormSidecar } from '@dmn-workbench/wizard';
import { type Decider, type DecisionInfo, type DecisionOutcome, type TestCaseLike } from '@dmn-workbench/wizard/decision/decider';
import { decideCase } from '@dmn-workbench/wizard/decision/case';
import { equalValues } from '@dmn-workbench/wizard/decision/replay';
import { columnsOf, inputCells, readCells } from '@dmn-workbench/wizard/decision/excel-row';
import { parseClock, wizardEngine } from '../engine';
import type { WizardCheck } from '../store';

type Values = Record<string, unknown>;

/** Only compare results that both calls gave. Missing and null must stay different. */
export function comparison(names: string[], service?: Values, other?: Values) {
  return names.map(name => ({
    name, status: !service || !Object.hasOwn(service, name) || !other || !Object.hasOwn(other, name)
      ? 'No comparison' : equalValues(service[name], other[name]) ? 'Same' : 'Different',
  }));
}

export interface Worksheet {
  title: string;
  view: FormResultView;
  result: Values;
}

/** Run the form with its own inputs and selected decision. It does not read the service file. */
function worksheet(check: WizardCheck, c: TestCaseLike, now: string): Worksheet | string {
  if (!check.ok) return check.problems.find(p => p.severity === 'error')?.message ?? 'Check the wizard first.';
  if (check.mode !== 'form') return 'This wizard asks one question at a time. Try the steps in the Wizard view.';
  const clock = parseClock(now);
  if (!clock || clock.error) return clock?.error ?? 'The clock is not available.';
  try {
    const engine = engineWithImports(wizardEngine, check.imports);
    const form = createFormWizard({
      ...engine, createEngine: (model, options) => engine.createEngine(model, { ...options, now: clock.now, nowOffset: clock.nowOffset }),
    }, check.xml, check.sidecar as FormSidecar | null);
    form.setExample({ name: c.name, values: c.inputs });
    form.useExample();
    while (!form.atResult) {
      const step = form.next();
      if (!step.ok) return step.problem;
    }
    const view = form.result();
    if (view.problems.length) return view.problems.join(' ');
    return { title: form.intro().title, view, result: { [view.decision]: view.value } };
  } catch (e) { return (e as Error).message; }
}

export interface RowPreview {
  headers: string[];
  values: unknown[];
  response: DecisionOutcome;
}

/** Only the inputs go through cells. The answer is a forecast by the engine in the workbench. */
function excelRow(decider: Decider, info: DecisionInfo, c: TestCaseLike, now: string): RowPreview | string {
  const columns = columnsOf(info);
  const cells = inputCells(c, info, columns, item => item.inputs);
  if (!cells) return 'This row cannot hold the inputs exactly. Give each input decision as a value and check the types of the fields.';
  if (info.inputs.length && cells.every(cell => !cell)) return 'The workbook leaves a row with no values blank.';
  if (cells.some(cell => cell?.kind === 'n' && String(Math.abs(cell.value)).split('e')[0].replace('.', '').replace(/^0+|0+$/g, '').length > 15))
    return 'Excel keeps only 15 digits of a number. This row can lose digits.';
  const inputs = readCells(cells, info, columns);
  const response = decider.decide(inputs, { decision: info.name, now });
  return {
    headers: ['Case', ...columns.map(col => col.path), 'Status', ...info.results.map(r => r.name), 'Message', 'Why'],
    values: [c.name, ...cells.map(cell => cell?.value), response.status.replace('-', ' '), ...info.results.map(r => response.result?.[r.name] ?? ''),
      response.needs?.map(i => i.name).join(', ') || response.problems?.join(' '), response.why?.join(' ')],
    response,
  };
}

export function previewCase(decider: Decider, info: DecisionInfo, c: TestCaseLike, check: WizardCheck, now: string) {
  const names = info.results.map(r => r.name);
  // A test case can give the facts behind an input decision. A direct call needs the value of the decision.
  const reference = decideCase(decider, info.name, c.inputs, { now, allowMissing: true });
  const json = decider.decide(c.inputs, { decision: info.name, now });
  const batch = decideCase(decider, info.name, c.inputs, { now });
  const excel = excelRow(decider, info, c, now);
  const sheet = worksheet(check, c, now);
  const compare = (values?: Values) => comparison(names, reference.result, values);
  return { reference, json, batch, excel, sheet, checks: {
    standard: compare(typeof sheet === 'string' ? undefined : sheet.result),
    js: compare(json.result),
    batch: compare(batch.result),
    excel: compare(typeof excel === 'string' ? undefined : excel.response.result),
  } };
}
