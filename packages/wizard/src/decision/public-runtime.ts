/**
 * The public runtime of the npm package @trohde/dmn (since 1.19): `import { createDecider } from '@trohde/dmn/runtime'`.
 * No files and no Node, so it runs in a browser, in Node and in a worker. It is the evaluator that the decision
 * script of an APM package, `dmn test` and the build gate use: the same model and the same inputs give the same
 * answer everywhere. scripts/build.mjs bundles it with the engine to dist/runtime.mjs; the types are in
 * packages/wizard-cli/runtime.d.ts.
 */
export { createDecider } from './decider';
export type { CheckOutcome, DecideOptions, Decider, DecisionInfo, DecisionInputInfo, DecisionModelSource, DecisionOutcome, DecisionResultInfo, ExplainLevel, TestCaseLike, TraceStep } from './decider';
export { WIZARD_VERSION as VERSION } from '../version';
