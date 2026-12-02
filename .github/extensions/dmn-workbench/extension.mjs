// DMN Workbench: a GitHub Copilot canvas extension.
//
// This file runs in its own Node process. It starts a small HTTP server on 127.0.0.1 that
//   - serves the built workbench UI from ./ui (built by packages/workbench/build.mjs),
//   - reads and writes .dmn, .tests.yaml and .wizard.yaml files inside the workspace (never outside it),
//   - builds a wizard into one HTML file, <name>.wizard.html, next to the model (the wizard compiler),
//   - pushes events to the page (server-sent events) and gets the page state back,
//   - gives the agent actions in four groups: Build, Check, Test and Explain,
//   - sends "Ask Copilot" requests from the page to the agent (session.sendAndWait of the Copilot SDK). The page has
//     ready-made Copilot actions in its menus (packages/workbench/src/copilot/actions.ts); each one sends a request
//     with its context and a "requestRef" that the agent passes back with propose_change.
//
// The decision engine runs in the page. The agent actions that need it are sent to the page and answered there.
//
// Development without the Copilot app:
//   node .github/extensions/dmn-workbench/extension.mjs --dev --port 5173 [--root <workspace folder>] [--watch poll]
//   then open http://127.0.0.1:5173/ . In dev mode
//     POST /dev/action/<name>   runs an agent action (JSON body = the action input),
//     GET  /dev/asks            lists the "Ask Copilot" requests that the page sent (they go nowhere in dev mode),
//     POST /dev/answer          {id, text} answers one of them, as Copilot would.
//
// The wizard compiler: this folder carries its own copy in ./wizard (compile.mjs and assets.json), so the
// extension works when only .github/extensions/dmn-workbench is present. "npm run build -w @dmn-workbench/workbench"
// builds the wizard package and copies the two files here. In the repository, packages/wizard/dist is used
// instead when it is newer.
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { existsSync, realpathSync, statSync, watch } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const uiDir = join(here, 'ui');
const argv = process.argv.slice(2);
const DEV = argv.includes('--dev');
const argValue = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const VERSION = '0.3.0';
const ASSET_TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.otf': 'font/otf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.map': 'application/json' };
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'probe-output', '.claude']);
const RPC_TIMEOUT_MS = 20000;
const ASK_TIMEOUT_MS = 10 * 60 * 1000;
const POLL_MS = 1500;
const MAX_PROMPT = 60000;

const fail = (status, message) => Object.assign(new Error(message), { status });
const isModelFile = p => /\.dmn$/i.test(p);
const isTestsFile = p => /\.tests\.ya?ml$/i.test(p);
const isSidecarFile = p => /\.wizard\.ya?ml$/i.test(p);
const isWizardHtml = p => /\.wizard\.html$/i.test(p);
/** The files that the page can read and write. */
const isTextFile = p => isModelFile(p) || isTestsFile(p) || isSidecarFile(p);
const cleanRoot = p => resolve(String(p).replace(/^\\\\\?\\/, ''));

/** Turn a workspace-relative path into a full path. Refuses anything outside the workspace or of another file type. */
async function insideRoot(root, relativePath, { mustExist = false, allow = isTextFile, kinds = '.dmn, .tests.yaml and .wizard.yaml' } = {}) {
  if (typeof relativePath !== 'string' || !relativePath || relativePath.includes('\0')) throw fail(400, 'The path is missing.');
  const full = resolve(root, relativePath);
  if (full === root || !full.startsWith(root + sep)) throw fail(400, 'The path is outside the workspace.');
  if (!allow(full)) throw fail(400, `Only ${kinds} files are allowed.`);
  if (relative(root, full).split(sep).some(part => SKIP_DIRS.has(part))) throw fail(400, 'This folder is not part of the workspace files.');
  // a link inside the workspace must not lead outside it
  let probe = mustExist ? full : dirname(full);
  for (;;) {
    try {
      const real = await realpath(probe);
      const realRoot = await realpath(root);
      if (real !== realRoot && !real.startsWith(realRoot + sep)) throw fail(400, 'The path is outside the workspace.');
      break;
    } catch (error) {
      if (error.status) throw error;
      if (error.code !== 'ENOENT') throw error;
      if (mustExist) throw fail(404, 'The file does not exist.');
      const up = dirname(probe);
      if (up === probe) break;
      probe = up;
    }
  }
  // A file that will be written must not be a link: a write through a link could change a file outside the workspace.
  if (!mustExist) {
    let info = null;
    try { info = await lstat(full); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (info?.isSymbolicLink()) throw fail(400, 'This file is a link to another place. The workbench does not write through links.');
    if (info && !info.isFile()) throw fail(400, 'This path is not a file.');
  }
  return full;
}

/** Writes a file so that an existing file is replaced, never followed: write a temporary file, then rename it. */
async function writeReplacing(full, content) {
  await mkdir(dirname(full), { recursive: true });
  const temp = full + '.' + randomBytes(4).toString('hex') + '.tmp';
  try {
    await writeFile(temp, content, { encoding: 'utf8', flag: 'wx' });
    await rename(temp, full);
  } catch (error) {
    await unlink(temp).catch(() => {});
    throw error;
  }
}

/** Every .dmn, .tests.yaml and .wizard.yaml file of the workspace, with its change time. */
async function walkFiles(root, dir = root, found = [], depth = 0) {
  if (depth > 8) return found;
  let entries = [];
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return found; }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) { if (!SKIP_DIRS.has(entry.name)) await walkFiles(root, full, found, depth + 1); }
    else if (isTextFile(entry.name)) {
      const mtime = await stat(full).then(s => s.mtimeMs, () => 0);
      found.push({ path: relative(root, full).split(sep).join('/'), mtime });
    }
  }
  return found;
}

