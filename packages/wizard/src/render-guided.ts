/**
 * The page of a guided wizard: one question at a time, the trace, the route map and the result.
 * Vanilla DOM. All state lives in the GuidedWizard; this file only draws it.
 */
import { append, disclosure, h, icon } from './dom';
import { exportActions } from './export-ui';
import { guidedRecord, recordFileName } from './record';
import type { GuidedWizard } from './runtime';
import { guidedSubmitContent, newSubmitMemory, submitSettingOf } from './submit';
import { labelsOf, type EngineApi, type EngineModel, type GateState, type WizardMeta } from './types';
import { answerTrail, designViews, questionView, resultView, stagesOf, type DesignView, type QuestionView, type TrailEntry } from './view';

const STATE_ICON: Record<GateState, string> = { met: 'check', mitigated: 'wrench', failed: 'cross', unknown: 'question', waiting: 'clock', skipped: 'dash' };
const ROUTE_SECTIONS = ['scope', 'handover', 'requirements', 'roster'] as const;

export interface GuidedPageOptions {
  meta: WizardMeta;
  now: () => Date;
  /** The engine and the parsed model, for the types and the versions in the Submit message. */
  engine?: EngineApi;
  model?: EngineModel;
}

/** Draws the wizard into `root` and keeps it up to date. Returns a function that stops it. */
export function renderGuided(root: HTMLElement, wizard: GuidedWizard, options: GuidedPageOptions): () => void {
  const s = wizard.sidecar;
  const L = labelsOf(s);
  const submitSetting = submitSettingOf(s);
  const submitMemory = newSubmitMemory();
  // What the user opened or closed stays that way between pages.
  const open = { help: false, trace: window.matchMedia?.('(min-width: 960px)').matches ?? true, map: window.matchMedia?.('(min-width: 960px)').matches ?? true };
  let notice: string | null = null;
  let first = true;

  const act = (fn: () => { ok: boolean; problem?: string } | boolean | void) => {
    notice = null;
    const out = fn();
    if (out && typeof out === 'object' && !out.ok) {
      notice = out.problem ?? L.rejected;
      draw();
    }
  };

  const draw = () => {
    const page = wizard.fatal ? fatalPage() : wizard.atResult ? resultPage() : questionPage();
    const side = wizard.fatal ? null : h('aside', { class: 'wz-side', 'aria-label': L.trace }, tracePanel(), s.routeMap ? mapPanel() : null);
    root.replaceChildren(header(), h('div', { class: 'wz-body' }, h('main', { class: 'wz-main' }, page), side));
    if (!first) root.querySelector<HTMLElement>(notice ? '.wz-alert' : '.wz-title')?.focus({ preventScroll: false });
    first = false;
  };

  // ---------------------------------------------------------------- header

  const header = () =>
    h(
      'header',
      { class: 'wz-top' },
      h('div', { class: 'wz-top-text' }, h('h1', { class: 'wz-app-title' }, s.presentation.title), h('p', { class: 'wz-disclaimer' }, icon('info'), h('span', null, s.presentation.disclaimer))),
      wizard.cursor > 0 && h('button', { type: 'button', class: 'wz-btn wz-btn-ghost wz-restart', 'data-action': 'restart', onClick: () => act(() => wizard.restart()) }, icon('restart'), L.restart),
    );

  const progress = (stageIndex: number, stages: string[], done: boolean) => {
    const label = done ? `${L.result}` : `${L.step} ${stageIndex + 1} ${L.of} ${stages.length}: ${stages[stageIndex]}`;
    return h(
      'div',
      { class: 'wz-progress', role: 'img', 'aria-label': label },
      stages.map((name, i) => h('span', { class: `wz-seg ${done || i < stageIndex ? 'is-done' : i === stageIndex ? 'is-current' : ''}`, title: name })),
    );
  };

  const footer = (...right: (Node | null | false)[]) =>
    h(
      'div',
      { class: 'wz-actions' },
      wizard.canGoBack ? h('button', { type: 'button', class: 'wz-btn', 'data-action': 'back', onClick: () => act(() => wizard.back()) }, icon('back'), s.presentation.back) : h('span'),
      h('div', { class: 'wz-actions-right' }, right),
    );

  // ---------------------------------------------------------------- question page

  const questionPage = () => {
    const step = wizard.current!;
    const v = questionView(s, step, wizard.previousAnswer);
    const about = [v.designLabel && [L.design, v.designLabel], v.gateLabel && [L.check, v.gateLabel]].filter(Boolean) as [string, string][];
    const card = h('article', { class: 'wz-card wz-question', 'data-question': v.key, 'data-candidate': step.result.question!.candidateId, 'data-gate': step.result.question!.gateId });
    append(card, [
      progress(v.stageIndex, v.stages, false),
      h(
        'div',
        { class: 'wz-card-body' },
        wizard.cursor === 0 && h('p', { class: 'wz-intro' }, s.presentation.intro),
        h('p', { class: 'wz-kicker' }, `${v.stage} · ${L.step} ${v.stageIndex + 1} ${L.of} ${v.stages.length}`),
        h('h2', { class: 'wz-title', tabindex: '-1' }, v.title),
        about.length ? h('dl', { class: 'wz-about' }, about.map(([k, val]) => h('div', { class: 'wz-about-item' }, h('dt', null, k), h('dd', null, val)))) : null,

        // 1. Rationale and reference
        h(
          'section',
          { class: 'wz-why' },
          h('h3', { class: 'wz-h3' }, s.presentation.whyTitle),
          h('p', null, v.why.matters),
          h('p', null, v.why.strategy),
          h('p', { class: 'wz-source' }, h('span', { class: 'wz-source-label' }, `${s.presentation.sourceLabel}: `), v.source),
        ),

        // 2. Conditions to answer: the check and its conditions come before the help
        h(
          'section',
          { class: 'wz-before' },
          h('h3', { class: 'wz-h3' }, s.presentation.conditionsTitle),
          v.check && h('p', { class: 'wz-check-text' }, v.check.text),
          v.check?.conditions.length ? h('ul', { class: 'wz-list' }, v.check.conditions.map((c) => h('li', null, c))) : null,
          v.recovery && h('p', { class: 'wz-recovery' }, h('strong', null, `${L.recovery}: `), v.recovery.check),
          h('p', { class: 'wz-help' }, v.help),
        ),

        v.lenses.length
          ? h(
              'section',
              { class: 'wz-lenses' },
              h('h3', { class: 'wz-h3' }, L.lenses),
              h('dl', { class: 'wz-lens-list' }, v.lenses.map((l) => h('div', { class: 'wz-lens' }, h('dt', null, l.label), l.guidance ? h('dd', null, l.guidance) : null))),
            )
          : null,

        notice && h('p', { class: 'wz-alert', role: 'alert', tabindex: '-1' }, notice),
        // 3. The choices
        v.control === 'single' ? singleChoices(v) : multipleChoices(v),
        // 4. Details and evidence
        details(v),
        v.control === 'single' ? footer() : null,
      ),
    ]);
    return card;
  };

  /** Up and Down move between the answers, as in a menu. Tab still works as usual. */
  const arrowKeys = (list: HTMLElement) =>
    list.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const items = [...list.querySelectorAll<HTMLElement>('button.wz-option, input.wz-check')];
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (i < 0) return;
      e.preventDefault();
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    });

  const optionButton = (o: { id: string; label: string; description?: string }, before: boolean) =>
    h(
      'button',
      { type: 'button', class: `wz-option ${before ? 'is-before' : ''}`, 'data-option': o.id, 'aria-current': before ? 'true' : null, onClick: () => act(() => wizard.answer(o.id)) },
      h('span', { class: 'wz-option-text' }, h('span', { class: 'wz-option-label' }, o.label), o.description ? h('span', { class: 'wz-option-desc' }, o.description) : null),
      before && L.kept ? h('span', { class: 'wz-tag' }, L.kept) : null,
      icon('chevron'),
    );

  const singleChoices = (v: QuestionView) => {
    const list = h('div', { class: 'wz-options', role: 'group', 'aria-label': v.title }, v.options.map((o) => optionButton(o, v.previousAnswer === o.id)));
    arrowKeys(list);
    return list;
  };

  const multipleChoices = (v: QuestionView) => {
    const dynamic = v.options.filter((o) => o.source === 'dynamic');
    const fixed = v.options.filter((o) => o.source !== 'dynamic');
    const before = Array.isArray(v.previousAnswer) ? v.previousAnswer : [];
    const confirm = h('button', { type: 'button', class: 'wz-btn wz-btn-primary', 'data-action': 'confirm', disabled: !before.length }, L.confirm, icon('chevron'));
    const boxes = dynamic.map((o) => {
      const input = h('input', { type: 'checkbox', class: 'wz-check', value: o.id, checked: before.includes(o.id) });
      input.addEventListener('change', () => (confirm.disabled = !boxes.some((b) => b.input.checked)));
      return { input, row: h('label', { class: 'wz-option wz-option-check', 'data-option': o.id }, input, h('span', { class: 'wz-option-text' }, h('span', { class: 'wz-option-label' }, o.label), o.description ? h('span', { class: 'wz-option-desc' }, o.description) : null)) };
    });
    confirm.addEventListener('click', () => act(() => wizard.answer(boxes.filter((b) => b.input.checked).map((b) => b.input.value))));
    const list = h(
      'div',
      { class: 'wz-options' },
      h('fieldset', { class: 'wz-fieldset' }, (L.selectHint ? h('legend', { class: 'wz-hint' }, L.selectHint) : null), boxes.map((b) => b.row)),
      fixed.length ? h('div', { class: 'wz-or', role: 'group', 'aria-label': L.or }, h('p', { class: 'wz-or-label' }, h('span', null, L.or)), fixed.map((o) => optionButton(o, v.previousAnswer === o.id))) : null,
    );
    arrowKeys(list);
    return h('div', null, list, footer(confirm));
  };

  const details = (v: QuestionView) => {
    if (!v.consider.length && !v.example && !v.evidence && !v.recovery) return null;
    const body = h(
      'div',
      null,
      v.consider.length ? [h('h4', { class: 'wz-h4' }, L.consider), h('ul', { class: 'wz-list' }, v.consider.map((c) => h('li', null, c)))] : null,
      v.example ? [h('h4', { class: 'wz-h4' }, L.example), h('p', null, v.example)] : null,
      v.evidence ? [h('h4', { class: 'wz-h4' }, L.evidence), h('p', null, v.evidence)] : null,
      v.recovery ? [h('p', null, v.recovery.evidence), h('p', { class: 'wz-source' }, h('span', { class: 'wz-source-label' }, `${s.presentation.sourceLabel}: `), v.recovery.source)] : null,
    );
    return disclosure(s.presentation.helpDisclosure, body, { open: open.help, class: 'wz-details', onToggle: (o) => (open.help = o) });
  };

  // ---------------------------------------------------------------- shared pieces

  const stateChip = (state: GateState, label: string) => h('span', { class: `wz-state wz-state-${state}`, 'data-state': state }, icon(STATE_ICON[state], 14), label);

  const gateList = (d: DesignView) =>
    d.gates.length
      ? h('ul', { class: 'wz-gates' }, d.gates.map((g) => h('li', { class: 'wz-gate', 'data-gate': g.id }, h('span', { class: 'wz-gate-label' }, g.label), stateChip(g.state, g.stateLabel))))
      : L.noChecks ? h('p', { class: 'wz-muted' }, L.noChecks) : null;

  const statusPill = (d: DesignView) => h('span', { class: `wz-pill wz-status-${d.status.toLowerCase()}` }, d.statusLabel);

  const designBadges = (d: DesignView) => [
    d.preferred && h('span', { class: 'wz-pill wz-pill-preferred' }, icon('star', 12), s.routeMap?.preferred ?? L.preferredDesign),
    d.compared && h('span', { class: 'wz-pill wz-pill-compared' }, s.routeMap?.compared ?? 'Compared'),
    d.mitigation && h('span', { class: 'wz-pill wz-pill-mitigation' }, s.routeMap?.mitigation ?? 'Planned change'),
  ];

  // ---------------------------------------------------------------- result page

  const resultPage = () => {
    const r = resultView(wizard)!;
    const stages = stagesOf(s);
    const openItems = new Map<string, { text: string; designs: string[] }>();
    for (const d of r.designs) for (const o of d.openItems) openItems.set(o.code, { text: o.text, designs: [...(openItems.get(o.code)?.designs ?? []), d.label] });

    return h(
      'article',
      { class: 'wz-card wz-result', 'data-result': r.action },
      progress(stages.length, stages, true),
      h(
        'div',
        { class: 'wz-card-body' },
        h('p', { class: 'wz-kicker' }, h('span', { class: 'wz-proposed' }, L.proposed), ` ${L.result}`),
        h('h2', { class: 'wz-title', tabindex: '-1' }, r.title),
        h('p', { class: 'wz-callout' }, icon('info'), h('span', null, `${L.proposedNote} ${s.presentation.disclaimer}`.trim())),

        h('section', null, (L.nextStep ? h('h3', { class: 'wz-h3' }, L.nextStep) : null), h('p', { class: 'wz-next' }, r.next), r.routeActions.length ? h('ul', { class: 'wz-list' }, r.routeActions.map((a) => h('li', null, a))) : null),

        r.basis || r.routeReason
          ? h('section', null, (L.reasons ? h('h3', { class: 'wz-h3' }, L.reasons) : null), r.routeReason && h('p', null, r.routeReason), r.basis && h('p', { 'data-basis': r.basis.code }, r.basis.text))
          : null,

        h(
          'section',
          { class: 'wz-preferred' },
          h('h3', { class: 'wz-h3' }, L.preferredDesign),
          r.preferred
            ? h('p', { 'data-preferred': r.preferred.candidateId }, h('strong', null, r.preferred.label), h('span', { class: 'wz-pill wz-pill-warn' }, s.routeMap?.notApproved ?? L.notAnApproval))
            : L.noPreferred ? h('p', { class: 'wz-muted' }, L.noPreferred) : null,
        ),

        openItems.size
          ? h(
              'section',
              null,
              (L.openItems ? h('h3', { class: 'wz-h3' }, L.openItems) : null),
              h('ul', { class: 'wz-list wz-open-items' }, [...openItems].map(([codeId, o]) => h('li', { 'data-open-item': codeId }, o.text, r.designs.length > 1 ? h('span', { class: 'wz-muted' }, ` (${o.designs.join(', ')})`) : null))),
            )
          : null,

        r.designs.length
          ? h(
              'section',
              null,
              (L.designs ? h('h3', { class: 'wz-h3' }, L.designs) : null),
              h(
                'div',
                { class: 'wz-designs' },
                r.designs.map((d) =>
                  h(
                    'div',
                    { class: `wz-design ${d.compared ? 'is-compared' : ''}`, 'data-design': d.candidateId },
                    h('div', { class: 'wz-design-head' }, h('h4', { class: 'wz-design-title' }, d.label), h('div', { class: 'wz-pills' }, statusPill(d), designBadges(d))),
                    d.blockingReason && h('p', { class: 'wz-blocked' }, d.blockingReason),
                    gateList(d),
                    d.evidence.length
                      ? disclosure(L.evidence, h('ul', { class: 'wz-list' }, d.evidence.map((e) => h('li', null, h('strong', null, `${e.label}: `), e.text))), { class: 'wz-details' })
                      : null,
                  ),
                ),
              ),
            )
          : null,

        r.lenses.length ? h('section', null, h('h3', { class: 'wz-h3' }, L.lenses), h('ul', { class: 'wz-list' }, r.lenses.map((l) => h('li', null, l)))) : null,

        h('h3', { class: 'wz-h3' }, L.record),
        exportActions({
          labels: L,
          record: () => guidedRecord(wizard, { meta: options.meta, date: options.now() }),
          fileName: () => recordFileName(s.presentation.title, options.now()),
          print: (s.export?.explicitActions ?? []).includes('print'),
          ...(submitSetting ? { submit: { setting: submitSetting, content: () => guidedSubmitContent(wizard, { meta: options.meta, date: options.now(), engine: options.engine, model: options.model }), memory: submitMemory, now: options.now } } : {}),
        }),
        footer(),
      ),
    );
  };

  const fatalPage = () =>
    h(
      'article',
      { class: 'wz-card' },
      h('div', { class: 'wz-card-body' }, h('h2', { class: 'wz-title', tabindex: '-1' }, L.modelProblem), h('p', { class: 'wz-alert', role: 'alert' }, wizard.fatal ?? '')),
    );

  // ---------------------------------------------------------------- trace

  const trailItem = (t: TrailEntry) => {
    const about = [t.designLabel, t.gateLabel].filter(Boolean).join(' · ');
    return h(
      'li',
      { class: `wz-trail-item ${t.kept ? 'is-kept' : ''} ${t.index === wizard.cursor ? 'is-here' : ''}` },
      h(
        'button',
        { type: 'button', class: 'wz-trail-button', 'data-trail': String(t.index), title: L.changeAnswer, onClick: () => act(() => wizard.goTo(t.index)) },
        h('span', { class: 'wz-trail-q' }, about ? `${t.mapLabel}: ${about}` : t.title),
        h('span', { class: 'wz-trail-a' }, t.answerLabels.join(', ')),
        t.kept && L.kept ? h('span', { class: 'wz-tag' }, L.kept) : null,
        h('span', { class: 'wz-trail-change' }, L.change),
      ),
    );
  };

  const panel = (key: 'trace' | 'map', title: string, body: HTMLElement) =>
    h('section', { class: `wz-panel wz-panel-${key}` }, disclosure(h('span', { class: 'wz-panel-title' }, title), body, { open: open[key], class: 'wz-panel-disclosure', onToggle: (o) => (open[key] = o) }));

  const tracePanel = () => {
    const trail = answerTrail(wizard);
    const designs = designViews(wizard);
    const title = wizard.atResult ? s.trace?.resultTitle ?? L.trace : s.trace?.inProgressTitle ?? L.trace;
    const body = h(
      'div',
      null,
      (L.answers ? h('h3', { class: 'wz-h4' }, L.answers) : null),
      trail.length ? h('ol', { class: 'wz-trail' }, trail.map(trailItem)) : L.noAnswers ? h('p', { class: 'wz-muted' }, L.noAnswers) : null,
      designs.length
        ? [
            (L.findings ? h('h3', { class: 'wz-h4' }, L.findings) : null),
            designs.map((d) => h('div', { class: 'wz-finding', 'data-design': d.candidateId }, h('div', { class: 'wz-design-head' }, h('span', { class: 'wz-finding-title' }, d.label), statusPill(d)), gateList(d))),
          ]
        : null,
      s.trace?.boundary ? h('p', { class: 'wz-boundary' }, s.trace.boundary) : null,
    );
    return panel('trace', title, body);
  };

  // ---------------------------------------------------------------- route map

  const mapPanel = () => {
    const m = s.routeMap!;
    const trail = answerTrail(wizard).filter((t) => !t.kept);
    const designs = designViews(wizard);
    const step = wizard.current!;
    const q = step.result.question;
    const def = q ? s.questions[q.key] : null;
    const here: string = !q ? 'result' : q.candidateId || def!.bind.op === 'addCandidate' ? 'designs' : def!.mapSection ?? 'scope';
    const hereTag = () => h('span', { class: 'wz-pill wz-pill-here' }, m.here);

    const node = (key: (typeof ROUTE_SECTIONS)[number]) => {
      const answers = trail.filter((t) => t.mapSection === key);
      const state = here === key ? 'is-here' : answers.length ? 'is-done' : '';
      return h(
        'li',
        { class: `wz-node ${state}`, 'data-node': key },
        h('div', { class: 'wz-node-head' }, h('span', { class: 'wz-node-label' }, m.nodes[key]), here === key ? hereTag() : null),
        answers.length ? h('ul', { class: 'wz-node-answers' }, answers.map((t) => h('li', null, h('span', { class: 'wz-muted' }, `${t.mapLabel}: `), t.answerLabels.join(', ')))) : null,
      );
    };

    // Only the designs the model offers for comparison are connected to the comparison node.
    const firstCompared = designs.findIndex((d) => d.compared);
    const designRow = (d: DesignView, i: number) => {
      const rail = firstCompared < 0 || i < firstCompared ? 'none' : i === firstCompared ? 'start' : d.compared ? 'join' : 'pass';
      const current = q?.candidateId === d.candidateId;
      return h(
        'li',
        { class: `wz-map-design ${d.compared ? 'is-compared' : ''} ${d.status === 'BLOCKED' || d.finding.failedGates.length ? 'is-stopped' : ''}`, 'data-design': d.candidateId, 'data-connected': String(d.compared) },
        h(
          'div',
          { class: 'wz-map-card' },
          h('div', { class: 'wz-design-head' }, h('span', { class: 'wz-finding-title' }, d.label), current ? hereTag() : null),
          h('div', { class: 'wz-pills' }, statusPill(d), designBadges(d)),
          d.gates.length ? h('ul', { class: 'wz-dots', 'aria-label': L.checks }, d.gates.map((g) => h('li', { class: `wz-dot wz-state-${g.state}`, title: `${g.label}: ${g.stateLabel}` }, icon(STATE_ICON[g.state], 12), h('span', { class: 'wz-sr' }, `${g.label}: ${g.stateLabel}`)))) : null,
        ),
        h('span', { class: `wz-rail wz-rail-${rail}`, 'aria-hidden': 'true' }),
      );
    };

    const preferred = designs.find((d) => d.preferred);
    const compared = designs.filter((d) => d.compared);
    const preference = trail.filter((t) => t.mapSection === 'comparison');
    const body = h(
      'div',
      null,
      h(
        'ol',
        { class: 'wz-map' },
        ROUTE_SECTIONS.map(node),
        h(
          'li',
          { class: `wz-node ${here === 'designs' ? 'is-here' : designs.length ? 'is-done' : ''}`, 'data-node': 'designs' },
          h('div', { class: 'wz-node-head' }, h('span', { class: 'wz-node-label' }, m.nodes.designs), here === 'designs' && !q?.candidateId ? hereTag() : null),
          designs.length ? h('ul', { class: 'wz-map-designs' }, designs.map(designRow)) : h('p', { class: 'wz-muted wz-map-empty' }, m.empty),
        ),
        h(
          'li',
          { class: `wz-node wz-node-comparison ${here === 'comparison' ? 'is-here' : compared.length > 1 || preferred ? 'is-done' : ''} ${firstCompared >= 0 ? 'has-rail' : ''}`, 'data-node': 'comparison' },
          h('div', { class: 'wz-node-head' }, h('span', { class: 'wz-node-label' }, m.nodes.comparison), here === 'comparison' ? hereTag() : null),
          compared.length ? h('p', { class: 'wz-node-text' }, h('span', { class: 'wz-muted' }, `${m.compared}: `), compared.map((d) => d.label).join(', ')) : null,
          preference.map((t) => h('p', { class: 'wz-node-text' }, h('span', { class: 'wz-muted' }, `${t.mapLabel}: `), t.answerLabels.join(', '))),
          preferred ? h('p', { class: 'wz-node-text' }, h('span', { class: 'wz-pill wz-pill-preferred' }, icon('star', 12), `${m.preferred}: ${preferred.label}`), ' ', h('span', { class: 'wz-pill wz-pill-warn' }, m.notApproved)) : null,
        ),
      ),
      h('p', { class: 'wz-boundary' }, m.boundary),
    );
    return panel('map', m.title, body);
  };

  const stop = wizard.subscribe(draw);
  draw();
  return () => {
    stop();
    root.replaceChildren();
  };
}
