// Packs the worked examples of the folder examples/ for the web page.
// Run: node scripts/pack-examples.mjs   (npm run build does this first)
//
// For each example it writes to public/examples/:
//   <folder>.zip           the folder of the example, with the built wizard in it
//   <folder>/wizard.html   the built wizard, for the link "Try the wizard"
//   <folder>/<name>.wizard.html   a second wizard of the example, when it has one (`more` below)
//   <folder>/docs.html     the documentation export, for the link "Read the document"
// and one file with all the examples: dmn-workbench-examples.zip.
// An example can import other models of its folder: the zip files have each file of the folder, and the numbers
// count the decisions and rules of all the models of the folder.
// It also writes src/data/examples.json, with the numbers that the page shows,
// and public/schemas/: a copy of docs/schemas/ (the JSON Schemas of the Submit message of a wizard).
//
// The zip files are made from the committed files of HEAD (`git archive`). The wizard is built here,
// because Git does not keep the built file. The build needs `npm ci` in the root of the repository.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(site, '..');
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();

// folder: the folder in examples/. model: the name of its files, without the ending.
// more: other models of the folder that have a wizard too. The page of the course links to them.
const EXAMPLES = [
  { folder: 'workshop-booking', model: 'workshop-booking', more: ['setup-policy'] },
  { folder: 'psd2-sca-exemptions', model: 'psd2-sca-exemptions' },
  { folder: 'aws-disaster-recovery', model: 'disaster-recovery-plan' },
  { folder: 'eu-bank-workload-placement', model: 'workload-placement' },
];
const ALL = 'dmn-workbench-examples';

const out = join(site, 'public', 'examples');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// The JSON Schemas of the sidecar and of the Submit message: the web page is their public address (the "$id" of each file).
const schemas = join(site, 'public', 'schemas');
rmSync(schemas, { recursive: true, force: true });
mkdirSync(schemas, { recursive: true });
for (const name of readdirSync(join(repo, 'docs', 'schemas')).filter((f) => f.endsWith('.schema.json'))) copyFileSync(join(repo, 'docs', 'schemas', name), join(schemas, name));

const count = (text, pattern) => (text.match(pattern) ?? []).length;
const info = { all: { file: `${ALL}.zip`, bytes: 0 }, examples: {} };
const allArgs = [];

for (const { folder, model, more = [] } of EXAMPLES) {
  const dir = join(repo, 'examples', folder);
  const file = name => join(dir, `${model}.${name}`);
  mkdirSync(join(out, folder), { recursive: true });
  // the wizards: always built again, so that they are the wizards of this source
  const wizards = [];
  for (const name of [model, ...more]) {
    const wizard = join(dir, `${name}.wizard.html`);
    execFileSync(process.execPath, [join(repo, 'packages/wizard/bin/build-wizard.mjs'), join(dir, `${name}.wizard.yaml`)], { cwd: repo, stdio: ['ignore', 'ignore', 'inherit'] });
    if (!existsSync(wizard)) throw new Error(`The wizard of ${folder} was not built: ${wizard} is not there.`);
    // A built wizard must not say where it was built.
    if (readFileSync(wizard, 'utf8').includes(repo)) throw new Error(`The built wizard of ${folder} has a path of this computer in it.`);
    copyFileSync(wizard, join(out, folder, name === model ? 'wizard.html' : `${name}.wizard.html`));
    wizards.push(`--add-file=${wizard}`);
  }
  copyFileSync(file('docs.html'), join(out, folder, 'docs.html'));

  const zip = join(out, `${folder}.zip`);
  // --add-file takes the prefix that stands before it. The last prefix is the one of the folder.
  git('archive', '--format=zip', `--prefix=${folder}/`, ...wizards, '-o', zip, `HEAD:examples/${folder}`);
  allArgs.push(`--prefix=${ALL}/${folder}/`, ...wizards);

  // the model and the models that it imports from its folder, and all the test cases of the folder
  const models = readdirSync(dir).filter((f) => f.endsWith('.dmn'));
  const dmn = models.map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
  const tests = readdirSync(dir).filter((f) => /\.tests\.ya?ml$/.test(f)).map((f) => readFileSync(join(dir, f), 'utf8')).join('\n');
  info.examples[folder] = {
    file: `${folder}.zip`,
    // the model to open, and the count of the models of the folder (the model and its imports)
    model: `${model}.dmn`,
    models: models.length,
    bytes: statSync(zip).size,
    decisions: count(dmn, /<decision[\s>]/g),
    rules: count(dmn, /<rule[\s>]/g),
    cases: count(tests, /^  - name:/gm),
    wizard: `${folder}/wizard.html`,
    docs: `${folder}/docs.html`,
  };
}

const allZip = join(out, info.all.file);
git('archive', '--format=zip', ...allArgs, `--prefix=${ALL}/`, '-o', allZip, 'HEAD:examples');
info.all.bytes = statSync(allZip).size;

mkdirSync(join(site, 'src', 'data'), { recursive: true });
writeFileSync(join(site, 'src', 'data', 'examples.json'), JSON.stringify(info, null, 2) + '\n');
for (const [folder, e] of Object.entries(info.examples)) console.log(`Packed ${e.file} (${Math.round(e.bytes / 1024)} KB): ${e.decisions} decisions, ${e.rules} rules, ${e.cases} test cases.`);
console.log(`Packed ${info.all.file} (${Math.round(info.all.bytes / 1024)} KB).`);