async function listModels(root) {
  const all = await walkFiles(root);
  const paths = new Set(all.map(f => f.path));
  return all.filter(f => isModelFile(f.path))
    .map(f => { const base = f.path.replace(/\.dmn$/i, ''); return { path: f.path, hasTests: paths.has(base + '.tests.yaml'), hasSidecar: paths.has(base + '.wizard.yaml') }; })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** What is inside a quoted attribute value of the root element. */
const unescapeXml = t => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(x?)([0-9a-fA-F]+);/g, (_m, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10))).replace(/&amp;/g, '&');
/** The namespace and the name of the model in a DMN file, read from its root element. Empty texts when it has none. */
function modelHead(xml) {
  const root = /<(?:[A-Za-z_][\w.-]*:)?definitions\b[^>]*>/.exec(xml.replace(/<!--[\s\S]*?-->/g, ''))?.[0] ?? '';
  const attr = name => { const m = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')').exec(root); return m ? unescapeXml(m[1] ?? m[2] ?? '') : ''; };
  return { namespace: attr('namespace'), name: attr('name') };
}

/** Every .dmn file of the workspace with the namespace and the name of its model. The page uses it to find imported models. */
async function modelIndex(root) {
  const out = [];
  for (const f of (await walkFiles(root)).filter(x => isModelFile(x.path)).sort((a, b) => a.path.localeCompare(b.path))) {
    const xml = await readFile(join(root, f.path), 'utf8').catch(() => '');
    out.push({ path: f.path, ...modelHead(xml) });
  }
  return out;
}

/**
 * Tell `onChange(path)` when a model or test file changes on disk. Uses fs.watch where the platform
 * can watch a folder tree, and looks at the change times every 1.5 seconds where it cannot.
 */
function watchFiles(root, mode, onChange) {
  const timers = new Map();
  const later = rel => {
    clearTimeout(timers.get(rel));
    timers.set(rel, setTimeout(() => { timers.delete(rel); onChange(rel); }, 150));
  };
  let watcher = null, poll = null, closed = false;
  const startPolling = () => {
    if (poll || closed) return;
    let known = null, busy = false;
    const scan = async () => {
      if (busy) return;
      busy = true;
      try {
        const now = new Map((await walkFiles(root)).map(f => [f.path, f.mtime]));
        if (known) {
          for (const [rel, mtime] of now) if (known.get(rel) !== mtime) onChange(rel);
          for (const rel of known.keys()) if (!now.has(rel)) onChange(rel);
        }
        known = now;
      } finally { busy = false; }
    };
    scan();
    poll = setInterval(scan, POLL_MS);
    poll.unref?.();
  };
  // On Linux, fs.watch of a folder tree does not report every change of a file in a sub-folder (seen in CI),
  // so the change times are used there. "--watch watch" asks for fs.watch all the same.
  if (mode === 'poll' || (mode !== 'watch' && process.platform === 'linux')) startPolling();
  else {
    try {
      watcher = watch(root, { recursive: true }, (_type, name) => {
        if (!name) return;
        const rel = String(name).split(sep).join('/');
        if (!isTextFile(rel) || rel.split('/').some(part => SKIP_DIRS.has(part))) return;
        later(rel);
      });
      watcher.on('error', () => { try { watcher.close(); } catch { /* closed already */ } watcher = null; startPolling(); });
    } catch { startPolling(); } // for example: recursive watching is not supported on this platform
  }
  return {
    mode: () => (poll ? 'poll' : watcher ? 'watch' : 'off'),
    close() { closed = true; try { watcher?.close(); } catch { /* ignore */ } clearInterval(poll); for (const t of timers.values()) clearTimeout(t); },
  };
}

// ------------------------------------------------------------------ the wizard compiler

let compiler = null;
/** Where the built compiler can be: the copy in this folder, and the build of the wizard package in the repository. */
const COMPILER_PLACES = [join(here, 'wizard', 'compile.mjs'), resolve(here, '..', '..', '..', 'packages', 'wizard', 'dist', 'compile.mjs')];
const compilerPath = () => COMPILER_PLACES
  .filter(p => existsSync(p) && existsSync(join(dirname(p), 'assets.json')))
  .map(p => ({ p, at: statSync(p).mtimeMs })).sort((a, b) => b.at - a.at)[0]?.p;
async function loadCompiler() {
  const found = compilerPath();
  if (!found) throw fail(503, 'The wizard compiler is not built. Run "npm run build -w @dmn-workbench/workbench" in the repository. It builds the wizard package and copies the compiler into the extension folder.');
  const at = statSync(found).mtimeMs;
  if (compiler?.path !== found || compiler.at !== at) compiler = { path: found, at, module: await import(pathToFileURL(found).href + '?t=' + at) };
  return compiler.module;
}

