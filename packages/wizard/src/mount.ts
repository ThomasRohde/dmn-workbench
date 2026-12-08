/**
 * Starts a wizard in a page. This is the same code for the live preview in the workbench and for
 * the compiled HTML file. It does not add the style: see `mountWizard` in render.ts for that.
 */
import { createFormWizard, type ExampleValues, type FormWizard } from './form';
import { formRecord, guidedRecord } from './record';
import { renderForm } from './render-form';
import { renderGuided } from './render-guided';
import { createGuidedEvaluator, createGuidedWizard, type GuidedWizard } from './runtime';
import { captureState, restoreState, type RestoreOutcome, type WizardState } from './state';
import { engineWithImports, type WizardImports } from './imports';
import { useSystemFormats } from './format';
import { applyLook } from './theme';
import { cleanImages } from './images';
import { languageOf, modeOf, type EngineApi, type EngineModel, type FormSidecar, type GuidedSidecar, type Sidecar, type WizardMeta, type WizardMode } from './types';

export interface MountOptions {
  /** The checked sidecar. Null or missing gives a form wizard with the names from the model. */
  sidecar?: Sidecar | null;
  /** The DMN XML text. */
  dmnXml: string;
  /** The engine: the `@dmn-workbench/engine` module or the `DmnEngine` global. */
  engine: EngineApi;
  /** The models that the model imports: DMN XML texts or parsed models. Models that those import must be in the list too. */
  imports?: WizardImports;
  /** File names and build time for the exported record. */
  meta?: WizardMeta;
  /** The clock for the record date. Default: the real time. */
  now?: () => Date;
  /** Answers to start with: what `state()` of an earlier wizard gave. What no longer fits is dropped. */
  restore?: WizardState | null;
  /**
   * The picture files that the sidecar names (logo, pictures, icons), by file name, as data addresses of
   * pictures. A file that is not here shows as a box with its name (for a preview that cannot read it).
   */
  images?: Record<string, string> | null;
  /**
   * Form mode: example values by input name, for the button "Use example values". The workbench
   * passes the selected test case: `{ name: case.name, values: case.inputs }`. Ignored in guided mode.
   */
  example?: ExampleValues | null;
}

export interface WizardHandle {
  mode: WizardMode;
  /** The state machine. Use it to read the answers, to replay a log (`load`) or to listen (`subscribe`). */
  wizard: GuidedWizard | FormWizard;
  /** The proposed record as Markdown, for the state that is shown. */
  record(): string;
  /** The answers and the place of the wizard as plain data. Give it to `restore` of the next mount to go on from here. */
  state(): WizardState;
  /** What was taken over from `restore`. */
  restored: RestoreOutcome;
  /** Form mode: sets or removes (null) the example values while the wizard runs. Does nothing in guided mode. */
  setExample(example: ExampleValues | null): void;
  /** Removes the wizard from the page. */
  destroy(): void;
}

export function mountWizardCore(container: HTMLElement, options: MountOptions): WizardHandle {
  // numbers and dates as the system of the user writes them
  useSystemFormats();
  const mode = modeOf(options.sidecar);
  const engine = engineWithImports(options.engine, options.imports);
  const meta = options.meta ?? {};
  const now = options.now ?? (() => new Date());
  // only data addresses of pictures go into the page
  const pictures = cleanImages(options.images);
  const images = (file: string) => (Object.prototype.hasOwnProperty.call(pictures, file) ? pictures[file]! : null);
  const root = container.ownerDocument.createElement('div');
  root.className = `wz wz-mode-${mode}`;
  // the theme and the density of `look`
  applyLook(root, options.sidecar?.look);
  // the language of the built-in words, for screen readers and for hyphens
  root.lang = languageOf(options.sidecar);
  container.appendChild(root);
  let stop: () => void;
  let wizard: GuidedWizard | FormWizard;
  let record: () => string;
  let restored: RestoreOutcome;
  let setExample: (example: ExampleValues | null) => void = () => {};
  if (mode === 'guided') {
    const sidecar = options.sidecar as GuidedSidecar;
    // The parsed model is also what the Submit message takes its types from. A model that cannot be read stays text: the evaluator says what is wrong.
    const model = engine.parseDmn(options.dmnXml).model as EngineModel | undefined;
    const guided = createGuidedWizard(sidecar, createGuidedEvaluator(engine, model ?? options.dmnXml, sidecar));
    wizard = guided;
    restored = restoreState(guided, options.restore);
    record = () => guidedRecord(guided, { meta, date: now() });
    stop = renderGuided(root, guided, { meta, now, engine, images, ...(model ? { model } : {}) });
  } else {
    const form = createFormWizard(engine, options.dmnXml, (options.sidecar ?? null) as FormSidecar | null);
    wizard = form;
    restored = restoreState(form, options.restore);
    if (options.example) form.setExample(options.example);
    setExample = (example) => form.setExample(example);
    record = () => formRecord(form, { meta, date: now() });
    stop = renderForm(root, form, { meta, now, images });
  }
  return {
    mode,
    wizard,
    record,
    state: () => captureState(wizard),
    restored,
    setExample,
    destroy() {
      stop();
      root.remove();
    },
  };
}
