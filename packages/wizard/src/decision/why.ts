/**
 * The sentence that says why a decision table gave its result: "Rule 2 matched. Credit score 668 is in [620..720)."
 *
 * The workbench (the "why" line of a result, the assistant tools) and the decision script of an APM package use
 * this one text, so that a person and an agent read the same reason. No engine import: the caller gives the
 * function that writes a value as text.
 */
import type { DecisionTable, TableTrace } from '@dmn-workbench/engine';

/** Writes a value as FEEL text, cut to `max` characters when `max` is more than 0. */
export type ShowValue = (value: unknown, max?: number) => string;

/**
 * Round the text of a decimal number to `places` decimals (half up). Works on the text, so long numbers stay exact.
 * A number below 1 keeps `places` digits after its leading zeros (since 1.17.5): 0.00004 is not 0.
 */
export function shortNumber(text: string, places = 4): string {
  const m = /^(-?)(\d+)\.(\d+)$/.exec(text);
  if (m && /^0+$/.test(m[2])) places += /^0*/.exec(m[3])![0].length;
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

/** A rule cell as words: ">= 18" is "is 18 or more". */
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

const POLICY_LABELS: Record<string, string> = {
  UNIQUE: 'Unique', FIRST: 'First', PRIORITY: 'Priority', ANY: 'Any', COLLECT: 'Collect', 'RULE ORDER': 'Rule order', 'OUTPUT ORDER': 'Output order',
};
/** The name of a hit policy in words: "RULE ORDER" is "Rule order". */
export const policyLabel = (hitPolicy: string) => POLICY_LABELS[hitPolicy] ?? hitPolicy;

const shortName = (text: string, label?: string) => label || text.trim().split('.').pop() || text;

/** "Rule 2 matched. Credit score 668 is in [620..720) and age 34 is 25 or more." */
export function whyText(table: DecisionTable, trace: TableTrace, value: unknown, show: ShowValue): string {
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
    return `Rule ${rules[0] + 1} matched. ${sentence[0].toUpperCase()}${sentence.slice(1)}` + (others.length ? ` ${others.length === 1 ? `Rule ${others[0] + 1} matched too` : `Rules ${others.slice(0, -1).map(r => r + 1).join(', ')} and ${others[others.length - 1] + 1} matched too`}; hit policy ${policyLabel(table.hitPolicy)} chose rule ${rules[0] + 1}.` : '');
  }
  return `Rules ${rules.slice(0, -1).map(r => r + 1).join(', ')} and ${rules[rules.length - 1] + 1} matched (hit policy ${policyLabel(table.hitPolicy)}).`;
}

/** The notes (annotation cells) of the rules that gave the result, without empty cells and without repeats. */
export function ruleNotes(table: DecisionTable, trace: TableTrace): string[] {
  const rules = trace.selectedRules.length ? trace.selectedRules : trace.matchedRules;
  const out: string[] = [];
  for (const r of rules) {
    for (const [c, text] of (table.rules[r]?.annotationEntries ?? []).entries()) {
      const t = (text ?? '').trim();
      if (!t || t === '-') continue;
      const name = table.annotations[c]?.name?.trim();
      const line = table.annotations.length > 1 && name ? `${name}: ${t}` : t;
      if (!out.includes(line)) out.push(line);
    }
  }
  return out;
}
