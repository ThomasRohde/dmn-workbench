// The shared data of all pages: the addresses, the list of the pages (the top bar, the foot and the sitemap use
// it) and the links to the files of the newest release.
import release from './release.json';

export const base = import.meta.env.BASE_URL.replace(/\/?$/, '/');
export const repo = 'https://github.com/ThomasRohde/dmn-workbench';
export const docs = `${repo}/blob/main/docs`;
export const npmPage = 'https://www.npmjs.com/package/@trohde/dmn';

/** A page of the site. `path` is relative to the base, with a slash at the end ('' is the home page). */
export interface PageInfo { path: string; name: string; nav?: string; }

/** All pages, in the order of the sitemap. A new page must be here, so that the sitemap has it. */
export const pages: PageInfo[] = [
  { path: '', name: 'Home' },
  { path: 'examples/', name: 'Examples', nav: 'Examples' },
  { path: 'course/', name: 'Course', nav: 'Course' },
  { path: 'dmn/', name: 'DMN and FEEL', nav: 'Learn DMN' },
  { path: 'tour/', name: 'Tour', nav: 'Tour' },
  { path: 'wizards/', name: 'Wizards', nav: 'Wizards' },
  { path: 'cli/', name: 'Command line', nav: 'Command line' },
  { path: 'install/', name: 'Install' },
  { path: 'desktop/', name: 'Desktop app' },
];

export const href = (path: string) => `${base}${path}`;

// The files of the newest release. scripts/pack-extension.mjs writes release.json before each build.
export { release };
export const download = `${base}download/${release.file}`;
export const chatgptDownload = release.chatgptFile ? `${repo}/releases/download/${release.tag}/${release.chatgptFile}` : `${repo}/releases`;
export const claudeDownload = release.claudeFile ? `${repo}/releases/download/${release.tag}/${release.claudeFile}` : `${repo}/releases`;
export const sizeKb = Math.round(release.bytes / 1024);
const [major, minor] = release.version.split('.').map(Number);
// The desktop app for Windows came with version 0.5.0. Its installer is a file of the release on GitHub.
export const hasDesktop = release.released && (major > 0 || minor >= 5);
export const installerFile = `DMN-Workbench-Setup-${release.version}.exe`;
export const installer = hasDesktop ? `${repo}/releases/download/${release.tag}/${installerFile}` : `${repo}/releases/latest`;
// The packages for Linux, and the app that updates itself, came with version 1.1.0.
export const hasLinux = release.released && (major > 1 || (major === 1 && minor >= 1));
export const linuxFile = (ending: string) => `${repo}/releases/download/${release.tag}/DMN-Workbench-${release.version}-${ending}`;

/** The seven skills of the plugin. */
export const skills: [string, string][] = [
  ['dmn-workbench', 'To drive the canvas: read first, propose a change, and wait for you.'],
  ['dmn-modeling', 'To build and review a DMN model, with tables that have no gaps.'],
  ['feel', 'To write FEEL expressions and the cells of a decision table.'],
  ['dmn-tests', 'To write test cases in the tests file.'],
  ['policy-to-dmn', 'To make a model from a policy text, with a link from each rule to its clause.'],
  ['wizard-sidecar', 'To write the wizard sidecar and to build the wizard.'],
  ['executive-description', 'To describe the open model for executives, in plain British English.'],
];
