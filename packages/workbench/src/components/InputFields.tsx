/**
 * Form fields for a value of a DMN data type: number, text, yes/no, date, a list of permitted
 * values, or a group of fields for a structure. Used by the test case editor, Focus and the Wizard.
 */
import { useState } from 'preact/hooks';
import type { DmnModel, ItemDefinition } from '../engine';
import { allowedList, baseType, fieldsOf, findType, numberOrText } from '../model-ops';
import * as engine from '../engine';
import { toFeel } from '../describe';
import { IconClose, IconPlus } from './icons';

let seq = 0;
const nextId = () => 'f' + (++seq).toString(36);

interface Props {
  model: DmnModel;
  typeRef: string | undefined;
  /** For a field of a structure: its own definition (it can have its own permitted values). */
  def?: ItemDefinition;
  label: string;
  value: unknown;
  onChange: (value: unknown) => void;
  path?: string;
  large?: boolean;
}

function parseLoose(text: string): unknown {
  const s = text.trim();
  if (s === '') return null;
  try { return JSON.parse(s); } catch { return text; }
}
export const looseText = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'string' ? v : JSON.stringify(v));

/** A text input that keeps what the user types while it has the focus (the store can re-render under it). */
export function DraftInput({ value, onText, autoSelect, ...rest }: { value: string; onText: (text: string) => void; autoSelect?: boolean; [key: string]: any }) {
  const [draft, setDraft] = useState<string | null>(null);
  return <input type="text" autocomplete="off" {...rest} value={draft ?? value}
    ref={autoSelect ? (el: HTMLInputElement | null) => { if (el && !(el as any)._f) { (el as any)._f = 1; el.focus(); el.select(); } } : undefined}
    onFocus={() => setDraft(value)}
    onInput={e => { const text = (e.target as HTMLInputElement).value; setDraft(text); onText(text); }}
    onBlur={() => setDraft(null)} />;
}

/** The control for one single value of a type: a number, a text, yes or no, a date, or a choice. */
function single(model: DmnModel, type: string | undefined, def: ItemDefinition | undefined, value: unknown, onChange: (value: unknown) => void, attrs: { id?: string; 'aria-label'?: string }) {
  const allowed = allowedList(model, type, def?.allowedValues?.text);
  const base = baseType(model, type);
  if (allowed) {
    const i = allowed.findIndex(a => sameChoice(a, value));
    return (
      <select {...attrs} class="input" value={i < 0 ? '' : String(i)} onChange={e => { const v = (e.target as HTMLSelectElement).value; onChange(v === '' ? null : allowed[Number(v)]); }}>
        <option value="">No value</option>
        {allowed.map((a, n) => <option value={String(n)}>{String(a)}</option>)}
      </select>
    );
  }
  if (base === 'number') {
    return <DraftInput {...attrs} class="input num" inputMode="decimal" value={value === null || value === undefined ? '' : String(value)}
      onText={text => { const raw = text.trim().replace(',', '.'); if (raw === '') onChange(null); else if (/^-?\d*\.?\d+(e-?\d+)?$/i.test(raw)) onChange(numberOrText(raw)); }} />;
  }
  if (base === 'boolean') {
    return (
      <select {...attrs} class="input" value={value === true ? 'true' : value === false ? 'false' : ''} onChange={e => { const v = (e.target as HTMLSelectElement).value; onChange(v === '' ? null : v === 'true'); }}>
        <option value="">No value</option><option value="true">Yes</option><option value="false">No</option>
      </select>
    );
  }
  if (base === 'date') return <input {...attrs} class="input" type="date" value={typeof value === 'string' ? value : ''} onInput={e => onChange((e.target as HTMLInputElement).value || null)} />;
  if (base === 'string') return <DraftInput {...attrs} class="input" value={typeof value === 'string' ? value : looseText(value)} onText={onChange} />;
  return <DraftInput {...attrs} class="input" placeholder="A number, a text, true or false" value={looseText(value)} onText={(text: string) => onChange(parseLoose(text))} />;
}

/** True for a type with a control of its own. A type without one (no type, Any, a type that is not known) gets a hint. */
const hasControl = (model: DmnModel, type: string | undefined, def?: ItemDefinition) =>
  !!allowedList(model, type, def?.allowedValues?.text) || ['number', 'boolean', 'date', 'string'].includes(baseType(model, type));

/** The definition of a list type: the type itself, or the type that it is another name for. */
function listDefOf(model: DmnModel, type: string | undefined, def?: ItemDefinition, depth = 0): ItemDefinition | undefined {
  if (def?.isCollection) return def;
  const found = findType(model, def?.typeRef ?? type);
  if (!found || depth > 8) return undefined;
  if (found.isCollection) return found;
  return found.components.length || !found.typeRef ? undefined : listDefOf(model, found.typeRef, undefined, depth + 1);
}

