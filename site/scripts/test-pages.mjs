// Tests of the built web page (site/dist). Run it after "npm run build" in the folder site/: npm test.
//
// 1. Each link inside the site goes to a page or a file that is there, and each #part of a link is on its page.
//    Each file that a page loads (src and poster: a picture, a script, the video of the course and its subtitles) is there.
// 2. In a browser: an old link to a part of the one-page site (for example /#examples, which the Help and older
//    desktop apps use) goes to the page that has the part now.
// 3. In a browser: each command and file has a Copy button, the button copies the whole text, and the page tells
//    the user when the browser does not let it copy. Without a clipboard there is no button.
// 4. In a browser: on the page of the course, each chapter and each time of the transcript sets the video to its time,
//    and the chapter list marks the chapter of that time.
//
// Playwright is not a dependency of the project. The test takes it from the global packages
// (npm install --global playwright@1.65.2, then playwright install chromium), as the other browser tests do.
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const base = '/dmn-workbench/';
if (!existsSync(join(dist, 'index.html'))) {
  console.error('There is no built page in site/dist. Run "npm run build" in the folder site first.');
  process.exit(2);
}

const problems = [];
const fail = (text) => problems.push(text);

// ---- 1. Links inside the site ----

const htmlFiles = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.html')) htmlFiles.push(path);
  }
};
walk(dist);

const idsOf = new Map();
const ids = (file) => {
  if (!idsOf.has(file)) {
    const found = new Set();
    for (const m of readFileSync(file, 'utf8').matchAll(/\sid="([^"]+)"/g)) found.add(m[1]);
    idsOf.set(file, found);
  }
  return idsOf.get(file);
};

// The file that a path of the site gives, or null. A folder gives its index.html.
const fileOf = (path) => {
  if (!path.startsWith(base)) return null;
  const rest = decodeURIComponent(path.slice(base.length));
  const file = join(dist, ...rest.split('/'));
  if (!file.startsWith(dist)) return null;
  if (rest === '' || rest.endsWith('/')) return existsSync(join(file, 'index.html')) ? join(file, 'index.html') : null;
  return existsSync(file) && statSync(file).isFile() ? file : null;
};

let links = 0;
let files = 0;
for (const file of htmlFiles) {
  // the built wizards and documents of the examples are not pages of the site
  if (relative(dist, file).split(sep)[0] === 'examples' && relative(dist, file).split(sep).length > 2) continue;
  const page = '/' + relative(dist, file).split(sep).join('/');
  const html = readFileSync(file, 'utf8');
  for (const m of html.matchAll(/\shref="([^"]*)"/g)) {
    const href = m[1].replaceAll('&amp;', '&');
    if (/^(https?:|mailto:|data:)/.test(href)) continue;
    links += 1;
    const [path, hash] = href.split('#');
    const target = path === '' ? file : fileOf(path);
    if (!target) {
      fail(`${page}: the link "${href}" goes to nothing.`);
      continue;
    }
    if (hash && target.endsWith('.html') && !ids(target).has(hash)) fail(`${page}: the link "${href}" goes to a part that is not there.`);
    if (path !== '' && !path.startsWith(base)) fail(`${page}: the link "${href}" does not start with ${base}.`);
  }
  for (const m of html.matchAll(/\s(?:src|poster)="([^"]*)"/g)) {
    const src = m[1].replaceAll('&amp;', '&');
    if (/^(https?:|data:)/.test(src)) continue;
    files += 1;
    if (!fileOf(src.split('#')[0].split('?')[0])) fail(`${page}: the file "${src}" is not there.`);
  }
}
console.log(`Links: ${links} links and ${files} files in ${htmlFiles.length} pages.`);

// ---- A small server for site/dist at /dmn-workbench/ ----

const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.xml': 'application/xml', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.zip': 'application/zip',
  '.ico': 'image/x-icon', '.txt': 'text/plain', '.mp4': 'video/mp4', '.vtt': 'text/vtt',
};
// The server gives a part of a file when the browser asks for it (a Range header), as GitHub Pages does. A browser
// can jump to a time of a video only when the server does this.
const bodies = new Map();
const server = createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  const file = fileOf(path);
  if (!file) {
    res.writeHead(404).end('Not found');
    return;
  }
  if (!bodies.has(file)) bodies.set(file, readFileSync(file));
  const body = bodies.get(file);
  const headers = { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'accept-ranges': 'bytes' };
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (range && (range[1] !== '' || range[2] !== '')) {
    const size = body.length;
    const start = range[1] === '' ? Math.max(0, size - Number(range[2])) : Number(range[1]);
    const end = range[1] !== '' && range[2] !== '' ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start > end) {
      res.writeHead(416, { 'content-range': `bytes */${size}` }).end();
      return;
    }
    res.writeHead(206, { ...headers, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': end - start + 1 });
    res.end(body.subarray(start, end + 1));
    return;
  }
  res.writeHead(200, { ...headers, 'content-length': body.length });
  res.end(body);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const site = origin + base;

const globalRoot = execSync('npm root -g').toString().trim();
let chromium;
try {
  ({ chromium } = createRequire(resolve(globalRoot, 'x.js'))('playwright'));
} catch {
  console.error('This test needs Playwright: npm install --global playwright@1.65.2, then playwright install chromium.');
  server.close();
  process.exit(2);
}
// Microsoft Edge when it is there, else the Chromium of Playwright
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch());

