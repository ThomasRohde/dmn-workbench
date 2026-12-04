/**
 * The preview of a built wizard in a stand-in host page.
 *
 * Left: the built file in a frame, as a real host page shows it. Right: (1) the message that the wizard sends
 * when the user presses Submit, and (2) the answer of the host, which the user of the preview chooses.
 *
 * The page talks with the frame through `postMessage` only, as a real host does. The frame has no origin
 * (sandbox), so the wizard cannot reach this page or the server. The page loads the copy of the built file that
 * the server makes for the preview (see packages/host-core/src/wizard-preview.ts).
 */
import { SUBMITTED_TYPE, SUBMIT_TYPE, SUBMIT_VERSION, type SubmitMessage, type SubmittedMessage } from '../../wizard/src/submit';
import { VALUE_VIEW_CSS, valueView } from '../../wizard/src/value-view';
import { useSystemFormats } from '../../wizard/src/format';

type Json = Parameters<typeof valueView>[0];
type Answer = 'saved' | 'error' | 'none';
interface Info { path: string; title: string; mode: string; model: string | null; submit: { targetOrigin: string; label: string | null } | null }
/** One message of the wizard, and what the host answered. */
interface Entry {
  message: SubmitMessage;
  at: Date;
  /** The number of the try with this id: 1 for the first. */
  attempt: number;
  /** `waiting`: the user of the preview must choose. */
  answer: Answer | 'waiting';
  errorText: string;
}

/** What the frame may do. The same words are in the answer of the server (`PREVIEW_SANDBOX` in host-core). */
const SANDBOX = 'allow-scripts allow-forms allow-downloads';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { className?: string } = {}, ...children: (Node | string)[]) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};
const isObj = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

const entries: Entry[] = [];
let shown = -1;
let view: 'readable' | 'json' = 'readable';
let info: Info | null = null;
const frame = $<HTMLIFrameElement>('frame');

const chosen = (): Answer => (document.querySelector<HTMLInputElement>('input[name="answer"]:checked')?.value as Answer) ?? 'saved';
const errorText = () => $<HTMLInputElement>('error-text').value.trim().slice(0, 300) || 'The result was not saved.';
const time = (date: Date) => date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** True for a message in the form that a wizard sends. Other messages of the frame are not shown. */
function isSubmit(data: unknown): data is SubmitMessage {
  return isObj(data) && data.type === SUBMIT_TYPE && typeof data.id === 'string' && data.id.length > 0 && data.id.length <= 200;
}

// ---- the answer of the host ----

function answer(entry: Entry, how: Answer) {
  entry.answer = how;
  entry.errorText = how === 'error' ? errorText() : '';
  if (how !== 'none') {
    const reply: SubmittedMessage = { type: SUBMITTED_TYPE, id: entry.message.id, ok: how === 'saved', ...(how === 'error' ? { message: entry.errorText } : {}) };
    // the frame has no origin, so the answer can name none
    frame.contentWindow?.postMessage(reply, '*');
  }
  draw();
}

const answerWords = (entry: Entry) => entry.answer === 'saved' ? 'The host answered: Saved.'
  : entry.answer === 'error' ? `The host answered: Error. “${entry.errorText}”`
  : entry.answer === 'none' ? 'The host did not answer. The wizard tells the user after 15 seconds.'
  : 'The wizard waits for an answer.';

// ---- the message ----

const row = (label: string, value: Node | string) => el('div', { className: 'pv-kv' }, el('dt', {}, label), el('dd', {}, value));
const part = (title: string, ...children: (Node | string)[]) => el('section', { className: 'pv-part' }, el('h3', {}, title), ...children);
const fold = (title: string, open: boolean, ...children: (Node | string)[]) => { const node = el('details', { className: 'pv-fold', open }, el('summary', {}, title), ...children); node.dataset.fold = title; return node; };

function readable(entry: Entry): Node[] {
  const m = entry.message;
  const decisions = isObj(m.decisions) ? m.decisions : {};
  const others = Object.keys(decisions).filter(name => name !== m.decision);
  return [
    part(`Result: ${m.decision}`, valueView((m.result ?? null) as Json, { path: [String(m.decision)] })),
    part('Answers', valueView((m.inputs ?? null) as Json)),
    ...(others.length ? [fold(`Other decisions (${others.length})`, false, valueView(Object.fromEntries(others.map(name => [name, decisions[name]])) as Json))] : []),
    fold('Record', false, el('pre', { className: 'pv-pre', textContent: typeof m.record === 'string' ? m.record : '' })),
    fold('Technical details', false, el('dl', { className: 'pv-tech' },
      row('Id', el('code', {}, m.id)),
      row('Try', entry.attempt === 1 ? 'The first with this id' : `Number ${entry.attempt} with this id`),
      row('Format', `${String(m.type)}, version ${String(m.version)}${m.version === SUBMIT_VERSION ? '' : ' (this preview knows version ' + SUBMIT_VERSION + ')'}`),
      row('Model', m.model ?? 'not named'),
      row('Version of the content', m.contentVersion ?? 'not named'),
      row('Completed at', el('code', {}, String(m.completedAt))),
      row('The sidecar sends to', info?.submit ? (info.submit.targetOrigin === '*' ? 'any page (*)' : el('code', {}, info.submit.targetOrigin)) : 'no setting'),
      ...(info?.submit && info.submit.targetOrigin !== '*' ? [row('In this preview', 'The wizard sends to this page. The built file is not changed: it still sends only to the address above.')] : []),
    )),
  ];
}

