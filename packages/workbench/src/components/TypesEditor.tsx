/**
 * Data types (DMN item definitions): a simple editor. A type is a base type with optional
 * permitted values, or a structure with fields. Reached from Go to and from the type pickers.
 */
import { chatName } from '../chat-name';
import type { DmnModel, ItemDefinition } from '../engine';
import { useStore, update, toast } from '../store';
import { renameField, unsureText } from '../field-rename';
import { BUILTIN_TYPES, uid, findType } from '../model-ops';
import { importedTypeNames } from '../imports/registry';
import { openImports } from '../imports/state';
import { IconClose, IconPlus, IconTrash } from './icons';
import { CopilotButton } from '../copilot/CopilotUI';
import { HelpLink } from '../help/nav';

/**
 * Calls `fn` for every object of the model that can name a type in `typeRef`: types and their fields,
 * variables of elements, parameters, expressions at any depth (context entries, table columns,
 * nested functions, relation columns, invocation parameters). Kept XML is not looked into.
 */
export function eachTypeRef(model: DmnModel, fn: (holder: { typeRef?: string }) => void) {
  const skip = new Set(['xml', 'extensionElements', 'extra', 'functionItem']);
  const walk = (value: unknown, depth: number) => {
    if (!value || typeof value !== 'object' || depth > 60) return;
    if (Array.isArray(value)) { for (const item of value) walk(item, depth + 1); return; }
    const obj = value as Record<string, unknown>;
    if (typeof obj.typeRef === 'string') fn(obj as { typeRef?: string });
    for (const key of Object.keys(obj)) if (!skip.has(key)) walk(obj[key], depth + 1);
  };
  walk(model.itemDefinitions, 0);
  walk(model.drgElements, 0);
}
function usesOf(model: DmnModel, name: string): number {
  let n = 0;
  eachTypeRef(model, holder => { if (holder.typeRef === name) n++; });
  return n;
}
export function renameType(model: DmnModel, from: string, to: string) {
  eachTypeRef(model, holder => { if (holder.typeRef === from) holder.typeRef = to; });
}

