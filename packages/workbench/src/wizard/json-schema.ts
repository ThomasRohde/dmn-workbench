/**
 * The sidecar format as a JSON Schema (draft 2020-12), made from the format as data (schema.ts). An editor with a
 * YAML extension (for example VS Code with the YAML extension of Red Hat) uses it for completion, help on hover and
 * marks wrong values. The file is docs/schemas/wizard-sidecar.schema.json; a test checks that it is up to date.
 *
 * The schema is a help for writing. The check of the wizard (validate_wizard, the Wizard view, `dmn-wizard check`)
 * is the full check: it also compares the sidecar with the model and walks the routes.
 */
import { FORM_SCHEMA, GUIDED_SCHEMA, type KeyNode } from './schema';

export const SIDECAR_SCHEMA_ID = 'https://thomasrohde.github.io/dmn-workbench/schemas/wizard-sidecar.schema.json';

type Json = Record<string, unknown>;

/** A value text of the format, as JSON: `'OMG DMN 1.6'` is the text OMG DMN 1.6 (the quotes are YAML). */
const plain = (value: string) => value.replace(/^'(.*)'$/, '$1');

function objectOf(node: KeyNode): Json {
  const out: Json = { type: 'object' };
  if (node.keys) {
    const properties: Json = {};
    const required: string[] = [];
    for (const [key, child] of Object.entries(node.keys)) {
      properties[key] = convert(child);
      if (child.required) required.push(key);
    }
    out.properties = properties;
    if (required.length) out.required = required;
  }
  if (node.each) out.additionalProperties = convert(node.each);
  return out;
}

function convert(node: KeyNode): Json {
  const description = node.doc;
  const kind = node.kind ?? (node.keys || node.each ? 'map' : node.item ? 'list' : 'any');
  switch (kind) {
    case 'map':
      return { description, ...objectOf(node) };
    case 'list':
      return { description, type: 'array', ...(node.item ? { items: convert(node.item) } : {}) };
    case 'boolean':
      return { description, type: 'boolean' };
    case 'number':
      return node.values?.length === 1 ? { description, const: Number(node.values[0]) } : { description, type: 'number' };
    case 'text':
      if (!node.values) return { description, type: 'string' };
      // an icon is a built-in name or a picture file, and a language can have a region (da-DK): the values are offered, other texts are allowed
      if (node.openValues) return { description, type: 'string', examples: node.values.map(plain) };
      return { description, enum: node.values.map(plain) };
    default:
      // a value of any kind, or a text with a map as the longer form (a choice, a logo, a term of the glossary)
      return node.keys ? { description, anyOf: [{ type: 'string' }, objectOf(node)] } : { description };
  }
}

/** The JSON Schema of a sidecar: form mode, or guided mode when `mode: guided` or `model.intakeDecision` is there. */
export function sidecarJsonSchema(): Json {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: SIDECAR_SCHEMA_ID,
    title: 'DMN Workbench wizard sidecar (<name>.wizard.yaml)',
    description:
      'The wizard sidecar file: the wording, the look and the export of the wizard that is built from <name>.dmn. ' +
      'Form mode unless "mode" is guided, or "model.intakeDecision" is there and "mode" is not. ' +
      'This schema helps an editor. The check of the workbench (validate_wizard, the Wizard view, dmn-wizard check) is the full check.',
    type: 'object',
    if: {
      anyOf: [
        { type: 'object', required: ['mode'], properties: { mode: { const: 'guided' } } },
        { type: 'object', not: { required: ['mode'] }, required: ['model'], properties: { model: { type: 'object', required: ['intakeDecision'], properties: { intakeDecision: true } } } },
      ],
    },
    then: { $ref: '#/$defs/guided' },
    else: { $ref: '#/$defs/form' },
    $defs: { form: convert(FORM_SCHEMA), guided: convert(GUIDED_SCHEMA) },
  };
}

/** The text of docs/schemas/wizard-sidecar.schema.json. */
export const sidecarJsonSchemaText = () => JSON.stringify(sidecarJsonSchema(), null, 2) + '\n';