/** True when a value of the type is a list or a group: the test case editor has a table or fields for it. */
export function hasShape(model: DmnModel, type: string | undefined): boolean {
  return !!listDefOf(model, type) || fieldsOf(model, type).length > 0;
}

const isGroup = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * A type made from values, for a value that has no type in the model (the result of a decision without
 * a type, an input without a type that has a list already). A list of groups gives a table with a column
 * for each name. Undefined when the values do not have one shape (an empty list, numbers beside groups).
 */
export function typeFromValues(values: unknown[], name = ''): ItemDefinition | undefined {
  const some = values.filter(v => v !== null && v !== undefined);
  const def = (more: Partial<ItemDefinition>) => ({ id: '', name, isCollection: false, components: [], ...more }) as ItemDefinition;
  if (!some.length) return def({});
  if (some.every(Array.isArray)) {
    const item = typeFromValues((some as unknown[][]).flat(), name);
    return item && !item.isCollection && (some as unknown[][]).some(l => l.length) ? { ...item, isCollection: true } : undefined;
  }
  if (some.every(isGroup)) {
    const names: string[] = [];
    for (const g of some as Record<string, unknown>[]) for (const k of Object.keys(g)) if (!names.includes(k)) names.push(k);
    const components = names.map(k => typeFromValues((some as Record<string, unknown>[]).map(g => g[k]), k));
    return names.length && components.every(c => c) ? def({ components: components as ItemDefinition[] }) : undefined;
  }
  if (some.some(v => typeof v === 'object')) return undefined;
  const all = (t: string) => some.every(v => typeof v === t);
  return def({ typeRef: all('number') ? 'number' : all('boolean') ? 'boolean' : all('string') ? (some.every(v => /^\d{4}-\d{2}-\d{2}$/.test(v as string)) ? 'date' : 'string') : undefined });
}

/**
 * A value as FEEL text, for the user who wants to type it: `[{"Type": "Van", "Value": 20000}]`.
 * The value changes when the text is a FEEL value. Else a line under the field says what is wrong.
 */
export function FeelField({ value, onChange, id, label }: { value: unknown; onChange: (value: unknown) => void; id?: string; label?: string }) {
  const [problem, setProblem] = useState('');
  return (
    <div class="feel-field">
      <DraftInput id={id} aria-label={label} class={`input mono${problem ? ' bad' : ''}`} placeholder='[1, 2, 3] or {"Name": "value"}' value={value === null || value === undefined ? '' : toFeel(value)}
        onText={(text: string) => {
          if (text.trim() === '') { setProblem(''); onChange(null); return; }
          try {
            const r = engine.evaluateFeel(text);
            const error = r.issues.find(i => i.severity === 'error');
            if (error) { setProblem(error.message); return; }
            setProblem('');
            onChange(engine.toJson(r.value as never));
          } catch (e) { setProblem(String((e as Error).message ?? e)); }
        }} />
      {problem && <span class="field-hint bad" role="status">{problem}</span>}
    </div>
  );
}

/**
 * A list as a table with a row for each group of values (or a row of fields for each single value).
 * The user adds and removes rows. "Edit as FEEL" has the same list as text.
 */