/** Build <name>.wizard.html from the saved <name>.dmn and (when it is there) <name>.wizard.yaml. */
async function buildWizard(root, relativeModel, built) {
  const model = await insideRoot(root, relativeModel, { mustExist: true, allow: isModelFile, kinds: '.dmn' });
  const base = model.replace(/\.dmn$/i, '');
  const rel = p => relative(root, p).split(sep).join('/');
  const sidecar = [base + '.wizard.yaml', base + '.wizard.yml'].find(p => existsSync(p));
  // The sidecar goes into the HTML file too: a link that leads outside the workspace is refused, as for every other file.
  if (sidecar) await insideRoot(root, rel(sidecar), { mustExist: true, allow: p => /\.wizard\.ya?ml$/i.test(p), kinds: '.wizard.yaml' });
  const out = await insideRoot(root, rel(base + '.wizard.html'), { allow: isWizardHtml, kinds: '.wizard.html' });
  const { compileWizard, findImportedModels } = await loadCompiler();
  // The models that the model imports go into the HTML file too: the file that locationURI names, else a .dmn file
  // of the workspace with the namespace of the import. (An older compiler finds nothing: the check then says what is missing.)
  const others = (await walkFiles(root)).filter(f => isModelFile(f.path)).map(f => join(root, f.path));
  // An imported file must be a model of this workspace, also when a locationURI or a link points somewhere else:
  // its whole text goes into the HTML file, which is made to be shared.
  const realRoot = await realpath(root);
  const inWorkspace = path => {
    try {
      const full = resolve(path);
      if (!full.startsWith(root + sep) || !isModelFile(full)) return false;
      if (relative(root, full).split(sep).some(part => SKIP_DIRS.has(part))) return false;
      return realpathSync(full).startsWith(realRoot + sep);
    } catch { return false; }
  };
  const imports = typeof findImportedModels === 'function' ? findImportedModels(await readFile(model, 'utf8'), model, others, inWorkspace) : [];
  // The compiler gives the text; this process writes it, so that the write cannot follow a link.
  const result = await compileWizard({ dmnPath: model, ...(sidecar ? { sidecarPath: sidecar } : {}), ...(imports ? { imports } : {}) });
  if (result.ok && result.html) await writeReplacing(out, result.html);
  if (result.ok && result.html) built.set(rel(out), createHash('sha256').update(result.html, 'utf8').digest('hex'));
  return {
    ok: result.ok, mode: result.mode, problems: result.problems,
    model: rel(model), sidecar: sidecar ? rel(sidecar) : null, importedModels: imports?.length ?? 0,
    ...(result.ok ? { path: rel(out), fullPath: out, bytes: result.bytes ?? Buffer.byteLength(result.html ?? '', 'utf8') } : {}),
  };
}

async function readBody(req, limit = 8 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw fail(413, 'The request is too large.');
    chunks.push(chunk);
  }
  if (!size) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw fail(400, 'The request body is not JSON.'); }
}

// ------------------------------------------------------------------ the actions the agent sees

const text = { type: 'string' };
const elementRef = { ...text, description: 'Name or id of a decision, BKM, input data or decision service, for example "Credit risk category". An element of an imported model has a qualified name, for example "rates.Base rate".' };
const caseShape = {
  type: 'object',
  properties: {
    name: { ...text, description: 'A short name that says what the case tests, for example "Score at limit 620".' },
    description: { ...text, description: 'Optional: why this case exists.' },
    inputs: { type: 'object', description: 'A value for each input data element, by its name. A structure is an object with the field names of its type, for example {"Applicant": {"age": 34, "credit score": 668}}. Dates are ISO text ("2026-01-31").' },
    expect: { type: 'object', description: 'The expected result of each decision that the case checks, by decision name, for example {"Pre-approval": "Approved"}. Decisions that are not listed are not checked. A number is compared at the precision you write (1100.26 accepts 1100.2567).' },
  },
  required: ['name', 'inputs'],
};
const requestRef = { ...text, description: 'When the request from the canvas names a requestRef (for example "r4k2x9"), pass it here. The canvas then shows which request the proposal answers.' };
const OPERATIONS =
  'add_rule {decision, when: [one unary test text for each input column, "-" for any] or {"<input expression>": text}, then: [one FEEL text for each output column], note?, index? (1-based position)}; ' +
  'update_rule {decision, rule (1-based), when?, then?, note?}; set_cell {decision, rule, column (number from 1 inside its part, or the input expression or output name), part?: input|output|annotation, text} changes ONE cell and nothing else; ' +
  'remove_rule {decision, rule}; duplicate_rule {decision, rule}; move_rule {decision, rule, to (new position, 1-based)}; ' +
  'set_column {decision, column, part?, expression? (input), label? (input: a short label shown for the column), name? (output or note column), typeRef?, allowedValues? (unary tests text, "" removes them), defaultOutput? (output)}; set_hit_policy {decision, hitPolicy: UNIQUE|FIRST|PRIORITY|ANY|COLLECT|RULE ORDER|OUTPUT ORDER}; ' +
  'set_table {element, hitPolicy?, inputs: [{expression (FEEL), typeRef?}], outputs: [{name?, typeRef?}], rules: [{when: [...], then: [...], note?}]} replaces the logic of a decision or BKM with a decision table; ' +
  'set_expression {element, text (FEEL), entry?, path?} replaces the logic with one FEEL expression. With "entry" (the name of an entry of a boxed context, "result" for the last one) or "path" (as in the request, for example "entry0/body") it changes only that one expression inside a boxed expression; ' +
  'add_element {kind: decision|inputData|bkm|knowledgeSource, name, typeRef?, description?, question? (decisions), requires?: [names of the elements it reads or calls], usedBy?: [names], expression?: FEEL text, parameters?: [{name, typeRef}] (BKM)}; ' +
  'add_input {name, typeRef?, description?, usedBy?: [names of the decisions that read it]} adds an input data element with a type (make the type first with add_type when it is new); ' +
  'add_requirement {element, requires}; remove_element {element}; rename_element {element, name} (also renames it in FEEL and in the tests); set_type {element, typeRef}; set_description {element, description?, question?}; ' +
  'add_type {name, typeRef? (base type: number, string, boolean, date, ...), allowedValues? (unary tests text, for example "\\"Low\\", \\"Medium\\", \\"High\\"" or ">= 18"), isCollection?, fields?: [{name, typeRef, allowedValues?}]}; update_type {name, typeRef?, allowedValues? ("" removes them), isCollection?, fields?: [{name, typeRef?, allowedValues?}] (adds a field or changes the field with that name), removeFields?: [names]}; remove_type {name}; ' +
  'add_test_case {name, inputs: {inputName: value}, expect: {decisionName: value}, description?}; update_test_case {name, inputs?, expect?, description?, newName?}; remove_test_case {name}; ' +
  'set_sidecar {path, value} sets one value of the wizard sidecar, for example {path: ["steps", 0, "fields", "monthly income", "label"], value: "Income per month"} or {path: "presentation.title", value: "Loan check"} (a value can be text, a number, true, false, a list or a map); remove_sidecar {path} removes a key or a list entry of the sidecar; ' +
  'add_import {file (path of a .dmn file from the workspace root, see list_imports), name? (default: from the name of that model)} imports another model: its elements then have qualified names such as rates.Base rate, usable in the same proposal (add_requirement {element: "Price", requires: "rates.Base rate"}, then use rates.Base rate in the FEEL); ' +
  'rename_import {import, name} (also renames the qualified names in FEEL, in types and in the tests); remove_import {import, removeUses?: true} (refused while its elements are used, unless removeUses is true).';

