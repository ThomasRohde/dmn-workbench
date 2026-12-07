/**
 * The export actions on a result page: Copy, Markdown download and Print, and Submit when the sidecar asks for it.
 * Everything degrades: in a sandboxed iframe the clipboard, downloads and print can be blocked,
 * so the record text is then shown in a text area that the user can select and copy.
 */
import { h, icon, isSandboxedFrame, uid } from './dom';
import { SUBMIT_TIMEOUT_MS, SUBMIT_TYPE, SUBMIT_VERSION, newSubmitId, readSubmitted, submitKey, type SubmitContent, type SubmitMemory, type SubmitMessage, type SubmitSetting } from './submit';
import type { Labels } from './types';

export interface ExportOptions {
  labels: Labels;
  /** Makes the record text. Called when the user asks for it, so the date is fresh. */
  record: () => string;
  fileName: () => string;
  /** Show the Print button. */
  print: boolean;
  /** Show the Submit button: the result goes to the page that embeds the wizard. Left out when the sidecar does not ask for it. */
  submit?: {
    setting: SubmitSetting;
    /** The result and the answers as data. Called when the page is drawn and when the user clicks. */
    content: () => SubmitContent;
    /** What was sent before, so that the same answers are not sent twice. */
    memory: SubmitMemory;
    now: () => Date;
    /** For tests: how long to wait for the answer of the parent page. */
    timeoutMs?: number;
  };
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

  const sayIn = (el: HTMLElement, text: string, error = false) => {
    el.classList.toggle('is-error', error);
    el.textContent = '';
    // A new text node makes screen readers read the same message again.
    window.setTimeout(() => (el.textContent = text), 30);
  };
  const say = (text: string) => sayIn(status, text);
  // What Submit says is next to the buttons: a bar of buttons that sticks to the window can cover the other status line.
  const submitStatus = h('p', { class: 'wz-export-status wz-submit-status', role: 'status', 'aria-live': 'polite' });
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

  // Submit: post the result to the parent page, then wait for its answer.
  let submitButton: HTMLButtonElement | null = null;
  if (options.submit) {
    const { setting, content, memory, now } = options.submit;
    const win = window;
    const embedded = (() => { try { return win.parent !== win; } catch { return true; } })();
    const label = h('span', { class: 'wz-btn-label' }, setting.label ?? L.submit);
    const button = h('button', { type: 'button', class: 'wz-btn wz-btn-primary', 'data-action': 'submit', 'data-state': 'idle' }, icon('send'), label) as HTMLButtonElement;
    submitButton = button;
    const show = (state: 'idle' | 'sending' | 'done' | 'failed') => {
      button.setAttribute('data-state', state);
      button.disabled = state === 'sending' || state === 'done' || !embedded;
      label.textContent = state === 'sending' ? L.submitting : state === 'done' ? L.submitted : setting.label ?? L.submit;
    };
    // The answer of the parent page goes to the page that is on screen, not to the button that was clicked.
    const watch = (ok: boolean, why: string) => {
      show(ok ? 'done' : 'failed');
      sayIn(submitStatus, ok ? L.submittedNote : why, !ok);
    };
    if (!embedded) {
      show('idle');
      button.title = L.submitNoParent;
    } else {
      const sentNow = memory.sent.get(submitKey(content()));
      show(sentNow?.done ? 'done' : sentNow?.pending ? 'sending' : 'idle');
      // these answers are on their way: this page takes the answer over from the page before it
      if (sentNow?.pending) sentNow.watch = watch;
    }

    button.addEventListener('click', () => {
      const c = content();
      const k = submitKey(c);
      const before = memory.sent.get(k);
      if (before?.done || before?.pending) return show(before.done ? 'done' : 'sending');
      // the same answers keep their id, so the parent page can see a second try
      const entry = before ?? { id: newSubmitId(win), done: false };
      memory.sent.set(k, entry);
      entry.pending = true;
      entry.watch = watch;
      const message: SubmitMessage = { type: SUBMIT_TYPE, version: SUBMIT_VERSION, id: entry.id, ...c, completedAt: now().toISOString() };
      let timer = 0;
      const finish = (ok: boolean, why: string) => {
        win.clearTimeout(timer);
        win.removeEventListener('message', onMessage);
        entry.pending = false;
        if (ok) entry.done = true;
        // the page can be drawn again while the answer is on its way: the page of now gets it
        const tell = entry.watch;
        entry.watch = undefined;
        tell?.(ok, why);
      };
      const onMessage = (e: MessageEvent) => {
        if (e.source !== win.parent) return;
        if (setting.targetOrigin !== '*' && e.origin !== setting.targetOrigin) return;
        const answer = readSubmitted(e.data, entry.id);
        if (answer) finish(answer.ok, answer.message ? `${L.submitFailed} ${answer.message}` : L.submitFailed);
      };
      win.addEventListener('message', onMessage);
      timer = win.setTimeout(() => finish(false, L.submitNoAnswer), options.submit!.timeoutMs ?? setting.timeoutMs ?? SUBMIT_TIMEOUT_MS);
      show('sending');
      sayIn(submitStatus, '');
      try {
        win.parent.postMessage(message, setting.targetOrigin);
      } catch (e) {
        finish(false, `${L.submitFailed} ${e instanceof Error ? e.message : String(e)}`);
      }
    });
  }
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
    submitButton && submitStatus,
    submitButton,
    // Submit is the main action when it is there
    h('button', { type: 'button', class: submitButton ? 'wz-btn' : 'wz-btn wz-btn-primary', 'data-action': 'copy', title: L.copy, onClick: copy }, icon('copy'), text(L.copy)),
    h('button', { type: 'button', class: 'wz-btn', 'data-action': 'download', title: L.download, onClick: download }, icon('download'), text(L.download)),
    options.print && h('button', { type: 'button', class: 'wz-btn', 'data-action': 'print', disabled: sandboxed, title: sandboxed ? L.printBlocked : L.print, onClick: () => window.print() }, icon('print'), text(L.print)),
    toggle,
  );
  const notes = [options.print && sandboxed ? L.printBlocked : '', submitButton?.title ? L.submitNoParent : ''].filter(Boolean);
  return { buttons, note: notes.length ? h('p', { class: 'wz-note' }, notes.join(' ')) : null, status, panel };
}
