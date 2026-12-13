// Checks the web addresses in the worked examples of the folder examples/.
// Run: node scripts/check-links.mjs   (npm run check:links)
//
// This check needs the network, so it is not a part of `npm test`. The workflow "Links" runs it when
// an example changes, and one time each week, because a web site can move its pages.
//
// The server of EUR-Lex does not always give its pages to a program, and some sites first ask for a check for
// persons (Cloudflare). Such an address is shown as "not checked", and it is not a fault.
//
// An address is good when the server answers 200 and the page is not an error page. When an address
// is the link of a best practice ID (for example REL13-BP02), the title of the page must have that ID.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(repo, 'examples');

// Addresses that are names (XML namespaces) or placeholders, not pages to open.
const NOT_A_PAGE = [
  /^https?:\/\/www\.omg\.org\/spec\//,
  /^http:\/\/www\.w3\.org\/\d{4}\//,
  /^http:\/\/c2pa\.org\/manifest/,
  /^https:\/\/example\.(org|com)\b/,
  /^https:\/\/example\.sharepoint\.com\b/,
  /^https:\/\/thomasrohde\.github\.io\/dmn-workbench\/ns\//,
];
// Text that a server gives on an error page with the status 200.
const ERROR_TEXT = [/not a functioning page/i];
const ID = /^[A-Z]{2,5}\d{1,2}-BP\d{2}$/;

const files = [];
const walk = dir => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (/\.(dmn|md|ya?ml|html)$/.test(entry.name) && !entry.name.endsWith('.wizard.html')) files.push(path);
  }
};
walk(root);

/** address -> { files: Set, ids: Set } */
const links = new Map();
const add = (url, file, id) => {
  url = url.replace(/&amp;/g, '&').replace(/[.,;]+$/, '');
  if (NOT_A_PAGE.some(p => p.test(url))) return;
  if (!links.has(url)) links.set(url, { files: new Set(), ids: new Set() });
  const link = links.get(url);
  link.files.add(relative(repo, file).replace(/\\/g, '/'));
  if (id && ID.test(id)) link.ids.add(id);
};

for (const file of files) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/https?:\/\/[^\s"'<>)\]`]+/g)) add(m[0], file);
  // [REL13-BP02](address) in Markdown, <a href="address">REL13-BP02</a> in HTML,
  // and clause="REL13-BP02" ... href="address" in the source data of a model
  for (const m of text.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)) add(m[2], file, m[1]);
  for (const m of text.matchAll(/<a\b[^>]*\bhref="(https?:\/\/[^"]+)"[^>]*>([^<]+)<\/a>/g)) add(m[1], file, m[2].trim());
  for (const m of text.matchAll(/\bclause="([^"]+)"[^>]*\bhref="(https?:\/\/[^"]+)"/g)) add(m[2], file, m[1]);
}

// A JSON Schema on the web page of the project: the Pages workflow publishes the files of docs/schemas/ with
// each release. So the file in the repository is checked, and a new schema is good before its first release.
const OWN_SCHEMA = /^https:\/\/thomasrohde\.github\.io\/dmn-workbench\/schemas\/([\w.-]+\.json)$/;
// A page of the web page of the project: the Pages workflow publishes it when the change is merged. So the source of
// the page in the repository is checked, and an example can link a new page in the pull request that adds it.
const OWN_PAGE = /^https:\/\/thomasrohde\.github\.io\/dmn-workbench\/([\w-]+)\/(#[\w-]*)?$/;
// A file of this repository on GitHub, on the branch main: GitHub shows it when the change is merged. So the file in
// the repository is checked, and an example can link a file in the pull request that adds it.
const OWN_FILE = /^https:\/\/github\.com\/ThomasRohde\/dmn-workbench\/blob\/main\/([\w./-]+?)(#[\w-]*)?$/;

const check = async (url, ids) => {
  const schema = OWN_SCHEMA.exec(url);
  if (schema) return existsSync(join(repo, 'docs/schemas', schema[1])) ? '' : `the file docs/schemas/${schema[1]} is not in the repository`;
  const page = OWN_PAGE.exec(url);
  if (page) return existsSync(join(repo, 'site/src/pages', `${page[1]}.astro`)) ? '' : `the page site/src/pages/${page[1]}.astro is not in the repository`;
  const own = OWN_FILE.exec(url);
  if (own && !own[1].split('/').includes('..')) return existsSync(join(repo, own[1])) ? '' : `the file ${own[1]} is not in the repository`;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(30_000),
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; link-check)', accept: 'text/html,*/*' },
      });
      if (response.status >= 500 && attempt < 3) throw new Error(`status ${response.status}`);
      // 202 with no page: the server of EUR-Lex gives this answer to a program, and the page to a person.
      if (response.status === 202) return 'not checked: the server gives the page only to a browser';
      // 403 with "cf-mitigated: challenge": the site asks a program to pass a check for persons first (Cloudflare).
      if (response.status === 403 && response.headers.get('cf-mitigated') === 'challenge') return 'not checked: the site asks for a check for persons first';
      if (response.status !== 200) return `status ${response.status}`;
      const body = await response.text();
      if (ERROR_TEXT.some(p => p.test(body))) return 'the page is an error page';
      const title = (body.match(/<title[^>]*>([^<]*)/i)?.[1] ?? '').trim();
      for (const id of ids) {
        if (!title.toUpperCase().includes(id)) return `the title of the page does not have ${id}: "${title}"`;
      }
      return '';
    } catch (error) {
      if (attempt >= 3) return `no answer: ${error.message}`;
      await new Promise(done => setTimeout(done, attempt * 2000));
    }
  }
};

const urls = [...links.keys()].sort();
const results = [];
for (let i = 0; i < urls.length; i += 6) {
  results.push(...await Promise.all(urls.slice(i, i + 6).map(async url => [url, await check(url, links.get(url).ids)])));
}

let bad = 0;
let notChecked = 0;
for (const [url, fault] of results) {
  if (!fault) { console.log(`ok    ${url}`); continue; }
  if (fault.startsWith('not checked')) { notChecked++; console.log(`?     ${url}\n      ${fault}`); continue; }
  bad++;
  console.log(`FAULT ${url}\n      ${fault}\n      in: ${[...links.get(url).files].join(', ')}`);
}
console.log(`\n${urls.length} addresses, ${bad} with a fault, ${notChecked} not checked.`);
process.exit(bad ? 1 : 0);
