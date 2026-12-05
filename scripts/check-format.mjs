// Checks the few format rules of .editorconfig on the source files that Git knows:
// no tab at the start of a line, no space at the end of a line, one line end at the end of the file,
// and no "debugger" statement or test that is switched to "only".
// Run: npm run check:format. It prints each fault as file:line and ends with code 1 when there is one.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = /\.(ts|tsx|mts|mjs|cjs|js|jsx|json|css|astro|html|yaml|yml|md)$/;
const CODE = /\.(ts|tsx|mts|mjs|cjs|js|jsx|astro)$/;
// Built files, files from other tools, and models and texts that are data for tests.
const SKIP = [
  /^plugin\/extensions\/dmn-workbench\/(ui|wizard)\//, /^plugin\/extensions\/dmn-workbench\/extension\.mjs$/,
  /(^|\/)package-lock\.json$/, /(^|\/)(dist|out|vendor|fixtures|tck)\//, /\.min\.(js|css)$/,
  /^examples\//, /(^|\/)samples\//, /\.(wizard|docs)\.html$/,
];

const files = execSync('git ls-files', { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split('\n')
  .filter(f => SOURCE.test(f) && !SKIP.some(p => p.test(f)));
const faults = [];
for (const file of files) {
  let text;
  try { text = readFileSync(resolve(root, file), 'utf8'); } catch { continue; } // deleted, not committed yet
  const markdown = file.endsWith('.md');
  const code = CODE.test(file);
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (text.length && !text.endsWith('\n')) faults.push(`${file}:${lines.length} no line end at the end of the file`);
  if (/\n\n$/.test(text.replace(/\r\n/g, '\n'))) faults.push(`${file}:${lines.length - 1} empty line at the end of the file`);
  lines.forEach((line, i) => {
    if (/^ *\t/.test(line)) faults.push(`${file}:${i + 1} tab at the start of the line`);
    if (!markdown && /[ \t]+$/.test(line)) faults.push(`${file}:${i + 1} space at the end of the line`);
    if (code && /^\s*debugger\b/.test(line)) faults.push(`${file}:${i + 1} debugger statement`);
    if (code && /\b(describe|it|test)\.only\(/.test(line)) faults.push(`${file}:${i + 1} a test that is switched to "only"`);
  });
}
for (const fault of faults) console.log(fault);
console.log(faults.length ? `${faults.length} format fault(s) in ${files.length} files.` : `Format: ${files.length} files, no fault.`);
process.exit(faults.length ? 1 : 0);
