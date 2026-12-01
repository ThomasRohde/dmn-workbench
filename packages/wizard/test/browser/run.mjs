// Browser test of the compiled HTML files. Run: npm run test:browser -w @dmn-workbench/wizard
// Uses the global Playwright install and the Edge browser of the machine.
// It opens the files from file:// and inside a sandboxed iframe, walks routes with keyboard and
// mouse, checks the record, checks narrow and wide screens, and fails on any console error.
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
const out = resolve(here, 'out');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const { buildWizardPackage } = await import(pathToFileURL(resolve(root, 'scripts/build.mjs')).href);
await buildWizardPackage({ quiet: true });
const { compileWizard } = await import(pathToFileURL(resolve(root, 'dist/compile.mjs')).href);
const build = async (input, name) => {
  const r = await compileWizard({ ...input, outPath: resolve(out, name) });
  assert.ok(r.ok, JSON.stringify(r.problems));
  return pathToFileURL(r.outPath).href;
};
const guidedUrl = await build({ sidecarPath: resolve(root, 'examples/example-report-delivery.wizard.yaml') }, 'guided.html');
const formUrl = await build({ sidecarPath: resolve(root, 'examples/loan-pre-approval.wizard.yaml') }, 'form.html');
const bareUrl = await build({ dmnPath: resolve(root, 'examples/loan-pre-approval.dmn') }, 'form-no-sidecar.html');
writeFileSync(resolve(out, 'host.html'), '<!doctype html><meta charset="utf-8"><title>Host</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style><iframe id="frame" sandbox="allow-scripts" src="guided.html" title="Wizard"></iframe>');
const hostUrl = pathToFileURL(resolve(out, 'host.html')).href;

const globalRoot = execSync('npm root -g').toString().trim();
const { chromium } = createRequire(resolve(globalRoot, 'x.js'))('playwright');
const browser = await chromium.launch({ channel: 'msedge' });

