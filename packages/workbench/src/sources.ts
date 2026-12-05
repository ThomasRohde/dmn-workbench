/**
 * The source of a rule or of an element as data (since version 1.1).
 *
 * The mark in text stays the truth, as "What is stable" says: "Art. 16(b): ..." at the start of the note of a
 * rule, and a line "Source: ..." in a description. The data adds what text cannot hold: the document (a
 * knowledge source of the model), a web address, a quote, and more than one source.
 *
 * The data is in the `extensionElements` of the decision or the BKM, also for the rules of its table (a rule is
 * named by its id). So a workbench of version 1.0, which keeps the extension elements of an element, does not
 * lose it on a save.
 *
 *   <extensionElements>
 *     <dmnwb:sources>
 *       <dmnwb:source clause="Art. 10 to 18" document="#ks_1"/>
 *       <dmnwb:source rule="rule_ab12" clause="Art. 16(b)" document="#ks_1" href="https://...">
 *         <dmnwb:quote>the amount does not exceed EUR 30</dmnwb:quote>
 *       </dmnwb:source>
 *     </dmnwb:sources>
 *   </extensionElements>
 *
 * A knowledge source has its web address in the standard attribute `locationURI`, and its version in
 * `<dmnwb:document version="..."/>` in its own extension elements.
 *
 * When the text and the data do not say the same clause, the text wins: the data is not used (and not removed).
 */
import type { DecisionTable, DmnModel, DrgElement, XmlElement } from './engine';
import { exprOf, uid } from './model-ops';

/** The namespace of the extension elements of DMN Workbench. It does not change in version 1.x. */
export const WB_NAMESPACE = 'https://thomasrohde.github.io/dmn-workbench/ns/1';
const PREFIX = 'dmnwb';

/** One source. `clause` is the reference that the text mark has too. `document` is the id of a knowledge source. */
export interface SourceRef { clause: string; document?: string; href?: string; quote?: string }
export interface SourceData { element: SourceRef[]; rules: Record<string, SourceRef[]> }

type Owner = { extensionElements?: XmlElement };
type Node = XmlElement['children'][number];
const isEl = (n: Node): n is XmlElement => typeof (n as XmlElement).name === 'string';
const local = (name: string) => name.slice(name.indexOf(':') + 1);
const prefixOf = (name: string) => (name.includes(':') ? name.slice(0, name.indexOf(':')) : '');
const textOf = (e: XmlElement) => e.children.map(c => ('text' in c ? c.text : '')).join('').trim();

/** Is this element in the namespace of the workbench? The prefix is declared on the root element or on the element itself. */
function ours(model: DmnModel, e: XmlElement, inherited?: string): boolean {
  const p = prefixOf(e.name);
  const uri = e.attributes[p ? `xmlns:${p}` : 'xmlns'] ?? inherited ?? (p ? model.namespaces?.[p] : undefined);
  return uri === WB_NAMESPACE;
}
function block(model: DmnModel, owner: Owner, name: string): XmlElement | undefined {
  return owner.extensionElements?.children.filter(isEl).find(c => local(c.name) === name && ours(model, c));
}
// A "Source:" line is read without its last full stop or semicolon, so a clause is compared without it too ("Art. 10.").
const norm = (s: string) => s.replace(/\s+/g, ' ').trim().replace(/[.;]$/, '').toLowerCase();
/** A clause must fit the text mark: one line, no colon, at most 60 characters. */
export function clauseProblem(clause: string): string | null {
  const c = clause.replace(/\s+/g, ' ').trim();
  if (!c) return 'A source needs a clause, for example "Art. 16(b)".';
  if (c.length > 60) return `The clause "${c.slice(0, 30)}…" is longer than 60 characters. Give the short reference, and put the text in "quote".`;
  if (c.includes(':')) return `The clause "${c}" has a colon. The text mark ends at the first colon, so a clause cannot have one.`;
  return null;
}

