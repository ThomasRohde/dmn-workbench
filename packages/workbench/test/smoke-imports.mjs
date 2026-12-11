// The imported models part of the smoke test (see smoke.mjs, which runs it). ONLY=imports runs this part alone.
// In a real browser it checks: a model with an import loads with its imported model, imported nodes on the Map,
// an imported element in Focus (read only), a missing file and a file with the wrong namespace (and how to fix
// them), the file watcher for imported files, the Imports panel (add, rename, remove, open), placing an imported
// node and connecting it, test cases with imported inputs and results, completion of qualified names, imported
// types in the type lists, the wizard preview and the built HTML file, the agent actions, and three panel widths.
import { readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const NS = 'https://example.org/dmn/rates';
// the checks must not depend on the line endings of the checkout
const sample = async name => (await readFile(resolve(here, '../samples', name), 'utf8')).replace(/\r\n/g, '\n');

export async function importsChecks({ page, check, action, shot, ws, URL, count, text }) {
  const QUOTE = await sample('quote-with-rates.dmn'), RATES = await sample('rates.dmn'), QUOTE_TESTS = await sample('quote-with-rates.tests.yaml');
  const put = (name, content) => writeFile(join(ws, 'models', name), content);
  const disk = async name => (await readFile(join(ws, 'models', name), 'utf8')).replace(/\r\n/g, '\n');
  // own copies of the samples, so that the other parts of the smoke test do not change what this part sees
  const asModel = (xml, id) => xml.replace('namespace="https://example.org/dmn/quote-with-rates"', `namespace="https://example.org/dmn/${id}"`).replace('id="quote_with_rates" name="Quote with rates"', `id="${id}" name="Quote ${id}"`);
  await put('imp-quote.dmn', asModel(QUOTE, 'imp-quote'));
  await put('imp-quote.tests.yaml', QUOTE_TESTS.replace('model: quote-with-rates.dmn', 'model: imp-quote.dmn'));
  // an import that no file of the workspace has: another namespace, and a file name that does not exist
  await put('imp-missing.dmn', asModel(QUOTE, 'imp-missing').replaceAll(NS, NS + '-gone').replace('locationURI="rates.dmn"', 'locationURI="gone.dmn"'));
  await put('imp-missing.tests.yaml', QUOTE_TESTS.replace('model: quote-with-rates.dmn', 'model: imp-missing.dmn'));
  // an import that points to a file with another namespace
  await put('imp-wrong.dmn', asModel(QUOTE, 'imp-wrong').replaceAll(NS, NS + '-old').replace('locationURI="rates.dmn"', 'locationURI="plain.dmn"'));
  await put('imp-wrong.tests.yaml', QUOTE_TESTS.replace('model: quote-with-rates.dmn', 'model: imp-wrong.dmn'));
  // a model without imports, to add one
  await put('imp-order.dmn', (await sample('order-price.dmn')).replace('namespace="https://example.org/dmn/order-price"', 'namespace="https://example.org/dmn/imp-order"'));
  await put('imp-order.tests.yaml', (await sample('order-price.tests.yaml')).replace('model: order-price.dmn', 'model: imp-order.dmn'));

  const st = () => page.evaluate(() => {
    const s = window.__workbench.getState();
    const m = s.model;
    const expr = id => { const e = m?.drgElements.find(x => x.id === id)?.expression; return e?.kind === 'literal' ? e.text : e?.kind === 'decisionTable' ? e.inputs.map(i => i.expression.text).join(' | ') : undefined; };
    const reqs = id => { const e = m?.drgElements.find(x => x.id === id); return [...(e?.informationRequirements ?? []).map(r => r.requiredInput ?? r.requiredDecision), ...(e?.knowledgeRequirements ?? []).map(r => r.requiredKnowledge)]; };
    return {
      file: s.filePath, dirty: s.rev !== s.savedRev, undo: s.undo.length, selected: s.selectedId, view: s.view, panel: s.importsPanel,
      imports: s.imports.map(i => ({ name: i.name, state: i.state, path: i.path, message: i.message, namespace: i.namespace })),
      modelImports: (m?.imports ?? []).map(i => ({ name: i.name, namespace: i.namespace, locationURI: i.locationURI })),
      passed: s.results.filter(r => r.pass === true).length, failed: s.results.filter(r => r.pass === false).length, cases: s.tests.cases.length,
      issues: s.issues.map(i => i.code + ': ' + i.message), values: s.results[s.caseIndex]?.evaluation?.values ?? null,
      shapes: Object.fromEntries((m?.diagrams[0]?.shapes ?? []).map(x => [x.dmnElementRef, x.bounds])),
      price: expr('d_price'), discount: expr('d_discount'), band: expr('d_band'), shipping: expr('d_shipping'), reqShipping: reqs('d_shipping'), reqPrice: reqs('d_price'),
      inputs: s.tests.cases.map(c => Object.keys(c.inputs ?? {})), expect: s.tests.cases.map(c => Object.keys(c.expect ?? {})), rail: s.railImported,
      types: (m?.drgElements ?? []).filter(e => e.variable).map(e => e.name + ':' + (e.variable.typeRef ?? '')),
    };
  });
  const saved = () => page.waitForFunction(() => { const s = window.__workbench.getState(); return s.rev === s.savedRev && !s.saving; });
  const open = async file => {
    if ((await st()).dirty) { await page.keyboard.press('Control+s'); await saved(); }
    const r = await action('open_file', { path: 'models/' + file });
    if (r.error) throw new Error('open ' + file + ': ' + r.error);
    await page.waitForFunction(f => window.__workbench.getState().filePath?.endsWith(f), file);
    await page.waitForTimeout(250);
  };
  const loaded = name => page.waitForFunction(n => window.__workbench.getState().imports.some(i => i.name === n && i.state === 'loaded'), name, { timeout: 8000 });
  const box = async sel => page.locator(sel).first().boundingBox();
  const node = id => `.map-svg .node[data-node="${id}"]`;
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  const view = async name => { await page.click(`.views button:has-text("${name}")`); await page.waitForTimeout(200); };

  // ---------------------------------------------------------------- 1. loading
  await page.setViewportSize({ width: 1360, height: 1348 });
  await open('imp-quote.dmn');
  await view('Split');
  let s = await st();
  check('a model with an import loads its imported model', s.imports.length === 1 && s.imports[0].state === 'loaded' && s.imports[0].path === 'models/rates.dmn' && s.issues.length === 0, JSON.stringify([s.imports, s.issues]));
  check('its test cases run with the imported decisions and inputs: 3 pass', s.passed === 3 && s.failed === 0 && s.values?.['rates.Base rate'] === 0.05 && s.values?.Price === 1050, JSON.stringify([s.passed, s.failed, s.values]));
  check('the tests file gives imported inputs and results by their qualified names', s.inputs[0].join() === 'Order,rates.Customer' && s.expect[0].includes('rates.Base rate'), JSON.stringify([s.inputs[0], s.expect[0]]));
  check('the Map draws 4 nodes of the model and 3 imported nodes, with 6 lines of the model and the 1 line between two imported nodes', (await count('.map-svg .node')) === 7 && (await count('.map-svg .node.imported')) === 3 && (await count('.map-svg .node.imported .imp-mark')) === 3 && (await count('.map-svg .edge:not(.imported)')) === 6 && (await count('.map-svg .edge.imported')) === 1
    && /^Connection from rates\.Customer to rates\.Base rate, in the imported model$/.test(await page.getAttribute('.map-svg .edge.imported', 'aria-label')),
    `${await count('.map-svg .node')} ${await count('.map-svg .node.imported')} ${await count('.map-svg .edge')}`);
  check('an imported node shows its qualified name and its value', /^Imported decision: rates\.Base rate, decision table, 3 rules, value 0\.05$/.test(await page.getAttribute(node(`${NS}#d_base_rate`), 'aria-label')), await page.getAttribute(node(`${NS}#d_base_rate`), 'aria-label'));
  check('the top bar shows that the model has an import', (await text('[data-imports-top]')).trim() === '1' && /imports rates/.test(await page.getAttribute('[data-imports-top]', 'title')));
  await page.click(node('d_price') + ' .shape');
  check('the breadcrumb of a decision shows its imported requirement', (await page.locator('.crumbs .crumb.imported').allTextContents()).join() === 'rates.Base rate', (await page.locator('.crumbs .crumb').allTextContents()).join());
  check('the live values show the result of the imported decision', /rates\.Base rate\s*0\.05/.test((await text('.live')).replace(/\s+/g, ' ')), (await text('.live')).slice(0, 200));
  await shot('40-imports-quote');

  // the toolbar of each node, in Split view (the Map is narrow there): inside the Map, and not over another node
  // with its tag and its values (seen in the Copilot app)
  const viewBefore = (await page.locator('.views button[aria-current="page"]').first().textContent())?.trim() || 'Map';
  await page.click('.views button:has-text("Split")');
  await page.waitForTimeout(400);
  const barFaults = [];
  for (const id of await page.locator('.map-svg .node').evaluateAll(ns => ns.map(n => n.getAttribute('data-node')))) {
    await page.click(node(id) + ' .shape');
    await page.waitForSelector('.node-actions');
    await page.waitForTimeout(120);
    const fault = await page.evaluate(id => {
      const r = e => e.getBoundingClientRect();
      const bar = r(document.querySelector('.node-actions')), panel = r(document.querySelector('.map-svg'));
      if (bar.left < panel.left - 1 || bar.right > panel.right + 1 || bar.top < panel.top - 1 || bar.bottom > panel.bottom + 1) return 'outside the Map';
      for (const n of document.querySelectorAll('.map-svg .node')) {
        if (n.getAttribute('data-node') === id) continue;
        const b = r(n);
        if (bar.left < b.right - 2 && b.left < bar.right - 2 && bar.top < b.bottom - 2 && b.top < bar.bottom - 2) return 'over ' + n.getAttribute('data-node') + ' bar ' + [bar.left, bar.top, bar.right, bar.bottom].map(Math.round) + ' node ' + [b.left, b.top, b.right, b.bottom].map(Math.round) + ' side ' + document.querySelector('.node-actions').dataset.side + ' panel ' + [panel.left, panel.top, panel.right, panel.bottom].map(Math.round);
      }
      return '';
    }, id);
    if (fault) barFaults.push(id + ': ' + fault);
  }
  check('in Split view the toolbar of each node is inside the Map and covers no other node', barFaults.length === 0, barFaults.join('; '));
  await page.keyboard.press('Escape');
  await page.click(`.views button:has-text("${viewBefore}")`);
  await page.waitForTimeout(300);

  // ---------------------------------------------------------------- 2. an imported element in Focus
  await page.locator(node(`${NS}#d_base_rate`)).dispatchEvent('dblclick');
  await page.waitForSelector('[data-imported-banner]');
  check('double-click opens the imported decision in Focus, read only', (await count('.focus.imported')) === 1 && /Imported, read only/.test(await text('[data-imported-banner]')) && /models\/rates\.dmn/.test(await text('[data-imported-banner]')) && /Used here by\s*Price/.test(await text('[data-imported-banner]')), await text('[data-imported-banner]'));
  check('its own table shows, with the rule that matched and the reason', (await count('.focus .dt')) >= 1 && /Why 0\.05\?/.test(await text('.focus .why')) && /Imported: read only/.test(await text('.focus .pills')), (await text('.focus .why').catch(() => 'no why')));
  check('nothing of it can be changed: no rename, no type list, no Copilot change menu', (await page.locator('.focus .title-btn').isDisabled()) && (await count('.focus .focus-head select')) === 0, `${await count('.focus .focus-head select')}`);
  await page.locator(node(`${NS}#in_customer`)).dispatchEvent('dblclick');
  await page.waitForTimeout(200);
  check('an imported input shows the fields of its imported type and its value in the test case', /rates\.tRegion/.test(await text('.focus .input-panel')) && (await page.inputValue('.focus .input-panel input')) === 'Ann', (await text('.focus .input-panel')).slice(0, 160));
  // version 1.1: the calls and "Try it" for a function of an imported model
  await page.locator(node(`${NS}#bkm_discount`)).dispatchEvent('dblclick');
  await page.waitForSelector('.focus .try');
  const callsText = (await text('.focus .calls')).replace(/\s+/g, ' ');
  check('an imported function shows its calls in the selected test case, with the decision that called it', /Discount/.test(callsText) && /years/.test(callsText) && (await count('.focus .call-list li')) >= 1, callsText.slice(0, 200));
  await page.fill('.focus .try #try-0', '7');
  await page.waitForFunction(() => document.querySelector('.focus [data-try-result]')?.textContent?.trim() === '0.1').catch(() => {});
  check('"Try it" calls the imported function with your own value', (await text('.focus [data-try-result]')).trim() === '0.1' && (await count('.focus .try .issues li')) === 0, await text('.focus [data-try-result]'));
  await shot('40b-imported-function-try');
  await page.click(node(`${NS}#bkm_discount`) + ' .shape');
  await page.waitForSelector('.node-actions [data-open-own]');
  check('a selected imported node offers "Its own model" and removal from the Map, and no rename', (await count('.node-actions button:has-text("Rename")')) === 0 && (await count('.node-actions button[aria-label="Remove from the Map"]')) === 1);
  await page.keyboard.press('F2');
  check('F2 on an imported node does not start a rename', (await count('.node-rename')) === 0 && /imported/.test(await text('.toast')));
  await page.click('.toast').catch(() => {});
  await page.click(node(`${NS}#bkm_discount`) + ' .shape', { button: 'right' });
  await page.waitForSelector('.cp-menu');
  const menuText = (await text('.cp-menu')).replace(/\s+/g, ' ');
  check('the menu of an imported node: open read only, open in its own model, remove from the Map, and Copilot can explain it', /Open in Focus \(read only\)/.test(menuText) && /Open in its own model/.test(menuText) && /Remove from the Map/.test(menuText) && !/Rename/.test(menuText) && /Explain/.test(menuText) && !/Write the logic|Simplify|Convert/.test(menuText), menuText.slice(0, 300));
  await page.keyboard.press('Escape');

  // ---------------------------------------------------------------- 3. completion and types
  await page.click(node('d_price') + ' .shape');
  await page.waitForSelector('.feel-editor .cm-content');
  await page.click('.feel-editor .cm-content');
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' + rates.');
  await page.waitForSelector('.cm-tooltip-autocomplete li');
  await page.waitForTimeout(200);
  let options = (await page.locator('.cm-tooltip-autocomplete li').allTextContents()).join(' | ');
  check('after "rates." the FEEL editor offers the elements of the import that the decision can use', /Base rate/.test(options) && /imported/.test(options) && !/Order/.test(options), options);
  await page.keyboard.type('Ba');
  await page.waitForTimeout(250);
  await page.keyboard.press('Enter');
  // the editor gives its text to the model a moment after the last key, and the cases run after that
  await page.waitForFunction(() => window.__workbench.getState().results[0]?.evaluation?.values.Price === 1050.05, null, { timeout: 5000 }).catch(() => {});
  s = await st();
  check('the completion writes the qualified name', /\+ rates\.Base rate$/.test(s.price ?? ''), s.price);
  check('the engine accepts the expression with the qualified name', s.issues.length === 0 && s.values?.Price === 1050.05, JSON.stringify([s.issues, s.values?.Price]));
  await page.keyboard.press('Escape');
  await page.click('.rail-head h2');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  await page.click(node('d_discount') + ' .shape');
  await page.click('.feel-editor .cm-content');
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' + ra');
  await page.waitForSelector('.cm-tooltip-autocomplete li');
  await page.waitForTimeout(200);
  options = (await page.locator('.cm-tooltip-autocomplete li').allTextContents()).join(' | ');
  check('typing the first letters offers the qualified names: the input and the function', /rates\.Customer/.test(options) && /rates\.Loyalty discount/.test(options), options);
  await page.keyboard.press('Escape');
  await page.keyboard.type('tes.Customer.');
  await page.waitForSelector('.cm-tooltip-autocomplete li');
  await page.waitForTimeout(200);
  options = (await page.locator('.cm-tooltip-autocomplete li').allTextContents()).join(' | ');
  check('after an imported input and a dot, the fields of its imported type are offered', /loyalty years/.test(options) && /region/.test(options), options);
  await page.keyboard.press('Escape');
  await page.click('.rail-head h2');
  while ((await st()).undo > 0) { await page.keyboard.press('Control+z'); await page.waitForTimeout(120); }
  await page.click(node('in_order') + ' .shape');
  const typeOptions = await page.locator('.focus .focus-head select[aria-label="Type"] option').allTextContents();
  check('the type list has the types of the imported model', typeOptions.includes('rates.tCustomer') && typeOptions.includes('rates.tRegion') && typeOptions.includes('tOrder'), typeOptions.join());
  await page.selectOption('.focus .focus-head select[aria-label="Type"]', '__types');
  await page.waitForSelector('[data-imported-types]');
  check('the data types editor lists the imported types, read only', /rates\.tCustomer/.test(await text('[data-imported-types]')) && /name: string, region: rates\.tRegion/.test(await text('[data-imported-types]')), (await text('[data-imported-types]')).slice(0, 200));

  // ---------------------------------------------------------------- 4. test cases with imported inputs and results
  await page.click(node('d_price') + ' .shape');
  check('results of imported decisions are not columns of the rail by default', !/rates\.Base rate/.test(await text('.cases thead')), await text('.cases thead'));
  await page.click('[data-rail-imported]');
  await page.waitForSelector('.imp-rail-menu');
  check('"Imported results" lists the imported decisions of the cases', /rates\.Base rate/.test(await text('.imp-rail-menu')));
  await page.click('.imp-rail-menu label:has-text("rates.Base rate")');
  await page.waitForTimeout(200);
  check('the chosen imported decision becomes a column with its values and its check', /rates\.Base rate/.test(await text('.cases thead')) && (await page.locator('.cases tbody tr').first().locator('td.pass').count()) === 4 && /0\.09/.test(await page.locator('.cases tbody tr').nth(1).textContent()), await text('.cases thead'));
  await page.keyboard.press('Escape');
  await page.locator('.cases tbody tr').first().dblclick();
  await page.waitForSelector('.case-dialog');
  const caseText = (await text('.case-dialog')).replace(/\s+/g, ' ');
  check('the case editor shows the imported input with the fields of its type, and the imported result', /rates\.Customer\s*rates\.tCustomer/.test(caseText) && /loyalty years/.test(caseText) && /rates\.Base rate/.test(caseText), caseText.slice(0, 400));
  await page.locator('.case-dialog fieldset:has(legend:has-text("rates.Customer")) select').selectOption({ label: 'West' });
  await page.waitForFunction(() => window.__workbench.getState().results[0]?.evaluation?.values['rates.Base rate'] === 0.09);
  s = await st();
  check('a change of an imported input runs the case again: the imported decision and the price follow', s.values?.['rates.Base rate'] === 0.09 && s.values?.Price === 1090 && s.failed === 1, JSON.stringify(s.values));
  await shot('41-imports-case');
  await page.click('.case-dialog button:has-text("Done")');
  await page.click('.rail-head button:has-text("Add case")');
  await page.waitForSelector('.case-dialog');
  s = await st();
  check('a new case has a value for the imported input, under its qualified name', s.inputs[s.cases - 1].join() === 'Order,rates.Customer' && s.cases === 4, JSON.stringify(s.inputs));
  await page.click('.case-dialog button:has-text("Done")');
  await page.keyboard.press('Control+s');
  await saved();
  const yaml = await disk('imp-quote.tests.yaml');
  check('the saved tests file has the qualified names, and keeps its comments', /^ {6}rates\.Customer:/m.test(yaml) && /rates\.Base rate: 0\.05 +# a result of the imported model/.test(yaml) && /region: West/.test(yaml) && yaml.startsWith('# Test cases for the quote model.'), yaml.slice(0, 500));
  const dmn = await disk('imp-quote.dmn');
  check('the saved model writes the shapes of imported nodes with a namespace prefix', /xmlns:rates="https:\/\/example\.org\/dmn\/rates"/.test(dmn) && /dmnElementRef="rates:in_customer"/.test(dmn) && /dmnElementRef="rates:d_base_rate"/.test(dmn) && /<requiredDecision href="https:\/\/example\.org\/dmn\/rates#d_base_rate"\/>/.test(dmn) && !/dmnElementRef="https:/.test(dmn), dmn.match(/dmnElementRef="[^"]*"/g)?.join());
  const before = (await st()).shapes[`${NS}#in_customer`];
  await open('plain.dmn');
  await open('imp-quote.dmn');
  s = await st();
  check('after a reload the imported nodes are where they were', JSON.stringify(s.shapes[`${NS}#in_customer`]) === JSON.stringify(before) && s.imports[0]?.state === 'loaded' && (await count('.map-svg .node.imported')) === 3, JSON.stringify([before, s.shapes[`${NS}#in_customer`]]));

  // ---------------------------------------------------------------- 5. the wizard with imports
  await view('Wizard');
  await page.waitForSelector('.wv-frame');
  const frame = page.frameLocator('.wv-frame');
  await frame.locator('.wz-title').first().waitFor();
  const first = (await frame.locator('.wz').textContent()).replace(/\s+/g, ' ');
  check('the wizard preview works for a model with imports: a step for the imported input', /Order/.test(first) && /Customer/.test(first) && !/Rates.Customer/i.test(first) && (await count('[data-wizard-status="errors"]')) === 0, first.slice(0, 300));
  await page.click('[data-build]');
  await page.waitForSelector('[data-build="ok"]', { timeout: 20000 });
  const htmlPath = join(ws, 'models', 'imp-quote.wizard.html');
  const html = await readFile(htmlPath, 'utf8');
  const data = JSON.parse(/<script type="application\/json" id="wizard-data">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '{}');
  check('"Build HTML file" puts the imported model into the HTML file', (await stat(htmlPath)).size > 100000 && data.imports?.length === 1 && data.imports[0].includes('Loyalty discount') && data.dmnXml.includes('imp-quote'), JSON.stringify(Object.keys(data)));
  const built = await page.context().newPage();
  const builtErrors = [];
  built.on('pageerror', e => builtErrors.push(e.message));
  built.on('console', m => { if (m.type() === 'error') builtErrors.push(m.text()); });
  await built.goto(URL + (await page.getAttribute('[data-open-built]', 'href')));
  await built.waitForSelector('.wz-title');
  await built.locator('[data-action="start"]').click();
  await built.locator('.wz-card input').first().fill('1000');
  await built.locator('.wz-actions button').last().click();
  await built.waitForTimeout(200);
  const step2 = (await built.locator('.wz').textContent()).replace(/\s+/g, ' ');
  await built.locator('.wz-card input').first().fill('Bo');
  await built.locator('.wz-card label:has-text("West"), .wz-card option:has-text("West")').first().click().catch(async () => { await built.locator('.wz-card select').first().selectOption({ label: 'West' }); });
  await built.locator('.wz-card input').last().fill('6');
  await built.locator('.wz-actions button').last().click();
  await built.waitForTimeout(400);
  const result = (await built.locator('.wz').textContent()).replace(/\s+/g, ' ');
  check('the built file runs alone: it asks for the imported input and gives the price', /region/i.test(step2) && /981/.test(result) && builtErrors.length === 0 && (await built.locator('.wz-boot-error').count()) === 0, JSON.stringify([step2.slice(0, 160), result.slice(0, 260), builtErrors]));
  await built.close();
  await shot('42-imports-wizard');
  const viaAction = (await action('build_wizard')).result;
  check('build_wizard (the agent action) builds it too, and says how many imported models it has', viaAction?.ok === true && viaAction.importedModels === 1, JSON.stringify(viaAction)?.slice(0, 200));
  await view('Split');

  // ---------------------------------------------------------------- 6. a file that is not found; the file watcher
  await open('imp-missing.dmn');
  await page.waitForSelector('[data-import-problems]');
  s = await st();
  check('a missing imported file shows: a bar at the top, the state of the import, and failing cases', s.imports[0]?.state === 'missing' && /is not loaded/.test(await text('[data-import-problems]')) && /The file "gone\.dmn" was not found/.test(await text('[data-import-problems]')) && s.failed === 3, JSON.stringify([s.imports, s.failed]));
  check('the problem is listed once: the load problem, not the same from the check', s.issues.filter(i => /^IMPORT_MISSING/.test(i)).length === 1, JSON.stringify(s.issues.slice(0, 4)));
  check('the Map keeps the imported nodes, marked as not found', (await count('.map-svg .node.imported.missing')) === 3 && /not found/.test(await text('.map-svg .node.imported.missing .imp-mark')));
  check('the Imports buttons show the problem', (await count('[data-imports-top].warn')) === 1 && (await count('[data-imports].warn')) === 1);
  await shot('43-imports-missing');
  await put('gone.dmn', RATES.replace(`namespace="${NS}"`, `namespace="${NS}-gone"`));
  await loaded('rates');
  await page.waitForFunction(() => window.__workbench.getState().results.every(r => r.pass === true));
  s = await st();
  check('when the missing file appears on disk, it is loaded at once and the cases pass', s.imports[0].path === 'models/gone.dmn' && s.passed === 3 && s.issues.length === 0 && (await count('[data-import-problems]')) === 0 && (await count('.map-svg .node.imported.missing')) === 0, JSON.stringify([s.imports, s.passed, s.issues]));
  await put('gone.dmn', RATES.replace(`namespace="${NS}"`, `namespace="${NS}-gone"`).replace('<outputEntry><text>0.05</text>', '<outputEntry><text>0.5</text>'));
  await page.waitForFunction(() => window.__workbench.getState().results[0]?.evaluation?.values['rates.Base rate'] === 0.5, null, { timeout: 8000 });
  s = await st();
  check('a change of an imported file on disk is loaded, and the cases run again', s.values.Price === 1500 && s.failed === 1 && !s.dirty, JSON.stringify([s.values, s.failed, s.dirty]));

  // version 1.1: the problems that the imported model has itself
  const GONE = RATES.replace(`namespace="${NS}"`, `namespace="${NS}-gone"`);
  await put('gone.dmn', GONE.replace('</definitions>', '  <decision id="d_bad" name="Bad"><variable name="Bad"/><literalExpression id="d_bad_x"><text>1 +</text></literalExpression></decision>\n</definitions>'));
  await page.waitForFunction(() => window.__workbench.getState().issues.some(i => i.elementName === 'Bad'), null, { timeout: 8000 });
  const ownIssue = await page.evaluate(() => { const i = window.__workbench.getState().issues.find(x => x.elementName === 'Bad'); return { ...i }; });
  check('a problem of the imported model is in the list of the open model, with the name of its model', ownIssue.importName === 'rates' && ownIssue.modelNamespace === NS + '-gone' && ownIssue.elementId === `${NS}-gone#d_bad` && ownIssue.severity === 'error', JSON.stringify(ownIssue));
  await page.waitForTimeout(400);
  const checked = (await action('validate_model')).result;
  const theirs = (checked?.problems ?? []).find(p => p.element === 'Bad');
  check('validate_model has it too, and says in which model it is', theirs?.importedModel === 'rates' && /^In the imported model "rates" \(gone\.dmn\): /.test(theirs.message), JSON.stringify(checked?.problems).slice(0, 300));
  await page.click('[data-imports-top]');
  await page.waitForSelector('.imports-dialog [data-import-own-problems]');
  const ownText = (await text('.imports-dialog [data-import-own-problems]')).replace(/\s+/g, ' ');
  check('the Imports panel shows the problems of the imported model at its import', /This model has 1 problem of its own/.test(ownText) && /Bad: /.test(ownText), ownText.slice(0, 200));
  await shot('43b-imports-own-problems');
  await page.click('.imports-dialog button:has-text("Done")');
  await put('gone.dmn', GONE);
  await page.waitForFunction(() => !window.__workbench.getState().issues.some(i => i.elementName === 'Bad'), null, { timeout: 8000 });
  check('when the imported file is correct again, its problem is gone', (await st()).issues.length === 0, JSON.stringify((await st()).issues));

  // ---------------------------------------------------------------- 7. a file with the wrong namespace; "Choose the file…"
  await open('imp-wrong.dmn');
  await page.waitForSelector('[data-import-problems]');
  await page.click('[data-import-problems] button:has-text("Choose the file…")');
  await page.waitForSelector('.imports-dialog');
  s = await st();
  check('a file with another namespace is named as the problem', s.imports[0]?.state === 'wrong-namespace' && /Wrong namespace/.test(await text('.imports-dialog [data-import-state]')) && /models\/plain\.dmn.*another namespace/.test(await text('.imports-dialog [data-import-message]')), JSON.stringify(s.imports));
  await shot('44-imports-panel-problem');
  await page.click('.imports-dialog [data-import-choose]');
  await page.waitForSelector('.imports-dialog .imp-row [data-import-file]');
  await page.selectOption('.imports-dialog .imp-row [data-import-file]', 'models/rates.dmn');
  await page.click('.imports-dialog .imp-row [data-import-use]');
  // version 1.1: the file has another namespace than the import, so the panel asks first
  await page.waitForSelector('[data-import-namespace]');
  const askText = (await text('[data-import-namespace]')).replace(/\s+/g, ' ');
  check('"Choose the file…" asks before the import takes another namespace', /has another namespace/.test(askText) && askText.includes(NS + '-old') && askText.includes(NS) && (await st()).modelImports[0].namespace === NS + '-old' && !(await st()).dirty, askText.slice(0, 260));
  await shot('44b-imports-other-namespace');
  await page.click('[data-import-keep]');
  check('"Keep the namespace" changes nothing', (await count('[data-import-namespace]')) === 0 && (await st()).modelImports[0].locationURI === 'plain.dmn' && !(await st()).dirty);
  await page.click('.imports-dialog .imp-row [data-import-use]');
  await page.click('[data-import-take]');
  await loaded('rates');
  await page.waitForFunction(() => window.__workbench.getState().results.every(r => r.pass === true)).catch(async e => { throw new Error(e.message + ' State: ' + JSON.stringify(await st()).slice(0, 1500)); });
  s = await st();
  check('"Choose the file…" sets locationURI and the namespace of the chosen file, and the model works', s.modelImports[0].locationURI === 'rates.dmn' && s.modelImports[0].namespace === NS && s.passed === 3 && s.issues.length === 0 && s.dirty && s.reqPrice.includes(`${NS}#d_base_rate`), JSON.stringify([s.modelImports, s.passed, s.issues, s.reqPrice]));
  check('the panel shows the import as loaded', /Loaded/.test(await text('.imports-dialog [data-import-state]')) && (await count('.imports-dialog [data-import-message]')) === 0 && (await count('[data-import-problems]')) === 0);
  await page.click('.imports-dialog button:has-text("Done")');
  await page.click('.rail-head h2');
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => window.__workbench.getState().imports[0]?.state === 'wrong-namespace');
  check('undo takes the choice back, and the problem shows again', (await st()).modelImports[0].locationURI === 'plain.dmn' && (await count('[data-import-problems]')) === 1);
  await page.keyboard.press('Control+y');
  await loaded('rates');
  await page.keyboard.press('Control+s');
  await saved();
  check('the corrected import is saved in the model file', /<import [^>]*namespace="https:\/\/example\.org\/dmn\/rates"[^>]*locationURI="rates\.dmn"/.test(await disk('imp-wrong.dmn')));

  // ---------------------------------------------------------------- 8. the Imports panel: add, place, connect, rename, remove, open
  await open('imp-order.dmn');
  check('a model without imports shows no import count', (await count('[data-imports-top]')) === 1 && (await text('[data-imports-top]')).trim() === '');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('Imports');
  await page.waitForTimeout(150);
  await page.keyboard.press('Enter');
  await page.waitForSelector('.imports-dialog');
  check('Go to opens the Imports panel, which says that the model imports nothing yet', /imports no other model yet/.test(await text('.imports-dialog')));
  await page.waitForSelector('.imports-dialog .imp-add [data-import-file]');
  const fileOptions = await page.locator('.imports-dialog .imp-add [data-import-file] option').evaluateAll(os => os.map(o => o.value));
  check('the files to import are the other models of the workspace', fileOptions.includes('models/rates.dmn') && !fileOptions.includes('models/imp-order.dmn'), fileOptions.join());
  await page.selectOption('.imports-dialog .imp-add [data-import-file]', 'models/rates.dmn');
  await page.click('.imports-dialog .imp-add [data-import-use]');
  await loaded('rates');
  s = await st();
  check('"Add import" fills in the name, the namespace and the file', JSON.stringify(s.modelImports) === JSON.stringify([{ name: 'rates', namespace: NS, locationURI: 'rates.dmn' }]) && s.dirty, JSON.stringify(s.modelImports));
  check('the panel lists the import with its file, model, namespace and state', /models\/rates\.dmn/.test(await text('.imp-row')) && /Rates · 3 elements/.test(await text('.imp-row')) && /https:\/\/example\.org\/dmn\/rates/.test(await text('.imp-row')) && /Loaded/.test(await text('.imp-row [data-import-state]')), await text('.imp-row'));
  check('a model cannot be imported twice: its file is not offered again', !(await page.locator('.imports-dialog .imp-add [data-import-file] option').evaluateAll(os => os.map(o => o.value))).includes('models/rates.dmn'));
  await shot('45-imports-panel');
  for (const width of [570, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(300);
    const d = await box('.imports-dialog');
    check(`width ${width}: the Imports panel fits the page`, (await overflow()) <= 0 && d.x >= 0 && d.x + d.width <= width + 1, JSON.stringify(d));
  }
  await page.setViewportSize({ width: 1360, height: 1348 });
  await page.click('.imports-dialog button:has-text("Done")');
  await view('Map');
  await page.click('[data-imports]');
  await page.waitForSelector('.imp-palette');
  check('the Map has a list of the elements of the imported model', (await page.locator('.imp-palette [data-imported]').evaluateAll(els => els.map(e => e.dataset.imported))).join() === 'rates.Customer,rates.Base rate,rates.Loyalty discount');
  await page.click('.imp-palette [data-imported="rates.Base rate"]');
  await page.waitForSelector(node(`${NS}#d_base_rate`));
  s = await st();
  check('a click puts the imported decision on the Map and selects it', s.selected === `${NS}#d_base_rate` && !!s.shapes[`${NS}#d_base_rate`] && (await count('.map-svg .node.imported')) === 1 && /on the Map/.test(await text('.imp-palette [data-imported="rates.Base rate"]')), JSON.stringify(s.shapes[`${NS}#d_base_rate`]));
  await shot('46-imports-palette');
  for (const width of [570, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(300);
    const p = await box('.imp-palette'), stage = await box('.map-stage');
    check(`width ${width}: the list of imported elements is inside the Map`, (await overflow()) <= 0 && p.x >= stage.x && p.x + p.width <= stage.x + stage.width + 1 && p.y + p.height <= stage.y + stage.height + 1, JSON.stringify([p, stage]));
  }
  await page.setViewportSize({ width: 1360, height: 1348 });
  await page.waitForTimeout(300);
  await page.click('.imp-palette button[aria-label="Close the list"]');
  // connect: drag from the small circle of the imported node to a decision of the model
  await page.click('.map-toolbar button:has-text("Fit")');
  await page.waitForTimeout(300);
  const from = await box(node(`${NS}#d_base_rate`) + ' .handle circle:not(.handle-hit)'), to = await box(node('d_shipping') + ' .shape');
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  s = await st();
  check('a drag from the imported node to a decision makes the requirement with namespace#id', s.reqShipping.includes(`${NS}#d_base_rate`) && (await count(`.map-svg .edge`)) === 8, JSON.stringify(s.reqShipping));
  // the other way round gives a clear refusal for two imported elements; a local decision cannot be required by an imported one
  await page.click('[data-imports]');
  await page.click('.imp-palette [data-imported="rates.Customer"]');
  await page.waitForSelector(node(`${NS}#in_customer`));
  await page.click('.imp-palette button[aria-label="Close the list"]');
  await page.click('.map-toolbar button:has-text("Fit")');
  await page.waitForTimeout(300);
  const a = await box(node(`${NS}#in_customer`) + ' .handle circle:not(.handle-hit)'), b = await box(node(`${NS}#d_base_rate`) + ' .shape');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
  await page.mouse.up();
  await page.waitForSelector('.toast.error');
  check('a new line between two imported elements is refused with a reason, and the line that their own model has shows', /Both elements are imported/.test(await text('.toast.error')) && (await count('.map-svg .edge:not(.imported)')) === 8 && (await count('.map-svg .edge.imported')) === 1, await text('.toast.error'));
  // use the imported decision in FEEL, then rename the import
  await page.locator(node('d_shipping')).dispatchEvent('dblclick');
  await view('Split');
  await page.waitForSelector('.feel-editor .cm-content');
  await page.click('.feel-editor .cm-content');
  await page.keyboard.press('Control+End');
  await page.keyboard.type(' and rates.Base rate < 1');
  await page.waitForTimeout(400);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => / and rates\.Base rate < 1$/.test(window.__workbench.getState().model.drgElements.find(e => e.id === 'd_shipping')?.expression?.text ?? ''), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
  s = await st();
  check('the decision can use the imported decision in its FEEL', / and rates\.Base rate < 1$/.test(s.shipping) && s.issues.length === 0, JSON.stringify([s.shipping, s.issues]));
  await page.click('.rail-head h2');
  // a test value for the imported input, so that the rename has something to rename in the tests
  await page.locator('.cases tbody tr').first().dblclick();
  await page.waitForSelector('.case-dialog fieldset:has(legend:has-text("rates.Customer"))');
  await page.locator('.case-dialog fieldset:has(legend:has-text("rates.Customer")) select').selectOption({ label: 'South' });
  await page.click('.case-dialog button:has-text("Done")');
  await page.waitForFunction(() => window.__workbench.getState().results[0]?.evaluation?.values['rates.Base rate'] === 0.07, null, { timeout: 5000 }).catch(() => {});
  s = await st();
  check('the imported input that the decision now needs is an input of the test cases', s.inputs[0].includes('rates.Customer') && s.values?.['rates.Base rate'] === 0.07, JSON.stringify([s.inputs[0], s.values]));
  const undoBefore = s.undo;
  await page.click('[data-imports-top]');
  await page.waitForSelector('.imports-dialog .imp-name input');
  await page.fill('.imports-dialog .imp-name input', 'Order');
  await page.waitForTimeout(100);
  check('a name that the model uses already is refused while typing', /has an element with the name "Order"/.test(await text('.imports-dialog .imp-row .expect-fail')));
  await page.fill('.imports-dialog .imp-name input', 'shared');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__workbench.getState().model.imports[0].name === 'shared');
  await page.waitForTimeout(300);
  s = await st();
  check('a rename of the import changes the qualified names in FEEL and in the tests, in one undo step', / and shared\.Base rate < 1$/.test(s.shipping) && s.inputs[0].includes('shared.Customer') && !s.inputs[0].includes('rates.Customer') && s.undo === undoBefore + 1 && s.issues.length === 0 && s.values?.['shared.Base rate'] === 0.07, JSON.stringify([s.shipping, s.inputs[0], s.undo - undoBefore, s.issues, s.values]));
  check('the imported node on the Map has the new name', /shared\.Base rate/.test(await page.getAttribute(node(`${NS}#d_base_rate`), 'aria-label')));
  // remove: refused while the import is used
  await page.click('.imports-dialog [data-import-remove]');
  await page.waitForSelector('[data-import-uses]');
  const usesText = (await text('[data-import-uses]')).replace(/\s+/g, ' ');
  check('"Remove" is refused while the import is used, with a clear list of the uses', /is still used, so it was not removed/.test(usesText) && /"Free shipping" has a line to shared\.Base rate/.test(usesText) && /The logic of "Free shipping" uses names that start with shared\./.test(usesText) && /The test case .* has shared\.Customer/.test(usesText) && (await st()).modelImports.length === 1, usesText.slice(0, 400));
  await shot('47-imports-remove');
  await page.click('[data-import-uses] button:has-text("Keep the import")');
  await page.click('.imports-dialog button:has-text("Done")');
  await page.click('.rail-head h2');
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => window.__workbench.getState().model.imports[0].name === 'rates');
  s = await st();
  check('undo brings the old name back everywhere', / and rates\.Base rate < 1$/.test(s.shipping) && s.inputs[0].includes('rates.Customer') && s.issues.length === 0, JSON.stringify([s.shipping, s.inputs[0]]));
  // save, and look at the file
  await page.keyboard.press('Control+s');
  await saved();
  const orderXml = await disk('imp-order.dmn');
  check('the saved file has the import, the requirement and the shape of the imported node', /<import [^>]*name="rates"[^>]*namespace="https:\/\/example\.org\/dmn\/rates"[^>]*locationURI="rates\.dmn"/.test(orderXml) && /<requiredDecision href="https:\/\/example\.org\/dmn\/rates#d_base_rate"\/>/.test(orderXml) && /dmnElementRef="rates:d_base_rate"/.test(orderXml), orderXml.match(/<import[^>]*>/)?.[0]);
  check('the saved tests file has the imported input under its qualified name', /rates\.Customer:/.test(await disk('imp-order.tests.yaml')));
  // remove the imported node from the Map: the element stays in its model, the line goes
  await view('Map');
  await page.click(node(`${NS}#in_customer`) + ' .shape');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(200);
  s = await st();
  check('Delete takes an imported node off the Map only', !s.shapes[`${NS}#in_customer`] && (await count('.map-svg .node.imported')) === 1 && s.modelImports.length === 1);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(200);
  // remove the import with its uses
  await page.click('[data-imports-top]');
  await page.waitForSelector('.imports-dialog [data-import-remove]');
  await page.click('.imports-dialog [data-import-remove]');
  await page.waitForSelector('[data-import-uses]');
  await page.click('[data-import-remove-uses]');
  await page.waitForFunction(() => window.__workbench.getState().model.imports.length === 0);
  await page.waitForTimeout(300);
  s = await st();
  check('"Remove the uses too" removes the import, its nodes, its lines and its test values', s.modelImports.length === 0 && s.imports.length === 0 && !s.reqShipping.some(r => r.includes('#')) && !Object.keys(s.shapes).some(k => k.includes('#')) && !s.inputs[0].includes('rates.Customer') && (await count('.map-svg .node.imported')) === 0, JSON.stringify([s.modelImports, s.reqShipping, s.inputs[0]]));
  check('FEEL text is left to the user, and the engine says what is wrong', / and rates\.Base rate < 1$/.test(s.shipping) && s.issues.length > 0, JSON.stringify([s.shipping, s.issues.slice(0, 2)]));
  await page.click('.imports-dialog button:has-text("Done")');
  await page.click('.rail-head h2');
  await page.keyboard.press('Control+z');
  await loaded('rates');
  s = await st();
  check('undo brings the import back with all its uses', s.modelImports.length === 1 && s.reqShipping.includes(`${NS}#d_base_rate`) && s.inputs[0].includes('rates.Customer') && s.issues.length === 0 && (await count('.map-svg .node.imported')) === 2, JSON.stringify([s.modelImports, s.reqShipping, s.issues]));
  // open the imported model: with unsaved changes the workbench asks first
  await page.click('[data-imports-top]');
  await page.waitForSelector('.imports-dialog [data-import-open]');
  await page.fill('.imports-dialog .imp-name input', 'prices');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__workbench.getState().model.imports[0].name === 'prices');
  await page.click('.imports-dialog [data-import-open]');
  await page.waitForSelector('.dialog.confirm');
  check('"Open" asks about unsaved changes before it leaves the model', /changes that are not saved/.test(await text('.dialog.confirm')) && (await count('.imports-dialog')) === 0);
  await page.click('.dialog.confirm button:has-text("Save and go on")');
  await page.waitForFunction(() => window.__workbench.getState().filePath === 'models/rates.dmn');
  await page.waitForTimeout(300);
  s = await st();
  check('"Open" switches to the imported model, which is a model like any other', s.file === 'models/rates.dmn' && s.passed === 2 && (await count('.map-svg .node.imported')) === 0 && (await count('.map-svg .node')) === 3, JSON.stringify([s.file, s.passed]));

  // ---------------------------------------------------------------- 9. the agent actions
  await open('imp-quote.dmn');
  await page.waitForTimeout(400); // the page sends its state to the extension a moment after a change
  const summary = (await action('get_model_summary')).result;
  const imp = summary?.imports?.[0];
  check('get_model_summary lists the imports with the qualified names of their elements', imp?.name === 'rates' && imp.state === 'loaded' && imp.file === 'models/rates.dmn' && imp.elements.map(e => e.name).join() === 'rates.Customer,rates.Base rate,rates.Loyalty discount' && imp.dataTypes.includes('rates.tCustomer'), JSON.stringify(summary?.imports)?.slice(0, 400));
  check('the elements of the summary name the imported elements that they read and call', JSON.stringify(summary.elements.find(e => e.name === 'Discount')?.reads) === '["rates.Customer"]' && JSON.stringify(summary.elements.find(e => e.name === 'Discount')?.calls) === '["rates.Loyalty discount"]', JSON.stringify(summary.elements.find(e => e.name === 'Discount')));
  const element = (await action('get_element', { element: 'rates.Base rate' })).result;
  check('get_element works for an imported element, with its table and where it comes from', element?.name === 'rates.Base rate' && element.imported?.import === 'rates' && element.imported.file === 'models/rates.dmn' && element.rules?.length === 3 && /Base rate/.test(element.asText ?? '') && element.check === 'No gaps or overlaps', JSON.stringify(element)?.slice(0, 400));
  const list = (await action('list_imports')).result;
  check('list_imports gives the imports, where they are used, and the files that can be imported', list?.imports?.[0]?.usedIn?.some(u => /"Price" has a line to rates\.Base rate/.test(u)) && list.imports[0].elements.every(e => e.id.startsWith(NS + '#')) && list.modelsInTheWorkspace.some(m => m.file === 'models/plain.dmn') && !list.modelsInTheWorkspace.some(m => m.file === 'models/rates.dmn'), JSON.stringify(list)?.slice(0, 500));
  const evaluated = (await action('evaluate_case', { testCase: 'Three years in the South' })).result;
  check('evaluate_case reports the results of the imported decisions', evaluated?.importedDecisions?.[0]?.decision === 'rates.Base rate' && evaluated.importedDecisions[0].value === 0.07 && evaluated.functionCalls?.[0]?.function === 'Loyalty discount', JSON.stringify(evaluated)?.slice(0, 400));
  await open('plain.dmn');
  const proposed = await action('propose_change', { title: 'Use the shared rates', operations: [
    { op: 'add_import', file: 'models/rates.dmn' },
    { op: 'add_requirement', element: 'Free shipping', requires: 'rates.Base rate' },
  ] });
  check('propose_change can add an import and a requirement to an imported element', proposed.result?.changes?.some(c => /New import "rates" \(file rates\.dmn\)/.test(c)) && proposed.result.changes.some(c => /Free shipping: the connections change/.test(c)) && !proposed.result.issues.some(i => /^error/.test(i)), JSON.stringify(proposed)?.slice(0, 500));
  await page.waitForSelector('.proposal');
  check('the proposal shows the imported node as a new node on the Map', (await count('.map-svg .node.ghost.imported')) === 1);
  await page.click('.proposal button:text-is("Accept")');
  await loaded('rates');
  s = await st();
  check('accepting it imports the model: the import is loaded and the line is there', s.modelImports[0]?.name === 'rates' && s.reqShipping.includes(`${NS}#d_base_rate`) && s.issues.length === 0 && (await count('.map-svg .node.imported')) === 1, JSON.stringify([s.modelImports, s.reqShipping, s.issues]));
  const refused = await action('propose_change', { title: 'Remove', operations: [{ op: 'remove_import', import: 'rates' }] });
  check('remove_import is refused while the import is used, with the list of uses', /still used: "Free shipping" has a line to rates\.Base rate/.test(refused.error ?? ''), JSON.stringify(refused));
  const noFile = await action('propose_change', { title: 'Import', operations: [{ op: 'add_import', file: 'models/nope.dmn' }] });
  check('add_import of a file that does not exist gives a clear error', /The file "models\/nope\.dmn" does not exist/.test(noFile.error ?? ''), JSON.stringify(noFile));
  await page.click('.rail-head h2');
  await page.keyboard.press('Control+z');
  await page.waitForFunction(() => window.__workbench.getState().model.imports.length === 0);

  // ---------------------------------------------------------------- 10. three widths
  await open('imp-quote.dmn');
  await view('Split');
  await page.locator(node(`${NS}#d_base_rate`)).dispatchEvent('dblclick');
  await page.waitForSelector('[data-imported-banner]');
  for (const width of [570, 1360, 2280]) {
    await page.setViewportSize({ width, height: 1348 });
    await page.waitForTimeout(350);
    const banner = await box('[data-imported-banner]');
    const clipped = await page.evaluate(() => [...document.querySelectorAll('.topbar button, .topbar .brand, .rail-head button')].filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1); }).length);
    check(`width ${width}: an imported element in Focus fits the page`, (await overflow()) <= 0 && clipped === 0 && (!banner || banner.x + banner.width <= width + 1), JSON.stringify({ overflow: await overflow(), clipped, banner }));
  }
  await page.setViewportSize({ width: 1360, height: 1348 });
  await page.waitForTimeout(300);
  await shot('48-imports-focus');
  await view('Map');
  await shot('49-imports-map');
  await view('Split');
}
