// Packs the extension of the newest release for the download on the web page.
// Run: node scripts/pack-extension.mjs   (npm run build does this first)
//
// The zip file is made from the Git tag of the release, not from the working files. So the download
// always has the same content as the zip file of that release.
// RELEASE_TAG=<tag> gives the tag (the Pages workflow asks GitHub for the newest release).
// Without it, the script uses the newest v*.*.* tag of the clone. Without a tag (a shallow clone),
// it packs the committed folder of HEAD, so that a local build still works.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const site = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const repo = resolve(site, '..');
// The folder of the extension in the repository. Newer releases have the plugin layout. Older
// releases have the extension in .github/extensions. The first folder that the tag has is used.
const FOLDERS = ['plugin/extensions/dmn-workbench', '.github/extensions/dmn-workbench'];
const git = (...args) => execFileSync('git', args, { cwd: repo, encoding: 'utf8' }).trim();
const TAG = /^v\d+\.\d+\.\d+$/;

let tag = process.env.RELEASE_TAG?.trim() || '';
if (tag && !TAG.test(tag)) throw new Error(`RELEASE_TAG "${tag}" is not a version tag such as v0.3.0.`);
if (!tag) tag = git('tag', '--list', 'v*.*.*', '--sort=-v:refname').split('\n').find(name => TAG.test(name)) ?? '';

let ref = tag;
let released = Boolean(tag);
if (tag) {
  try { git('rev-parse', '--verify', '--quiet', `${tag}^{commit}`); } catch { throw new Error(`The tag ${tag} is not in this clone. Fetch the tags first.`); }
} else {
  ref = 'HEAD';
  tag = 'v' + JSON.parse(git('show', 'HEAD:package.json')).version;
  console.warn(`No release tag found. The download is the folder of HEAD, with the name of ${tag}.`);
}

const hasFolder = folder => {
  try { return execFileSync('git', ['cat-file', '-t', `${ref}:${folder}`], { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === 'tree'; } catch { return false; }
};
const FOLDER = FOLDERS.find(hasFolder);
if (!FOLDER) throw new Error(`${ref} has no extension folder. Looked for: ${FOLDERS.join(', ')}.`);

const out = join(site, 'public', 'download');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const file = `dmn-workbench-${tag}.zip`;
// the zip file has one top folder, dmn-workbench, as the zip file of the release has
git('archive', '--format=zip', '--prefix=dmn-workbench/', '-o', join(out, file), `${ref}:${FOLDER}`);
// a fixed name, for links from other places
git('archive', '--format=zip', '--prefix=dmn-workbench/', '-o', join(out, 'dmn-workbench.zip'), `${ref}:${FOLDER}`);

const info = {
  tag,
  version: tag.slice(1),
  file,
  bytes: statSync(join(out, file)).size,
  date: git('log', '-1', '--format=%cs', ref),
  released,
  chatgptFile: released && process.env.CHATGPT_RELEASE_ASSET === `dmn-workbench-chatgpt-${tag}.zip` ? process.env.CHATGPT_RELEASE_ASSET : null,
  claudeFile: released && process.env.CLAUDE_RELEASE_ASSET === `dmn-workbench-claude-${tag}.mcpb` ? process.env.CLAUDE_RELEASE_ASSET : null,
};
mkdirSync(join(site, 'src', 'data'), { recursive: true });
writeFileSync(join(site, 'src', 'data', 'release.json'), JSON.stringify(info, null, 2) + '\n');
console.log(`Packed ${file} (${Math.round(info.bytes / 1024)} KB) from ${ref}:${FOLDER}.`);
