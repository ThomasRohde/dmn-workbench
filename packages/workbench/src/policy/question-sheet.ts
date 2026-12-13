/** The page contains invented inputs only. No model, source quotes or computed answers. */
import { hashText } from '../explore';
import type { Packet } from './questions';

const script = String.raw`'use strict';
const form = document.querySelector('form');
const request = JSON.parse(document.getElementById('questions').textContent);
const { packet } = request;
const add = (parent, tag, text) => {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  parent.append(el);
  return el;
};
document.getElementById('model').textContent = packet.name + ' · ' + packet.decision;
document.getElementById('stamp').textContent = 'Model ' + packet.model.slice(0, 12) + ' · ' + packet.clock;
// A fact as the owner would type it in an answer: text in quotes when it could read as a number, true, false,
// null or JSON. Then 10 and "10" look different.
const shown = (v) => {
  if (typeof v !== 'string') return JSON.stringify(v);
  if (/^\s*[{\["]/.test(v)) return JSON.stringify(v);
  try { JSON.parse(v); return JSON.stringify(v); } catch { return v; }
};
const controls = packet.questions.map((q, index) => {
  const fieldset = add(form, 'fieldset');
  add(fieldset, 'legend', (index + 1) + '. ' + q.title);
  const fields = add(fieldset, 'dl');
  const facts = (v, name) => {
    if (v !== null && typeof v === 'object' && Object.keys(v).length) {
      Object.entries(v).forEach(([k, item]) => facts(item, Array.isArray(v) ? name + '[' + (Number(k) + 1) + ']' : name ? name + '.' + k : k));
    } else {
      add(fields, 'dt', name || 'Inputs');
      add(fields, 'dd', shown(v));
    }
  };
  facts(q.inputs, '');
  const answer = add(add(fieldset, 'label', 'What should ' + packet.result + ' be?'), 'input');
  answer.maxLength = 4000;
  answer.required = true;
  answer.autocomplete = 'off';
  answer.oninput = () => { answer.setCustomValidity(''); };
  const skip = add(fieldset, 'label');
  const unsure = add(skip, 'input');
  unsure.type = 'checkbox';
  skip.append(' Unclear');
  const note = add(add(fieldset, 'label', 'Reason or question (optional)'), 'textarea');
  note.maxLength = 1000;
  note.rows = 2;
  unsure.onchange = () => { answer.disabled = unsure.checked; answer.setCustomValidity(''); };
  return { id: q.id, answer, unsure, note };
});
const save = add(form, 'button', 'Save my answers');
const status = add(form, 'p');
status.setAttribute('role', 'status');
form.addEventListener('submit', event => {
  event.preventDefault();
  const answers = [];
  for (const { id, answer, unsure, note } of controls) {
    if (!unsure.checked) {
      const text = answer.value.trim();
      let problem = text ? '' : 'Give an answer or select Unclear.';
      if (/^[{\["]/.test(text)) {
        try { JSON.parse(text); }
        catch { problem = 'Check the JSON. Close each quote, bracket or brace.'; }
      }
      if (problem) {
        status.textContent = problem;
        answer.setCustomValidity(problem);
        answer.reportValidity();
        return;
      }
    }
    answers.push({ id, unclear: unsure.checked, text: unsure.checked ? '' : answer.value, reason: note.value });
  }
  const file = new Blob([JSON.stringify({ type: 'dmn-policy-answers', version: 1, ...request, answers })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = 'answers-' + request.id.slice(0, 12) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  status.textContent = 'Return ' + a.download + ' to the person who sent you the questions.';
});`;

export async function questionSheet(packet: Packet) {
  const id = await hashText(JSON.stringify(packet));
  const data = JSON.stringify({ packet, id }).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
  const digest = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(script)))));
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${digest}'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Questions about a decision</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f1f5f7;color:#19384b;font:16px/1.5 system-ui}
main{width:min(44rem,100%);margin:auto;padding:2rem 1rem;overflow-wrap:anywhere}
h1{font-size:clamp(1.7rem,5vw,2.4rem);line-height:1.15;letter-spacing:-.03em;margin:.4rem 0 1rem}
#model,legend{font-weight:650}#model{color:#00617e}#stamp{font-size:.875rem}
fieldset{border:1px solid #ccdce4;background:#fff;margin:2.25rem 0 1.5rem;padding:1.35rem;min-width:0;border-radius:.5rem}
legend{font-size:1.12rem;background:#fff;padding:.35rem .7rem;border:1px solid #ccdce4;border-radius:.25rem;max-width:100%}
dl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));margin:0 0 1.2rem;gap:.45rem 1rem}
dd{font-weight:600;margin:0}dt{color:#526774}label{display:block;margin:.75rem 0 0}
input,textarea,button{font:inherit}input:not([type=checkbox]),textarea{width:100%;display:block;border:1px solid #8da7b7;border-radius:.25rem;padding:.45rem .65rem;margin-top:.25rem}
input[type=checkbox]{width:1.1rem;height:1.1rem;vertical-align:middle}
button{color:white;background:#004661;border:none;border-radius:.35rem;padding:.75rem 1.5rem;cursor:pointer}
:focus-visible{outline:3px solid #008ac0;outline-offset:3px}fieldset{break-inside:avoid}
</style></head>
<body><main><div id="model"></div><h1>What should happen?</h1>
<p>These are examples. Give the result you expect for each one. Select <b>Unclear</b> if a fact or a rule is missing.
Use true or false for yes or no. Give a list or group as JSON. Put quotes around a number that is text.
The examples do the same: "10" is text, and 10 is a number.</p>
<p>The page works offline. Save the answers and return the file to the author. Keep the page open until you have saved it.</p>
<p id="stamp"></p><form></form><noscript>Open this page in a browser with JavaScript to answer the questions.</noscript>
<script type="application/json" id="questions">${data}</script><script>${script}</script>
</main></body></html>`;
  return { id, html };
}
