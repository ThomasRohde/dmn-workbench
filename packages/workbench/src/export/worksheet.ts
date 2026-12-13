/** The same words and values for the worksheet on the screen and on paper. */
import { readableText } from '@dmn-workbench/wizard';
import type { DecisionOutcome } from '@dmn-workbench/wizard/decision/decider';
import type { Worksheet } from './preview';
import { esc } from './diagram-svg';

const words = (value: unknown) => readableText(value, { none: 'null' });
const rows = (items: Record<string, unknown>) => Object.entries(items).map(([label, value]) => ({ label, value: words(value), depth: 0 }));

export function paperFor(sheet: Worksheet | string, service: DecisionOutcome, inputs: Record<string, unknown>) {
  if (typeof sheet === 'string') {
    if (!service.result) return;
    return {
      title: service.decision, source: 'Decision service', message: '', answers: rows(service.result),
      sections: [{ title: 'Inputs', rows: rows(inputs) }],
    };
  }
  const { view } = sheet;
  return {
    title: sheet.title, source: 'Form wizard', message: view.message ?? '',
    answers: [{ label: view.decision, value: view.title && view.title !== view.valueText && view.title !== view.decision
      ? `${view.title}\n${words(view.value)}` : words(view.value), depth: 0 }],
    sections: view.inputs.filter(section => section.rows.length),
  };
}

export type Paper = NonNullable<ReturnType<typeof paperFor>>;

/** One offline page. Treat all words from the model, sidecar and case as text. */
export function printPage(paper: Paper, name: string, now: string) {
  const table = (list: Paper['answers']) => `<table>${list.map(r =>
    `<tr><th style="padding-left:${10 + r.depth * 14}px">${esc(r.label)}</th><td>${esc(r.value)}</td></tr>`).join('')}</table>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(paper.title)} · ${esc(name)}</title>
<style>
@page { margin: 16mm; }
body { margin: 36px auto; padding: 0 24px; max-width: 760px; color: #17364b; font: 15px/1.45 'Segoe UI', sans-serif; overflow-wrap: anywhere; }
header { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5em; border-top: 4px solid #00708f; padding-top: 12px; }
header, footer { font-size: 13px; color: #4b6170; }
h1 { margin: 1em 0 0; font-size: 26px; }
h2 { margin: 1.5em 0 .4em; font-size: 17px; }
h1, h2, header { break-after: avoid; }
p { margin: .35em 0 1.1em; white-space: pre-wrap; }
table { width: 100%; table-layout: fixed; border-collapse: collapse; margin-bottom: 1em; }
tr { break-inside: avoid; border-bottom: 1px solid #c7d7e1; }
th, td { padding: .5em; text-align: left; vertical-align: top; white-space: pre-wrap; }
th { width: 42%; font-weight: 500; }
article { border-top: 2px solid #00708f; }
article td { font-size: 1.2em; font-weight: 600; }
footer { margin-top: 2em; }
@media print { body { margin: 0; padding: 0; font-size: 11pt; } }
</style></head>
<body><header><strong>${esc(paper.source)}</strong><span>${esc(now)}</span></header>
<h1>${esc(paper.title)}</h1><p>${esc(name)}</p>
<article>${table(paper.answers)}${paper.message ? `<p>${esc(paper.message)}</p>` : ''}</article>
${paper.sections.map(s => `<h2>${esc(s.title)}</h2>${table(s.rows)}`).join('\n')}
<footer>DMN Workbench · Example at the time shown above</footer></body></html>`;
}
