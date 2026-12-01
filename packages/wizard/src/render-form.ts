/**
 * The page of a form wizard: one step for each input of the model, then the result with its reasons.
 * Vanilla DOM. All state lives in the FormWizard.
 */
import { append, h, icon, uid } from './dom';
import { exportActions } from './export-ui';
import { FormWizard, type FormField, type Segment } from './form';
import { formRecord, recordFileName } from './record';
import { labelsOf, type WizardMeta } from './types';
import { isStructured, summaryOf, valueView } from './value-view';

export interface FormPageOptions {
  meta: WizardMeta;
  now: () => Date;
}

export function renderForm(root: HTMLElement, wizard: FormWizard, options: FormPageOptions): () => void {
  const s = wizard.sidecar;
  const L = labelsOf(s);
  const title = s?.presentation?.title ?? wizard.plan.decision.name;
  const disclaimer = s?.presentation?.disclaimer ?? L.proposedNote;
  const steps = wizard.plan.steps;
  let showProblems = false;
  let first = true;
  let drawnCursor = -1;

  const draw = () => {
    // Typing changes the values but must not rebuild the page: the field would lose the cursor.
    const samePage = drawnCursor === wizard.cursor && !wizard.atResult && !first;
    if (samePage && !redrawWanted) {
      refreshProblems();
      return;
    }
    redrawWanted = false;
    drawnCursor = wizard.cursor;
    root.replaceChildren(header(), h('div', { class: 'wz-body wz-body-single' }, h('main', { class: 'wz-main' }, wizard.atResult ? resultPage() : stepPage())));
    if (!first) (root.querySelector<HTMLElement>('.wz-field-error:not([hidden])') ? root.querySelector<HTMLElement>('[aria-invalid="true"]') : root.querySelector<HTMLElement>('.wz-title'))?.focus();
    first = false;
  };
  let redrawWanted = false;
  const redraw = () => {
    redrawWanted = true;
    draw();
  };
  /** Field problems are updated in place while the user types. */
  let refreshProblems: () => void = () => {};

  const header = () =>
    h(
      'header',
      { class: 'wz-top' },
      h('div', { class: 'wz-top-text' }, h('h1', { class: 'wz-app-title' }, title), h('p', { class: 'wz-disclaimer' }, icon('info'), h('span', null, disclaimer))),
      (wizard.cursor > 0 || Object.keys(wizard.values).length > 0) &&
        h('button', { type: 'button', class: 'wz-btn wz-btn-ghost wz-restart', 'data-action': 'restart', onClick: () => { showProblems = false; redrawWanted = true; wizard.restart(); } }, icon('restart'), L.restart),
    );

  const progress = (index: number, done: boolean) =>
    h(
      'div',
      { class: 'wz-progress', role: 'img', 'aria-label': done ? L.result : `${L.step} ${index + 1} ${L.of} ${steps.length}: ${steps[index].title}` },
      steps.map((st, i) => h('span', { class: `wz-seg ${done || i < index ? 'is-done' : i === index ? 'is-current' : ''}`, title: st.title })),
    );

  const backButton = () =>
    wizard.canGoBack ? h('button', { type: 'button', class: 'wz-btn', 'data-action': 'back', onClick: () => { showProblems = false; wizard.back(); } }, icon('back'), L.back) : h('span');

  // ---------------------------------------------------------------- a step

  const stepPage = () => {
    const index = wizard.cursor;
    const step = steps[index];
    const last = index === steps.length - 1;
    const errorSlots: { label: string; el: HTMLElement; control: HTMLElement | null }[] = [];
    const other = h('p', { class: 'wz-alert', role: 'alert', tabindex: '-1', hidden: true });

    refreshProblems = () => {
      const p = wizard.problemsOf(index);
      const used = new Set<string>();
      for (const slot of errorSlots) {
        const messages = showProblems ? p.byLabel.get(slot.label) ?? [] : [];
        if (messages.length) used.add(slot.label);
        slot.el.textContent = messages.join(' ');
        slot.el.hidden = !messages.length;
        if (messages.length) slot.control?.setAttribute('aria-invalid', 'true');
        else slot.control?.removeAttribute('aria-invalid');
      }
      const rest = showProblems ? [...p.other, ...[...p.byLabel].filter(([k]) => !used.has(k)).flatMap(([, v]) => v)] : [];
      other.textContent = rest.join(' ');
      other.hidden = !rest.length;
    };

    const control = (f: FormField, segments: Segment[], labelText: string, legend = false): HTMLElement => {
      const id = uid('wz-f');
      const errorId = `${id}-e`;
      const helpId = f.help ? `${id}-h` : null;
      const value = wizard.getValue(step.input, segments);
      const set = (v: unknown) => wizard.setValue(step.input, segments, v);
      const error = h('p', { class: 'wz-field-error', id: errorId, hidden: true });
      const describedBy = [helpId, errorId].filter(Boolean).join(' ');
      let input: HTMLElement;
      let grouped = false;

      if (f.kind === 'choice' && f.widget === 'radio') {
        grouped = true;
        input = h(
          'div',
          { class: 'wz-radios', role: 'radiogroup', 'aria-labelledby': `${id}-l`, 'aria-describedby': describedBy },
          f.choices!.map((c, i) => {
            const radio = h('input', { type: 'radio', name: id, id: `${id}-${i}`, class: 'wz-radio', checked: value === c.value });
            radio.addEventListener('change', () => set(c.value));
            return h('label', { class: 'wz-radio-row', for: `${id}-${i}` }, radio, h('span', null, c.label));
          }),
        );
      } else if (f.kind === 'choice') {
        const select = h('select', { id, class: 'wz-input', 'aria-describedby': describedBy }, h('option', { value: '' }, `${L.choose}…`), f.choices!.map((c, i) => h('option', { value: String(i), selected: value === c.value }, c.label)));
        select.addEventListener('change', () => set(select.value === '' ? null : f.choices![Number(select.value)].value));
        input = select;
      } else if (f.kind === 'boolean') {
        grouped = true;
        input = h(
          'div',
          { class: 'wz-radios wz-radios-inline', role: 'radiogroup', 'aria-labelledby': `${id}-l`, 'aria-describedby': describedBy },
          [true, false].map((b, i) => {
            const radio = h('input', { type: 'radio', name: id, id: `${id}-${i}`, class: 'wz-radio', checked: value === b });
            radio.addEventListener('change', () => set(b));
            return h('label', { class: 'wz-radio-row', for: `${id}-${i}` }, radio, h('span', null, b ? L.yes : L.no));
          }),
        );
      } else if (f.widget === 'textarea') {
        const area = h('textarea', { id, class: 'wz-input wz-textarea', rows: '3', placeholder: f.placeholder, 'aria-describedby': describedBy });
        area.value = value === null || value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value);
        area.addEventListener('input', () => {
          // A field without a type takes JSON (a number, a list, a map) or plain text.
          const text = area.value.trim();
          let parsed: unknown = text;
          if (f.kind === 'any' && text) {
            try {
              parsed = JSON.parse(text);
            } catch {
              parsed = text;
            }
          }
          set(parsed);
        });
        input = area;
      } else {
        const type = f.kind === 'date' || f.widget === 'date' ? 'date' : f.kind === 'time' ? 'time' : f.kind === 'datetime' ? 'datetime-local' : 'text';
        const box = h('input', { id, class: 'wz-input', type, inputmode: f.kind === 'number' ? 'decimal' : null, autocomplete: 'off', placeholder: f.placeholder, 'aria-describedby': describedBy });
        box.value = value === null || value === undefined ? '' : String(value);
        box.addEventListener('input', () => set(box.value));
        input = box;
      }
      errorSlots.push({ label: FormWizard.engineLabel(step.input, segments), el: error, control: grouped ? null : input });
      const label = grouped || legend ? h('span', { class: 'wz-label', id: `${id}-l` }, labelText) : h('label', { class: 'wz-label', for: id, id: `${id}-l` }, labelText);
      return h(
        'div',
        { class: 'wz-field', 'data-field': FormWizard.engineLabel(step.input, segments) },
        label,
        f.unit ? h('div', { class: 'wz-input-unit' }, input, h('span', { class: 'wz-unit' }, f.unit)) : input,
        f.help && h('p', { class: 'wz-field-help', id: helpId }, f.help),
        error,
      );
    };

    const fieldNode = (f: FormField, segments: Segment[], labelText = f.label, top = false): HTMLElement => {
      if (f.list) {
        const items = wizard.getValue(step.input, segments);
        const list = Array.isArray(items) ? items : [];
        const one = { ...f, list: false };
        return h(
          'fieldset',
          { class: 'wz-group wz-list-group', 'data-field': FormWizard.engineLabel(step.input, segments) },
          h('legend', { class: 'wz-label' }, labelText),
          f.help && h('p', { class: 'wz-field-help' }, f.help),
          list.map((_, i) =>
            h(
              'div',
              { class: 'wz-list-item' },
              fieldNode(one, [...segments, i], `${f.kind === 'group' ? L.item : labelText} ${i + 1}`),
              h('button', { type: 'button', class: 'wz-btn wz-btn-ghost wz-btn-sm', 'data-action': 'remove', 'aria-label': `${L.remove}: ${labelText} ${i + 1}`, onClick: () => { redrawWanted = true; wizard.removeItem(step.input, segments, i); } }, icon('cross'), L.remove),
            ),
          ),
          h('button', { type: 'button', class: 'wz-btn wz-btn-sm', 'data-action': 'add', onClick: () => { redrawWanted = true; wizard.addItem(step.input, segments); } }, icon('plus'), `${L.add}: ${labelText}`),
        );
      }
      if (f.kind === 'group') {
        const children = f.children.map((c) => fieldNode(c, [...segments, c.name]));
        if (top) return h('div', { class: 'wz-fields' }, children);
        return h('fieldset', { class: 'wz-group' }, h('legend', { class: 'wz-label' }, labelText), f.help && h('p', { class: 'wz-field-help' }, f.help), h('div', { class: 'wz-fields' }, children));
      }
      return control(f, segments, labelText);
    };

    const go = () => {
      showProblems = true;
      const out = wizard.next();
      if (out.ok) showProblems = false;
      else {
        refreshProblems();
        (root.querySelector<HTMLElement>('[aria-invalid="true"]') ?? root.querySelector<HTMLElement>('.wz-field-error:not([hidden])')?.closest('.wz-field')?.querySelector<HTMLElement>('input') ?? other).focus();
      }
    };
    const form = h('form', { class: 'wz-form', novalidate: true });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      go();
    });
    append(form, [
      other,
      fieldNode(step.root, [], step.root.label, true),
      h('div', { class: 'wz-actions' }, backButton(), h('div', { class: 'wz-actions-right' }, h('button', { type: 'submit', class: 'wz-btn wz-btn-primary', 'data-action': 'next' }, last ? L.showResult : L.next, icon('chevron')))),
    ]);
    const card = h(
      'article',
      { class: 'wz-card wz-step', 'data-step': step.input },
      progress(index, false),
      h(
        'div',
        { class: 'wz-card-body' },
        index === 0 && s?.presentation?.intro ? h('p', { class: 'wz-intro' }, s.presentation.intro) : null,
        h('p', { class: 'wz-kicker' }, `${L.step} ${index + 1} ${L.of} ${steps.length}`),
        h('h2', { class: 'wz-title', tabindex: '-1' }, step.title),
        step.intro ? h('p', { class: 'wz-help' }, step.intro) : null,
        form,
      ),
    );
    refreshProblems();
    return card;
  };

  // ---------------------------------------------------------------- result

  const resultPage = () => {
    refreshProblems = () => {};
    const r = wizard.result();
    const none = r.value === null;
    return h(
      'article',
      { class: `wz-card wz-result wz-tone-${r.tone}`, 'data-result': none ? '' : r.valueText },
      progress(steps.length, true),
      h(
        'div',
        { class: 'wz-card-body' },
        h('p', { class: 'wz-kicker' }, h('span', { class: 'wz-proposed' }, L.proposed), ` ${s?.results?.title ?? r.decision}`),
        h('div', { class: `wz-outcome wz-outcome-${r.tone}` }, h('h2', { class: 'wz-title', tabindex: '-1' }, none ? L.noResult : r.title), h('p', { class: 'wz-next' }, none ? L.noResultMessage : r.message ?? ''), !none && isStructured(r.value) ? valueView(r.value, { none: L.noResult }) : !none && r.title !== r.valueText ? h('p', { class: 'wz-muted' }, `${r.decision}: ${r.valueText}`) : null),
        h('p', { class: 'wz-callout' }, icon('info'), h('span', null, disclaimer)),

        r.problems.length ? h('section', null, h('h3', { class: 'wz-h3' }, L.problems), h('ul', { class: 'wz-list wz-problems' }, r.problems.map((p) => h('li', null, p)))) : null,

        h(
          'section',
          { class: 'wz-reasons' },
          h('h3', { class: 'wz-h3' }, s?.results?.reasonsTitle ?? L.reasons),
          r.reasons.map((reason) =>
            h(
              'div',
              { class: 'wz-reason', 'data-decision': reason.name },
              h('div', { class: 'wz-reason-head' }, h('span', { class: 'wz-reason-label' }, reason.label), h('span', { class: `wz-pill ${reason.valueText ? 'wz-pill-value' : ''}` }, isStructured(reason.json) ? summaryOf(reason.json, { rows: 'rows', values: 'values', none: L.noResult }) : reason.valueText || L.noResult)),
              // the main result is shown in full at the top of the page; the others here
              isStructured(reason.json) && reason.name !== r.decision ? h('div', { class: 'wz-reason-value' }, valueView(reason.json, { none: L.noResult })) : null,
              reason.rules
                ? reason.rules.length
                  ? h(
                      'ul',
                      { class: 'wz-rules' },
                      reason.rules.map((rule) =>
                        h(
                          'li',
                          { class: 'wz-rule' },
                          h('span', { class: 'wz-rule-no' }, `${L.rule} ${rule.number}`),
                          h('span', { class: 'wz-rule-text' }, rule.conditions.length ? rule.conditions.flatMap((c, i) => [i ? ' · ' : '', `${c.label} `, h('code', null, c.test)]) : '—', ' → ', rule.outputs.map((o, i) => [i ? ', ' : '', h('code', null, o)])),
                          rule.notes.length ? h('span', { class: 'wz-muted' }, rule.notes.join(' · ')) : null,
                        ),
                      ),
                    )
                  : h('p', { class: 'wz-muted' }, L.noRule)
                : null,
              reason.problems.map((p) => h('p', { class: 'wz-field-error' }, p)),
            ),
          ),
        ),

        h(
          'section',
          null,
          h('h3', { class: 'wz-h3' }, L.inputs),
          h(
            'div',
            { class: 'wz-summary' },
            r.inputs.map((group, i) =>
              h(
                'div',
                { class: 'wz-summary-group' },
                h('div', { class: 'wz-summary-head' }, h('h4', { class: 'wz-h4' }, group.title), h('button', { type: 'button', class: 'wz-link', 'data-edit': String(i), onClick: () => wizard.goTo(i) }, L.change)),
                h('dl', { class: 'wz-summary-rows' }, group.rows.map((row) => h('div', { class: `wz-summary-row wz-depth-${Math.min(row.depth, 3)}` }, h('dt', null, row.label), h('dd', { class: row.value ? '' : 'wz-muted' }, row.value || (isHeading(group.rows, row) ? '' : L.notGiven))))),
              ),
            ),
          ),
        ),

        h('h3', { class: 'wz-h3' }, L.record),
        exportActions({
          labels: L,
          record: () => formRecord(wizard, { meta: options.meta, date: options.now() }),
          fileName: () => recordFileName(s?.record?.title ?? title, options.now()),
          print: (s?.export?.explicitActions ?? []).includes('print'),
        }),
        h('div', { class: 'wz-actions' }, backButton(), h('span')),
      ),
    );
  };

  const stop = wizard.subscribe(draw);
  redraw();
  return () => {
    stop();
    root.replaceChildren();
  };
}

function isHeading(rows: { depth: number }[], row: { depth: number }): boolean {
  const next = rows[rows.indexOf(row) + 1];
  return !!next && next.depth > row.depth;
}
