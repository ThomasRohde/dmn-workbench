/**
 * The rename of a field of a data type. The new name goes to each place that uses the field:
 *   - FEEL text where the value has the type of the field's owner (`Applicant.age`, `Applicants[age > 18]`),
 *   - the boxes of a boxed filter or loop, where an item of the list has that type,
 *   - a value that comes out of another value: the result of a decision with no declared type, an entry of a context,
 *   - the output column of a decision table that gives a value of that type,
 *   - the values of the test cases,
 *   - the wizard sidecar (the store does this from the difference between the two models).
 * A use that cannot be read for sure stays as it is, and the element is named in `unsure`.
 */
import type { DmnModel, Expression, ItemDefinition } from './engine';
import { createEngine, renameFieldInFeel, valueTypeNames } from './engine';
import type { TestsDoc } from './tests-file';
import { exprOf, findType } from './model-ops';

export interface FieldRename { error?: string; /** Names of the elements with a use that was not changed. */ unsure: string[] }

interface XmlLike { name?: string; text?: string; children?: XmlLike[] }

export function renameField(model: DmnModel, tests: TestsDoc | null, owner: ItemDefinition, index: number, newName: string): FieldRename {
  const field = owner.components[index];
  const to = newName.trim().replace(/\s+/g, ' ');
  if (!field || !to) return { error: 'The name cannot be empty.', unsure: [] };
  // inside a filter, `item` is the whole item: a field with that name would take its place
  if (to === 'item') return { error: 'A field cannot get the name "item": in a filter of a list, "item" means the whole item.', unsure: [] };
  if (owner.components.some((x, i) => i !== index && x.name === to)) return { error: `The field "${to}" exists already.`, unsure: [] };
  const from = field.name;
  if (from === to) return { unsure: [] };

  // A type is the item definition that has the fields: an alias (tPerson -> tCustomer) gives the same one.
  const struct = (typeRef: string | undefined, depth = 0): ItemDefinition | undefined => {
    const def = findType(model, typeRef);
    if (!def || depth > 8) return undefined;
    return def.components.length ? def : struct(def.typeRef, depth + 1);
  };
  const ofDef = (d: ItemDefinition) => (d.components.length ? d : struct(d.typeRef));
  const fieldOf = (t: ItemDefinition, name: string) => { const c = t.components.find(x => x.name === name); return c ? ofDef(c) : undefined; };
  const isOwner = (t: ItemDefinition) => t === owner;

  const globals = new Map<string, ItemDefinition | undefined>();
  const results = new Map<string, ItemDefinition | undefined>();
  // A decision with no declared type: the static types of the engine say what its logic gives, when that is sure.
  const valueType = valueTypeNames(model);
  for (const el of model.drgElements) {
    if (!('variable' in el) || !el.variable) continue;
    const t = struct(el.variable.typeRef) ?? (el.variable.typeRef ? undefined : struct(valueType(el.name)));
    if (el.kind === 'bkm' || el.kind === 'decisionService') results.set(el.name, t); else globals.set(el.name, t);
  }

  // the parser must know the names of this model that have a space
  try { createEngine(model); } catch { /* a model that the engine cannot load: the texts that cannot be read are named */ }
  const unsure: string[] = [];
  for (const el of model.drgElements) {
    const expr = exprOf(el);
    if (!expr) continue;
    // The names of the place that is read now: the parameters of the functions around it, and the entries of
    // the contexts around it that come before it. A parameter has its type only inside its function.
    type Names = Map<string, ItemDefinition | undefined>;
    let locals: Names = new Map();
    const within = (names: Names, fn: () => void) => { const outer = locals; locals = names; try { fn(); } finally { locals = outer; } };
    // Inside the test of a boxed filter: the names that are given inside the test (an entry of a context, a parameter,
    // the item of a loop). Such a name hides a field of the item of the filter, which hides the names from outside.
    const insideOf = new WeakMap<Names, Names>();
    /** The names of a place inside the place that is read now. */
    const derive = (): Names => { const names: Names = new Map(locals); const inside = insideOf.get(locals); if (inside) insideOf.set(names, new Map(inside)); return names; };
    const declare = (names: Names, name: string, type: ItemDefinition | undefined) => { names.set(name, type); insideOf.get(names)?.set(name, type); };
    const withParameters = (parameters: { name?: string; typeRef?: string }[] | undefined) => {
      const names = derive();
      for (const p of parameters ?? []) if (p?.name) declare(names, p.name, struct(p.typeRef));
      return names;
    };
    const types = {
      ofName: (name: string) => (locals.has(name) ? locals.get(name) : globals.get(name)),
      field: fieldOf,
      has: (t: ItemDefinition, name: string) => t.components.some(x => x.name === name),
      isName: (name: string) => locals.has(name) || globals.has(name) || results.has(name),
      resultOf: (name: string) => (locals.has(name) ? undefined : results.get(name)),
      isOwner,
    };
    let doubt = false;
    /** Set in the test of a boxed filter: the type of one item of the list, when the model says it. */
    let item: { type: ItemDefinition | undefined } | undefined;
    const maybe = new RegExp(`\\.\\s*${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}(?![\\w])`);
    const keyOfContext = new RegExp(`[{,]\\s*"?${from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}"?\\s*:`);
    const change = (text: string, input?: ItemDefinition, always = false): { text: string; type?: ItemDefinition } => {
      if (!text || (!always && !text.includes(from.split(' ')[0]))) return { text };
      const r = renameFieldInFeel(text, from, to, types, input, item, item ? insideOf.get(locals) : undefined);
      if (!r) { if (maybe.test(text)) doubt = true; return { text }; }
      if (r.unsure) doubt = true;
      return r;
    };
    const walkXml = (node: XmlLike) => {
      for (const child of node.children ?? []) {
        if (child.name === undefined) continue;
        if (child.name.replace(/^.*:/, '') === 'text') { for (const t of child.children ?? []) if (typeof t.text === 'string' && t.name === undefined) t.text = change(t.text).text; }
        else walkXml(child);
      }
    };
    // `expected` is the type of the value that the expression gives, when the model says it
    // It gives the type of the value of a FEEL text, when the text says it: an entry of a context then has that type.
    const walk = (e: Expression | undefined, expected?: ItemDefinition): ItemDefinition | undefined => {
      if (!e) return undefined;
      if (e.kind === 'literal') {
        const r = change(e.text, undefined, true);
        e.text = r.text;
        // text that builds a value of the type with a key for the field (`{age: 40}`): the key is not changed here
        if (expected === owner && keyOfContext.test(e.text)) doubt = true;
        return r.type;
      } else if (e.kind === 'decisionTable') {
        const inputTypes = e.inputs.map(i => { const r = change(i.expression.text, undefined, true); i.expression.text = r.text; return r.type ?? struct(i.expression.typeRef); });
        for (const o of e.outputs) {
          if (o.defaultOutputEntry) o.defaultOutputEntry.text = change(o.defaultOutputEntry.text).text;
          // the list of output values gives the order of a PRIORITY table: it is FEEL text too
          const values = o.outputValues as { text?: string } | undefined;
          if (values?.text) values.text = change(values.text).text;
        }
        e.inputs.forEach((i, n) => { const values = i.inputValues as { text?: string } | undefined; if (values?.text) values.text = change(values.text, inputTypes[n]).text; });
        for (const r of e.rules) {
          r.inputEntries.forEach((c, i) => { c.text = change(c.text, inputTypes[i]).text; });
          for (const c of r.outputEntries) c.text = change(c.text).text;
        }
        // a cell that builds a value of the type with a key for the field: the key is not changed here
        e.outputs.forEach((o, i) => {
          if (!(struct(o.typeRef) === owner || (e.outputs.length === 1 && expected === owner))) return;
          if ([o.defaultOutputEntry?.text, ...e.rules.map(r => r.outputEntries[i]?.text)].some(t => t && keyOfContext.test(t))) doubt = true;
        });
        // a table with more than one output gives a value with one field for each output column
        if (e.outputs.length > 1 && expected === owner) for (const o of e.outputs) if (o.name === from) o.name = to;
      } else if (e.kind === 'function') within(withParameters(e.parameters), () => walk(e.body, expected));
      else if (e.kind === 'context') {
        // an entry can use the entries before it
        const names = derive();
        within(names, () => { for (const entry of e.entries) { const got = walk(entry.expression, entry.variable?.name ? struct(entry.variable.typeRef) : expected); if (entry.variable?.name) declare(names, entry.variable.name, struct(entry.variable.typeRef) ?? (entry.variable.typeRef ? undefined : got)); } });
        // a context that builds a value of the type has an entry for the field: its name is not changed here
        if (expected === owner && !e.entries.some(x => !x.variable?.name) && e.entries.some(x => x.variable?.name === from)) doubt = true;
      }
      else if (e.kind === 'list') for (const item of e.items) walk(item, expected); // each item of a list of the type has the type
      else if (e.kind === 'relation') {
        // a cell has the type of its column
        for (const r of e.rows) r.cells.forEach((c, i) => walk(c, struct(e.columns[i]?.typeRef) ?? (expected && e.columns[i]?.name ? fieldOf(expected, e.columns[i].name) : undefined)));
        // each row of a relation is a value with one field for each column
        if (expected === owner) for (const c of e.columns) if (c.name === from) c.name = to;
      }
      else if (e.kind === 'invocation') { walk(e.callee); for (const b of e.bindings) walk(b.expression); }
      else if (e.kind === 'conditional') { walk(e.if.expression); walk(e.then.expression, expected); walk(e.else.expression, expected); }
      else if (e.kind === 'filter' || e.kind === 'for' || e.kind === 'some' || e.kind === 'every') {
        // the type of one item: the type of the box "in", or the type that its text has
        let of = struct(e.in.typeRef);
        const list = e.in.expression;
        if (list?.kind === 'literal') { const r = change(list.text, undefined, true); list.text = r.text; of = r.type ?? of ?? struct(list.typeRef); }
        else { walk(list); of ??= struct(list?.typeRef); }
        if (e.kind === 'filter') {
          // in the test, a field of the item is a name with nothing in front
          const outer = item;
          item = { type: of };
          // from here, a new name is a name inside the test
          const names: Names = new Map(locals);
          insideOf.set(names, new Map());
          try { within(names, () => walk(e.match.expression)); } finally { item = outer; }
        } else {
          const names = derive();
          declare(names, e.variable.trim() || 'item', of);
          within(names, () => walk(e.body.expression));
        }
      }
      else if (e.kind === 'unsupported') {
        // A boxed loop or filter with a shape that is not known is kept as XML. A loop gives a name to each item, and a
        // filter reads the fields of each item with no name in front. Their text is not changed: the element is named
        // when the text has the field name in it.
        const xml = JSON.stringify(e.xml);
        if (!/iteratorVariable|"(?:\w+:)?(?:filter|for|some|every)"/.test(xml)) walkXml(e.xml as XmlLike);
        else if (xml.includes(from)) doubt = true;
      }
      return undefined;
    };
    // for a BKM, `exprOf` gives the body: its parameters are on the function around it
    within(withParameters(el.kind === 'bkm' ? el.encapsulatedLogic?.parameters : undefined), () => walk(expr, 'variable' in el ? struct(el.variable?.typeRef) : undefined));
    if (doubt) unsure.push(el.name);
  }

  // the permitted values of a type can read the field: `?.age >= 18`
  const eachDef = (defs: ItemDefinition[], top: string, depth = 0) => {
    for (const d of defs) {
      const name = depth ? top : d.name;
      const t = ofDef(d);
      for (const key of ['allowedValues', 'typeConstraint'] as const) {
        const holder = d[key] as { text?: string } | undefined;
        if (!holder?.text || !holder.text.includes(from.split(' ')[0])) continue;
        const r = renameFieldInFeel(holder.text, from, to, { ofName: (n: string) => globals.get(n), field: fieldOf, has: (x: ItemDefinition, n: string) => x.components.some(c => c.name === n), isName: (n: string) => globals.has(n) || results.has(n), resultOf: (n: string) => results.get(n), isOwner }, t);
        if (r) holder.text = r.text;
        if ((!r || r.unsure) && !unsure.includes(`type ${name}`)) unsure.push(`type ${name}`);
      }
      if (depth < 12) eachDef(d.components, name, depth + 1);
    }
  };
  eachDef(model.itemDefinitions, '');

  const inValue = (value: unknown, t: ItemDefinition | undefined, depth = 0): unknown => {
    if (!t || !value || typeof value !== 'object' || depth > 20) return value;
    if (Array.isArray(value)) return value.map(v => inValue(v, t, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) out[isOwner(t) && key === from ? to : key] = inValue(v, fieldOf(t, key), depth + 1);
    return out;
  };
  if (tests) for (const c of tests.cases) for (const bag of [c.inputs, c.expect]) {
    if (!bag) continue;
    for (const key of Object.keys(bag)) {
      const t = globals.get(key) ?? results.get(key);
      if (t) bag[key] = inValue(bag[key], t);
    }
  }

  field.name = to;
  return { unsure };
}

/** The text for the user after a rename that left uses unchanged. */
export const unsureText = (from: string, to: string, unsure: string[]) =>
  `The field has the name "${to}" now. Check ${unsure.map(n => `"${n}"`).join(', ')}: ${unsure.length === 1 ? 'it' : 'they'} may still use "${from}".`;
