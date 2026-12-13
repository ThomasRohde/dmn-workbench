import { useState } from 'preact/hooks';
import { getState, setState, useStore } from '../store';
import { Dialog } from './Dialogs';

const pageSize = 60;
const close = () => setState({ tablePaste: undefined });

export function PasteDialog() {
  const review = useStore().tablePaste!;
  const { top, left, height, width, changes } = review.plan;
  const [offset, setOffset] = useState(0);
  const end = Math.min(changes.length, offset + pageSize);
  return <Dialog label="Review paste" cls="paste-dialog" onClose={close}>
    <div class="dialog-head">
      <h2>Review paste</h2>
      <span class="grow" />
      <span class="muted">{changes.length} of {height * width} cells change</span>
    </div>
    <div class="dialog-body">
      <p>{height === 1 ? `Rule ${top + 1}` : `Rules ${top + 1}–${top + height}`} · {width === 1 ? `Column ${left + 1}` : `Columns ${left + 1}–${left + width}`}.
        Only the cells below change, even if a cell looks merged. A blank input means any value.</p>
      <table class="cov-table" data-paste-preview>
        <thead><tr><th>Rule</th><th>Column</th><th>Before</th><th>After</th></tr></thead>
        <tbody>
          {changes.slice(offset, end).map((cell) => <tr>
            <th scope="row">{cell.r + 1}</th>
            <td>{cell.c + 1} · {cell.label}</td>
            <td>{cell.before || <em>Empty</em>}</td>
            <td>{cell.after || <em>Empty</em>}</td>
          </tr>)}
        </tbody>
      </table>
    </div>
    <div class="dialog-foot">
      {changes.length > pageSize && <>
        <button class="btn outline sm" disabled={!offset} onClick={() => setOffset(offset - pageSize)}>Previous</button>
        <span aria-live="polite">{offset + 1}–{end}</span>
        <button class="btn outline sm" disabled={end === changes.length} onClick={() => setOffset(end)}>Next</button>
      </>}
      <span class="grow" />
      <button class="btn outline" data-autofocus onClick={close}>Cancel</button>
      <button class="btn primary" onClick={() => {
        if (getState().tablePaste !== review) return;
        close();
        review.apply();
      }}>Paste changes</button>
    </div>
  </Dialog>;
}
