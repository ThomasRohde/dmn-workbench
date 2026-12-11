// The icons in the nodes of the Map (node-icons.ts), and the filters of Go to.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as engine from '../src/engine';
import type { DmnModel } from '../src/engine';
import { NODE_ICON_PATHS, nodeIcon, nodeIconPlace, typeIconOf } from '../src/node-icons';
import { groupOf } from '../src/components/GoTo';

const sample = (name: string) => readFileSync(new URL('../samples/' + name, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const parse = (xml: string) => engine.parseDmn(xml).model as DmnModel;
const byName = (m: DmnModel, name: string) => m.drgElements.find(e => e.name === name)!;

describe('the icon of a node', () => {
  it('shows the kind of logic of a decision and of a business knowledge model', () => {
    const loan = parse(sample('loan-pre-approval.dmn'));
    expect(nodeIcon(loan, byName(loan, 'Credit risk category'))).toEqual({ name: 'table', title: 'Decision table, 4 rules' });
    expect(nodeIcon(loan, byName(loan, 'Pre-approval'))).toEqual({ name: 'feel', title: 'FEEL expression' });
    expect(nodeIcon(loan, byName(loan, 'Monthly instalment'))?.name).toBe('feel');
    const basket = parse(sample('basket-check.dmn'));
    expect(['Line totals', 'Large lines', 'Has a free line', 'Each line is small', 'Shipping'].map(n => nodeIcon(basket, byName(basket, n))?.name)).toEqual(['loop', 'filter', 'some', 'every', 'conditional']);
    expect(nodeIcon(basket, byName(basket, 'Shipping'))?.title).toBe('Boxed if');
  });
  it('shows a decision with no logic, a knowledge source, and no icon for a decision service', () => {
    const loan = parse(sample('loan-pre-approval.dmn'));
    const d = byName(loan, 'Pre-approval');
    expect(nodeIcon(loan, { ...d, expression: undefined } as typeof d)).toEqual({ name: 'empty', title: 'No logic yet' });
    const source = loan.drgElements.find(e => e.kind === 'knowledgeSource')!;
    expect(nodeIcon(loan, source)).toEqual({ name: 'document', title: 'Knowledge source' });
    expect(nodeIcon(loan, { kind: 'decisionService', id: 's', name: 'S' } as never)).toBeNull();
  });
  it('shows the kind of the data type of an input: aliases are followed, a list and a structure have their own icon', () => {
    const loan = parse(sample('loan-pre-approval.dmn'));
    expect(typeIconOf(loan, 'number')).toEqual({ icon: 'number', text: 'number' });
    expect(typeIconOf(loan, 'date and time').icon).toBe('date');
    expect(typeIconOf(loan, 'days and time duration').icon).toBe('duration');
    expect(typeIconOf(loan, 'tLoan')).toEqual({ icon: 'structure', text: 'a structure' });
    expect(typeIconOf(loan, undefined)).toEqual({ icon: 'any', text: 'any value' });
    expect(typeIconOf(loan, 'tNotThere')).toEqual({ icon: 'any', text: 'tNotThere' });
    const basket = parse(sample('basket-check.dmn'));
    expect(nodeIcon(basket, byName(basket, 'Basket'))).toEqual({ name: 'list', title: 'Data type: tLines (a list)' });
    loan.itemDefinitions.push({ name: 'tRisk', typeRef: 'string', isCollection: false, components: [] } as never);
    expect(typeIconOf(loan, 'tRisk')).toEqual({ icon: 'text', text: 'string' });
    // a type with the name of a key of every object is a type of the model, not a key of the list of built-in types
    loan.itemDefinitions.push({ name: 'constructor', typeRef: 'number', isCollection: false, components: [] } as never);
    expect(typeIconOf(loan, 'constructor')).toEqual({ icon: 'number', text: 'number' });
    expect(typeIconOf(loan, 'toString')).toEqual({ icon: 'any', text: 'toString' });
    const input = loan.drgElements.find(e => e.kind === 'inputData')!;
    const icon = nodeIcon(loan, { ...input, variable: { ...(input as { variable?: object }).variable, typeRef: 'constructor' } } as typeof input);
    expect(icon && NODE_ICON_PATHS[icon.name]).toBeTruthy();
  });
  it('has path data for each icon, inside the box of 16 by 16', () => {
    for (const [name, paths] of Object.entries(NODE_ICON_PATHS)) {
      expect(paths.length, name).toBeGreaterThan(0);
      for (const d of paths) for (const n of d.match(/-?\d*\.?\d+/g) ?? []) expect(Math.abs(Number(n)), `${name}: ${d}`).toBeLessThanOrEqual(16);
    }
  });
  it('goes lower in an imported node, under the mark "imported", and is smaller in an input', () => {
    expect(nodeIconPlace('decision', 52)).toEqual({ x: 7, y: 7, scale: 1 });
    expect(nodeIconPlace('decision', 52, true).y).toBeGreaterThan(8);
    expect(nodeIconPlace('inputData', 40)).toEqual({ x: 10, y: 13, scale: 0.875 });
  });
});

describe('the filters of Go to', () => {
  it('puts each item in one filter', () => {
    expect(groupOf({ key: 'd1', kind: 'decision' })).toBe('decision');
    expect(groupOf({ key: 's1', kind: 'decisionService' })).toBe('decision');
    expect(groupOf({ key: 'i1', kind: 'inputData' })).toBe('input');
    expect(groupOf({ key: 'b1', kind: 'bkm' })).toBe('knowledge');
    expect(groupOf({ key: 'k1', kind: 'knowledgeSource' })).toBe('knowledge');
    expect(groupOf({ key: 'type:tLoan', kind: 'type' })).toBe('type');
    expect(groupOf({ key: 'case:0', kind: 'case' })).toBe('case');
    expect(groupOf({ key: 'file:a.dmn', kind: 'file' })).toBe('file');
    expect(groupOf({ key: 'cmd:new', kind: 'command' })).toBe('file');
    expect(groupOf({ key: 'copilot:explain', kind: 'copilot' })).toBe('assistant');
    expect(groupOf({ key: 'help:feel', kind: 'command' })).toBe('help');
    expect(groupOf({ key: 'cmd:helpview', kind: 'command' })).toBe('help');
    expect(groupOf({ key: 'cmd:save', kind: 'command' })).toBe('command');
  });
});
