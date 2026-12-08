/**
 * The answers of a running wizard as plain data, so that a wizard can start again with them.
 * A live preview uses this: when the model or the sidecar changes, the wizard is mounted again
 * and the answers that still fit are kept. No DOM here.
 */
import type { FormWizard } from './form';
import type { AnswerEvent, GuidedWizard } from './runtime';

export type WizardState =
  | {
      mode: 'form';
      values: Record<string, unknown>;
      cursor: number;
      atResult: boolean;
      /** False while the first screen is shown. Missing in a state of an older version. */
      started?: boolean;
      /** navigation.style overview: the keys of the steps that the user finished with Next. */
      finished?: string[];
    }
  | { mode: 'guided'; events: AnswerEvent[]; cursor: number };

/** What happened to a state that was put into a new wizard. */
export interface RestoreOutcome {
  /** Inputs (form) or answers (guided) that were taken over. */
  kept: number;
  /** Inputs that the model no longer has, or answers that no longer fit the questions. */
  dropped: number;
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v ?? null)) as T;

export function captureState(wizard: FormWizard | GuidedWizard): WizardState {
  if ('plan' in wizard) return { mode: 'form', values: clone(wizard.values), cursor: wizard.cursor, atResult: wizard.atResult, started: wizard.started, finished: [...wizard.finished] };
  return { mode: 'guided', events: clone(wizard.events), cursor: wizard.cursor };
}

/**
 * Puts a state into a wizard that has just been created. A state of the other mode is ignored.
 * Form: the values of inputs that are still steps are kept. Guided: the longest start of the
 * answer log that still fits is replayed.
 */
export function restoreState(wizard: FormWizard | GuidedWizard, state: WizardState | null | undefined): RestoreOutcome {
  if (!state) return { kept: 0, dropped: 0 };
  if ('plan' in wizard) {
    if (state.mode !== 'form') return { kept: 0, dropped: 0 };
    const entries = Object.entries(state.values ?? {});
    const known = entries.filter(([input]) => wizard.plan.inputs.some((p) => p.input === input));
    for (const [input, value] of known) wizard.setValue(input, [], clone(value), false);
    // the finished steps that the wizard still has (a key names the inputs of a step)
    if (Array.isArray(state.finished)) for (const key of state.finished) if (wizard.plan.steps.some((st) => st.key === key)) wizard.finished.add(key);
    const last = wizard.plan.steps.length;
    wizard.goTo(state.atResult ? last : Math.max(0, Math.min(Math.trunc(state.cursor) || 0, last)));
    // A state from before the first screen existed has no `started`: it goes on where it was.
    wizard.started = typeof state.started === 'boolean' ? state.started || wizard.cursor > 0 : true;
    return { kept: known.length, dropped: entries.length - known.length };
  }
  if (state.mode !== 'guided' || !Array.isArray(state.events)) return { kept: 0, dropped: 0 };
  let fit = state.events.length;
  while (fit > 0 && !wizard.load(state.events.slice(0, fit)).ok) fit--;
  wizard.goTo(Math.max(0, Math.min(Math.trunc(state.cursor) || 0, fit)));
  return { kept: fit, dropped: state.events.length - fit };
}