function ListField({ model, listDef, label, type, value, onChange, path, large }: { model: DmnModel; listDef: ItemDefinition; label: string; type: string | undefined; value: unknown; onChange: (value: unknown) => void; path: string; large?: boolean }) {
  const [asFeel, setAsFeel] = useState(false);
  const list = Array.isArray(value) ? value : [];
  // one row of the list: the fields of the list type, or the type that the list is a list of
  const item: ItemDefinition = { ...listDef, isCollection: false };
  const fields = item.components.length ? item.components : fieldsOf(model, item.typeRef);
  const simple = (f: ItemDefinition) => !f.isCollection && !f.components.length && !hasShape(model, f.typeRef);
  const nested = !!listDefOf(model, item.typeRef) && !item.components.length;
  const kind = nested ? 'feel' : !fields.length ? 'values' : fields.every(simple) ? 'table' : 'groups';
  const set = (i: number, v: unknown) => onChange(list.map((x, n) => (n === i ? v : x)));
  const remove = (i: number) => onChange(list.filter((_x, n) => n !== i));
  const row = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
  const one = kind === 'values' ? 'value' : 'row';
  const removeButton = (i: number) => <button type="button" class="btn ghost sm icon" aria-label={`Remove ${one} ${i + 1}`} title={`Remove this ${one}`} onClick={() => remove(i)}><IconClose /></button>;
  return (
    <fieldset class={`field-group list-field${large ? ' large' : ''}`} data-list={kind}>
      <legend>{label}{type && <span class="type-tag">{type}</span>}<span class="type-tag">{list.length} {list.length === 1 ? one : one + 's'}</span></legend>
      {asFeel || kind === 'feel' ? <FeelField value={value} onChange={onChange} label={`${label} as FEEL`} /> : (
        <>
          {kind === 'table' && list.length > 0 && (
            <div class="edit-table-wrap">
              <table class="edit-table">
                <thead><tr>{fields.map(f => <th scope="col">{f.name}</th>)}<th /></tr></thead>
                <tbody>
                  {list.map((x, i) => (
                    <tr key={i}>
                      {fields.map(f => <td>{single(model, f.typeRef, f, row(x)[f.name], v => set(i, { ...row(x), [f.name]: v }), { 'aria-label': `${f.name}, row ${i + 1}` })}</td>)}
                      <td class="act">{removeButton(i)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {kind === 'groups' && list.map((x, i) => (
            <div class="edit-group" key={i}>
              <ValueField model={model} typeRef={item.typeRef} def={item} label={`Row ${i + 1}`} value={x} path={`${path}.${i}`} onChange={v => set(i, v)} />
              {removeButton(i)}
            </div>
          ))}
          {kind === 'values' && list.length > 0 && (
            <div class="edit-values">
              {list.map((x, i) => <span class="edit-value" key={i}>{single(model, item.typeRef, item, x, v => set(i, v), { 'aria-label': `${label}, value ${i + 1}` })}{removeButton(i)}</span>)}
            </div>
          )}
          {kind === 'values' && !hasControl(model, item.typeRef, item) && <span class="field-hint">The values of this list have no type. Write a number, a text, or true or false.</span>}
        </>
      )}
      <div class="list-actions">
        {!asFeel && kind !== 'feel' && <button type="button" class="btn sm" onClick={() => onChange([...list, kind === 'values' ? null : {}])}><IconPlus />Add {one}</button>}
        {kind !== 'feel' && <button type="button" class="link small" onClick={() => setAsFeel(!asFeel)}>{asFeel ? (kind === 'values' ? 'Edit as a list' : 'Edit as a table') : 'Edit as FEEL'}</button>}
      </div>
    </fieldset>
  );
}

export function ValueField({ model, typeRef, def, label, value, onChange, path = label, large }: Props) {
  const type = def?.typeRef ?? typeRef;
  const listDef = listDefOf(model, type, def);
  if (listDef) return <ListField model={model} listDef={listDef} label={label} type={type} value={value} onChange={onChange} path={path} large={large} />;
  const fields = def?.components.length ? def.components : fieldsOf(model, type);
  if (fields.length) {
    const obj = value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
    return (
      <fieldset class="field-group">
        <legend>{label}{type && <span class="type-tag">{type}</span>}</legend>
        <div class="field-grid">
          {fields.map(f => <ValueField key={f.name} model={model} typeRef={f.typeRef} def={f} label={f.name} value={obj[f.name]} path={`${path}.${f.name}`} large={large} onChange={v => onChange({ ...obj, [f.name]: v })} />)}
        </div>
      </fieldset>
    );
  }
  const id = nextId();
  const known = hasControl(model, type, def);
  // no type, and the value is a list or a group already: the fields come from the value
  if (!known && !def && value !== null && typeof value === 'object') {
    const made = typeFromValues([value], label);
    if (made && (made.isCollection || made.components.length)) return <ValueField model={model} typeRef={undefined} def={made} label={label} value={value} onChange={onChange} path={path} large={large} />;
    return <div class={`field${large ? ' large' : ''}`}><label for={id}>{label}</label><FeelField id={id} value={value} onChange={onChange} /><span class="field-hint">This value has no type. It is written as FEEL.</span></div>;
  }
  // a type of FEEL without a field of its own here: a time, a date with a time, a duration
  const builtIn = !!type && /^(time|date and time|dateTime|days and time duration|years and months duration|dayTimeDuration|yearMonthDuration)$/.test(baseType(model, type));
  return (
    <div class={`field${large ? ' large' : ''}`}>
      <label for={id}>{label}{type && (builtIn || (known && !allowedList(model, type, def?.allowedValues?.text) && baseType(model, type) !== type)) && <span class="type-tag">{type}</span>}</label>
      {single(model, type, def, value, onChange, { id })}
      {!known && <span class="field-hint">{builtIn ? 'Write the value as text, as FEEL reads it.' : `${type && type !== 'Any' ? `The type ${type} is not known here.` : 'This input has no type.'} Write a number, a text, or true or false. Give the input a type to get a better field.`}</span>}
    </div>
  );
}

export { numberOrText };

/**
 * Is the stored value this choice? A long number can be a number in the test case and text in the list of choices
 * (or the other way round): the two are the same choice when they are written the same. Two texts must be equal.
 */
export function sameChoice(choice: unknown, value: unknown): boolean {
  if (choice === value) return true;
  const oneIsNumber = (typeof choice === 'number' && typeof value === 'string') || (typeof choice === 'string' && typeof value === 'number');
  return oneIsNumber && String(choice) === String(value);
}
