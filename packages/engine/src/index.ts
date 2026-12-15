/**
 * @dmn-workbench/engine: a DMN 1.6 decision engine with no dependencies.
 *
 *   const { model, issues } = parseDmn(xmlText);          // reads DMN 1.1 to 1.6
 *   const engine = createEngine(model);
 *   const result = engine.evaluate({ Applicant: { age: 34, creditScore: 668 } });
 *   result.values['Pre-approval'];                         // "Approved"
 *   const xml = serializeDmn(model);                       // always DMN 1.6
 *
 * A model that imports other models: `createEngine(model, { imports })`, see `resolveImports`.
 */
export * from './model';
export * from './api';
export type { XmlElement, XmlNode, XmlText, XmlComment } from './xml';
export { parseDmn } from './dmn-read';
export { serializeDmn, createModel, DMN16, expressionElement } from './dmn-write';
export { serializeDmnInPlace } from './dmn-patch';
export type { InPlaceOptions } from './dmn-patch';
export { createEngine, validateModel, modelNames, typeWarnings, feelTypes, modelTypes, feelTree, engineUnits } from './engine';
export type { EngineUnit } from './engine';
export type { Node as FeelNode, TypeNode as FeelTypeNode } from './feel/parser';
export { parseClock } from './clock';
export type { ClockResult } from './clock';
export { typeText, fieldsOfType } from './feel/types';
export type { StaticType } from './feel/types';
export type { FeelTypes, FeelTypesOptions, ModelTypes, TypedName } from './type-check';
export { listImports, resolveImports, resolveImportsAsync } from './imports';
export type { Engine, InvokeResult } from './engine';
export { analyzeTable, fixedOutputs, tableColumns, tableLimits } from './analysis';
export { evaluateFeel, evaluateUnaryTests, checkFeel, unknownNamesInFeel, renameInFeel, renameFieldInFeel } from './feel';
export type { FieldTypes } from './feel';
export type { FeelMode } from './feel';
export { BUILTIN_NAMES } from './feel/builtins';
export {
  FeelDate,
  FeelTime,
  FeelDateTime,
  FeelYMDuration,
  FeelDTDuration,
  FeelRange,
  FeelFunction,
  formatValue,
  toJson,
  fromJson,
  typeOf,
  feelEquals,
} from './feel/values';
export type { FeelValue, FeelContext, FeelTypeName } from './feel/values';

export const ENGINE_VERSION = '1.29.1';
