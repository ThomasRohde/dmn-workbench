import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as engine from '@dmn-workbench/engine';
import type { EngineApi, GuidedSidecar } from '../src/types';
import { loadSidecar } from '../src/sidecar';
import { createGuidedEvaluator, createGuidedWizard } from '../src/runtime';

export const api = engine as unknown as EngineApi;
export const example = (name: string) => readFileSync(fileURLToPath(new URL(`../examples/${name}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

export const REPORT_YAML = example('example-report-delivery.wizard.yaml');
export const REPORT_DMN = example('example-report-delivery.dmn');
export const LOAN_YAML = example('loan-pre-approval.wizard.yaml');
export const LOAN_DMN = example('loan-pre-approval.dmn');

export function reportSidecar(): GuidedSidecar {
  const loaded = loadSidecar(REPORT_YAML);
  if (!loaded.sidecar) throw new Error(JSON.stringify(loaded.problems, null, 1));
  return loaded.sidecar as GuidedSidecar;
}

export function reportWizard(sidecar = reportSidecar()) {
  return createGuidedWizard(sidecar, createGuidedEvaluator(api, REPORT_DMN, sidecar));
}

/** Answers the questions in order and fails with a clear text when one is rejected. */
export function answerAll(wizard: ReturnType<typeof reportWizard>, answers: (string | string[] | { value: number | string })[]) {
  for (const a of answers) {
    const before = wizard.current?.result.question?.key;
    const out = wizard.answer(a);
    if (!out.ok) throw new Error(`Answer ${JSON.stringify(a)} to "${before}" was rejected: ${out.problem}`);
  }
}

/** Scope answers that lead to the first design question: scheduled, external readers, owner named, no personal data, roster covered. */
export const SCOPE = ['yes', 'external', 'named', 'no', 'covered'];