const ACTIONS = [
  // ---- read the state
  { name: 'get_model_summary', group: 'Explain', description: 'Start here. Describes the DMN model that is open in the workbench: every decision, input data, BKM and data type, the models it imports (with the qualified names of their elements), how they connect, the problems the engine found, and pass or fail of every test case. Includes changes that are not saved yet.' },
  { name: 'get_selection', group: 'Explain', description: 'Returns what the user has selected in the workbench: the element (with its full decision table or FEEL expression) and the test case (inputs, expected results and the values the engine gave). Use it when the user says "this decision", "this table" or "this case".' },
  { name: 'get_element', group: 'Explain', description: 'Returns one element in full: its type, what it reads, calls and is used by, and its logic both as readable text (a decision table with numbered rules, FEEL, or a boxed expression) and as data. Use it before you explain or change an element.', inputSchema: { type: 'object', properties: { element: elementRef }, required: ['element'] } },
  { name: 'get_neighbourhood', group: 'Explain', description: 'Returns one element with the elements around it: what it reads and calls (towards the inputs) and what uses it (towards the final decisions), each with its logic as text, plus its knowledge sources and notes. Use it before you explain how elements work together, split a decision, suggest a type for an input, or add the next decision.', inputSchema: { type: 'object', properties: { element: elementRef, depth: { type: 'integer', minimum: 1, maximum: 3, description: 'How many steps to go in each direction. Default 1.' } }, required: ['element'] } },
  { name: 'get_rule', group: 'Explain', description: 'Returns one rule of a decision table: each input cell with its column expression and type, each output cell, the note, the problems of its cells, the overlaps that the rule is part of, and the test cases that match it (with the reason in plain English). Use it when the request is about one rule.', inputSchema: { type: 'object', properties: { element: elementRef, rule: { type: 'integer', minimum: 1, description: 'Rule number, from 1.' } }, required: ['element', 'rule'] } },
  { name: 'get_data_types', group: 'Explain', description: 'Returns the data types of the model (base type, allowed values, fields), the type of every element, the elements without a type, the values that the test cases give to each input and field, and the values that the decision tables compare with. Use it before you suggest types or allowed values.' },
  { name: 'get_test_cases', group: 'Test', description: 'Returns the test cases with their inputs, their expected results, pass or fail, and the values that the model gives. Give "names" to get only some cases. Use it before you write a test plan, look for missing cases or change an expectation.', inputSchema: { type: 'object', properties: { names: { type: 'array', items: text, description: 'Optional: names of the cases to return. Default: all.' } } } },
  { name: 'get_model_xml', group: 'Explain', description: 'Returns the DMN 1.6 XML and the tests YAML of the open model as they are in the workbench now, including unsaved changes. Use it only when you need the raw files, for example to rewrite a boxed expression.' },
  { name: 'list_imports', group: 'Explain', description: 'Lists the models that the open model imports: the name of each import, its file and namespace, if it is loaded, its elements with their qualified names (for example rates.Base rate), its data types (rates.tCustomer), and where the model uses them. Also lists the other .dmn files of the workspace that could be imported. Imported elements are read only: to change one, open its own model with open_file. Use get_element with a qualified name to read an imported element.' },
  { name: 'list_models', group: 'Build', description: 'Lists the .dmn files in the workspace and says which have a tests file next to them.' },
  { name: 'open_file', group: 'Build', description: 'Opens a .dmn file of the workspace in the workbench. Refused when the open model has unsaved changes: ask the user to save first.', inputSchema: { type: 'object', properties: { path: { ...text, description: 'Path of the .dmn file, relative to the workspace root, for example "models/loan.dmn".' } }, required: ['path'] } },
  { name: 'select', group: 'Explain', description: 'Selects an element and/or a test case in the workbench, so that the user sees what you talk about. It changes nothing in the model.', inputSchema: { type: 'object', properties: { element: elementRef, testCase: { ...text, description: 'Name of a test case.' } } } },

  // ---- check
  { name: 'validate_model', group: 'Check', description: 'Checks the whole model: FEEL syntax, unknown names, broken links, loops, table shape, plus the gap and overlap check of every decision table, input data that no decision reads, and decisions without logic. Returns a list of problems in plain English with the element and table cell.' },
  { name: 'analyze_table', group: 'Check', description: 'Gap and overlap check of one decision table. Returns status (complete, problems or unknown), each gap (input values that no rule covers) and each overlap (input values that more than one rule covers, with the rule numbers and whether the outputs differ), all with an example of input values. To fix a gap or overlap, call propose_change with add_rule or update_rule.', inputSchema: { type: 'object', properties: { element: elementRef }, required: ['element'] } },

  // ---- test
  { name: 'run_tests', group: 'Test', description: 'Runs all test cases of the open model on the engine. Returns pass or fail for each case, and expected and actual values for the failures.' },
  {
    name: 'evaluate_case', group: 'Test',
    description: 'Evaluates the model for one set of input values and explains the result. Give "testCase" (the name of an existing case) or "inputs" (new values). For every decision it returns the value, the matched rules of its decision table with the reason in plain English, the BKM calls with arguments and results, and problems. Use it to answer "why this result?", to see why a case fails, and to find the expected values before you write a test case. It changes nothing.',
    inputSchema: { type: 'object', properties: { testCase: { ...text, description: 'Name of an existing test case.' }, inputs: caseShape.properties.inputs, decisions: { type: 'array', items: text, description: 'Optional: names of the decisions to return. Default: all.' } } },
  },
  {
    name: 'propose_test_cases', group: 'Test',
    description: 'Proposes new test cases, or new content for existing cases with the same name. The workbench shows them as a proposal; they are part of the tests only after the user accepts. The answer says what the model gives for each case now, so you see at once if a case would pass. Good cases test the limits: a value exactly at each limit of a rule, one just below and one just above.',
    inputSchema: { type: 'object', properties: { title: { ...text, description: 'A few words, for example "Test cases for the score limits".' }, description: { ...text, description: 'One or two plain sentences for the user.' }, cases: { type: 'array', items: caseShape, minItems: 1 }, requestRef }, required: ['cases'] },
  },

  // ---- build
  {
    name: 'propose_change', group: 'Build',
    description: 'The only way to change the model, the tests or the wizard sidecar. Never edit the .dmn, .tests.yaml or .wizard.yaml files yourself while the workbench is open. The workbench shows your change as a proposal in a different colour. The model does not change until the user accepts it. The answer lists the changes, the problems of the proposed model, the gap and overlap status of each changed table, and the test results with the change. Use small operations when you can, and the smallest one that does the job: set_cell for one cell, set_expression for one expression, update_rule for one rule. Use "dmn" (the full new DMN XML) only for large changes such as a new model from a policy text. When there is more than one good way to do what the user asks, give two to four in "alternatives": the user sees them as choices, looks at each one and accepts one. A new proposal replaces a proposal that is still waiting. Call get_proposal_status later to see if the user accepted.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { ...text, description: 'A few words: what the change is, for example "Refer scores of exactly 620".' },
        description: { ...text, description: 'One or two plain sentences for the user: what changes and why.' },
        operations: {
          type: 'array',
          description: 'Operations, applied in order. Each is an object with "op" and its fields. All FEEL goes in as text: a string value needs its quotes ("\\"High\\""). ' + OPERATIONS,
          items: {
            type: 'object',
            properties: {
              op: { type: 'string', enum: ['add_rule', 'update_rule', 'set_cell', 'remove_rule', 'duplicate_rule', 'move_rule', 'set_column', 'set_hit_policy', 'set_table', 'set_expression', 'add_element', 'add_input', 'add_requirement', 'remove_element', 'rename_element', 'set_type', 'set_description', 'add_type', 'update_type', 'remove_type', 'add_test_case', 'update_test_case', 'remove_test_case', 'set_sidecar', 'remove_sidecar', 'add_import', 'rename_import', 'remove_import'] },
              decision: { ...text, description: 'Name of the decision or BKM that has the decision table (rule operations).' },
              element: { ...text, description: 'Name of the element to change.' },
              rule: { type: 'integer', minimum: 1, description: 'Rule number, from 1.' },
              when: { description: 'Input cells: an array in column order, or an object by input expression.' },
              then: { description: 'Output cells: an array in column order, or an object by output name.' },
              column: { description: 'set_cell and set_column: the column, as its number from 1 inside its part, or as the input expression or the output name.' },
              part: { type: 'string', enum: ['input', 'output', 'annotation'], description: 'set_cell and set_column: the part of the table that the column is in. Default: found by the column name.' },
              to: { type: 'integer', minimum: 1, description: 'move_rule: the new position of the rule, from 1.' },
              entry: { ...text, description: 'set_expression: the name of one entry of a boxed context. Only that entry changes.' },
              allowedValues: { ...text, description: 'Unary tests text, for example "\\"Low\\", \\"High\\"" or "[0..100]".' },
              note: text, name: text, kind: text, typeRef: text, text: text, hitPolicy: text, label: text,
              path: { description: 'Sidecar operations: where in the sidecar, as a list of keys and list positions (["steps", 0, "title"]) or as text ("steps[0].title").' },
              value: { description: 'Sidecar operations: the new value.' },
            },
            required: ['op'],
          },
        },
        dmn: { ...text, description: 'The full new DMN XML of the model. Keep the ids of elements that stay, so that the workbench can show what changed.' },
        tests: { ...text, description: 'The full new content of the tests YAML file (model, cases with name, inputs, expect).' },
        sidecar: { ...text, description: 'The full new text of the wizard sidecar (<name>.wizard.yaml). Use it for a first sidecar or a large rewrite; use the set_sidecar and remove_sidecar operations for small changes. The user sees the change as a diff. Read the format with get_wizard_sidecar first.' },
        requestRef,
        alternatives: {
          type: 'array', minItems: 2, maxItems: 4,
          description: 'Two to four ways to do the same thing, instead of "operations", "dmn", "tests" and "sidecar" at the top. Each one is a full change of its own, made from the model as it is now (not on top of the one before it). The answer lists the changes, the problems and the test results of each one.',
          items: {
            type: 'object',
            properties: {
              title: { ...text, description: 'A few words that say how this way differs, for example "Narrow rule 2" or "Change the hit policy to First".' },
              description: { ...text, description: 'One or two plain sentences: what this way means for the user.' },
              operations: { type: 'array', items: { type: 'object' }, description: 'The operations of this way, in the same form as "operations" at the top.' },
              dmn: text, tests: text, sidecar: text,
            },
            required: ['title'],
          },
        },
      },
      required: ['title'],
    },
  },
  { name: 'get_proposal_status', group: 'Build', description: 'Says if a proposal is still waiting for the user (with the titles of its alternatives, when it has them), and which proposals the user accepted or rejected.' },

  // ---- wizards
  { name: 'get_wizard_sidecar', group: 'Explain', description: 'Returns the wizard of the open model: the text of its YAML sidecar (<name>.wizard.yaml, with unsaved changes), the mode (form: the steps come from the input data; guided: an intake decision of the model drives the questions), the problems of the check, the names in the model that a sidecar can refer to, and a short reference of the sidecar format. Call it before you write or change a sidecar. A model without a sidecar still gives a form wizard.' },
  { name: 'validate_wizard', group: 'Check', description: 'Checks the wizard of the open model: the YAML, the shape of the sidecar and every name against the model. Returns the problems in plain English with path, line and column. Give "sidecar" (a full YAML text) to check a draft before you propose it; without it the sidecar in the workbench is checked.', inputSchema: { type: 'object', properties: { sidecar: { ...text, description: 'Optional: a full sidecar text to check instead of the one in the workbench.' } } } },
  { name: 'build_wizard', group: 'Build', description: 'Builds the wizard of the open model into one self-contained HTML file, <name>.wizard.html, next to the model. It builds from the saved files, so it is refused while the workbench has unsaved changes: ask the user to save first. Returns the path, the size and the problems.' },
];