function draw() {
  const entry = entries[shown];
  const place = $('message');
  // keep the parts that the user opened
  const opened = new Set([...place.querySelectorAll<HTMLDetailsElement>('details[open]')].map(node => node.dataset.fold));
  $('message-foot').hidden = !entry;
  const history = $('history');
  history.hidden = entries.length < 2;
  history.replaceChildren(...entries.map((other, index) => {
    const button = el('button', { type: 'button', textContent: `${index + 1}. ${time(other.at)}` });
    button.setAttribute('aria-pressed', String(index === shown));
    button.addEventListener('click', () => { shown = index; draw(); });
    return button;
  }));
  if (!entry) {
    place.replaceChildren(el('p', { className: 'pv-empty' }, !info ? '' : info.submit
      ? `No message yet. Answer the questions of the wizard, and press “${info.submit.label ?? 'Submit'}” on its result page.`
      : 'This wizard has no Submit button, so it sends nothing to a host. To add one, put “submit” in “export.explicitActions” of the sidecar, with “export.submit.targetOrigin”. Then build the HTML file again.'));
  } else {
    const head = el('p', { className: 'pv-when' }, `Received at ${time(entry.at)}.`);
    if (entry.attempt > 1) head.append(' ', el('span', { className: 'pv-badge', textContent: `Try ${entry.attempt} of the same answers` }), ' The id is the same as before. A real host must not save the same id twice.');
    const body = view === 'json' ? [el('pre', { className: 'pv-pre json', textContent: JSON.stringify(entry.message, null, 2) })] : readable(entry);
    place.replaceChildren(head, ...body);
    for (const node of place.querySelectorAll<HTMLDetailsElement>('details')) if (opened.has(node.dataset.fold)) node.open = true;
  }
  const last = entries[entries.length - 1];
  $('waiting').hidden = last?.answer !== 'waiting';
  $('answered').textContent = entry ? answerWords(entry) : '';
  $('as-readable').setAttribute('aria-pressed', String(view === 'readable'));
  $('as-json').setAttribute('aria-pressed', String(view === 'json'));
  $('error-text').hidden = chosen() !== 'error';
  $<HTMLFieldSetElement>('answers').disabled = $<HTMLInputElement>('ask-each').checked;
}

window.addEventListener('message', event => {
  // only the frame of this page, and only the message of a wizard
  if (event.source !== frame.contentWindow || !isSubmit(event.data)) return;
  // an older message that still waits gets no answer any more: the wizard has sent a new one
  for (const other of entries) if (other.answer === 'waiting') other.answer = 'none';
  const message = event.data;
  const entry: Entry = { message, at: new Date(), attempt: entries.filter(other => other.message.id === message.id).length + 1, answer: 'waiting', errorText: '' };
  entries.push(entry);
  shown = entries.length - 1;
  if ($<HTMLInputElement>('ask-each').checked) draw(); else answer(entry, chosen());
});

// ---- the controls ----

$('as-readable').addEventListener('click', () => { view = 'readable'; draw(); });
$('as-json').addEventListener('click', () => { view = 'json'; draw(); });
$('answers').addEventListener('change', draw);
$('ask-each').addEventListener('change', draw);
$('waiting').addEventListener('click', event => {
  const how = (event.target as HTMLElement).closest<HTMLElement>('[data-answer]')?.dataset.answer as Answer | undefined;
  const last = entries[entries.length - 1];
  if (how && last?.answer === 'waiting') answer(last, how);
});
$('copy').addEventListener('click', async () => {
  const entry = entries[shown];
  if (!entry) return;
  try { await navigator.clipboard.writeText(JSON.stringify(entry.message, null, 2)); $('copied').textContent = 'Copied.'; } catch { $('copied').textContent = 'The browser did not allow the copy. Choose JSON and copy the text.'; }
  setTimeout(() => { $('copied').textContent = ''; }, 4000);
});
function load() {
  if (!info) return;
  frame.src = 'api/wizard/preview-frame?path=' + encodeURIComponent(info.path) + '&t=' + Date.now();
}
$('restart').addEventListener('click', load);

// ---- start ----

async function start() {
  useSystemFormats();
  // The values look as they do in the wizard. The style text comes from the wizard package.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(VALUE_VIEW_CSS);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  frame.setAttribute('sandbox', SANDBOX);
  const path = new URLSearchParams(location.search).get('path') ?? '';
  try {
    const response = await fetch('api/wizard/preview-info?path=' + encodeURIComponent(path));
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof body.error === 'string' ? body.error : `The request failed (${response.status}).`);
    info = body as Info;
  } catch (error) {
    $('problem').textContent = `The preview cannot show this file. ${error instanceof Error ? error.message : String(error)}`;
    $('problem').hidden = false;
    return;
  }
  document.title = `${info.title}: wizard preview`;
  $('title').textContent = `Preview of “${info.title}”`;
  $('file').textContent = info.path;
  $('main').hidden = false;
  load();
  draw();
}
void start();
