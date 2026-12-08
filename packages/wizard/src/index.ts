/**
 * @dmn-workbench/wizard: a DMN model plus a YAML sidecar become a guided questionnaire.
 *
 * This entry is safe for the browser (the workbench UI bundles it) and for Node.
 * The compiler that writes the HTML file is in `@dmn-workbench/wizard/compile` (Node only).
 *
 *   const check = validateWizard({ sidecarText, xml, fileName }, engine);   // problems with path, line, column
 *   const handle = mountWizard(element, { sidecar: check.sidecar, dmnXml: xml, engine });
 */
export * from './types';

// Read and check a sidecar
export { loadSidecar, parseSidecarYaml, validateWizard, formatProblems, hasErrors, applySidecarOverrides, overridesProblem } from './sidecar';
export type { LoadedSidecar, ValidateInput, ValidatedWizard } from './sidecar';
export { validateSidecarShape, checkSidecarAgainstModel, fieldNameProblem, findRoutes, ROUTE_FIND_LIMIT } from './validate';
export type { ModelSource, Positions, ShapeResult, FoundRoute } from './validate';

// Imported models
export { engineWithImports, importsByNamespace, importedTypes } from './imports';
export type { WizardImports } from './imports';

// Guided mode: the state machine (no DOM)
export {
  GuidedWizard,
  createGuidedWizard,
  createGuidedEvaluator,
  readGuidedResult,
  checkAsk,
  assembleOptions,
  validateAnswer,
  resolveBinding,
  applyBinding,
  sameAnswer,
  candidateLabel,
  terminalActions,
  questionIdentity,
  RESERVED_NAMES,
} from './runtime';
export type { Answer, AnswerEvent, Candidate, CandidateFinding, Evaluate, GuidedResult, Intake, Option, Outcome, QuestionRef, Step } from './runtime';
export { questionView, answerTrail, designViews, resultView, stagesOf, gateStateLabel, humanize } from './view';
export type { QuestionView, TrailEntry, DesignView, GateView, ResultView } from './view';

// Form mode: the state machine (no DOM)
export { FormWizard, createFormWizard, buildFormPlan, parseAllowedValues, sentence } from './form';
export type { FormField, FormPlan, FormStep, FormResultView, ReasonView, RuleView, FieldKind, Segment, ExampleValues, HeadlineView, HeadlineField, IntroView, ItemLine } from './form';
export { formatNumber, formatDate, singular, rangeHint, fillTemplate, templateFields, setFormatLocale, useSystemFormats, formatLocale } from './format';
export type { NumberFormat } from './format';

// The shape of a value for people (no DOM): text, chips or lines, rows of name and value, a table
export { shapeOf, summarize, readable, readableText, differences, pathKey, pathLabel } from './value-shape';
export type { ValueShape, TextShape, ListShape, GroupShape, TableShape, StackShape, ValueSummary, ShapeWords, Tone, Difference, ValuePath } from './value-shape';

// The proposed record
export { guidedRecord, formRecord, recordFileName, checkGroups } from './record';
export type { RecordOptions } from './record';

// Submit: the result as a message for the page that embeds the wizard
export { SUBMIT_TYPE, SUBMITTED_TYPE, SUBMIT_VERSION, submitSettingOf, formSubmitContent, guidedSubmitContent, isTargetOrigin } from './submit';
export type { SubmitMessage, SubmittedMessage, SubmitSetting, SubmitContent } from './submit';

// The answers as data, to start a wizard again where another one was
export { captureState, restoreState } from './state';
export type { WizardState, RestoreOutcome } from './state';

// The renderer
export { mountWizard, mountWizardCore, WIZARD_CSS, injectWizardStyles } from './render';
// A form with more steps than this has the outline at the left, when `navigation.style` does not say otherwise
export { LONG_FORM_STEPS } from './render-form';
export type { MountOptions, MountWithStyleOptions, WizardHandle } from './render';

// The theme of `look`: classes and CSS variables for the root element, and the contrast check
export { applyLook, lookClasses, themeVariables, pageCss, accentProblem, contrast, parseHex, layoutOf, LAYOUTS } from './theme';

// The displays of choices and the built-in icons
export { CHOICE_DISPLAYS, choiceDisplay, displayMisfit } from './choices';
export { ICON_NAMES, isIconName } from './icons';
// Picture files of the sidecar: the logo, the picture blocks and the icons that are files
export { IMAGE_TYPES, MAX_IMAGE_BYTES, MAX_IMAGES_BYTES, imagesOf, isImageFile, imageNameProblem, logoOf, type ImageRef } from './images';

export { WIZARD_VERSION } from './version';
