/**
 * The export actions on a result page: Copy, Markdown download and Print.
 * Everything degrades: in a sandboxed iframe the clipboard, downloads and print can be blocked,
 * so the record text is then shown in a text area that the user can select and copy.
 */
import { h, icon, isSandboxedFrame, uid } from './dom';
import type { Labels } from './types';

export interface ExportOptions {
  labels: Labels;
  /** Makes the record text. Called when the user asks for it, so the date is fresh. */
  record: () => string;
  fileName: () => string;
  /** Show the Print button. */
  print: boolean;
}

export interface ExportParts {
  /** Copy, Download, Print and "Record text". */
  buttons: HTMLElement;
  /** A note when Print is blocked, or null. */
  note: HTMLElement | null;
  /** Says "Copied." and the like. */
  status: HTMLElement;
  /** The record as text that can be selected. Hidden until it is needed. */
  panel: HTMLElement;
}

export function exportActions(options: ExportOptions): HTMLElement {
  const parts = exportParts(options);
  return h('section', { class: 'wz-export', 'aria-label': options.labels.record }, parts.buttons, parts.note, parts.status, parts.panel);
}

/** The same actions as separate parts, for a page that puts the buttons in a bar of their own. */
export function exportParts(options: ExportOptions): ExportParts {
  const L = options.labels;
  const sandboxed = isSandboxedFrame();
  const status = h('p', { class: 'wz-export-status', role: 'status', 'aria-live': 'polite' });
  const areaId = uid('wz-record');
  const area = h('textarea', { id: areaId, class: 'wz-record-text', readonly: true, rows: '12', 'aria-label': L.recordText, spellcheck: 'false' });
  const panel = h('div', { class: 'wz-record-panel', hidden: true }, h('label', { class: 'wz-label', for: areaId }, L.recordText), area);

  const say = (text: string) => {
    status.textContent = '';
    // A new text node makes screen readers read the same message again.
    window.setTimeout(() => (status.textContent = text), 30);
  };
  const showText = (select: boolean) => {
    area.value = options.record();
    panel.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    if (select) {
      area.focus();
      area.select();
    }
  };

  const copy = async () => {
    const text = options.record();
    try {
      // In a sandboxed frame the Clipboard API is blocked and the browser logs an error, so do not try it there.
      if (sandboxed || !navigator.clipboard || !window.isSecureContext) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      say(L.copied);
      return;
    } catch {
      /* fall through to the old way */
    }
    showText(true);
    let done = false;
    try {
      done = document.execCommand('copy');
    } catch {
      done = false;
    }
    say(done ? L.copied : L.copyManual);
  };

  const download = () => {
    if (sandboxed) {
      showText(true);
      say(L.downloadBlocked);
      return;
    }
    try {
      const url = URL.createObjectURL(new Blob([options.record()], { type: 'text/markdown;charset=utf-8' }));
      const a = h('a', { href: url, download: options.fileName(), hidden: true });
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch {
      showText(true);
      say(L.downloadBlocked);
    }
  };

  const text = (label: string) => h('span', { class: 'wz-btn-label' }, label);
  const toggle = h('button', { type: 'button', class: 'wz-btn wz-btn-ghost', 'aria-expanded': 'false', 'aria-controls': areaId, 'data-action': 'record-text', title: L.recordText }, icon('text'), text(L.recordText));
  toggle.addEventListener('click', () => {
    if (panel.hidden) showText(false);
    else {
      panel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }
  });

  const buttons = h(
    'div',
    { class: 'wz-export-buttons' },
    h('button', { type: 'button', class: 'wz-btn wz-btn-primary', 'data-action': 'copy', onClick: copy }, icon('copy'), text(L.copy)),
    h('button', { type: 'button', class: 'wz-btn', 'data-action': 'download', title: L.download, onClick: download }, icon('download'), text(L.download)),
    options.print && h('button', { type: 'button', class: 'wz-btn', 'data-action': 'print', disabled: sandboxed, title: sandboxed ? L.printBlocked : L.print, onClick: () => window.print() }, icon('print'), text(L.print)),
    toggle,
  );
  return { buttons, note: options.print && sandboxed ? h('p', { class: 'wz-note' }, L.printBlocked) : null, status, panel };
}
