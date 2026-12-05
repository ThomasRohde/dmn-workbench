/**
 * Where a rule or an element comes from, as the reader sees it and as the user changes it.
 *
 * `SourceChips` shows each source as a small label with its clause. A click opens the web address when the
 * source has one. The quote and the document show when the pointer is on the label.
 * `SourcesDialog` is the small editor: a list of sources, each with a clause, a document, an address and a quote.
 * The clause is also written as text (the mark in the note of the rule, or a line "Source: ..." in the description).
 */
import { useState } from 'preact/hooks';
import { useStore, setState, update } from '../store';
import { exprOf } from '../model-ops';
import { clauseProblem, editableElementSources, editableRuleSources, setElementSources, setRuleSources, type SourceDetail, type SourceRef } from '../sources';
import { Dialog } from './Dialogs';
import { IconClose, IconPlus, IconTrash } from './icons';

/** What the pointer shows for a source: the document, the quote, and what a click does. */
export function sourceTip(d: SourceDetail): string {
  return [
    d.document ? `${d.document}${d.documentVersion ? `, ${d.documentVersion}` : ''}` : '',
    d.quote ? `“${d.quote}”` : '',
    d.href ? 'Click to open the text.' : '',
  ].filter(Boolean).join('\n');
}

export function SourceChips({ sources }: { sources: SourceDetail[] }) {
  return (
    <>
      {sources.map((d, i) => {
        const tip = sourceTip(d) || undefined;
        return (
          <>
            {i > 0 && ', '}
            {d.href
              ? <a class="clause link" data-clause={d.clause} href={d.href} target="_blank" rel="noopener noreferrer" title={tip} onMouseDown={e => e.stopPropagation()} onDblClick={e => e.stopPropagation()}>{d.clause}</a>
              : <span class="clause" data-clause={d.clause} title={tip}>{d.clause}</span>}
          </>
        );
      })}
    </>
  );
}

interface Row { clause: string; document: string; href: string; quote: string }
const rowOf = (r: SourceRef): Row => ({ clause: r.clause, document: r.document ?? '', href: r.href ?? '', quote: r.quote ?? '' });

export function SourcesDialog() {
  const s = useStore();
  const at = s.sourcesEdit!;
  const model = s.model!;
  const el = model.drgElements.find(e => e.id === at.elementId);
  const table = el ? exprOf(el) : undefined;
  const rule = at.rule !== undefined && table?.kind === 'decisionTable' ? table.rules[at.rule] : undefined;
  const close = () => setState({ sourcesEdit: null });
  const [rows, setRows] = useState<Row[]>(() => {
    if (!el) return [];
    const have = (rule ? editableRuleSources(model, el, rule) : editableElementSources(model, el)).map(rowOf);
    return have.length ? have : [{ clause: '', document: '', href: '', quote: '' }];
  });
  const [error, setError] = useState('');
  if (!el || (at.rule !== undefined && !rule)) return null;

  const documents = model.drgElements.filter(e => e.kind === 'knowledgeSource');
  const what = rule ? `rule ${at.rule! + 1} of “${el.name}”` : `“${el.name}”`;
  const set = (i: number, patch: Partial<Row>) => { setError(''); setRows(rows.map((r, k) => (k === i ? { ...r, ...patch } : r))); };
  const save = () => {
    const filled = rows.filter(r => r.clause.trim() || r.document || r.href.trim() || r.quote.trim());
    for (const r of filled) {
      const problem = clauseProblem(r.clause);
      if (problem) { setError(problem); return; }
      if (r.href.trim() && !/^https?:\/\//i.test(r.href.trim())) { setError(`The address “${r.href.trim()}” must start with http:// or https://.`); return; }
    }
    const refs: SourceRef[] = filled.map(r => ({
      clause: r.clause.replace(/\s+/g, ' ').trim(),
      ...(r.document ? { document: r.document } : {}), ...(r.href.trim() ? { href: r.href.trim() } : {}), ...(r.quote.trim() ? { quote: r.quote.trim() } : {}),
    }));
    let problem = '';
    const done = update(rule ? 'Edit the sources of a rule' : 'Edit the sources', m => {
      const target = m.drgElements.find(e => e.id === at.elementId);
      if (!target) return 'This element does not exist any more.';
      try {
        if (at.rule !== undefined) setRuleSources(m, target, at.rule, refs); else setElementSources(m, target, refs, true);
      } catch (e) { problem = (e as Error).message; return problem; }
    });
    if (done) close(); else setError(problem);
  };

  return (
    <Dialog label="Sources" cls="sources-dialog" onClose={close}>
      <div class="dialog-head">
        <h2>Sources of {what}</h2>
        <span class="grow" />
        <button class="btn ghost icon" aria-label="Close" onClick={close}><IconClose /></button>
      </div>
      <div class="dialog-body" data-sources-editor>
        <p class="muted small">
          Say where {rule ? 'this rule' : 'this element'} comes from. The clause is the short reference, for example “Art. 16(b)”.
          {rule ? ' The workbench writes it at the start of the note of the rule.' : ' The workbench writes it as a line “Source: …” in the description.'}
          {' '}The document, the address and the quote are kept in the model file.
        </p>
        {rows.map((r, i) => (
          <fieldset class="source-row" key={i} data-source-row={i}>
            <div class="source-line">
              <div class="field"><label for={`src-c${i}`}>Clause</label><input id={`src-c${i}`} class="input" data-autofocus={i === 0 ? true : undefined} value={r.clause} placeholder="Art. 16(b)" maxLength={60} onInput={e => set(i, { clause: (e.target as HTMLInputElement).value })} /></div>
              <div class="field"><label for={`src-d${i}`}>Document</label>
                <select id={`src-d${i}`} class="input" value={r.document} onChange={e => set(i, { document: (e.target as HTMLSelectElement).value })}>
                  <option value="">None</option>
                  {documents.map(d => <option value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <button class="btn ghost sm icon" aria-label={`Remove source ${i + 1}`} title="Remove this source" onClick={() => { setError(''); setRows(rows.filter((_, k) => k !== i)); }}><IconTrash /></button>
            </div>
            <div class="field"><label for={`src-h${i}`}>Web address of the clause <span class="muted small">optional</span></label><input id={`src-h${i}`} class="input" type="url" value={r.href} placeholder="https://…" onInput={e => set(i, { href: (e.target as HTMLInputElement).value })} /></div>
            <div class="field"><label for={`src-q${i}`}>Quote <span class="muted small">optional: the words of the text</span></label><textarea id={`src-q${i}`} class="input" rows={2} value={r.quote} onInput={e => set(i, { quote: (e.target as HTMLTextAreaElement).value })} /></div>
          </fieldset>
        ))}
        {!rows.length && <p class="muted" data-sources-none>No source. Save to remove the sources{rule ? ' of this rule' : ''}.</p>}
        <div><button class="btn ghost sm" data-source-add onClick={() => setRows([...rows, { clause: '', document: '', href: '', quote: '' }])}><IconPlus />Add a source</button></div>
        {!documents.length && <p class="muted small">The model has no knowledge source yet. Add one on the Map for each document (a law, a policy), with its address and its version. Then you can pick it here.</p>}
        {error && <p class="expect-fail" role="alert" data-sources-error>{error}</p>}
      </div>
      <div class="dialog-foot">
        <span class="grow" />
        <button class="btn" onClick={close}>Cancel</button>
        <button class="btn primary" data-sources-save onClick={save}>Save</button>
      </div>
    </Dialog>
  );
}
