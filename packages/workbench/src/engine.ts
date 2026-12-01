/**
 * The only door to the decision engine. Every engine call in the workbench goes through this file.
 *
 * `@dmn-workbench/engine` is the real engine (packages/engine). While that package has no
 * `src/index.ts` yet, `build.mjs` points this import at `./engine-stub.ts` instead (same signatures,
 * rough results). To force one or the other: `node build.mjs --engine=stub` or `--engine=real`.
 */
export {
  parseDmn,
  serializeDmn,
  createModel,
  validateModel,
  createEngine,
  evaluateFeel,
  evaluateUnaryTests,
  checkFeel,
  formatValue,
  toJson,
  BUILTIN_NAMES,
} from '@dmn-workbench/engine';

export type * from '../../engine/src/model';
export type * from '../../engine/src/api';

/** Any FEEL value. Show it with `formatValue`. */
export type FeelValue = unknown;
