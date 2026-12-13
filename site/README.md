# The web page

This folder is the public web page of DMN Workbench: https://thomasrohde.github.io/dmn-workbench/

It is an [Astro](https://astro.build) project. It is not a part of the npm workspaces
of the repository, so it has its own `package-lock.json`.

## The pages

| Page | File | What it has |
|---|---|---|
| `/` | `src/pages/index.astro` | The start: what the workbench does, three examples to try, the ways to install |
| `/examples/` | `src/pages/examples.astro` | The worked examples, with their numbers, pictures and downloads |
| `/course/` | `src/pages/course.astro` | The video course "A room for seven": the video, the chapters, the practice files, three exercises and the transcript |
| `/dmn/` | `src/pages/dmn.astro` | DMN and FEEL in five minutes |
| `/tour/` | `src/pages/tour.astro` | The parts of the workbench, with screenshots |
| `/wizards/` | `src/pages/wizards.astro` | Wizards: the two modes, the sidecar, the look, where a wizard runs |
| `/cli/` | `src/pages/cli.astro` | The command `dmn`: install, commands, targets, file formats, exit codes, pipelines |
| `/install/` | `src/pages/install.astro` | GitHub Copilot, Claude desktop, Codex and ChatGPT |
| `/desktop/` | `src/pages/desktop.astro` | The desktop app for Windows and Linux |

- `src/layouts/Page.astro` is the frame of each page: the head, the top bar, the foot, and a copy button on
  each command (each `pre` element without the class `out`).
- `src/data/site.ts` has the list of the pages. The top bar, the foot and the sitemap use it. Add a new page to
  that list: `src/pages/sitemap.xml.ts` then puts it in `sitemap.xml`. The sitemap is submitted in Google
  Search Console, so keep its address.
- Until 12 December 2026 all parts were on one page. A link to an old part (`/#examples`, `/#cli`, `/#install`
  and the others) still works: a small script on the start page goes to the page that has the part now. The
  Help and the start page of older desktop apps have such links.
- `public/google9be3dfca9a0110e3.html` proves to Google Search Console that the site is ours. Do not remove it.
- The command page shows real output of the command. When the command changes its output or its options,
  update `src/pages/cli.astro` too.

## Work on the page

You need Node.js 22.23.4 or newer (Astro needs it). This is a newer version than the rest of the
repository needs.

```
cd site
npm ci
npm run dev
```

Then open the address that Astro shows. `npm run build` writes the page to `site/dist`.

`npm test` tests the built page (`scripts/test-pages.mjs`): each link inside the site goes to a page and a part
that are there, each file that a page loads is there, each old link of the one-page site goes to its new page, each
Copy button copies the whole text (also when the browser refuses, and with no clipboard), and each chapter and each
time of the transcript of the course sets the video to its time. It needs a global Playwright, as the other browser
tests of the repository: `npm install --global playwright@1.65.2`, then `playwright install chromium`. The
workflow `pages.yml` runs it after each build of the page.

## The download

The page has the extension as a zip file. `scripts/pack-extension.mjs` makes this file before each
build. It packs the folder of the extension from the Git tag of the newest release (`git archive`).
The folder is `plugin/extensions/dmn-workbench`, or `.github/extensions/dmn-workbench` in an older
release, so the download has the same content as the zip file of that release. It writes:

- `public/download/dmn-workbench-<tag>.zip` and `public/download/dmn-workbench.zip` (a fixed name)
- `src/data/release.json`, the version that the page shows

Git ignores these files.

## The examples

The page "Examples" shows the four worked examples of the folder `examples`: the small model of the course first,
then the three full models. `scripts/pack-examples.mjs` runs before each build. It builds the wizard of each
example and writes:

- `public/examples/<folder>.zip`: the folder of the example, with the built wizards in it
- `public/examples/<folder>/wizard.html` and `docs.html`: the wizard and the document, to open in the browser
- `public/examples/workshop-booking/setup-policy.wizard.html`: the second wizard of the workshop booking, the guided
  kit check of the course
- `public/examples/dmn-workbench-examples.zip`: all the examples
- `public/schemas/*.schema.json`: a copy of `docs/schemas/`, the JSON Schemas of the Submit message of a wizard. The web page is their public address.
- `src/data/examples.json`: the numbers that the page shows

Git ignores these files too. The script needs `npm ci` in the root of the repository, because the root
packages build the wizards. The examples come from the source of `main`, not from the tag of a release.

## The course

The page "Course" shows the video course "A room for seven". Codex made it with DMN Workbench 1.28.1. Its practice
files are the example `examples/workshop-booking`, as the examples script packs it. The files of the course:

- `public/course/a-room-for-seven.mp4`: the video (H.264 and AAC, 1440 by 900 pixels, about 45 MB). The short notes
  in the picture are a part of the video.
- `public/course/a-room-for-seven.vtt`: the subtitles, with all the words of the narration
- `src/assets/course/cover.png`: the first picture of the video. The page uses it before the video plays and for
  a link preview.
- `src/data/course.ts`: the chapters and the transcript, with the time of each line in seconds

These files are in Git, because the build cannot make them. A video in Git stays in its history, also when a later
change removes it: replace the video only when the course changes. Before you replace it, look at the full video and
read the transcript. The video must show no font or logo that is not free to use, and no path or name of a computer.
To make the subtitles from an SRT file, put the line `WEBVTT` and an empty line before the first cue, and change the
comma in each time to a point.

## Publish

`.github/workflows/pages.yml` builds the page and publishes it on GitHub Pages. It runs:

- after a change in `site/`, in `examples/` or in the wizard on `main`
- after each run of the Release workflow that passed, so that the page gets the new version
- by hand (Actions, Pages, Run workflow)

On a pull request it only builds the page.

## Screenshots

The canvas screenshots in `src/assets/shots` are 1440 by 900 pixels at scale 2. They show the sample models
of `packages/workbench/samples` in the development server, with the font Inter. Do not use a
screenshot that shows a font or a logo that is not free to use, or a path of your computer.

`scripts/shots.mjs` makes the canvas and standalone desktop pictures. It starts the development server of the extension for
each picture, opens a sample model, and sets the font Inter of this folder in the page, so that a
font of your computer does not show. It needs Playwright and the built extension:

```
npm run build          (in the root of the repository)
cd site
npm ci
node scripts/shots.mjs
```

The picture `desktop.png` is put together from two real pages: the page of the title bar of the
desktop app, and the workbench page as the desktop app shows it. The three window buttons at the
right are drawn. Look at each picture before you commit it.

`chatgpt-loan.png` shows the ChatGPT host with a proposal, in the browser fixture of the loan check. To refresh it, set `SHOTS` to the absolute path of `site/src/assets/shots` and run `npm run test:browser -w @dmn-workbench/host-chat` in the root. The [live loan check](../packages/host-chat/README.md#verify-the-loan-workflow) gives a picture with a real answer of the model.

`claude-loan.png` shows the Claude host with a proposal, in the browser fixture of the Claude test. To refresh it, run `npm ci` in `site`, set `SHOTS` to the absolute path of `site/src/assets/shots` and run `npm run pack:release -w @dmn-workbench/host-chat` and then `npm run test:claude -w @dmn-workbench/host-chat` in the root. The test sets the font Inter of this folder in the page.

## Icons

`public/favicon.svg` is a copy of `packages/host-desktop/build/icon.svg`. The PNG files (`favicon-32.png`, `favicon-192.png`, `apple-touch-icon.png`) are made from that drawing. If the logo changes, copy the SVG again and make the PNG files again. The apple-touch icon has square corners, because iOS rounds the corners itself.
