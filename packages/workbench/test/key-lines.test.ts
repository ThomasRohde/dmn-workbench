/** The lines of one key of the sidecar: the Wizard view marks them for a picked part, and a request gets them. */
import { describe, expect, it } from 'vitest';
import { keyLines, keyMap, numberedLines, sidecarPathArg } from '../src/wizard/key-lines';

const TEXT = [
  'schemaVersion: 1',            // 1
  'questions:',                  // 2
  '  amount:',                   // 3
  '    title: How much?',        // 4
  '    help: >-',                // 5
  '      The amount in EUR,',    // 6
  '      without fees.',         // 7
  '    choices:',                // 8
  '      low: { label: Low }',   // 9
  '      "high.value": High',    // 10
  '',                            // 11
  'steps:',                      // 12
  '  - title: First',            // 13
  '    fields:',                 // 14
  '      age: { label: Age }',   // 15
  '  - title: Second',           // 16
].join('\n');

describe('keyLines', () => {
  it('gives the lines of a key with its whole value', () => {
    expect(keyLines(TEXT, 'questions.amount.help')).toEqual({ path: 'questions.amount.help', exact: true, from: 5, to: 7 });
    expect(keyLines(TEXT, 'questions.amount')).toEqual({ path: 'questions.amount', exact: true, from: 3, to: 10, map: true });
    expect(keyLines(TEXT, 'questions.amount.title')).toMatchObject({ from: 4, to: 4, exact: true });
  });
  it('finds list places and keys with a dot', () => {
    expect(keyLines(TEXT, 'steps[1]')).toMatchObject({ from: 16, to: 16, exact: true });
    expect(keyLines(TEXT, 'steps[0].fields.age.label')).toMatchObject({ from: 15, to: 15, exact: true });
    expect(keyLines(TEXT, 'questions.amount.choices.high.value')).toMatchObject({ path: 'questions.amount.choices.high.value', from: 10, exact: true });
  });
  it('gives the nearest key around a key that the text does not have', () => {
    expect(keyLines(TEXT, 'questions.amount.why.matters')).toEqual({ path: 'questions.amount', exact: false, from: 3, to: 10 });
    expect(keyLines(TEXT, 'labels.back')).toBeNull();
    expect(keyLines('a: [', 'a')).toBeNull();
  });
  it('numbers the lines', () => {
    expect(numberedLines(TEXT, 4, 5)).toEqual(['    4      title: How much?', '    5      help: >-']);
    expect(numberedLines(TEXT, 1, 16, 2)).toEqual(['    1  schemaVersion: 1', '    2  questions:', '      (14 more lines)']);
  });
});

describe('keyMap', () => {
  it('lists the keys of two levels with their lines', () => {
    expect(keyMap(TEXT)).toEqual({
      keys: [
        { path: 'schemaVersion', from: 1, to: 1 },
        { path: 'questions', from: 2, to: 10 },
        { path: 'questions.amount', from: 3, to: 10 },
        { path: 'steps', from: 12, to: 16 },
        { path: 'steps[0]', from: 13, to: 15 },
        { path: 'steps[1]', from: 16, to: 16 },
      ],
      more: 0,
    });
  });
  it('stops at the most keys and counts the rest', () => {
    expect(keyMap(TEXT, 3, 4)).toMatchObject({ keys: { length: 4 }, more: 8 });
  });
  it('gives null for a text that is not YAML', () => {
    expect(keyMap('a: [1, 2')).toBeNull();
  });
});

describe('sidecarPathArg', () => {
  it('gives the path of a field text as a list when the key of the field has a dot', () => {
    expect(sidecarPathArg('steps[0].fields.address.city.label')).toEqual(['steps', 0, 'fields', 'address.city', 'label']);
    expect(sidecarPathArg('steps[2].fields.Fleet.vehicles.kind.help')).toEqual(['steps', 2, 'fields', 'Fleet.vehicles.kind', 'help']);
    expect(sidecarPathArg('steps[0].fields.age.label')).toBe('steps[0].fields.age.label');
    expect(sidecarPathArg('labels.back')).toBe('labels.back');
  });
  it('keeps the field, choices and the key of an answer apart', () => {
    expect(sidecarPathArg('steps[0].fields.business impact.choices.Critical.label')).toEqual(['steps', 0, 'fields', 'business impact', 'choices', 'Critical', 'label']);
    expect(sidecarPathArg('steps[1].fields.employment.choices.Self-employed.tip')).toEqual(['steps', 1, 'fields', 'employment', 'choices', 'Self-employed', 'tip']);
    expect(sidecarPathArg('steps[0].fields.cover.choices.third party')).toEqual(['steps', 0, 'fields', 'cover', 'choices', 'third party']);
    expect(sidecarPathArg('steps[2].fields.Fleet.vehicles.kind.choices.van.description')).toEqual(['steps', 2, 'fields', 'Fleet.vehicles.kind', 'choices', 'van', 'description']);
    expect(sidecarPathArg('steps[0].fields.rate.choices.0.5.label')).toEqual(['steps', 0, 'fields', 'rate', 'choices', '0.5', 'label']);
  });
});
