// The preview of a built wizard in a stand-in host page, in a real browser. Called by smoke.mjs (ONLY=preview
// runs this part alone). The sidecar of the test sends the result to a real host address. The preview must still
// get the message, show it, and answer as the user of the preview chooses. The built file stays as it is.
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOST = 'https://example.sharepoint.com';

export async function previewChecks({ browser, startServer, samples, port, check }) {
  const ws = await mkdtemp(join(tmpdir(), 'dmnwb-preview-'));
  await cp(samples, join(ws, 'models'), { recursive: true });
  const sidecar = join(ws, 'models', 'loan-pre-approval.wizard.yaml');
  const before = await readFile(sidecar, 'utf8');
  const withSubmit = before.replace(/export:\r?\n  explicitActions: \[print\]/, `export:\n  explicitActions: [print, submit]\n  submit:\n    targetOrigin: ${HOST}\n    label: Send to the case`);
  if (withSubmit === before) throw new Error('the sample sidecar has no export part to change');
  await writeFile(sidecar, withSubmit);
  const url = `http://127.0.0.1:${port}/`;
  const server = await startServer(port, [], ws);
  const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
  const errors = [];
  const watch = page => { page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); }); return page; };
  const post = async (path, body = {}) => fetch(url + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  try {
    // ---- the buttons of the Wizard view ----
    const page = watch(await context.newPage());
    await page.goto(url);
    await page.waitForFunction(() => !!window.__workbench?.getState().model);
    const opened = await (await post('dev/action/open_file', { path: 'models/loan-pre-approval.dmn' })).json();
    if (opened.error) throw new Error('open: ' + opened.error);
    await page.waitForFunction(() => window.__workbench.getState().filePath?.endsWith('loan-pre-approval.dmn'));
    await page.click('.views button:has-text("Wizard")');
    const action = async name => (await post('dev/action/' + name)).json();
    const early = await action('preview_wizard');
    check('preview_wizard is refused before the wizard is built, and says what to do', /Call build_wizard first/.test(early.error ?? ''), JSON.stringify(early));
    await page.click('[data-build]');
    await page.waitForSelector('[data-build="ok"]', { timeout: 20000 });
    const buttons = (await page.locator('[data-build="ok"] .btn').allTextContents()).map(t => t.trim()).filter(Boolean);
    check('a built wizard has "Preview" first, and "Open the file"', buttons[0] === 'Preview' && buttons[1] === 'Open the file' && (await page.locator('[data-preview-built].primary').count()) === 1, JSON.stringify(buttons));
    await page.click('[data-preview-built]');
    await page.waitForTimeout(400);
    const asked = (await (await fetch(url + 'dev/opened')).json()).opened;
    check('"Preview" asks the host to open the preview page in the browser of the user', asked.length === 1 && asked[0] === 'preview:models/loan-pre-approval.wizard.html' && /preview opens in your browser/.test(await page.locator('.toast').first().textContent()), JSON.stringify(asked));
    const href = await page.getAttribute('[data-preview-built]', 'href');
    const answer = await (await post('api/wizard/preview', { path: 'models/loan-pre-approval.wizard.html' })).json();
    check('the host gives the address of the preview page', answer.ok === true && answer.url === url + href, JSON.stringify(answer));

    // ---- the actions of an assistant ----
    const viaAction = (await action('build_wizard')).result;
    check('build_wizard gives the address of the preview page', viaAction?.ok === true && viaAction.previewUrl === url + href, JSON.stringify(viaAction)?.slice(0, 300));
    const shown = (await action('preview_wizard')).result;
    const askedNow = (await (await fetch(url + 'dev/opened')).json()).opened;
    check('preview_wizard opens the preview page for the user, and says what the wizard sends to', shown?.opened === true && shown.url === url + href && shown.path === 'models/loan-pre-approval.wizard.html' && shown.submit?.targetOrigin === HOST && /Submit/.test(shown.note) && askedNow.filter(x => x === 'preview:models/loan-pre-approval.wizard.html').length === 3, JSON.stringify({ shown, askedNow }).slice(0, 400));

    // ---- what the server gives to the frame ----
    const disk = await readFile(join(ws, 'models', 'loan-pre-approval.wizard.html'), 'utf8');
    const copy = await fetch(url + 'api/wizard/preview-frame?path=' + encodeURIComponent('models/loan-pre-approval.wizard.html'));
    const copyText = await copy.text();
    check('the copy for the frame comes with a sandbox that has no origin', /^sandbox /.test(copy.headers.get('content-security-policy') ?? '') && !/allow-same-origin|allow-top-navigation|allow-popups/.test(copy.headers.get('content-security-policy')), String(copy.headers.get('content-security-policy')));
    check('the copy sends to the preview page, and the built file still sends only to its host', disk.includes(`"targetOrigin":"${HOST}"`) && !copyText.includes(HOST) && copyText.includes('"targetOrigin":"*"') && copyText.length < disk.length);
    check('the preview refuses a file that the workbench did not build', (await fetch(url + 'api/wizard/preview-frame?path=models%2Fother.wizard.html')).status >= 400 && (await fetch(url + 'api/wizard/preview-info?path=..%2Fx.wizard.html')).status >= 400);

    // ---- the preview page ----
    const pv = watch(await context.newPage());
    await pv.goto(url + href);
    await pv.waitForSelector('#main:not([hidden])');
    const frame = pv.frameLocator('#frame');
    const text = sel => pv.locator(sel).first().textContent();
    await frame.locator('[data-action="start"]').first().waitFor();
    check('the preview page names the wizard and its file', /Preview of “Loan pre-approval”/.test(await text('#title')) && (await text('#file')) === 'models/loan-pre-approval.wizard.html' && /Send to the case/.test(await text('#message')), await text('#title'));
    const sandbox = await pv.getAttribute('#frame', 'sandbox');
    check('the wizard runs in a frame without an origin', /allow-scripts/.test(sandbox) && !/allow-same-origin/.test(sandbox) && (await frame.locator('body').evaluate(() => window.origin)) === 'null', sandbox);
    /** Answers the questions of the wizard, up to its result page. */
    const toResult = async () => {
      await frame.locator('[data-action="start"]').first().click();
      for (let i = 0; i < 8 && !(await frame.locator('[data-action="submit"]').count()); i++) {
        for (const input of await frame.locator('.wz-card input').all()) if ((await input.getAttribute('type')) !== 'radio' && !(await input.inputValue())) await input.fill('30');
        await frame.locator('[data-action="next"]').first().click();
        await pv.waitForTimeout(250);
      }
      await frame.locator('[data-action="submit"]').first().waitFor({ timeout: 3000 });
    };
    const submit = async () => { await frame.locator('[data-action="submit"]').first().click(); await pv.waitForTimeout(400); };
    const state = () => frame.locator('[data-action="submit"]').first().getAttribute('data-state');
    await toResult();
    check('the Submit button of the wizard has the text of the sidecar', /Send to the case/.test(await frame.locator('[data-action="submit"]').first().textContent()));

    // Saved: the answer comes by itself
    await submit();
    check('the preview shows the message of the wizard in a readable form', /Result: Pre-approval/.test(await text('#message')) && /Answers/.test(await text('#message')) && /Monthly income/.test(await text('#message')) && (await pv.locator('#message .wz-v-row').count()) >= 6, (await text('#message')).slice(0, 200));
    check('the values have the look of the wizard (the style sheet loads under the strict policy)', (await pv.locator('#message .wz-v-row').first().evaluate(node => getComputedStyle(node).display)) === 'grid');
    check('the host answers Saved by itself, and the wizard says so', (await state()) === 'done' && /Submitted/.test(await frame.locator('.wz-submit-status').first().textContent()) && /The host answered: Saved/.test(await text('#answered')), `${await state()} ${await text('#answered')}`);
    await pv.click('#message summary:has-text("Technical details")');
    check('Technical details has the real address of the sidecar', (await text('#message .pv-tech')).includes(HOST) && /The built file is not changed/.test(await text('#message .pv-tech')) && /The first with this id/.test(await text('#message .pv-tech')), await text('#message .pv-tech'));
    await pv.click('#as-json');
    const json = JSON.parse(await text('#message .pv-pre.json'));
    check('JSON shows the message as it was sent', json.type === 'dmn-wizard:submit' && json.version === 1 && typeof json.id === 'string' && json.decision === 'Pre-approval' && typeof json.record === 'string' && 'Loan request' in json.inputs, JSON.stringify(json).slice(0, 200));
    await pv.click('#as-readable');

    // Error, and then a second try with the same answers
    await pv.click('#restart');
    await frame.locator('[data-action="start"]').first().waitFor();
    await toResult();
    await pv.check('input[name="answer"][value="error"]');
    await pv.fill('#error-text', 'The case is closed.');
    await submit();
    check('the answer Error shows its text in the wizard', (await state()) !== 'done' && /The case is closed\./.test(await frame.locator('.wz-submit-status').first().textContent()) && /The host answered: Error/.test(await text('#answered')), await frame.locator('.wz-submit-status').first().textContent());
    await pv.check('input[name="answer"][value="saved"]');
    await submit();
    check('a second try with the same answers has the same id, and the preview marks it', /Try 2 of the same answers/.test(await text('#message')) && (await pv.locator('#history button').count()) === 3 && (await state()) === 'done', await text('#message .pv-when'));

    // Ask me each time
    await pv.click('#restart');
    await frame.locator('[data-action="start"]').first().waitFor();
    await toResult();
    await pv.check('#ask-each');
    await submit();
    check('"Ask me each time" lets the wizard wait', (await pv.isVisible('#waiting')) && (await state()) === 'sending' && (await pv.locator('#answers').evaluate(node => node.disabled)), `${await state()} ${await pv.isVisible('#waiting')}`);
    await pv.click('#waiting [data-answer="saved"]');
    await pv.waitForTimeout(300);
    check('the answer that the user chooses goes to the wizard', (await state()) === 'done' && !(await pv.isVisible('#waiting')));

    // a wizard without Submit, and a file that is not built
    const other = await (await post('api/wizard/build', { path: 'models/example-report-delivery.dmn' })).json();
    await pv.goto(url + 'preview.html?path=' + encodeURIComponent(other.path));
    await pv.waitForSelector('#main:not([hidden])');
    await pv.frameLocator('#frame').locator('.wz').first().waitFor();
    check('a wizard without Submit shows, and the preview says how to add Submit', other.ok === true && /has no Submit button/.test(await text('#message')), JSON.stringify(other).slice(0, 200));
    // the next page asks for a file that is not there: the browser reports that request, and it is no fault
    const real = [...errors];
    await pv.goto(url + 'preview.html?path=models%2Fnot-built.wizard.html');
    await pv.waitForSelector('#problem:not([hidden])');
    check('the preview says so when the file is not a built wizard', /cannot show this file/.test(await text('#problem')) && (await pv.isHidden('#main')), await text('#problem'));
    check('the preview page and the wizard report no errors', real.length === 0, real.join(' | '));
  } finally {
    await context.close();
    server.kill();
    await rm(ws, { recursive: true, force: true }).catch(() => {});
  }
}
