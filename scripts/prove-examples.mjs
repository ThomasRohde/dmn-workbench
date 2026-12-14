// Runs "dmn prove" with Lean on the models of examples/ and on the test model of seeded faults, without and with
// empty values, and checks the results. CI runs it in the job "prove" (.github/workflows/ci.yml).
//
// It fails when:
// - Lean and the gap check of the workbench do not agree on a table;
// - a table has an error (also a failed translation check) or runs out of time;
// - a table of an example is not proved and has no example of a gap or an overlap;
// - a table of the test model does not give its known result (the list below).
//
// It needs Lean: "lake" on the PATH, or the path in DMN_LAKE. Build first: npm run build.
// Run: node scripts/prove-examples.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const cli = join(root, 'packages/wizard-cli/dist/cli.mjs');
const seeded = join(root, 'packages/wizard/test/prove/seeded.dmn');

/** The known result of each table of the test model: without empty values, then with empty values. */
const EXPECTED = {
  d_gap: ['gap', 'gap'],
  d_overlap: ['overlap', 'gap'],
  d_ok: ['proved', 'gap'],
  d_any: ['overlap', 'gap'],
  d_whole: ['proved', 'gap'],
  d_date: ['proved', 'gap'],
  d_code: ['proved', 'proved'],
  d_name: ['not-translated', 'not-translated'],
  d_default: ['no-duty', 'no-duty'],
  d_collect: ['no-duty', 'no-duty'],
};

function models(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    if (statSync(path).isDirectory()) return models(path);
    return name.endsWith('.dmn') ? [path] : [];
  });
}

const lake = process.env.DMN_LAKE ? ['--lake', process.env.DMN_LAKE] : [];
const faults = [];
const rows = [];
for (const empty of [false, true]) {
  for (const model of [...models(join(root, 'examples')).sort(), seeded]) {
    const args = [cli, 'prove', model, '--json', ...lake, ...(empty ? ['--empty'] : [])];
    const started = Date.now();
    const run = spawnSync(process.execPath, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const name = `${relative(root, model).replace(/\\/g, '/')}${empty ? ' --empty' : ''}`;
    let report;
    try {
      report = JSON.parse(run.stdout);
    } catch {
      faults.push(`${name}: no JSON report (exit ${run.status}). ${run.stderr.trim().split('\n').slice(-3).join(' ')}`);
      continue;
    }
    if (!report.lean && report.tables?.some((t) => t.file)) {
      faults.push(`${name}: Lean did not run. ${report.problem ?? (report.problems ?? []).join(' ')}`);
      continue;
    }
    const counts = {};
    for (const t of report.tables) {
      counts[t.status] = (counts[t.status] ?? 0) + 1;
      const where = `${name}, table "${t.name}" (${t.id})`;
      if (t.agrees === false) faults.push(`${where}: Lean says ${t.status}, the gap check says "${t.workbench.summary}". ${t.error ?? ''}`);
      if (t.status === 'error' || t.status === 'timeout') faults.push(`${where}: ${t.status}. ${t.error ?? ''}`);
      if (model === seeded) {
        const want = EXPECTED[t.id]?.[empty ? 1 : 0];
        if (want !== t.status) faults.push(`${where}: the result is ${t.status}, but the test model expects ${want}.`);
      } else if (t.status === 'not-proved') {
        faults.push(`${where}: not proved, and the gap check gives no example. ${t.error ?? ''}`);
      }
    }
    if (model === seeded) {
      const missing = Object.keys(EXPECTED).filter((id) => !report.tables.some((t) => t.id === id));
      if (missing.length) faults.push(`${name}: no result for ${missing.join(', ')}.`);
    }
    rows.push(`${name}: ${Object.entries(counts).map(([s, n]) => `${n} ${s}`).join(', ') || 'no tables'} (${((Date.now() - started) / 1000).toFixed(1)} s)`);
  }
}
console.log(rows.join('\n'));
if (faults.length) {
  console.error(`\n${faults.length} fault${faults.length === 1 ? '' : 's'}:\n${faults.map((f) => `- ${f}`).join('\n')}`);
  process.exit(1);
}
console.log('\nLean and the gap check agree on each table, and the test model gives each known result.');
