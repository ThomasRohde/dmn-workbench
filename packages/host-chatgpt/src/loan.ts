import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readModel } from './local-models';
import { dataDir, initializePractice } from './storage';
import model from '@dmn-workbench/workbench/samples/loan-pre-approval.dmn';
import tests from '@dmn-workbench/workbench/samples/loan-pre-approval.tests.yaml';
import wizard from '@dmn-workbench/workbench/samples/loan-pre-approval.wizard.yaml';

const name = 'loan-pre-approval.dmn';
export const practicePath = join(dataDir, name);

export function readLoan() {
  if (!existsSync(practicePath)) initializePractice(practicePath, model);
  const { local, destination } = readModel(practicePath);
  return {
    model: name, destination, loan: local,
    tests: { path: 'loan-pre-approval.tests.yaml', content: tests },
    wizard: { path: 'loan-pre-approval.wizard.yaml', content: wizard },
  };
}
