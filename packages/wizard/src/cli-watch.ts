/** The files that affect a test run can be replaced by a save or added while watching. */
import { statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { CliIo } from './cli';
import { testModel, textReport, type ModelTestInput, type ModelTestResult } from './compile';
import { modelInputs } from './out-guard';

function fingerprint(files: string[]) {
  return files.map((name) => {
    try {
      const s = statSync(name, { bigint: true });
      return `${s.ino}:${s.mtimeNs}:${s.ctimeNs}:${s.size}`;
    } catch { return '-'; }
  }).join('|');
}

/** Include the row number. Two tests can have the same name. */
function status(result: ModelTestResult) {
  return new Map((result.outcome?.cases ?? []).map((c, i) => [`${i + 1}. ${c.name}`, c.skipped ? 'SKIP' : c.pass ? 'PASS' : 'FAIL']));
}

export function watchTests(input: ModelTestInput, io: CliIo, signal?: AbortSignal, delay = 400): Promise<number> {
  const base = input.dmnPath.replace(/\.(dmn|xml)$/i, '');
  const fixed = [input.dmnPath, ...['.tests.yaml', '.tests.yml', '.service.yaml', '.service.yml'].map((suffix) => base + suffix)];
  if (input.testsPath) fixed.push(input.testsPath);
  let files = fixed, previous = '', last: ModelTestResult | undefined, code = 1;
  let missing = false;
  function refresh() {
    files = [...new Set([...fixed, ...modelInputs(resolve(input.dmnPath))])];
    previous = fingerprint(files);
  }
  function run() {
    refresh();
    let result: ModelTestResult;
    try { result = testModel(input); }
    catch (e) { result = { ok: false, problems: [{ severity: 'error', path: '', message: (e as Error).message }] }; }
    code = result.ok ? 0 : 1;
    for (const p of result.problems) io.err(p.message);
    if (!result.outcome) {
      io.err('The tests did not run. Waiting for a change.');
      missing = true;
      return;
    }
    missing = false;
    const before = status(last ?? { ok: false, problems: [] }), after = status(result);
    if (!last) io.out(textReport(result));
    else {
      const lines = [...after].filter(([name, value]) => before.get(name) !== value).map(([name, value]) => `${value}  ${name}`);
      for (const name of before.keys()) if (!after.has(name)) lines.push(`REMOVED  ${name}`);
      io.out([...lines, `${result.outcome.passed} passed, ${result.outcome.failed} failed, ${result.outcome.skipped ?? 0} skipped.`].join('\n'));
    }
    last = result;
  }

  return new Promise((done) => {
    run();
    io.err('Watching the model, imports, service and tests. Press Ctrl+C to stop.');
    const timer = setInterval(() => {
      if (previous !== fingerprint(files)) run();
      else if (missing) {
        // An import that was already missing on the first run can appear in another folder.
        const dependencies = modelInputs(resolve(input.dmnPath));
        if (dependencies.some((name) => !files.includes(name))) run();
      }
    }, delay);
    function stop() {
      clearInterval(timer);
      process.removeListener('SIGINT', stop);
      process.removeListener('SIGTERM', stop);
      signal?.removeEventListener('abort', stop);
      done(code);
    }
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });
}