function readRef(e: XmlElement): SourceRef | null {
  const a = e.attributes;
  const clause = (a.clause ?? '').trim();
  if (!clause) return null;
  const quote = e.children.filter(isEl).find(c => local(c.name) === 'quote');
  const q = quote ? textOf(quote) : '';
  return { clause, ...(a.document ? { document: a.document.replace(/^#/, '') } : {}), ...(a.href ? { href: a.href } : {}), ...(q ? { quote: q } : {}) };
}

/** The source data of a decision or a BKM, as it is in the file. Data for a rule that is gone is left out. */
export function readSources(model: DmnModel, el: Owner): SourceData {
  const out: SourceData = { element: [], rules: {} };
  const b = block(model, el, 'sources');
  if (!b) return out;
  const scope = b.attributes[`xmlns:${prefixOf(b.name)}`];
  for (const c of b.children.filter(isEl)) {
    if (local(c.name) !== 'source' || !ours(model, c, scope)) continue;
    const ref = readRef(c);
    if (!ref) continue;
    const rule = c.attributes.rule;
    if (rule) (out.rules[rule] ??= []).push(ref); else out.element.push(ref);
  }
  return out;
}

function prefixFor(model: DmnModel): string {
  model.namespaces ??= {};
  const have = Object.keys(model.namespaces).find(p => model.namespaces[p] === WB_NAMESPACE);
  if (have) return have;
  let p = PREFIX;
  for (let n = 2; p in model.namespaces; n++) p = PREFIX + n;
  model.namespaces[p] = WB_NAMESPACE;
  return p;
}
function setBlock(model: DmnModel, owner: Owner, name: string, make: ((prefix: string) => XmlElement) | null) {
  const old = block(model, owner, name);
  const kids = (owner.extensionElements?.children ?? []).filter(c => c !== old);
  // the namespace is declared only when there is something to write
  const made = make ? make(prefixFor(model)) : null;
  if (made) kids.push(made);
  if (!kids.some(isEl)) { delete owner.extensionElements; return; }
  owner.extensionElements = { name: owner.extensionElements?.name ?? 'extensionElements', attributes: owner.extensionElements?.attributes ?? {}, children: kids };
}

/** Writes the source data of a decision or a BKM. Other extension elements stay as they are. Empty data removes the block. */
export function writeSources(model: DmnModel, el: Owner, data: SourceData) {
  const rows: { rule?: string; ref: SourceRef }[] = [...data.element.map(ref => ({ ref })), ...Object.entries(data.rules).flatMap(([rule, refs]) => refs.map(ref => ({ rule, ref })))];
  setBlock(model, el, 'sources', !rows.length ? null : p => ({
    name: `${p}:sources`, attributes: {},
    children: rows.map(({ rule, ref }) => ({
      name: `${p}:source`,
      attributes: { ...(rule ? { rule } : {}), clause: ref.clause, ...(ref.document ? { document: '#' + ref.document } : {}), ...(ref.href ? { href: ref.href } : {}) },
      children: ref.quote ? [{ name: `${p}:quote`, attributes: {}, children: [{ text: ref.quote }] }] : [],
    })),
  }));
}

/** The version of the document that a knowledge source stands for, for example "consolidated text of 25 July 2023". */
export function documentVersion(model: DmnModel, ks: Owner): string | undefined {
  return block(model, ks, 'document')?.attributes.version || undefined;
}
export function setDocumentVersion(model: DmnModel, ks: Owner, version: string | undefined) {
  const v = (version ?? '').trim();
  setBlock(model, ks, 'document', v ? p => ({ name: `${p}:document`, attributes: { version: v }, children: [] }) : null);
}

// ------------------------------------------------------------------ the text marks

const clean = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
export const isAssumption = (note: string) => /^assumption\b\s*:/i.test(note.trim());
/** The reference at the start of a note: the text up to the first colon, when it is short enough to be a reference. */
export function sourceOfNote(note: string): string | undefined {
  const text = clean(note);
  if (!text || isAssumption(text)) return undefined;
  const m = /^([^:]{1,60}):(?!\/\/)/.exec(text);
  return m ? m[1].trim() || undefined : undefined;
}
/** "Source: ..." in a description or a note: the text up to the end of the line. */
export function sourcesInText(text: string | undefined): string[] {
  const out: string[] = [];
  for (const m of (text ?? '').matchAll(/\bsources?\s*:\s*([^\n]+)/gi)) { const s = clean(m[1]).replace(/[.;]$/, ''); if (s) out.push(s); }
  return out;
}
/** The text mark for a list of sources: the clauses with a comma between them. */
export const markOf = (refs: SourceRef[]) => refs.map(r => clean(r.clause)).join(', ');

// ------------------------------------------------------------------ what a reader sees: the text and the data as one

/** A source with the name and the address of its document. */
export interface SourceDetail { clause: string; document?: string; documentVersion?: string; href?: string; quote?: string }

function detail(model: DmnModel, ref: SourceRef): SourceDetail {
  const ks = ref.document ? model.drgElements.find(e => e.id === ref.document && e.kind === 'knowledgeSource') : undefined;
  const version = ks ? documentVersion(model, ks) : undefined;
  const href = ref.href ?? (ks?.kind === 'knowledgeSource' ? ks.locationURI : undefined);
  return { clause: ref.clause, ...(ks ? { document: ks.name } : {}), ...(version ? { documentVersion: version } : {}), ...(href ? { href } : {}), ...(ref.quote ? { quote: ref.quote } : {}) };
}

/**
 * The sources of a rule. The text mark of the note decides: the data is used only when its clauses are the
 * clauses of the mark. `ignored` is true when the rule has data that the text does not agree with.
 */
export function ruleSources(model: DmnModel, el: DrgElement, rule: DecisionTable['rules'][number], data = readSources(model, el)): { mark?: string; sources: SourceDetail[]; ignored: boolean } {
  const note = clean(rule.annotationEntries.filter(Boolean).join('; '));
  const mark = sourceOfNote(note);
  const refs = (rule.id && data.rules[rule.id]) || [];
  if (!refs.length) return { mark, sources: mark ? [{ clause: mark }] : [], ignored: false };
  if (!mark || norm(markOf(refs)) !== norm(mark)) return { mark, sources: mark ? [{ clause: mark }] : [], ignored: true };
  return { mark, sources: refs.map(r => detail(model, r)), ignored: false };
}

/** The sources of an element: each "Source:" line of its description, with the data of the same clause when there is one. */
export function elementSources(model: DmnModel, el: DrgElement, data = readSources(model, el)): { sources: SourceDetail[]; ignored: boolean } {
  const marks = sourcesInText(el.description);
  const used = new Set<SourceRef>();
  const sources = marks.map(mark => {
    const ref = data.element.find(r => !used.has(r) && norm(r.clause) === norm(mark));
    if (ref) used.add(ref);
    return ref ? detail(model, ref) : { clause: mark };
  });
  return { sources, ignored: data.element.some(r => !used.has(r)) };
}

/** The sources of a rule as an editor starts with them: the data when the text agrees with it, else the mark alone. */
export function editableRuleSources(model: DmnModel, el: DrgElement, rule: DecisionTable['rules'][number]): SourceRef[] {
  const mark = sourceOfNote(clean(rule.annotationEntries.filter(Boolean).join('; ')));
  const refs = (rule.id && readSources(model, el).rules[rule.id]) || [];
  if (refs.length && mark && norm(markOf(refs)) === norm(mark)) return refs.map(r => ({ ...r }));
  return mark ? [{ clause: mark }] : [];
}
/** The sources of an element as an editor starts with them: each "Source:" line of the description, with its data. */
export function editableElementSources(model: DmnModel, el: DrgElement): SourceRef[] {
  const data = readSources(model, el);
  const used = new Set<SourceRef>();
  return sourcesInText(el.description).map(mark => {
    const ref = data.element.find(r => !used.has(r) && norm(r.clause) === norm(mark));
    if (ref) used.add(ref);
    return ref ? { ...ref } : { clause: mark };
  });
}

// ------------------------------------------------------------------ changes: the text and the data are written together

/** Finds a knowledge source by name or id. `create` adds one with that name. */
export function documentId(model: DmnModel, nameOrId: string | undefined): string | undefined {
  if (!nameOrId) return undefined;
  const key = String(nameOrId).replace(/^#/, '');
  const ks = model.drgElements.find(e => e.kind === 'knowledgeSource' && (e.id === key || e.name === key || e.name.toLowerCase() === key.toLowerCase()));
  if (!ks) throw new Error(`There is no knowledge source with the name "${nameOrId}" in the model. Add it first: add_element with "kind": "knowledgeSource".`);
  return ks.id;
}

/** Reads what an operation gives as `source` or `sources`: a text (the clause), one object, or a list. */
export function refsFrom(model: DmnModel, given: unknown): SourceRef[] {
  const list = given === undefined || given === null || given === '' ? [] : Array.isArray(given) ? given : [given];
  return list.map((g): SourceRef => {
    const o = typeof g === 'string' ? { clause: g } : (g as Record<string, unknown>);
    if (!o || typeof o !== 'object') throw new Error('A source is a text (the clause) or an object with "clause" and, optional, "document", "href" and "quote".');
    const unknown = Object.keys(o).filter(k => !['clause', 'document', 'href', 'quote'].includes(k));
    if (unknown.length) throw new Error(`A source does not know the field${unknown.length > 1 ? 's' : ''} ${unknown.map(k => `"${k}"`).join(', ')}. Its fields are: clause, document, href, quote.`);
    const clause = clean(String(o.clause ?? ''));
    const problem = clauseProblem(clause);
    if (problem) throw new Error(problem);
    const href = o.href ? String(o.href).trim() : '';
    if (href && !/^https?:\/\//i.test(href)) throw new Error(`The address "${href}" of a source must start with http:// or https://.`);
    const document = documentId(model, o.document as string | undefined);
    const quote = o.quote ? String(o.quote).trim() : '';
    return { clause, ...(document ? { document } : {}), ...(href ? { href } : {}), ...(quote ? { quote } : {}) };
  });
}

/** Does this list say more than the text mark can hold? If not, the text alone is enough and no data is written. */
const needsData = (refs: SourceRef[]) => refs.some(r => r.document || r.href || r.quote);

/** Sets the sources of a rule: the mark at the start of its note, and the data. An empty list removes the two. */
export function setRuleSources(model: DmnModel, el: DrgElement, ruleIndex: number, refs: SourceRef[]) {
  const t = exprOf(el);
  if (t?.kind !== 'decisionTable') throw new Error(`"${el.name}" is not a decision table.`);
  const rule = t.rules[ruleIndex];
  if (!rule) throw new Error(`Rule ${ruleIndex + 1} does not exist. The table has ${t.rules.length} rules.`);
  if (!t.annotations.length) { t.annotations.push({ name: 'Note' }); for (const r of t.rules) r.annotationEntries.push(''); }
  const at = Math.max(0, rule.annotationEntries.findIndex(Boolean));
  const note = rule.annotationEntries[at] ?? '';
  if (refs.length && isAssumption(note)) throw new Error(`Rule ${ruleIndex + 1} of "${el.name}" is marked as an assumption ("Assumption:"). An assumption has no source: change the note first.`);
  const old = sourceOfNote(note);
  // the text after the old mark stays
  const rest = old ? note.replace(/^\s*[^:]{1,60}:\s*/, '') : note.trim();
  const mark = markOf(refs);
  if (mark.length > 60) throw new Error(`The clauses of rule ${ruleIndex + 1} are longer than 60 characters together ("${mark.slice(0, 30)}…"). Give shorter references.`);
  rule.annotationEntries[at] = refs.length ? `${mark}:${rest ? ' ' + rest : ''}` : rest;
  const data = readSources(model, el);
  if (!rule.id) rule.id = uid('rule');
  // data of rules that are gone is dropped on each write
  const live = new Set(t.rules.map(r => r.id));
  for (const id of Object.keys(data.rules)) if (!live.has(id)) delete data.rules[id];
  if (refs.length && needsData(refs)) data.rules[rule.id] = refs; else delete data.rules[rule.id];
  writeSources(model, el, data);
}

/**
 * Sets the sources of an element: one line "Source: ..." for each in its description, and the data.
 * With `all`, the list is the whole truth: each "Source:" line that is not in it goes (the editor of the workbench).
 */
export function setElementSources(model: DmnModel, el: DrgElement, refs: SourceRef[], all = false) {
  const data = readSources(model, el);
  const lines = (el.description ?? '').split('\n');
  // the lines of the sources that the data had are replaced; a "Source:" line that a person wrote stays
  const had = new Set(data.element.map(r => norm(r.clause)));
  const kept = lines.filter(line => { const m = /^\s*sources?\s*:\s*(.+?)[.;]?\s*$/i.exec(line); return !(m && (all || had.has(norm(m[1])) || refs.some(r => norm(r.clause) === norm(m[1])))); });
  while (kept.length && !kept[kept.length - 1].trim()) kept.pop();
  const text = [...kept, ...(kept.length && refs.length ? [''] : []), ...refs.map(r => `Source: ${r.clause}`)].join('\n');
  el.description = text || undefined;
  if (el.description === undefined) delete el.description;
  data.element = needsData(refs) ? refs : [];
  writeSources(model, el, data);
}

/** After a rule was copied: the copy gets the data of the first one, under its own id. */
export function copyRuleSources(model: DmnModel, el: DrgElement, fromId: string | undefined, toId: string | undefined) {
  if (!fromId || !toId) return;
  const data = readSources(model, el);
  if (!data.rules[fromId]) return;
  data.rules[toId] = data.rules[fromId].map(r => ({ ...r }));
  writeSources(model, el, data);
}
