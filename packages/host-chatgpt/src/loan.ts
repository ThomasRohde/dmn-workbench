import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeNew } from '@dmn-workbench/host-core';
import { dataDir, openPractice } from './storage';
import model from '@dmn-workbench/workbench/samples/loan-pre-approval.dmn';
import tests from '@dmn-workbench/workbench/samples/loan-pre-approval.tests.yaml';
import wizard from '@dmn-workbench/workbench/samples/loan-pre-approval.wizard.yaml';

const stem = 'loan-pre-approval', name = stem + '.dmn';
export const practicePath = join(dataDir, name);
/** The tests and the sidecar of the practice copy were written one time. After that they are files of the user: one that the user removed stays removed. */
const seeded = join(dataDir, '.companions-written');

export async function readLoan() {
  const { local, destination } = await openPractice(practicePath, model);
  if (!existsSync(seeded)) {
    for (const [end, content] of [['.tests', tests], ['.wizard', wizard]] as const) {
      if (['.yaml', '.yml'].some(kind => existsSync(join(dataDir, stem + end + kind)))) continue;
      await writeNew(join(dataDir, stem + end + '.yaml'), content).catch(error => { if (error.status !== 409) throw error; });
    }
    await writeFile(seeded, '');
  }
  return { model: name, destination, loan: local };
}
