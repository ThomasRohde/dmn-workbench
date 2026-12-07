import { parse, stringify } from 'yaml';
import { describe, expect, it } from 'vitest';
import { loadSidecar } from '../src/sidecar';
import { answerTrail, fillQuestionText, questionView } from '../src/view';
import { REPORT_YAML, SCOPE, answerAll, reportSidecar, reportWizard } from './helpers';

const changed = (edit: (d: Record<string, any>) => void) => {
  const data = parse(REPORT_YAML);
  edit(data);
  return loadSidecar(stringify(data));
};
const warningsOf = (edit: (d: Record<string, any>) => void) => changed(edit).problems.filter((p) => p.severity === 'warning').map((p) => [p.path, p.message]);

describe('a question title with {design} and {check}', () => {
  it('has the labels of the design and the check that the question is about', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', ['ARCHIVE-COPY']]);
    const v = questionView(w.sidecar, w.current!, w.previousAnswer);
    expect(v.title).toBe('Can the File export (c1) meet the check “Required columns”?');
    expect(v.names).toEqual({ design: true, check: true });
  });

  it('has the filled title in the answer trail, also for each loop item', () => {
    const w = reportWizard();
    answerAll(w, [...SCOPE, 'file', ['ARCHIVE-COPY'], 'met', 'met', 'met', 'met', 'email', 'none', 'met']);
    const titles = answerTrail(w).map((t) => t.title);
    expect(titles[6]).toBe('Which additional checks apply to the File export (c1)?');
    expect(titles[8]).toBe('Can the File export (c1) meet the check “Delivery window”?');
    expect(titles[13]).toBe('Can the Email with the report attached (c2) meet the check “Required columns”?');
    // A question with no placeholder keeps its title.
    expect(titles[0]).toBe('Does the report need a schedule?');
  });

  it('shows the word for design or check when the model sends none', () => {
    const s = reportSidecar();
    expect(fillQuestionText(s, 'Is the {design} ready for the {check}?', {}, null, null)).toBe('Is the Design ready for the Check?');
    expect(fillQuestionText({ ...s, language: 'da' }, '{check}', {}, null, null)).toBe('Kontrol');
    expect(fillQuestionText(s, 'A {name} stays as it is.', {}, 'c1', 'X')).toBe('A {name} stays as it is.');
  });

  it('the check warns about a name it does not fill, and about a question that may come with no design or check', () => {
    expect(warningsOf((d) => (d.questions['gate-feasibility'].title = 'Can the {kind} meet it?'))).toEqual([
      ['questions.gate-feasibility.title', '"{kind}" is not filled in: a question text can use only {design} and {check}.'],
    ]);
    expect(warningsOf((d) => (d.questions['schedule-needed'].title = 'Does the {design} need a schedule?'))).toEqual([
      ['questions.schedule-needed.title', expect.stringMatching(/^"\{design\}" needs a question that writes to a design/)],
    ]);
    expect(warningsOf((d) => (d.questions['report-checks'].mapLabel = 'Checks of {design}'))).toEqual([]);
    expect(warningsOf((d) => (d.questions['report-checks'].mapLabel = 'Extra checks for {check}'))).toEqual([
      ['questions.report-checks.mapLabel', expect.stringMatching(/^"\{check\}" needs a question that writes an answer for a check/)],
    ]);
  });
});
