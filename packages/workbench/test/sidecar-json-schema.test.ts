/** The JSON Schema of the sidecar (docs/schemas/wizard-sidecar.schema.json): up to date, and every sidecar of the repository fits it. */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { Ajv2020 } from 'ajv/dist/2020.js';
import * as engine from '@dmn-workbench/engine';
import type { DmnModel } from '../src/engine';
import { SIDECAR_SCHEMA_ID, sidecarJsonSchema, sidecarJsonSchemaText } from '../src/wizard/json-schema';
import { formStarter, guidedStarter } from '../src/wizard/starter';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const file = join(repo, 'docs/schemas/wizard-sidecar.schema.json');
const validate = new Ajv2020({ strict: true, allowUnionTypes: true, validateFormats: false }).compile(sidecarJsonSchema());

/** Every sidecar of the repository: the examples of the wizard, the samples of the workbench and the worked examples. */
function sidecars(): string[] {
  const inFolder = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.wizard.yaml')).map((f) => join(dir, f)) : []);
  const worked = readdirSync(join(repo, 'examples'), { withFileTypes: true }).filter((d) => d.isDirectory()).flatMap((d) => inFolder(join(repo, 'examples', d.name)));
  return [...inFolder(join(repo, 'packages/wizard/examples')), ...inFolder(join(repo, 'packages/workbench/samples')), ...worked];
}

describe('the JSON Schema of the sidecar', () => {
  it('the file in docs/schemas is up to date (UPDATE_SCHEMAS=1 writes it)', () => {
    if (process.env.UPDATE_SCHEMAS) writeFileSync(file, sidecarJsonSchemaText());
    expect(readFileSync(file, 'utf8').replace(/\r\n/g, '\n')).toBe(sidecarJsonSchemaText());
    expect(sidecarJsonSchema().$id).toBe(SIDECAR_SCHEMA_ID);
  });

  it('every sidecar of the repository fits it', () => {
    const files = sidecars();
    expect(files.length).toBeGreaterThanOrEqual(6);
    for (const path of files) {
      const ok = validate(parse(readFileSync(path, 'utf8')));
      expect(ok, `${resolve(path)}: ${JSON.stringify(validate.errors, null, 1)}`).toBe(true);
    }
  });

  it('the starters of "Create sidecar" fit it and name it in their first lines', () => {
    const model = (path: string) => engine.parseDmn(readFileSync(join(repo, path), 'utf8')).model as unknown as DmnModel;
    const form = formStarter(model('packages/workbench/samples/loan-pre-approval.dmn'), 'loan-pre-approval.dmn');
    const guided = guidedStarter(model('packages/wizard/examples/example-report-delivery.dmn'), 'example-report-delivery.dmn');
    for (const text of [form, guided]) {
      expect(text.split('\n')[1]).toBe(`# yaml-language-server: $schema=${SIDECAR_SCHEMA_ID}`);
      expect(validate(parse(text)), JSON.stringify(validate.errors, null, 1)).toBe(true);
    }
  });

  it('marks a wrong value, a missing key of guided mode and a wrong type', () => {
    const guided = parse(readFileSync(join(repo, 'packages/wizard/examples/example-report-delivery.wizard.yaml'), 'utf8'));
    const q = guided.questions['schedule-needed'];
    expect(validate({ ...guided, questions: { ...guided.questions, 'schedule-needed': { ...q, control: 'singel' } } })).toBe(false);
    expect(validate({ ...guided, presentation: {} })).toBe(false);
    expect(validate({ ...guided, schemaVersion: '1' })).toBe(false);
    expect(validate({ schemaVersion: 1, look: { layout: 'grid' } })).toBe(false);
    // a language with a region counts as the language: da-DK is da
    expect(validate({ schemaVersion: 1, language: 'da-DK' })).toBe(true);
    expect(validate({ schemaVersion: 1, look: { layout: 'focus', logo: { file: 'logo.svg', alt: 'Bank' }, theme: { corners: 8 } } })).toBe(true);
    // an icon is a built-in name or a picture file
    expect(validate({ ...guided, questions: { ...guided.questions, 'schedule-needed': { ...q, choices: { a: { label: 'A', icon: 'icons/a.svg' }, b: { label: 'B', icon: 'globe' } } } } })).toBe(true);
  });

  it('guided mode comes from "mode", or from model.intakeDecision without "mode"', () => {
    // form mode has no necessary key: guided mode needs "presentation" and more
    expect(validate({ schemaVersion: 1, model: { intakeDecision: 'X' } })).toBe(false);
    expect(validate({ schemaVersion: 1, mode: 'form', model: { intakeDecision: 'X' } })).toBe(true);
    expect(validate({ schemaVersion: 1, mode: 'guided' })).toBe(false);
    expect(validate({ schemaVersion: 1 })).toBe(true);
  });
});
