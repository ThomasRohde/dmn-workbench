/** findRoutes: a short route to each question, check and result of a guided wizard, for the preview of the workbench. */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { createGuidedEvaluator, createGuidedWizard } from '../src/runtime';
import { loadSidecar } from '../src/sidecar';
import { findRoutes } from '../src/validate';
import { pathJoin } from '../src/marks';
import type { GuidedSidecar } from '../src/types';
import { api, reportSidecar, REPORT_DMN } from './helpers';

const psd2 = (name: string) => readFileSync(fileURLToPath(new URL(`../../../examples/psd2-sca-exemptions/${name}`, import.meta.url)), 'utf8').replace(/\r\n/g, '\n');

describe('findRoutes', () => {
  it('finds a route to each question of the report guide, and each route plays back to that question', () => {
    const s = reportSidecar();
    const evaluate = createGuidedEvaluator(api, REPORT_DMN, s);
    const routes = findRoutes(s, evaluate);
    const questions = [...routes.keys()].filter(k => k.startsWith('q:'));
    expect(questions.length).toBeGreaterThan(5);
    expect([...routes.keys()].some(k => k.startsWith('a:'))).toBe(true);
    for (const key of questions) {
      const w = createGuidedWizard(s, evaluate);
      const r = routes.get(key)!;
      expect(w.load(r.events)).toEqual({ ok: true });
      expect(w.current?.result.question?.key).toBe(key.slice(2));
    }
  });

  it('finds the contactless question of the PSD2 example, deep in the route', () => {
    const loaded = loadSidecar(psd2('psd2-sca-exemptions.wizard.yaml'));
    const s = loaded.sidecar as GuidedSidecar;
    expect(s).toBeTruthy();
    const evaluate = createGuidedEvaluator(api, psd2('psd2-sca-exemptions.dmn'), s);
    const route = findRoutes(s, evaluate).get('q:amount-contactless');
    expect(route).toBeTruthy();
    expect(route!.events.length).toBeGreaterThanOrEqual(5);
    const w = createGuidedWizard(s, evaluate);
    expect(w.load(route!.events)).toEqual({ ok: true });
    expect(w.current?.result.question?.key).toBe('amount-contactless');
  });
});

describe('pathJoin', () => {
  it('writes paths as the positions of the sidecar do', () => {
    expect(pathJoin('questions', 'amount', 'help')).toBe('questions.amount.help');
    expect(pathJoin('steps', 0, 'blocks', 2)).toBe('steps[0].blocks[2]');
    expect(pathJoin('results.values', 'Not eligible')).toBe('results.values.Not eligible');
    expect(pathJoin('', 'labels')).toBe('labels');
  });
});
