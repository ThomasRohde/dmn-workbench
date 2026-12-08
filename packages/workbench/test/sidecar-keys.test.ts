import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BLOCK_KEYS } from '../../wizard/src/blocks';
import { FORM_SCHEMA, GUIDED_SCHEMA, type KeyNode } from '../src/wizard/schema';

/**
 * The check of the wizard (validate.ts) and the description of the format (schema.ts) must know the same keys.
 * The description gives the completion in the workbench, the reference of get_wizard_sidecar for the assistants,
 * and the JSON Schema for other editors: a key that the check knows and the description does not is a key that
 * no assistant and no editor can find.
 */
const validateSource = readFileSync(fileURLToPath(new URL('../../wizard/src/validate.ts', import.meta.url)), 'utf8');

/** The texts in the lists of known keys of the check: `unknownKeys(x, [...], path)` and the constant lists that it names. */
function checkedKeys(): Set<string> {
  const keys = new Set<string>();
  const strings = (list: string) => [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const constants = new Map<string, string[]>();
  for (const m of validateSource.matchAll(/const ([A-Z_]+) = \[([^\]]*)\];/g)) constants.set(m[1], strings(m[2]));
  // a map by key name, used as `...Object.keys(TYPED_KEYS)`: its keys
  for (const m of validateSource.matchAll(/const ([A-Z_]+): Record<string, [^>]+> = \{([^}]*)\};/g)) constants.set(m[1], [...m[2].matchAll(/(?:^|[{,]\s*)([A-Za-z]+):/g)].map((x) => x[1]));
  for (const m of validateSource.matchAll(/unknownKeys\(\s*[^,]+,\s*(\[[^\]]*\]|[A-Z_]+)/g)) {
    const list = m[1].startsWith('[') ? m[1] : null;
    if (list) {
      for (const k of strings(list)) keys.add(k);
      for (const spread of list.matchAll(/\.\.\.(?:Object\.keys\()?([A-Z_]+)/g)) for (const k of constants.get(spread[1]) ?? []) keys.add(k);
    } else for (const k of constants.get(m[1]) ?? []) keys.add(k);
  }
  for (const list of Object.values(BLOCK_KEYS)) for (const k of list) keys.add(k);
  // the keys that the check reads one by one: c.text(model, 'intakeDecision', 'model'), has(q, 'tip'), q.key
  for (const m of validateSource.matchAll(/\b(?:c\.\w+|has)\(\s*[\w.]+,\s*'([A-Za-z]+)'/g)) keys.add(m[1]);
  return keys;
}

/** Every key name in the description of the format, at any depth. */
function describedKeys(node: KeyNode, out = new Set<string>()): Set<string> {
  for (const [k, child] of Object.entries(node.keys ?? {})) {
    out.add(k);
    describedKeys(child, out);
  }
  if (node.each) describedKeys(node.each, out);
  if (node.item) describedKeys(node.item, out);
  return out;
}

/** Keys that the check knows only to say that they are not used any more. */
const NOT_DESCRIBED = ['mapSection', 'nodes'];

describe('the description of the format knows each key of the check', () => {
  it('finds the lists of the check (the test reads the source)', () => {
    const keys = checkedKeys();
    expect(keys.size).toBeGreaterThan(80);
    for (const k of ['intakeDecision', 'showIf', 'timeoutMs', 'repeat', 'logo', 'contract', 'description', 'unit', 'multiline']) expect(keys, k).toContain(k);
  });

  it('each key of the check is in the description', () => {
    const described = new Set([...describedKeys(FORM_SCHEMA), ...describedKeys(GUIDED_SCHEMA)]);
    const missing = [...checkedKeys()].filter((k) => !described.has(k) && !NOT_DESCRIBED.includes(k));
    expect(missing).toEqual([]);
  });
});