/** One open workbench: an HTTP server, the connected pages and the last state that the page sent. */
async function startWorkbench({ root, port = 0, base = '/', ask = null, watchMode = 'auto' }) {
  const clients = new Set();
  const pending = new Map();
  /** By path: the change time of the version that the page has (it wrote it, or it read it). */
  const ownWrites = new Map();
  const devAsks = [];
  /** The wizard files that this process built, with the hash of their content. Only these can be opened through the server. */
  const built = new Map();
  let pageState = null;
  let nextId = 1;

  const send = (event, data) => { for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`); };

  /** Ask the page to do something and wait for its answer. */
  function askPage(action, input) {
    if (!clients.size) return Promise.reject(new Error('The DMN Workbench canvas is not open. Open the canvas first.'));
    const id = String(nextId++);
    return new Promise((done, reject) => {
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('The workbench did not answer in time.')); }, RPC_TIMEOUT_MS);
      pending.set(id, { done, reject, timer });
      // only the newest page gets the request, so that two open pages do not both answer
      const target = [...clients].pop();
      target.write(`event: request\ndata: ${JSON.stringify({ id, action, input: input ?? {} })}\n\n`);
    });
  }

  // tell the page when a model or test file changes on disk (for example when the agent edits the file)
  const watcher = watchFiles(root, watchMode, async rel => {
    const mtime = await stat(join(root, rel)).then(s => s.mtimeMs, () => 0);
    if (ownWrites.get(rel) && Math.abs(ownWrites.get(rel) - mtime) < 5) return;
    send('file-changed', { path: rel, mtime });
  });

  const needState = () => { if (!pageState) throw new Error('The DMN Workbench canvas is not open, or it has not loaded a model yet.'); return pageState; };
  const actions = {
    async get_model_summary() { const s = needState(); return { file: s.file, unsavedChanges: s.unsavedChanges, engine: s.engine, ...s.summary, tests: s.tests, proposal: s.proposal, decidedProposals: s.decidedProposals }; },
    async get_selection() { const s = needState(); return { file: s.file, view: s.view, ...s.selection }; },
    async get_proposal_status() { const s = needState(); return { waiting: s.proposal, decided: s.decidedProposals }; },
    async list_models() { return { workspace: root, models: await listModels(root) }; },
    async build_wizard() {
      const s = needState();
      if (!s.file) throw new Error('No model is open in the workbench.');
      if (s.unsavedChanges) throw new Error('The workbench has unsaved changes, and the wizard is built from the saved files. Ask the user to save first (Ctrl S).');
      const result = await buildWizard(root, s.file, built);
      send('wizard-built', result);
      return result;
    },
    async open_file(input) {
      const full = await insideRoot(root, String(input?.path ?? ''), { mustExist: true });
      return askPage('open_file', { path: relative(root, full).split(sep).join('/') });
    },
  };
  // everything else is answered by the page, where the model and the engine are
  for (const a of ACTIONS) if (!actions[a.name]) actions[a.name] = input => askPage(a.name, input);

  /** Send an "Ask Copilot" request of the page to the agent. The answer comes back to the page as an event. */
  function startAsk(prompt, title) {
    const id = 'ask' + (nextId++);
    if (!ask) {
      devAsks.push({ id, title, prompt, at: Date.now() });
      if (devAsks.length > 50) devAsks.shift();
      return { id, connected: false };
    }
    Promise.resolve()
      .then(() => ask(prompt))
      .then(answer => send('ask-update', { id, status: answer ? 'answered' : 'chat', text: answer || '' }))
      .catch(error => {
        const message = String(error?.message ?? error);
        // a timeout does not stop the agent: it is still working and will answer in the chat
        if (/time(d)? ?out/i.test(message)) send('ask-update', { id, status: 'chat', text: '' });
        else send('ask-update', { id, status: 'error', text: message });
      });
    return { id, connected: true };
  }

  const server = createServer(async (req, res) => {
    const json = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
    try {
      const url = new URL(req.url, 'http://127.0.0.1');
      // only this machine, and only pages that this server served
      const host = String(req.headers.host ?? '').replace(/:\d+$/, '');
      if (host !== '127.0.0.1' && host !== 'localhost') return json(403, { error: 'Forbidden.' });
      const origin = req.headers.origin;
      if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(origin)) return json(403, { error: 'Forbidden.' });
      if (!url.pathname.startsWith(base)) return json(404, { error: 'Not found.' });
      const resource = url.pathname.slice(base.length);

      if (req.method === 'GET' && resource === 'api/info') return json(200, { workspace: root, dev: DEV, version: VERSION, copilot: !!ask, watching: watcher.mode(), wizardCompiler: !!compilerPath() });
      if (req.method === 'GET' && resource === 'api/files') return json(200, { files: await listModels(root) });
      if (req.method === 'GET' && resource === 'api/models') return json(200, { models: await modelIndex(root) });
      if (req.method === 'GET' && resource === 'api/file') {
        const rel = url.searchParams.get('path') ?? '';
        const full = await insideRoot(root, rel, { mustExist: true });
        const [content, info] = await Promise.all([readFile(full, 'utf8'), stat(full)]);
        // The page has this version now. A late message about the change that made it (the change times are
        // looked at every 1.5 seconds where fs.watch is not used) must not make the page load the file again.
        ownWrites.set(relative(root, full).split(sep).join('/'), info.mtimeMs);
        return json(200, { path: rel, content, mtime: info.mtimeMs });
      }
      if (req.method === 'POST' && resource === 'api/file') {
        const body = await readBody(req);
        if (typeof body.content !== 'string') throw fail(400, 'The content is missing.');
        const full = await insideRoot(root, body.path);
        await writeReplacing(full, body.content);
        const info = await stat(full);
        ownWrites.set(relative(root, full).split(sep).join('/'), info.mtimeMs);
        return json(200, { path: body.path, mtime: info.mtimeMs });
      }
      if (req.method === 'POST' && resource === 'api/file/remove') {
        // Only a wizard sidecar can be removed: this is what "undo the creation of the sidecar, then save" needs.
        const body = await readBody(req);
        const full = await insideRoot(root, body.path, { allow: isSidecarFile, kinds: '.wizard.yaml' });
        let removed = true;
        try { await unlink(full); } catch (error) { if (error.code !== 'ENOENT') throw error; removed = false; }
        ownWrites.delete(relative(root, full).split(sep).join('/'));
        return json(200, { path: body.path, removed });
      }
      if (req.method === 'POST' && resource === 'api/wizard/build') {
        const body = await readBody(req);
        return json(200, await buildWizard(root, body.path, built));
      }
      if (req.method === 'GET' && resource === 'api/wizard/html') {
        // Only a file that this process built, and that did not change since, is served: the page runs on the origin of this server.
        const rel = url.searchParams.get('path') ?? '';
        const full = await insideRoot(root, rel, { mustExist: true, allow: isWizardHtml, kinds: '.wizard.html' });
        const data = await readFile(full);
        const key = relative(root, full).split(sep).join('/');
        if (built.get(key) !== createHash('sha256').update(data).digest('hex')) throw fail(409, 'This file was not built by the workbench in this session, or it changed since. Build the HTML file again.');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' });
        return res.end(data);
      }
      if (req.method === 'GET' && resource === 'api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write('retry: 1000\n\n');
        clients.add(res);
        const beat = setInterval(() => res.write(': keep-alive\n\n'), 25000);
        req.on('close', () => { clearInterval(beat); clients.delete(res); });
        return;
      }
      if (req.method === 'POST' && resource === 'api/state') { pageState = await readBody(req); return json(200, { ok: true }); }
      if (req.method === 'POST' && resource === 'api/reply') {
        const body = await readBody(req);
        const waiting = pending.get(String(body.id));
        if (waiting) {
          pending.delete(String(body.id));
          clearTimeout(waiting.timer);
          if (body.error) waiting.reject(new Error(body.error)); else waiting.done(body.result);
        }
        return json(200, { ok: true });
      }
      if (req.method === 'POST' && resource === 'api/ask') {
        const body = await readBody(req, 512 * 1024);
        const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
        if (!prompt) throw fail(400, 'The request for Copilot is empty.');
        if (prompt.length > MAX_PROMPT) throw fail(413, 'The request for Copilot is too long.');
        return json(200, startAsk(prompt, String(body.title ?? '').slice(0, 200)));
      }
      if (DEV && req.method === 'POST' && resource.startsWith('dev/action/')) {
        const action = actions[resource.slice('dev/action/'.length)];
        if (!action) return json(404, { error: 'There is no such action.' });
        try { return json(200, { result: await action(await readBody(req)) }); } catch (error) { return json(200, { error: error.message }); }
      }
      if (DEV && req.method === 'GET' && resource === 'dev/asks') return json(200, { asks: devAsks });
      if (DEV && req.method === 'GET' && resource === 'dev/actions') return json(200, { actions: ACTIONS });
      if (DEV && req.method === 'POST' && resource === 'dev/answer') {
        const body = await readBody(req);
        send('ask-update', { id: String(body.id), status: body.status ?? 'answered', text: String(body.text ?? '') });
        return json(200, { ok: true });
      }
      if (req.method === 'GET') {
        const name = resource === '' ? 'index.html' : resource;
        const full = resolve(uiDir, name);
        const type = ASSET_TYPES[extname(full).toLowerCase()];
        if (!full.startsWith(uiDir + sep) || !type) return json(404, { error: 'Not found.' });
        const data = await readFile(full).catch(() => null);
        if (!data) return json(404, { error: 'Not found.' });
        res.writeHead(200, { 'Content-Type': type + (type.startsWith('text/') ? '; charset=utf-8' : ''), 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
        return res.end(data);
      }
      json(404, { error: 'Not found.' });
    } catch (error) {
      if (!res.headersSent) json(error.status || 500, { error: error.message });
      else res.end();
    }
  });
  await new Promise((done, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', done); });

  return {
    url: `http://127.0.0.1:${server.address().port}${base}`,
    actions,
    close() {
      watcher.close();
      for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error('The workbench was closed.')); }
      for (const res of clients) res.end();
      server.close();
      server.closeAllConnections?.();
    },
  };
}

