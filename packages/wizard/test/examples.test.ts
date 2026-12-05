/** The worked examples of the folder examples/: the sidecar of each one has no problem, and its wizard builds. */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compileWizard } from '../src/compile';

const root = fileURLToPath(new URL('../../../examples/', import.meta.url));
const sidecars = (existsSync(root) ? readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name) : [])
  .flatMap(folder => readdirSync(join(root, folder)).filter(f => f.endsWith('.wizard.yaml')).map(f => join(folder, f)));

describe('the wizards of the worked examples', () => {
  it('are there', () => { expect(sidecars.length).toBeGreaterThanOrEqual(2); });
  for (const sidecar of sidecars) {
    it(`${sidecar.replace(/\\/g, '/')} builds with no problem`, async () => {
      const r = await compileWizard({ sidecarPath: join(root, sidecar), builtAt: '2026-12-05T00:00:00Z' });
      expect(r.problems).toEqual([]);
      expect(r.ok).toBe(true);
      expect(r.html).toMatch(/^<!doctype html>/i);
      expect(r.html).not.toMatch(/Danske/);
    }, 60_000);
  }
});