export function TypesEditor() {
  const s = useStore();
  const model = s.model!;
  const defs = model.itemDefinitions;
  const change = (label: string, fn: (defs: ItemDefinition[], m: DmnModel) => string | null | void, key?: string) => update(label, m => fn(m.itemDefinitions, m), { key });
  // the types of imported models can be used as the type of a field or as a base type (rates.tCustomer)
  const imported = importedTypeNames(model);
  const typeOptions = (own?: string) => [...BUILTIN_TYPES, ...defs.map(d => d.name).filter(n => n !== own), ...imported];

  return (
    <div class="focus-main types">
      <header class="focus-head">
        <h1 class="title">Data types</h1>
        <div class="pills"><span class="pill">{defs.length} {defs.length === 1 ? 'type' : 'types'}</span></div>
        <CopilotButton cls="btn outline sm" label={chatName} targets={[{ place: 'types' }]} />
        <HelpLink section="focus-types" about="data types" />
      </header>
      <p class="muted">A type says what an input or a result can be. Fields and permitted values become form fields in test cases and in the wizard.</p>
      <div class="type-list">
        {defs.map((d, di) => {
          const isStruct = d.components.length > 0;
          const used = usesOf(model, d.name);
          return (
            <section class="type-card" key={d.id || di} aria-label={`Type ${d.name}`}>
              <div class="type-head">
                <input class="type-name" aria-label="Type name" defaultValue={d.name} key={d.name}
                  onChange={e => { const v = (e.target as HTMLInputElement).value.trim(); if (!v || v === d.name) return; change('Rename type', (list, m) => { if (list.some(x => x.name === v) || BUILTIN_TYPES.includes(v)) return `The type name "${v}" is used already.`; const old = list[di].name; list[di].name = v; renameType(m, old, v); }); }} />
                <label class="select-wrap">
                  <span>Kind</span>
                  <select aria-label="Kind" value={isStruct ? 'struct' : 'simple'} onChange={e => { const v = (e.target as HTMLSelectElement).value; change('Change type kind', list => { const t = list[di]; if (v === 'struct') { t.typeRef = undefined; t.allowedValues = undefined; if (!t.components.length) t.components.push({ id: uid('field'), name: 'field1', typeRef: 'string', isCollection: false, components: [] }); } else { t.components = []; t.typeRef = 'string'; } }); }}>
                    <option value="simple">Simple value</option><option value="struct">Structure with fields</option>
                  </select>
                </label>
                {!isStruct && (
                  <label class="select-wrap">
                    <span>Based on</span>
                    <select aria-label="Base type" value={d.typeRef ?? ''} onChange={e => { const v = (e.target as HTMLSelectElement).value; change('Change base type', list => { list[di].typeRef = v || undefined; }); }}>
                      {typeOptions(d.name).map(t => <option value={t}>{t}</option>)}
                    </select>
                  </label>
                )}
                <label class="check"><input type="checkbox" checked={d.isCollection} onChange={e => { const v = (e.target as HTMLInputElement).checked; change('Change list setting', list => { list[di].isCollection = v; }); }} />List</label>
                <span class="grow" />
                <span class="muted small">{used ? `Used ${used} ${used === 1 ? 'time' : 'times'}` : 'Not used'}</span>
                <CopilotButton targets={[{ place: 'type', typeName: d.name }]} />
                <button class="btn ghost sm icon" aria-label={`Delete type ${d.name}`} title="Delete type" onClick={() => change('Delete type', list => { list.splice(di, 1); })}><IconTrash /></button>
              </div>
              {!isStruct && (
                <div class="field">
                  <label for={`av-${di}`}>Permitted values <span class="muted">(FEEL, for example "Low", "Medium", "High" or &gt;= 18)</span></label>
                  <input id={`av-${di}`} class="input mono" defaultValue={d.allowedValues?.text ?? ''} key={d.name + ':' + (d.allowedValues?.text ?? '')} placeholder="Any value of the base type"
                    onChange={e => { const v = (e.target as HTMLInputElement).value.trim(); change('Change permitted values', list => { list[di].allowedValues = v ? { ...(list[di].allowedValues ?? {}), text: v } : undefined; }); }} />
                </div>
              )}
              {isStruct && (
                <div class="type-fields" role="table" aria-label="Fields">
                  <div class="tf-row tf-head" role="row"><span role="columnheader">Field</span><span role="columnheader">Type</span><span role="columnheader">Permitted values</span><span /></div>
                  {d.components.map((f, fi) => (
                    <div class="tf-row" role="row" key={(f.id || fi) + ':' + d.components.length}>
                      <input class="input mono" aria-label="Field name" defaultValue={f.name} key={f.name}
                        onChange={e => {
                          const v = (e.target as HTMLInputElement).value.trim();
                          if (!v || v === f.name) return;
                          // the new name goes to the FEEL text, the test cases and the sidecar that use the field
                          let unsure: string[] = [];
                          const done = update('Rename field', (m, tests) => { const r = renameField(m, tests, m.itemDefinitions[di], fi, v); unsure = r.unsure; return r.error; });
                          if (done && unsure.length) toast(unsureText(f.name, v, unsure), 'error');
                        }} />
                      {f.components.length
                        ? <span class="muted">nested structure</span>
                        : <select class="input" aria-label="Field type" value={f.typeRef ?? ''} onChange={e => { const v = (e.target as HTMLSelectElement).value; change('Change field type', list => { list[di].components[fi].typeRef = v || undefined; }); }}>
                            <option value="">Any</option>{typeOptions(d.name).map(t => <option value={t}>{t}</option>)}
                          </select>}
                      <input class="input mono" aria-label="Permitted values" defaultValue={f.allowedValues?.text ?? ''} key={'a' + (f.allowedValues?.text ?? '')} placeholder="Any"
                        onChange={e => { const v = (e.target as HTMLInputElement).value.trim(); change('Change permitted values', list => { const c = list[di].components[fi]; c.allowedValues = v ? { ...(c.allowedValues ?? {}), text: v } : undefined; }); }} />
                      <button class="btn ghost sm icon" aria-label={`Remove field ${f.name}`} onClick={() => change('Remove field', list => { list[di].components.splice(fi, 1); })}><IconClose /></button>
                    </div>
                  ))}
                  <button class="btn ghost sm" onClick={() => change('Add field', list => { const n = list[di].components.length + 1; list[di].components.push({ id: uid('field'), name: 'field' + n, typeRef: 'string', isCollection: false, components: [] }); })}><IconPlus />Field</button>
                </div>
              )}
            </section>
          );
        })}
      </div>
      <div class="row">
        <button class="btn" onClick={() => change('Add type', list => { let n = 't' + 'Type'; for (let i = 2; list.some(x => x.name === n); i++) n = 'tType' + i; list.push({ id: uid('type'), name: n, typeRef: 'string', isCollection: false, components: [] }); })}><IconPlus />Simple type</button>
        <button class="btn" onClick={() => change('Add type', list => { let n = 'tRecord'; for (let i = 2; list.some(x => x.name === n); i++) n = 'tRecord' + i; list.push({ id: uid('type'), name: n, isCollection: false, components: [{ id: uid('field'), name: 'field1', typeRef: 'string', isCollection: false, components: [] }] }); })}><IconPlus />Structure</button>
      </div>
      {imported.length > 0 && (
        <section class="type-imported" aria-label="Types of imported models" data-imported-types>
          <h2>Types of imported models <span class="muted">Read only. Use them by their full name.</span></h2>
          <ul class="field-list">
            {imported.map(name => {
              const def = findType(model, name);
              const fields = def?.components ?? [];
              return <li key={name}><span class="mono">{name}</span><span class="muted">{fields.length ? fields.map(f => `${f.name}: ${f.typeRef ?? 'Any'}`).join(', ') : `${def?.typeRef ?? 'Any'}${def?.allowedValues?.text ? ` · ${def.allowedValues.text}` : ''}`}</span></li>;
            })}
          </ul>
          <button class="link" onClick={openImports}>Open the imports</button>
        </section>
      )}
    </div>
  );
}
