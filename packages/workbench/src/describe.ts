/**
 * Plain text for people and for the agent: a value as FEEL, the logic of an element as readable
 * text, and the sentence that says why a decision table gave its result. No UI, no state.
 */
import * as engine from './engine';
import type { DecisionTable, DmnModel, Expression, TableTrace } from './engine';
import { exprOf, neighbours, HIT_POLICIES, KIND_LABEL, type AnyNode } from './model-ops';

/** Round the text of a decimal number to `places` decimals (half up). Works on the text, so long numbers stay exact. */
export function shortNumber(text: string, places = 4): string {
  const m = /^(-?)(\d+)\.(\d+)$/.exec(text);
  if (!m || m[3].length <= places) return text;
  const digits = (m[2] + m[3].slice(0, places)).split('').map(Number);
  if (m[3].charCodeAt(places) >= 53) { // the next digit is 5 or more: round up
    let i = digits.length - 1;
    for (; i >= 0 && digits[i] === 9; i--) digits[i] = 0;
    if (i >= 0) digits[i]++; else digits.unshift(1);
  }
  const whole = digits.slice(0, digits.length - places).join('') || '0';
  const frac = digits.slice(digits.length - places).join('').replace(/0+$/, '');
  const out = frac ? `${whole}.${frac}` : whole;
  return (m[1] && /[1-9]/.test(out) ? '-' : '') + out;
}

/** Show a value. The engine formats it; long decimals are cut for display only. */
export function show(value: unknown, max = 0): string {
  let text: string;
  try {
    text = value === undefined ? '' : engine.formatValue(value);
    if (engine.typeOf(value) === 'number') text = shortNumber(text);
  } catch { text = String(value); }
  return max && text.length > max ? text.slice(0, max - 1) + '…' : text;
}

/** A plain JSON value as FEEL text: "text", 12, true, [1, 2], {"a": 1}. */
export function toFeel(json: unknown): string {
  if (json === null || json === undefined) return 'null';
  if (typeof json === 'string') return JSON.stringify(json);
  if (typeof json === 'number' || typeof json === 'boolean') return String(json);
  if (Array.isArray(json)) return `[${json.map(toFeel).join(', ')}]`;
  if (typeof json === 'object') return `{${Object.entries(json as Record<string, unknown>).map(([k, v]) => `${JSON.stringify(k)}: ${toFeel(v)}`).join(', ')}}`;
  return String(json);
}

// ------------------------------------------------------------------ why a table gave its result

export function phrase(entry: string): string {
  const e = entry.trim();
  let m;
  if ((m = /^>=\s*(.+)$/.exec(e))) return `is ${m[1]} or more`;
  if ((m = /^<=\s*(.+)$/.exec(e))) return `is ${m[1]} or less`;
  if ((m = /^>\s*(.+)$/.exec(e))) return `is more than ${m[1]}`;
  if ((m = /^<\s*(.+)$/.exec(e))) return `is below ${m[1]}`;
  if (/^[\[\(\]].*\.\..*[\]\)\[]$/.test(e)) return `is in ${e}`;
  if ((m = /^not\s*\((.+)\)$/.exec(e))) return `is not ${m[1]}`;
  if (/^"(?:[^"\\]|\\.)*"(\s*,\s*"(?:[^"\\]|\\.)*")+$/.test(e) || /^-?[\d.]+(\s*,\s*-?[\d.]+)+$/.test(e)) return `is one of ${e}`;
  if (/^(true|false|null|-?[\d.]+|"(?:[^"\\]|\\.)*")$/.test(e)) return `is ${e}`;
  return `matches ${e}`;
}
const shortName = (text: string, label?: string) => label || text.trim().split('.').pop() || text;
export const policyLabel = (hitPolicy: string) => HIT_POLICIES.find(h => h.value === hitPolicy)?.label ?? hitPolicy;

/** "Rule 2 matched. Credit score 668 is in [620..720) and age 34 is 25 or more." */
export function whyText(table: DecisionTable, trace: TableTrace, value: unknown): string {
  const rules = trace.selectedRules.length ? trace.selectedRules : trace.matchedRules;
  const inputs = () => table.inputs.map((inp, i) => `${shortName(inp.expression.text, inp.label)} ${show(trace.inputValues[i], 30)}`).join(', ');
  if (!rules.length) return 'No rule matched.' + (trace.usedDefault && value !== null ? ' The default output was used.' : '') + (table.inputs.length ? ` Inputs: ${inputs()}.` : '');
  const reasons = (r: number) => table.inputs
    .map((inp, i) => ({ entry: table.rules[r]?.inputEntries[i]?.text ?? '-', inp, i }))
    .filter(x => x.entry.trim() && x.entry.trim() !== '-')
    .map(x => `${shortName(x.inp.expression.text, x.inp.label)} ${show(trace.inputValues[x.i], 30)} ${phrase(x.entry)}`);
  if (rules.length === 1) {
    const rs = reasons(rules[0]);
    const sentence = rs.length ? rs.join(' and ') + '.' : 'It accepts every input.';
    const others = trace.matchedRules.filter(r => r !== rules[0]);
    return `Rule ${rules[0] + 1} matched. ${sentence[0].toUpperCase()}${sentence.slice(1)}` + (others.length ? ` ${others.length === 1 ? `Rule ${others[0] + 1} matched too` : `Rules ${others.map(r => r + 1).join(', ')} matched too`}; hit policy ${policyLabel(table.hitPolicy)} chose rule ${rules[0] + 1}.` : '');
  }
  return `Rules ${rules.slice(0, -1).map(r => r + 1).join(', ')} and ${rules[rules.length - 1] + 1} matched (hit policy ${policyLabel(table.hitPolicy)}).`;
}

