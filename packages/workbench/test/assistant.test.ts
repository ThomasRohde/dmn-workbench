/**
 * The page follows the kind of assistant of its host. Only with `copilot` does it show the word Copilot.
 * The browser test (smoke-neutral.mjs) checks the whole page. This test checks the parts that are plain data.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { assistantKind, hasChat, proposalFrom, setAssistantKind, who, Who } from '../src/assistant';
import { shortcuts } from '../src/components/Dialogs';
import { helpSections } from '../src/help/sections';

afterEach(() => setAssistantKind('copilot'));

describe('the kind of assistant', () => {
  it('is copilot when the host says nothing, or says something that is not known', () => {
    for (const value of [undefined, null, '', 'copilot', 'other', 3]) { setAssistantKind(value); expect(assistantKind()).toBe('copilot'); }
    expect(hasChat()).toBe(true);
    expect([who(), Who(), proposalFrom()]).toEqual(['Copilot', 'Copilot', 'Proposal from Copilot']);
  });
  it.each(['mcp', 'none'])('%s: the page sends no requests and uses neutral words', kind => {
    setAssistantKind(kind);
    expect(assistantKind()).toBe(kind);
    expect(hasChat()).toBe(false);
    expect([who(), Who(), proposalFrom()]).toEqual(['the assistant', 'The assistant', 'Proposal from an assistant']);
  });
});

describe('Help and the shortcuts', () => {
  const texts = () => JSON.stringify([helpSections().map(section => [section.id, section.title, section.about, section.subs]), shortcuts()]);
  it('with Copilot: the Copilot section and the request key', () => {
    expect(helpSections().map(section => section.id)).toContain('copilot');
    expect(shortcuts().flatMap(group => group.keys.map(([key]) => key))).toContain('Ctrl|I');
  });
  it.each(['mcp', 'none'])('%s: the section Assistants in the same place, no request key, and no word Copilot', kind => {
    setAssistantKind('copilot');
    const before = helpSections().map(section => section.id);
    setAssistantKind(kind);
    expect(helpSections().map(section => section.id)).toEqual(before.map(id => (id === 'copilot' ? 'assistant' : id)));
    expect(shortcuts().flatMap(group => group.keys.map(([key]) => key))).not.toContain('Ctrl|I');
    expect(texts()).not.toMatch(/copilot/i);
  });
});
