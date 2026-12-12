/**
 * Runs the examples of the Help view on the engine, through the one door to it (`../engine`).
 * The help shows what these functions return, so the page cannot say something the engine does not do.
 */
import { evaluateFeel, formatValue, parseDmn, createEngine } from '../engine';
import { EXAMPLE_CONTEXT, HIT_DEMO, hitDemoXml, type HitPolicyDemo } from './feel-data';

export interface RunProblem { severity: string; code: string; message: string }
export interface RunResult {
  /** The value as the engine writes it. */
  text: string;
  problems: RunProblem[];
  /** True when there is no problem at all. */
  ok: boolean;
}

const problemsOf = (issues: unknown): RunProblem[] =>
  (Array.isArray(issues) ? issues : []).map(i => ({ severity: String(i?.severity ?? 'error'), code: String(i?.code ?? ''), message: String(i?.message ?? '') }));

/** The result of FEEL text, with the example values (Applicant, Loan request) as the names it can use. */
export function runFeel(text: string, context: Record<string, unknown> = EXAMPLE_CONTEXT): RunResult {
  if (!text.trim()) return { text: '', problems: [], ok: true };
  try {
    const out = evaluateFeel(text, context as never) as { value: unknown; issues?: unknown };
    const problems = problemsOf(out.issues);
    return { text: formatValue(out.value), problems, ok: problems.length === 0 };
  } catch (e) {
    return { text: 'null', problems: [{ severity: 'error', code: 'STOPPED', message: 'The engine stopped: ' + String((e as Error)?.message ?? e) }], ok: false };
  }
}

/** The result of the demo table of the help with one hit policy, for the demo score or another score. */
export function runHitDemo(demo: Pick<HitPolicyDemo, 'policy' | 'aggregation'>, score: number = HIT_DEMO.value): RunResult {
  try {
    const parsed = parseDmn(hitDemoXml(demo));
    if (!parsed.model) throw new Error(parsed.issues?.[0]?.message ?? 'The demo table could not be read.');
    const result = createEngine(parsed.model).evaluate({ [HIT_DEMO.input]: score } as never) as unknown as { decisions: Record<string, { value: unknown; issues?: unknown }>; issues?: unknown };
    const decision = result.decisions['d_grade'];
    const problems = problemsOf([...(parsed.issues ?? []), ...((result.issues as unknown[]) ?? [])]);
    return { text: formatValue(decision?.value ?? null), problems, ok: problems.length === 0 };
  } catch (e) {
    return { text: 'null', problems: [{ severity: 'error', code: 'STOPPED', message: 'The engine stopped: ' + String((e as Error)?.message ?? e) }], ok: false };
  }
}

/** The rules of the demo table (numbers from 0) whose input cell matches the score. The engine decides. */
export function hitDemoMatches(score: number): number[] {
  return HIT_DEMO.rules.flatMap((r, i) => (runFeel(`${score} in (${r.when})`, {}).text === 'true' ? [i] : []));
}
