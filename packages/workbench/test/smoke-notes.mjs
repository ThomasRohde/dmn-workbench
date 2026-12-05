// Notes with Markdown in a real browser. Called by smoke.mjs (ONLY=notes runs this part alone).
// It checks: a new note opens in the editor, the Map shows the formatted text, no HTML of a note gets on the page,
// the toolbar, the three ways to show a note, the size of a note, the file, and a plain note from an older file.
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const TEXT = [
  '### Why 620?', '', 'The limit comes from **Credit Policy 4.2**. It is', 'checked each year.', '',
  '- Under `620`: decline', '- 620 to 679: *refer* to a person', '- 680 and up: approve', '',
  '> Source: [the policy page](https://example.com/policy)', '',
  '<script>window.__noteRan = 1</script> <img src=x onerror="window.__noteRan = 2"> and [bad](javascript:window.__noteRan=3)',
].join('\n');

export async function notesChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-notes-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  // a note as an older file has it: plain text, with characters that are marks in Markdown
  const file = join(ws, 'models', 'order-price.dmn');
  const plainText = 'Plain *text* with # marks\nand a second line';
  await writeFile(file, (await readFile(file, 'utf8')).replace(/<\/(\w+:)?definitions>\s*$/, (end, ns = '') => `  <${ns}textAnnotation id="note_plain"><${ns}text>${plainText}</${ns}text></${ns}textAnnotation>\n${end}`));
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, tilesDefault: true });
  const errors = [];
  const SHOTS = process.env.SHOTS;
  try {
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    const shot = async name => { if (SHOTS) { await mkdir(SHOTS, { recursive: true }); await page.screenshot({ path: join(SHOTS, name + '.png') }); } };
    const post = async (path, body = {}) => (await fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
    const open = async name => {
      await post('dev/action/open_file', { path: `models/${name}` });
      await page.waitForFunction(n => window.__workbench.getState().filePath?.endsWith(n), name);
    };
    const notes = () => page.evaluate(() => window.__workbench.getState().model.artifacts.filter(a => a.kind === 'textAnnotation').map(a => ({ id: a.id, text: a.text, textFormat: a.textFormat })));
    const type = async text => { await page.click('.note-editor .cm-content'); await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); await page.keyboard.insertText(text); };
    const saved = n => page.waitForFunction(n => window.__workbench.getState().model.artifacts.some(a => a.kind === 'textAnnotation' && a.text === n), n);
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    await open('loan-pre-approval.dmn');
    await page.waitForSelector('.tiles .dv-dockview');
    await page.waitForSelector('.map .node');

    // ---- a new note opens in the editor
    await page.locator('.map-toolbar button, .toolbar button').filter({ hasText: /^Note$/ }).first().click();
    await page.waitForSelector('.note-focus .note-editor .cm-content');
    const [made] = await notes();
    check('notes: a new note opens in the Markdown editor of Focus, and is Markdown', !!made && made.textFormat === 'text/markdown' && (await page.locator('.node-rename').count()) === 0 && (await page.locator('.note-focus .note-tools button').count()) === 8, JSON.stringify(made));
    await type(TEXT);
    await saved(TEXT);
    const note = `.node[data-node="${made.id}"]`;
    await page.waitForSelector(`${note} .note-md .md-h`);
    await shot('notes-1-editor');

    // ---- the Map shows the formatted text
    const onMap = await page.locator(`${note} .md`).evaluate(el => ({
      heading: el.querySelector('.md-h')?.textContent, strong: el.querySelector('strong')?.textContent, em: el.querySelector('em')?.textContent,
      items: el.querySelectorAll('ul > li').length, code: el.querySelector('li code')?.textContent, quote: !!el.querySelector('blockquote'),
      links: el.querySelectorAll('a').length, linkWords: el.querySelector('.md-link')?.textContent, marks: /\*\*|###|`/.test(el.textContent),
    }));
    check('notes: the Map shows the heading, bold, italic, the list, code and the quote, with no marks', onMap.heading === 'Why 620?' && onMap.strong === 'Credit Policy 4.2' && onMap.em === 'refer' && onMap.items === 3 && onMap.code === '620' && onMap.quote && !onMap.marks, JSON.stringify(onMap));
    check('notes: on the Map a link is only shown: there is no link element', onMap.links === 0 && onMap.linkWords === 'the policy page', JSON.stringify(onMap));
    const safe = await page.evaluate(() => ({
      ran: window.__noteRan, scripts: document.querySelectorAll('.md script, .md img, .md [onerror]').length,
      hrefs: [...document.querySelectorAll('.md a')].map(a => a.getAttribute('href')), text: document.querySelector('.note-read .md')?.textContent ?? '',
    }));
    check('notes: HTML in a note is shown as text, and a script link is no link', safe.ran === undefined && safe.scripts === 0 && safe.hrefs.every(h => /^https:\/\/example\.com\/policy$/.test(h)) && safe.text.includes('<script>window.__noteRan = 1</script>') && safe.text.includes('bad'), JSON.stringify(safe).slice(0, 400));
    const link = await page.locator('.note-read .md a').first().evaluate(a => ({ href: a.getAttribute('href'), target: a.target, rel: a.rel }));
    check('notes: in Focus the link opens outside the workbench', link.href === 'https://example.com/policy' && link.target === '_blank' && /noopener/.test(link.rel) && /noreferrer/.test(link.rel), JSON.stringify(link));
    check('notes: the title of Focus is the first line of the note', (await page.textContent('.note-focus .note-title')).trim() === 'Why 620?');

    // ---- the size: the note grew with its text, a long text fades out, the corner changes the size
    const sizeOf = () => page.evaluate(id => { const sh = window.__workbench.getState().model.diagrams[0].shapes.find(x => x.dmnElementRef === id); return sh && { width: sh.bounds.width, height: sh.bounds.height }; }, made.id);
    const grown = await sizeOf();
    check('notes: the note got more height for its text', !!grown && grown.height > 100 && grown.height <= 320, JSON.stringify(grown));
    // the whole diagram in view, so that the corner of the note is on the screen
    await page.click('.map [title="Show the whole diagram"]');
    await page.waitForTimeout(500);
    await page.waitForSelector(`${note} [data-note-resize]`);
    const corner = await page.locator(`${note} [data-note-resize] rect`).boundingBox();
    await page.mouse.move(corner.x + corner.width / 2, corner.y + corner.height / 2);
    await page.mouse.down();
    await page.mouse.move(corner.x + 140, corner.y - 120, { steps: 6 });
    await page.mouse.up();
    const smaller = await sizeOf();
    check('notes: a drag of the corner changes the size of the note', !!smaller && smaller.width > grown.width + 60 && smaller.height < grown.height - 60, JSON.stringify({ grown, smaller }));
    await page.waitForSelector(`${note} .note-text.clipped`);
    check('notes: text that is longer than the note fades out', (await page.locator(`${note} .note-text.clipped`).count()) === 1);
    await shot('notes-2-map');
    await page.keyboard.press('Control+Z');
    await page.waitForFunction(([id, h]) => window.__workbench.getState().model.diagrams[0].shapes.find(x => x.dmnElementRef === id)?.bounds.height === h, [made.id, grown.height]);
    check('notes: undo gives the note its size back', JSON.stringify(await sizeOf()) === JSON.stringify(grown));

    // ---- the keyboard and the menu open the editor; there is no edit of one line on the Map
    await page.locator(note).focus();
    await page.keyboard.press('F2');
    check('notes: F2 on a note opens the editor, not a field on the Map', (await page.locator('.node-rename').count()) === 0 && (await page.locator('.note-focus .note-editor').count()) === 1);
    await page.locator(note).click({ button: 'right', position: { x: 60, y: 60 } });
    const menu = (await page.locator('[role="menu"] [role="menuitem"]').allTextContents()).map(t => t.trim());
    check('notes: the menu of a note has "Edit the text" and no "Rename"', menu.some(t => t.startsWith('Edit the text')) && !menu.some(t => t.startsWith('Rename')), JSON.stringify(menu));
    await page.keyboard.press('Escape');

    // ---- the toolbar and the keys write the marks
    await type('word');
    await page.keyboard.press('Control+A');
    await page.click('[data-note-tool="bold"]');
    await saved('**word**');
    check('notes: the button B makes the selected text bold', true);
    await page.click('[data-note-tool="bold"]');
    await saved('word');
    check('notes: the button B takes the marks away again', true);
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Control+I');
    await saved('*word*');
    await type('one\ntwo');
    await page.keyboard.press('Control+A');
    await page.click('[data-note-tool="numbers"]');
    await saved('1. one\n2. two');
    await page.click('[data-note-tool="bullets"]');
    await saved('- one\n- two');
    await page.click('[data-note-tool="bullets"]');
    await saved('one\ntwo');
    await page.click('[data-note-tool="heading"]');
    await saved('### one\n### two');
    await type('https://example.com/x');
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Control+K');
    await saved('[text](https://example.com/x)');
    check('notes: the list buttons, the heading button, Ctrl I and Ctrl K write the marks', true);

    // ---- the three ways to show a note
    await page.click('.note-mode button:has-text("Read")');
    check('notes: "Read" shows the formatted text only', (await page.locator('.note-editor').count()) === 0 && (await page.locator('.note-read .md a').count()) === 1);
    await page.click('.note-mode button:has-text("Write")');
    await page.waitForSelector('.note-editor .cm-content');
    check('notes: "Write" shows the editor only, with the text', (await page.locator('.note-read').count()) === 0 && (await page.locator('.note-editor .cm-content').textContent()).includes('[text](https://example.com/x)'));
    await page.reload();
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    await page.click('.note-mode button:has-text("Side by side")').catch(() => {});

    // ---- the file
    await open('loan-pre-approval.dmn');
    await page.locator('.map-toolbar button, .toolbar button').filter({ hasText: /^Note$/ }).first().click();
    await page.waitForSelector('.note-focus .note-editor .cm-content');
    await page.click('.note-mode button:has-text("Side by side")');
    await type('# Saved\n\n- a **note**');
    await saved('# Saved\n\n- a **note**');
    await page.keyboard.press('Control+s');
    await page.waitForFunction(() => { const s = window.__workbench.getState(); return s.rev === s.savedRev; });
    const xml = await readFile(join(ws, 'models', 'loan-pre-approval.dmn'), 'utf8');
    check('notes: the file has the note as text/markdown, with its marks', /<textAnnotation [^>]*textFormat="text\/markdown"[^>]*>\s*<text># Saved\s+- a \*\*note\*\*<\/text>/.test(xml), xml.slice(xml.indexOf('<textAnnotation'), xml.indexOf('<textAnnotation') + 240));

    // ---- a plain note of an older file stays plain until it is changed
    await open('order-price.dmn');
    await page.waitForSelector('.node[data-node="note_plain"]');
    const plain = await page.locator('.node[data-node="note_plain"] .note-text').evaluate(el => ({ md: el.classList.contains('note-md'), text: el.textContent }));
    check('notes: a plain note shows its text as it is, with its marks', !plain.md && plain.text === plainText, JSON.stringify(plain));
    await page.locator('.node[data-node="note_plain"]').dblclick({ position: { x: 30, y: 12 } });
    await page.waitForSelector('.note-focus .note-editor .cm-content');
    check('notes: Focus shows the plain note as plain text too, with its marks', (await page.locator('.note-read [data-note-plain]').textContent()) === plainText && (await page.locator('.note-read .md').count()) === 0);
    check('notes: a double-click opens the plain note in the editor, with a pill "Plain text"', (await page.locator('.note-focus .pill:has-text("Plain text")').count()) === 1 && (await notes()).find(n => n.id === 'note_plain').textFormat === undefined);
    await page.click('.note-editor .cm-content');
    await page.keyboard.press('Control+End');
    await page.keyboard.insertText('!');
    await saved(plainText + '!');
    await page.waitForSelector('.node[data-node="note_plain"] .note-md');
    check('notes: after a change in the editor the note is Markdown', (await notes()).find(n => n.id === 'note_plain').textFormat === 'text/markdown' && (await page.locator('.node[data-node="note_plain"] .md em').textContent()) === 'text');

    // ---- a table in a note
    const tableText = 'Limits\n\n| Score | Limit |\n|---|---:|\n| 620 | 10 000 |\n| 700 | 25 000 |';
    await type(tableText);
    await saved(tableText);
    await page.waitForSelector('.node[data-node="note_plain"] .md-table');
    const table = await page.locator('.note-read .md-table').evaluate(el => ({
      head: [...el.querySelectorAll('thead th')].map(c => c.textContent), rows: el.querySelectorAll('tbody tr').length,
      right: getComputedStyle(el.querySelector('tbody td:nth-child(2)')).textAlign, bars: /\|/.test(el.textContent),
    }));
    check('notes: a table of Markdown shows as a table, on the Map and in Focus', table.head.join(',') === 'Score,Limit' && table.rows === 2 && table.right === 'right' && !table.bars && (await page.locator('.node[data-node="note_plain"] .md-table tbody tr').count()) === 2, JSON.stringify(table));
    await shot('notes-4-table');

    // ---- the dark theme, and no errors
    await shot('notes-3-plain');
    check('notes: no errors in the console', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