const errorsOf = (page, name) => {
  page.on('pageerror', (error) => fail(`${name}: a script error: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') fail(`${name}: an error in the console: ${message.text()}`);
  });
};

try {
  // ---- 2. Old links to the parts of the one-page site ----

  const moved = [
    ['examples', 'examples/'], ['dmn', 'dmn/'], ['tour', 'tour/'], ['install', 'install/'],
    ['copilot', 'install/#copilot'], ['claude', 'install/#claude'], ['chatgpt', 'install/#chatgpt'],
    ['desktop', 'desktop/'], ['cli', 'cli/'],
  ];
  {
    const context = await browser.newContext();
    const page = await context.newPage();
    errorsOf(page, 'old links');
    for (const [hash, to] of moved) {
      await page.goto(`${site}#${hash}`);
      await page.waitForURL(site + to, { timeout: 5000 }).catch(() => {});
      if (page.url() !== site + to) fail(`The old link /#${hash} goes to ${page.url().replace(origin, '')}, not to ${base}${to}.`);
      const part = to.split('#')[1];
      if (part && (await page.locator(`#${part}`).count()) !== 1) fail(`The old link /#${hash}: the page has no part #${part}.`);
    }
    // a part that is still on the home page stays there
    for (const hash of ['try', '']) {
      await page.goto(`${site}#${hash}`);
      await page.waitForTimeout(300);
      if (new URL(page.url()).pathname !== base) fail(`The link /#${hash} left the home page: ${page.url()}.`);
    }
    await context.close();
    console.log(`Old links: ${moved.length} links checked.`);
  }

  // ---- 3. The Copy buttons ----

  const pages = ['', 'examples/', 'course/', 'dmn/', 'tour/', 'wizards/', 'cli/', 'install/', 'desktop/'];
  {
    // a phone: long lines wrap there
    const context = await browser.newContext({ viewport: { width: 360, height: 800 } });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
    // Check both the exact text the page sends and the full text the system returns.
    // Edge on Windows puts CRLF on the clipboard, even when the page sends LF.
    await context.addInitScript(() => {
      const write = navigator.clipboard.writeText.bind(navigator.clipboard);
      navigator.clipboard.writeText = (text) => {
        window.lastCopy = text;
        return write(text);
      };
    });
    const page = await context.newPage();
    let copied = 0;
    for (const path of pages) {
      errorsOf(page, `${base}${path}`);
      await page.goto(site + path);
      // a command in a closed part ("details") is copied when the user opens the part
      await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      const texts = await page.locator('pre:not(.out)').evaluateAll((pres) => pres.map((pre) => pre.textContent ?? ''));
      const buttons = page.locator('.pre-box > button.copy');
      if ((await buttons.count()) !== texts.length) {
        fail(`${base}${path}: ${texts.length} commands or files, but ${await buttons.count()} Copy buttons.`);
        continue;
      }
      if ((await page.locator('pre.out + button.copy, .pre-box > pre.out').count()) !== 0) fail(`${base}${path}: an output has a Copy button.`);
      for (let i = 0; i < texts.length; i += 1) {
        const button = buttons.nth(i);
        const name = await button.evaluate((b) => b.textContent);
        if (!/^Copy .+/.test(name ?? '')) fail(`${base}${path}: Copy button ${i + 1} has no name for a screen reader ("${name}").`);
        await page.evaluate(() => navigator.clipboard.writeText(''));
        await button.click();
        await page.waitForFunction((n) => document.querySelectorAll('.pre-box > button.copy')[n].textContent?.startsWith('Copied'), i);
        const text = await page.evaluate(() => navigator.clipboard.readText());
        const expected = texts[i].replace(/\n$/, '');
        if (await page.evaluate(() => window.lastCopy) !== expected) fail(`${base}${path}: Copy button ${i + 1} sent the wrong text.`);
        const native = process.platform === 'win32' ? expected.replace(/\n/g, '\r\n') : expected;
        if (text !== native) fail(`${base}${path}: Copy button ${i + 1} copied "${text.slice(0, 60)}", not the whole text.`);
        const status = await page.locator('#copy-status').textContent();
        if (status !== 'Copied.') fail(`${base}${path}: after a copy the status says "${status}", not "Copied.".`);
        copied += 1;
      }
    }
    if (copied < 20) fail(`Only ${copied} commands were copied. The command line page alone has more.`);
    // after 2 seconds the button says Copy again
    await page.goto(`${site}cli/`);
    await page.locator('.pre-box > button.copy').first().click();
    await page.waitForTimeout(2300);
    if ((await page.locator('.pre-box > button.copy').first().evaluate((b) => b.firstChild?.textContent)) !== 'Copy') fail('The Copy button does not say "Copy" again after 2 seconds.');
    await context.close();
    console.log(`Copy buttons: ${copied} copies checked on ${pages.length} pages.`);
  }
  {
    // the browser does not let the page copy
    const context = await browser.newContext();
    await context.addInitScript(() => {
      if (navigator.clipboard) navigator.clipboard.writeText = () => Promise.reject(new DOMException('Not allowed', 'NotAllowedError'));
    });
    const page = await context.newPage();
    await page.goto(`${site}cli/`);
    const button = page.locator('.pre-box > button.copy').first();
    await button.click();
    await page.waitForFunction(() => document.querySelector('.pre-box > button.copy')?.firstChild?.textContent !== 'Copy');
    if ((await button.evaluate((b) => b.firstChild?.textContent)) !== 'Not copied') fail('A copy that the browser refuses does not say "Not copied" on the button.');
    if ((await page.locator('#copy-status').textContent()) !== 'The browser did not let the page copy. Select the text and copy it.') fail('A copy that the browser refuses does not tell the user what to do.');
    await context.close();
  }
  {
    // no clipboard (an old browser, or a page that is not https): no button, the commands are there as text
    const context = await browser.newContext();
    await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'clipboard', { get: () => undefined }));
    const page = await context.newPage();
    errorsOf(page, 'no clipboard');
    await page.goto(`${site}cli/`);
    if ((await page.locator('button.copy').count()) !== 0) fail('Without a clipboard the page shows Copy buttons.');
    if ((await page.locator('pre').count()) < 20) fail('Without a clipboard the commands are not on the page.');
    await context.close();
    console.log('Copy buttons: a refused copy and a browser without a clipboard checked.');
  }

  // ---- 4. The chapters and the transcript of the course ----

  {
    const context = await browser.newContext();
    const page = await context.newPage();
    errorsOf(page, `${base}course/`);
    await page.goto(`${site}course/`);
    const video = page.locator('#course-video');
    if ((await video.locator('source[type="video/mp4"]').count()) !== 1) fail('The course: the video has no MP4 file.');
    if ((await video.locator('track[kind="subtitles"][srclang="en"]').count()) !== 1) fail('The course: the video has no English subtitles.');
    const chapters = page.locator('.chapters button[data-at]');
    const count = await chapters.count();
    if (count < 5) fail(`The course: only ${count} chapters.`);
    // A browser that cannot play MP4 (the Chromium of Playwright) keeps the time that the page sets, so this works there too.
    const time = () => video.evaluate((v) => v.currentTime);
    const marked = () => page.locator('.chapters button[aria-current="true"]').evaluateAll((list) => list.map((b) => b.dataset.at));
    for (const n of [count - 1, 1]) {
      const button = chapters.nth(n);
      const at = Number(await button.getAttribute('data-at'));
      await button.click();
      const now = await time();
      if (Math.abs(now - at) > 1.5) fail(`The course: chapter ${n + 1} starts the video at ${now} s, not at ${at} s.`);
      const current = await marked();
      if (current.length !== 1 || Number(current[0]) !== at) fail(`The course: after a click on chapter ${n + 1}, the list marks ${JSON.stringify(current)}.`);
    }
    const cues = await page.locator('.transcript button.cue[data-at]').count();
    if (cues < 30) fail(`The course: the transcript has only ${cues} times.`);
    const cue = page.locator('#chapter-4 button.cue').first();
    const at = Number(await cue.getAttribute('data-at'));
    await cue.click();
    if (Math.abs((await time()) - at) > 1.5) fail(`The course: a time of the transcript does not start the video at ${at} s.`);
    const chapter4 = Number(await chapters.nth(3).getAttribute('data-at'));
    const current = await marked();
    if (current.length !== 1 || Number(current[0]) !== chapter4) fail(`The course: a time of chapter 4 in the transcript marks ${JSON.stringify(current)}, not chapter 4.`);
    await context.close();
    console.log(`Course: ${count} chapters and ${cues} times of the transcript, of which 3 were played.`);
  }
} finally {
  await browser.close();
  server.close();
}

if (problems.length) {
  console.error(`\n${problems.length} problems:`);
  for (const problem of problems) console.error(`- ${problem}`);
  process.exit(1);
}
console.log('All checks pass.');