const errors = [];
const watch = (page, name) => {
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: console error: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${name}: page error: ${e.message}`));
  page.on('request', (r) => !/^(file|blob|data|about):/.test(r.url()) && errors.push(`${name}: network request to ${r.url()}`));
};
let shots = 0;
const shot = (page, name, fullPage = true) => page.screenshot({ path: resolve(out, `${String(++shots).padStart(2, '0')}-${name}.png`), fullPage });
const steps = [];
const step = async (name, fn) => {
  await fn();
  steps.push(name);
  console.log(`  ok  ${name}`);
};
const questionOf = (scope) => scope.locator('.wz-question').getAttribute('data-question');
const noOverflow = async (page, width) => {
  const w = await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth));
  assert.ok(w <= width, `the page is ${w}px wide at a ${width}px screen`);
};

/** Answers the current question with the keyboard only: Tab to the options, arrows to the option, Enter. */
async function keyAnswer(page, optionId) {
  for (let i = 0; i < 40; i++) {
    const at = await page.evaluate(() => document.activeElement?.closest('[data-option]')?.getAttribute('data-option') ?? null);
    if (at === optionId) return page.keyboard.press('Enter');
    await page.keyboard.press(at === null ? 'Tab' : 'ArrowDown');
  }
  throw new Error(`The keyboard did not reach the option "${optionId}".`);
}
const SCOPE = ['yes', 'external', 'named', 'no', 'covered'];

try {
  // ------------------------------------------------------------------ guided, wide, keyboard
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const page = await context.newPage();
  watch(page, 'guided');
  await page.goto(guidedUrl);

  await step('guided: the file opens from file:// with the first question of the model', async () => {
    assert.equal(await page.title(), 'Report delivery guide');
    assert.equal(await questionOf(page), 'schedule-needed');
    assert.match(await page.locator('.wz-intro').innerText(), /one report delivery design at a time/);
    const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
    assert.match(csp, /default-src 'none'/);
    assert.doesNotMatch(csp, /unsafe/);
    await shot(page, 'guided-first-question-1280');
  });

  await step('guided: the page order is rationale, reference, conditions, choices, details', async () => {
    const order = await page.evaluate(() => ['.wz-why', '.wz-source', '.wz-before', '.wz-options', '.wz-details'].map((s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1));
    assert.deepEqual([...order].sort((a, b) => a - b), order);
    assert.ok(order.every((y) => y >= 0));
  });

  await step('guided: keyboard route through scope, a design, a multi-select and its checks', async () => {
    for (const a of SCOPE) await keyAnswer(page, a);
    assert.equal(await questionOf(page), 'delivery-design');
    await keyAnswer(page, 'file');
    assert.equal(await questionOf(page), 'report-checks');
    assert.ok(await page.locator('[data-action="confirm"]').isDisabled(), 'Confirm is off while nothing is selected');
    // Tab to the check boxes, select the second one with Space, then Confirm with Enter.
    for (let i = 0; i < 20 && !(await page.evaluate(() => document.activeElement?.matches('input.wz-check'))); i++) await page.keyboard.press('Tab');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Space');
    assert.equal(await page.evaluate(() => document.activeElement.value), 'ARCHIVE-COPY');
    await shot(page, 'guided-multi-select-1280');
    await page.locator('[data-action="confirm"]').focus();
    await page.keyboard.press('Enter');
    assert.equal(await questionOf(page), 'gate-feasibility');
    assert.equal(await page.locator('.wz-question').getAttribute('data-gate'), 'REQUIRED-COLUMNS');
  });

  await step('guided: a check question shows the check guidance, conditions before help, and recovery', async () => {
    // The rationale comes from the check, not from the question.
    assert.match(await page.locator('.wz-why').innerText(), /Recipients need the specified columns/);
    assert.match(await page.locator('.wz-about').innerText(), /File export \(c1\)[\s\S]*Required columns/);
    const before = await page.locator('.wz-before').innerText();
    assert.ok(before.indexOf('Compare the sample report') < before.indexOf('Use sample data'));
    assert.ok(before.indexOf('Use sample data') < before.indexOf('Answer for this design'));
    await keyAnswer(page, 'met');
    assert.equal(await page.locator('.wz-question').getAttribute('data-gate'), 'DELIVERY-WINDOW');
    assert.match(await page.locator('.wz-recovery').innerText(), /what happens when a delivery fails/);
    assert.match(await page.locator('.wz-help').innerText(), /busiest day of the month/);
    // Evidence advice is in the disclosure, closed at first.
    assert.ok(await page.locator('.wz-details .wz-disclosure-body').isHidden());
    await page.locator('.wz-details .wz-disclosure-button').click();
    assert.match(await page.locator('.wz-details .wz-disclosure-body').innerText(), /run times of three sample runs[\s\S]*steps for a failed delivery/);
    await shot(page, 'guided-check-question-1280');
    for (const a of ['met', 'met', 'met']) await keyAnswer(page, a);
    assert.equal(await questionOf(page), 'delivery-design');
  });

  await step('guided: second design, comparison lenses, and the result', async () => {
    for (const a of ['email', 'none', 'met', 'mitigated', 'met', 'done']) await keyAnswer(page, a);
    assert.equal(await questionOf(page), 'compare-designs');
    assert.match(await page.locator('.wz-lenses').innerText(), /Open checks[\s\S]*Fewer open points[\s\S]*Control of access/);
    assert.deepEqual(await page.locator('.wz-option-label').allInnerTexts(), ['File export (c1)', 'Email with the report attached (c2)', 'No preference yet']);
    await shot(page, 'guided-comparison-1280');
    await keyAnswer(page, 'c2');
    const result = page.locator('.wz-result');
    assert.equal(await result.getAttribute('data-result'), 'CLARIFY_FIRST');
    assert.equal(await page.locator('.wz-result .wz-title').innerText(), 'Close the open points first');
    assert.match(await result.innerText(), /PROPOSED/i);
    assert.match(await result.innerText(), /not an approval/i);
    assert.equal(await page.locator('[data-preferred]').getAttribute('data-preferred'), 'c2');
    assert.equal(await page.locator('[data-basis]').getAttribute('data-basis'), 'STATED_PREFERENCE');
    assert.equal(await page.locator('.wz-open-items [data-open-item="MITIGATION_UNPROVEN"]').count(), 1);
    assert.equal(await page.locator('.wz-result [data-design="c2"] [data-gate="DELIVERY-WINDOW"] [data-state]').getAttribute('data-state'), 'mitigated');
    assert.equal(await page.locator('.wz-result [data-design="c1"] [data-gate="ARCHIVE-COPY"] [data-state]').getAttribute('data-state'), 'met');
    // The route map connects the two compared designs.
    assert.deepEqual(await page.locator('.wz-map-design').evaluateAll((els) => els.map((e) => e.dataset.connected)), ['true', 'true']);
    await shot(page, 'guided-result-1280');
    await page.locator('.wz-panel-map').screenshot({ path: resolve(out, 'route-map.png') });
  });

  let record = '';
  await step('guided: the downloaded record is Proposed and keeps the trail and where it came from', async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download"]').click()]);
    assert.match(download.suggestedFilename(), /^report-delivery-guide-proposed-\d{4}-\d\d-\d\d\.md$/);
    const path = resolve(out, 'record-guided.md');
    await download.saveAs(path);
    record = readFileSync(path, 'utf8');
    for (const text of ['**Status: Proposed.**', 'example-report-delivery.dmn', '| Model version | 1.0 |', '| Guidance version | 1.2 |', 'example-report-delivery.wizard.yaml', new Date().toISOString().slice(0, 4), 'Close the open points first', '`CLARIFY_FIRST`', 'Not an approval', 'Planned change, not proven (a proposed change, with no evidence yet that it works): Delivery window', 'Met as declared (declared, evidence still needed)', '1. Scope: Does the report need a schedule?', 'Answer: **Yes** (`yes`)', '(File export (c1), Archive copy)', 'Notes for the Architecture Decision Record', 'Give each open point an owner and a date.']) {
      assert.ok(record.includes(text), `the record has no "${text}"`);
    }
    assert.equal(record, await page.evaluate(() => window.dmnWizard.record()));
  });

  await step('guided: Copy puts the same record on the clipboard, or shows it selected', async () => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
    await page.locator('[data-action="copy"]').click();
    await page.waitForFunction(() => document.querySelector('.wz-export-status')?.textContent);
    const status = await page.locator('.wz-export-status').innerText();
    assert.match(status, /Copied|Copy is blocked/);
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
    if (clip !== null) assert.equal(clip.replace(/\r\n/g, '\n'), record);
    else assert.equal(await page.locator('.wz-record-text').inputValue(), record);
  });

  await step('guided: Back keeps later answers, the same answer keeps them, a changed answer removes them', async () => {
    await page.locator('[data-action="back"]').click();
    assert.equal(await questionOf(page), 'compare-designs');
    assert.equal(await page.locator('.wz-option.is-before').getAttribute('data-option'), 'c2');
    await page.locator('[data-action="back"]').click();
    assert.equal(await questionOf(page), 'delivery-design');
    assert.equal(await page.locator('.wz-trail-item').count(), 18);
    assert.equal(await page.locator('.wz-trail-item.is-kept').count(), 2);
    await shot(page, 'guided-after-back-1280');
    // The same answer again: the later answer is still there.
    await page.locator('[data-option="done"]').click();
    assert.equal(await page.locator('.wz-option.is-before').getAttribute('data-option'), 'c2');
    assert.equal(await page.locator('.wz-trail-item').count(), 18);
    // Jump to the first answer from the trace and change it.
    await page.locator('[data-trail="0"]').click();
    assert.equal(await questionOf(page), 'schedule-needed');
    await page.locator('[data-option="no"]').click();
    assert.equal(await questionOf(page), 'report-audience');
    assert.equal(await page.locator('.wz-trail-item').count(), 1);
    assert.equal(await page.locator('.wz-option.is-before').count(), 0);
  });

  await step('guided: mouse route to another result (REDESIGN) with a failed and a skipped check', async () => {
    for (const a of ['external', 'named', 'no']) await page.locator(`[data-option="${a}"]`).click();
    // Not scheduled now: the roster question is not asked.
    assert.equal(await questionOf(page), 'delivery-design');
    await page.locator('[data-option="dashboard"]').click();
    await page.locator('label[data-option="MOBILE-VIEW"]').click();
    await page.locator('[data-action="confirm"]').click();
    await page.locator('[data-option="not-met"]').click();
    assert.equal(await questionOf(page), 'delivery-design');
    assert.equal(await page.locator('.wz-panel-trace [data-design="c1"] [data-gate="REQUIRED-COLUMNS"] [data-state]').getAttribute('data-state'), 'failed');
    assert.equal(await page.locator('.wz-panel-trace [data-design="c1"] [data-gate="MOBILE-VIEW"] [data-state]').getAttribute('data-state'), 'skipped');
    await shot(page, 'guided-blocked-design-1280');
    await page.locator('[data-option="done"]').click();
    assert.equal(await page.locator('.wz-result').getAttribute('data-result'), 'REDESIGN');
    assert.equal(await page.locator('.wz-map-design').getAttribute('data-connected'), 'false');
    const text = await page.evaluate(() => window.dmnWizard.record());
    assert.match(text, /Cannot be met \(failed\): Required columns/);
    assert.match(text, /Skipped \(skipped, not assessed\): .*Access control \(`ACCESS-CONTROL`\)/);
    assert.match(text, /Skipped \(skipped, not assessed\): .*Mobile view/);
    await shot(page, 'guided-result-redesign-1280');
  });

  await step('guided: Start again goes to the first question, and print style has no buttons', async () => {
    await page.emulateMedia({ media: 'print' });
    assert.equal(await page.locator('.wz-export').isVisible(), false);
    assert.ok(await page.locator('.wz-panel-trace .wz-trail').isVisible());
    await shot(page, 'guided-result-print');
    await page.emulateMedia({ media: 'screen' });
    await page.locator('[data-action="restart"]').click();
    assert.equal(await questionOf(page), 'schedule-needed');
    assert.equal(await page.locator('.wz-trail-item').count(), 0);
  });
  await context.close();

  // ------------------------------------------------------------------ guided, narrow
  for (const width of [360, 320]) {
    const narrow = await browser.newContext({ viewport: { width, height: 740 }, deviceScaleFactor: 2 });
    const p = await narrow.newPage();
    watch(p, `guided-${width}`);
    await p.goto(guidedUrl);
    await step(`guided: ${width}px wide has no sideways scroll on question, multi-select and result pages`, async () => {
      await noOverflow(p, width);
      await shot(p, `guided-first-question-${width}`);
      for (const a of [...SCOPE, 'file']) await p.locator(`[data-option="${a}"]`).click();
      await noOverflow(p, width);
      await shot(p, `guided-multi-select-${width}`);
      await p.locator('label[data-option="LARGE-VOLUME"]').click();
      await p.locator('[data-action="confirm"]').click();
      for (const a of ['met', 'mitigated', 'unknown', 'met', 'email', 'unknown', 'met', 'met', 'met', 'done']) await p.locator(`[data-option="${a}"]`).click();
      await noOverflow(p, width);
      await p.locator('[data-option="undecided"]').click();
      assert.equal(await p.locator('.wz-result').getAttribute('data-result'), 'CLARIFY_FIRST');
      const closed = p.locator('.wz-panel-disclosure > .wz-disclosure-button[aria-expanded="false"]');
      while (await closed.count()) await closed.first().click();
      await noOverflow(p, width);
      await shot(p, `guided-result-${width}`);
    });
    await narrow.close();
  }

  // ------------------------------------------------------------------ guided, sandboxed iframe
  const boxed = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const host = await boxed.newPage();
  watch(host, 'sandbox');
  await host.goto(hostUrl);
  const frame = host.frameLocator('#frame');
  await step('sandboxed iframe (allow-scripts only): the wizard runs and reaches a result', async () => {
    await frame.locator('.wz-question').waitFor();
    assert.equal(await questionOf(frame), 'schedule-needed');
    for (const a of ['no', 'internal', 'named', 'no', 'done']) await frame.locator(`[data-option="${a}"]`).click();
    assert.equal(await frame.locator('.wz-result').getAttribute('data-result'), 'NO_DESIGN');
  });
  await step('sandboxed iframe: Copy and Download fall back to selectable text, Print is off', async () => {
    assert.ok(await frame.locator('[data-action="print"]').isDisabled());
    await frame.locator('[data-action="download"]').click();
    await frame.locator('.wz-record-text').waitFor();
    assert.match(await frame.locator('.wz-record-text').inputValue(), /\*\*Status: Proposed\.\*\*[\s\S]*No design to assess/);
    await frame.locator('.wz-export-status', { hasText: 'copy the text below' }).waitFor();
    await frame.locator('[data-action="copy"]').click();
    await frame.locator('.wz-export-status', { hasText: /Copied|Copy is blocked/ }).waitFor();
    const selected = await frame.locator('.wz-record-text').evaluate((el) => el.selectionEnd - el.selectionStart);
    assert.ok(selected > 100, 'the record text is selected');
    await shot(host, 'guided-sandboxed-iframe-result');
  });
  await boxed.close();

  // ------------------------------------------------------------------ form mode
  const formContext = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  const form = await formContext.newPage();
  watch(form, 'form');
  await form.goto(formUrl);
  await step('form: steps come from the model inputs, labels from the sidecar; keyboard entry', async () => {
    assert.equal(await form.locator('.wz-step').getAttribute('data-step'), 'Loan request');
    assert.equal(await form.locator('.wz-title').innerText(), 'The loan');
    assert.deepEqual(await form.locator('.wz-label').allInnerTexts(), ['Loan amount', 'Yearly interest rate', 'Term']);
    await form.locator('.wz-input').first().focus();
    await form.keyboard.type('180000');
    await form.keyboard.press('Tab');
    await form.keyboard.type('four percent');
    await form.keyboard.press('Tab');
    await form.keyboard.type('240');
    await shot(form, 'form-step-1-1280');
    await form.keyboard.press('Enter');
  });
  await step('form: the engine message shows at the field and stops the step', async () => {
    assert.equal(await form.locator('.wz-step').getAttribute('data-step'), 'Loan request');
    const error = form.locator('[data-field="Loan request.rate"] .wz-field-error');
    assert.match(await error.innerText(), /Loan request\.rate/);
    assert.equal(await form.evaluate(() => document.activeElement?.getAttribute('aria-invalid')), 'true');
    await shot(form, 'form-step-1-error-1280');
    await form.keyboard.press('Control+A');
    await form.keyboard.type('0.041');
    assert.ok(await error.isHidden());
    await form.keyboard.press('Enter');
    assert.equal(await form.locator('.wz-step').getAttribute('data-step'), 'Applicant');
  });
  await step('form: allowed values become choices; the result has tone, message and reasons from the table', async () => {
    const boxes = form.locator('.wz-input');
    await boxes.nth(0).fill('34');
    await boxes.nth(1).fill('5200');
    await boxes.nth(2).fill('668');
    assert.deepEqual(await form.locator('.wz-radio-row').allInnerTexts(), ['Employed', 'Self-employed', 'Student', 'Retired']);
    await form.locator('.wz-radio-row', { hasText: 'Employed' }).first().click();
    await shot(form, 'form-step-2-1280');
    await form.locator('[data-action="next"]').click();
    assert.equal(await form.locator('.wz-result').getAttribute('data-result'), 'Approved');
    assert.equal(await form.locator('.wz-result .wz-title').innerText(), 'The loan can be pre-approved');
    assert.ok(await form.locator('.wz-outcome-positive').isVisible());
    assert.match(await form.locator('[data-decision="Credit risk category"]').innerText(), /Credit risk[\s\S]*Medium[\s\S]*Rule 2[\s\S]*Credit score[\s\S]*\[620\.\.720\)/);
    assert.match(await form.locator('[data-decision="Affordability"]').innerText(), /Can pay the monthly instalment[\s\S]*Yes/);
    assert.match(await form.locator('.wz-summary').innerText(), /Loan amount[\s\S]*180000 DKK[\s\S]*Employment[\s\S]*Employed/);
    await shot(form, 'form-result-1280');
    const [download] = await Promise.all([form.waitForEvent('download'), form.locator('[data-action="download"]').click()]);
    const path = resolve(out, 'record-form.md');
    await download.saveAs(path);
    const text = readFileSync(path, 'utf8');
    for (const t of ['# Loan pre-approval record', '**Status: Proposed.**', 'loan-pre-approval.dmn', 'The loan can be pre-approved', 'Rule 2', 'Loan amount: 180000 DKK', 'Not a credit decision']) assert.ok(text.includes(t), `the form record has no "${t}"`);
  });
  await step('form: Back keeps the values, and a changed value changes the result', async () => {
    await form.locator('[data-edit="1"]').click();
    assert.equal(await form.locator('.wz-input').nth(2).inputValue(), '668');
    await form.locator('.wz-input').nth(2).fill('600');
    await form.locator('[data-action="next"]').click();
    assert.equal(await form.locator('.wz-result').getAttribute('data-result'), 'Referred');
    assert.ok(await form.locator('.wz-outcome-caution').isVisible());
    await shot(form, 'form-result-referred-1280');
  });
  await formContext.close();

  const bareContext = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2 });
  const bare = await bareContext.newPage();
  watch(bare, 'form-no-sidecar');
  await bare.goto(bareUrl);
  await step('form without a sidecar: works with the names of the model, also at 360px', async () => {
    assert.equal(await bare.locator('.wz-app-title').innerText(), 'Pre-approval');
    assert.equal(await bare.locator('.wz-title').innerText(), 'Loan request');
    assert.deepEqual(await bare.locator('.wz-label').allInnerTexts(), ['Amount', 'Rate', 'Months']);
    await noOverflow(bare, 360);
    for (const [i, v] of ['120000', '0.038', '180'].entries()) await bare.locator('.wz-input').nth(i).fill(v);
    await shot(bare, 'form-no-sidecar-step-360');
    await bare.locator('[data-action="next"]').click();
    for (const [i, v] of ['51', '6800', '760'].entries()) await bare.locator('.wz-input').nth(i).fill(v);
    await bare.locator('.wz-radio-row', { hasText: 'Retired' }).click();
    await bare.locator('[data-action="next"]').click();
    assert.equal(await bare.locator('.wz-result').getAttribute('data-result'), 'Approved');
    await noOverflow(bare, 360);
    await shot(bare, 'form-no-sidecar-result-360');
  });
  await bareContext.close();

  assert.deepEqual(errors, [], 'console errors, page errors or network requests');
  console.log(`\nBrowser test passed: ${steps.length} steps, ${shots} screenshots in ${out}`);
} catch (e) {
  console.error(`\nBrowser test FAILED after ${steps.length} steps.`);
  console.error(e);
  if (errors.length) console.error('Console:', errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