if (DEV) {
  const root = cleanRoot(argValue('--root') ?? process.cwd());
  const instance = await startWorkbench({ root, port: Number(argValue('--port') ?? 5173), base: '/', watchMode: argValue('--watch') ?? 'auto' });
  console.log(`DMN Workbench dev server: ${instance.url}  (workspace: ${root})`);
} else {
  const { createCanvas, joinSession } = await import('@microsoft/copilot-sdk/extension');
  const instances = new Map();
  const rootFromLocation = resolve(here, '..', '..', '..');
  let session = null;
  /**
   * Give the agent a full turn with the request from the page. `sendAndWait` puts the request in the chat
   * as a user message, lets the agent work (it can call the canvas actions below) and returns its last
   * message. When that takes longer than the timeout, the agent goes on and the answer is in the chat only.
   */
  const ask = async prompt => {
    if (!session) throw new Error('The workbench is not connected to a Copilot session yet. Try again in a moment.');
    const reply = await session.sendAndWait({ prompt }, ASK_TIMEOUT_MS);
    return typeof reply?.data?.content === 'string' ? reply.data.content : '';
  };
  const find = async ctx => {
    const pending = instances.get(ctx?.instanceId) ?? [...instances.values()].pop();
    if (!pending) throw new Error('The DMN Workbench canvas is not open. Open the canvas first.');
    return pending;
  };
  const canvas = createCanvas({
    id: 'dmn-workbench',
    displayName: 'DMN Workbench',
    description: 'Build, check, test and explain DMN decision models (decision tables, FEEL, BKMs) with a diagram, editors and live test results. Read with get_model_summary, get_element, get_neighbourhood and get_rule; change only with propose_change. The user can send ready-made requests from the canvas: answer them as the request says.',
    inputSchema: { type: 'object', properties: { file: { ...text, description: 'Optional: path of a .dmn file to open, relative to the workspace root.' } } },
    async open(ctx) {
      const { instanceId } = ctx;
      if (!instances.has(instanceId)) {
        const root = cleanRoot(ctx.session?.workingDirectory ?? rootFromLocation);
        const base = '/' + randomBytes(24).toString('hex') + '/';
        instances.set(instanceId, startWorkbench({ root, base, ask }).catch(error => { instances.delete(instanceId); throw error; }));
      }
      const instance = await instances.get(instanceId);
      const file = typeof ctx.input?.file === 'string' && ctx.input.file ? '?file=' + encodeURIComponent(ctx.input.file.replace(/\\/g, '/')) : '';
      return { url: instance.url + file, title: 'DMN Workbench' };
    },
    async onClose({ instanceId }) {
      const pending = instances.get(instanceId);
      instances.delete(instanceId);
      if (pending) (await pending).close();
    },
    actions: ACTIONS.map(({ group, description, ...a }) => ({ ...a, description: `[${group}] ${description}`, handler: async ctx => (await find(ctx)).actions[a.name](ctx.input ?? {}) })),
  });
  session = await joinSession({ canvases: { definitions: [canvas] } });
}