// ------------------------------------------------------------------ logic as text

export function tableText(t: DecisionTable): string {
  const head = ['#', ...t.inputs.map(i => i.expression.text.trim() + (i.expression.typeRef ? ` (${i.expression.typeRef})` : '')), ...t.outputs.map((o, i) => '=> ' + (o.name ?? o.label ?? `Output ${i + 1}`) + (o.typeRef ? ` (${o.typeRef})` : '')), ...t.annotations.map(a => a.name || 'Note')];
  const rows = t.rules.map((r, i) => [String(i + 1), ...t.inputs.map((_, c) => r.inputEntries[c]?.text.trim() || '-'), ...t.outputs.map((_, c) => r.outputEntries[c]?.text.trim() ?? ''), ...t.annotations.map((_, c) => r.annotationEntries[c] ?? '')]);
  const widths = head.map((h, c) => Math.min(40, Math.max(h.length, ...rows.map(r => r[c].length))));
  const line = (cells: string[]) => cells.map((x, c) => x.padEnd(widths[c])).join(' | ').trimEnd();
  const defaults = t.outputs.map((o, i) => (o.defaultOutputEntry?.text.trim() ? `${o.name ?? `Output ${i + 1}`} = ${o.defaultOutputEntry.text.trim()}` : '')).filter(Boolean);
  return [
    `Decision table, hit policy ${t.hitPolicy}${t.aggregation ? ' ' + t.aggregation : ''}, ${t.rules.length} ${t.rules.length === 1 ? 'rule' : 'rules'}`,
    line(head), ...rows.map(line),
    ...(defaults.length ? ['Default output: ' + defaults.join(', ')] : []),
  ].join('\n');
}

export function exprText(e: Expression | undefined, indent = ''): string {
  if (!e) return indent + '(no logic yet)';
  const pad = indent + '  ';
  const nested = (x: Expression | undefined) => (x?.kind === 'literal' ? ' ' + (x.text.trim().includes('\n') ? '\n' + x.text.trim().split('\n').map(l => pad + '  ' + l).join('\n') : x.text.trim() || '(empty)') : '\n' + exprText(x, pad + '  '));
  switch (e.kind) {
    case 'literal': return e.text.split('\n').map(l => indent + l).join('\n');
    case 'decisionTable': return tableText(e).split('\n').map(l => indent + l).join('\n');
    case 'context': return [indent + 'context', ...e.entries.map(x => `${pad}${x.variable?.name ?? 'result'}:${nested(x.expression)}`)].join('\n');
    case 'list': return [indent + 'list', ...e.items.map((x, i) => `${pad}${i + 1}:${nested(x)}`)].join('\n');
    case 'relation': return [indent + `relation with the columns ${e.columns.map(c => c.name).join(', ')}`, ...e.rows.map((r, i) => `${pad}${i + 1}: ${r.cells.map(c => (c.kind === 'literal' ? c.text.trim() : `(${c.kind})`)).join(' | ')}`)].join('\n');
    case 'invocation': return [indent + `call of${nested(e.callee)}`, ...e.bindings.map(b => `${pad}${b.parameter.name}:${nested(b.expression)}`)].join('\n');
    case 'function': return [indent + `function (${e.parameters.map(p => p.name + (p.typeRef ? ': ' + p.typeRef : '')).join(', ')})`, `${pad}body:${nested(e.body)}`].join('\n');
    case 'unsupported': return indent + `boxed ${e.elementName} (the workbench keeps it but cannot evaluate or edit it)`;
  }
}

/** Everything about one element as text that a person or the agent can read. */
export function elementText(model: DmnModel, el: AnyNode): string {
  if (el.kind === 'textAnnotation') return `Note: ${el.text}`;
  const n = neighbours(model, el.id);
  const names = (list: { name: string }[]) => list.map(x => `"${x.name}"`).join(', ') || 'nothing';
  const lines = [`${KIND_LABEL[el.kind]} "${el.name}" (id ${el.id})${'variable' in el && el.variable.typeRef ? `, ${el.kind === 'inputData' ? 'type' : 'result type'} ${el.variable.typeRef}` : ''}`];
  if (el.kind === 'decision' && el.question) lines.push(`Question: ${el.question}`);
  if (el.description) lines.push(`Description: ${el.description}`);
  if (el.kind !== 'inputData') lines.push(`Reads: ${names(n.reads)}${n.calls.length ? `. Calls: ${names(n.calls)}` : ''}`);
  lines.push(`Used by: ${names(n.usedBy)}`);
  if (el.kind === 'bkm') lines.push(`Parameters: ${(el.encapsulatedLogic?.parameters ?? []).map(p => p.name + (p.typeRef ? ': ' + p.typeRef : '')).join(', ') || 'none'}`);
  if (el.kind === 'decisionService') {
    const name = (id: string) => model.drgElements.find(e => e.id === id)?.name ?? id;
    lines.push(`Output decisions: ${el.outputDecisions.map(name).join(', ') || 'none'}`, `Decisions inside: ${el.encapsulatedDecisions.map(name).join(', ') || 'none'}`);
  }
  if (el.kind === 'decision' || el.kind === 'bkm') lines.push('Logic:', exprText(exprOf(el), '  '));
  return lines.join('\n');
}
