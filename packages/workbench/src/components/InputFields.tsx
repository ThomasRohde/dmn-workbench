/**
 * Form fields for a value of a DMN data type: number, text, yes/no, date, a list of permitted
 * values, or a group of fields for a structure. Used by the test case editor, Focus and the Wizard.
 */
import { useState } from 'preact/hooks';
import type { DmnModel, ItemDefinition } from '../engine';
import { allowedList, baseType, fieldsOf, findType, numberOrText } from '../model-ops';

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

export function ValueField({ model, typeRef, def, label, value, onChange, path = label, large }: Props) {
  const type = def?.typeRef ?? typeRef;
  const fields = def?.components.length ? def.components : fieldsOf(model, type);
  const isList = def?.isCollection || findType(model, type)?.isCollection;
  if (fields.length && !isList) {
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
  const allowed = isList ? null : allowedList(model, type, def?.allowedValues?.text);
  const base = isList ? 'list' : baseType(model, type);
  let control;
  if (allowed) {
    const i = allowed.findIndex(a => sameChoice(a, value));
    control = (
      <select id={id} class="input" value={i < 0 ? '' : String(i)} onChange={e => { const v = (e.target as HTMLSelectElement).value; onChange(v === '' ? null : allowed[Number(v)]); }}>
        <option value="">No value</option>
        {allowed.map((a, n) => <option value={String(n)}>{String(a)}</option>)}
      </select>
    );
  } else if (base === 'number') {
    control = <DraftInput id={id} class="input num" inputMode="decimal" value={value === null || value === undefined ? '' : String(value)}
      onText={text => { const raw = text.trim().replace(',', '.'); if (raw === '') onChange(null); else if (/^-?\d*\.?\d+(e-?\d+)?$/i.test(raw)) onChange(numberOrText(raw)); }} />;
  } else if (base === 'boolean') {
    control = (
      <select id={id} class="input" value={value === true ? 'true' : value === false ? 'false' : ''} onChange={e => { const v = (e.target as HTMLSelectElement).value; onChange(v === '' ? null : v === 'true'); }}>
        <option value="">No value</option><option value="true">true</option><option value="false">false</option>
      </select>
    );
  } else if (base === 'date') {
    control = <input id={id} class="input" type="date" value={typeof value === 'string' ? value : ''} onInput={e => onChange((e.target as HTMLInputElement).value || null)} />;
  } else if (base === 'string') {
    control = <DraftInput id={id} class="input" value={typeof value === 'string' ? value : looseText(value)} onText={onChange} />;
  } else {
    control = <DraftInput id={id} class="input mono" placeholder={base === 'list' ? '[1, 2, 3]' : 'JSON value'} value={looseText(value)} onText={(text: string) => onChange(parseLoose(text))} />;
  }
  return (
    <div class={`field${large ? ' large' : ''}`}>
      <label for={id}>{label}{type && !allowed && base !== type && <span class="type-tag">{type}</span>}</label>
      {control}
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
