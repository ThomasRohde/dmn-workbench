# The web page

This folder is the public web page of DMN Workbench: https://thomasrohde.github.io/dmn-workbench/

It is an [Astro](https://astro.build) project with one page. It is not a part of the npm workspaces
of the repository, so it has its own `package-lock.json`.

## Work on the page

You need Node.js 22.23.4 or newer (Astro needs it). This is a newer version than the rest of the
repository needs.

```
cd site
npm ci
npm run dev
```

Then open the address that Astro shows. `npm run build` writes the page to `site/dist`.

## The download

The page has the extension as a zip file. `scripts/pack-extension.mjs` makes this file before each
build. It packs the folder of the extension from the Git tag of the newest release (`git archive`).
The folder is `plugin/extensions/dmn-workbench`, or `.github/extensions/dmn-workbench` in an older
release, so the download has the same content as the zip file of that release. It writes:

- `public/download/dmn-workbench-<tag>.zip` and `public/download/dmn-workbench.zip` (a fixed name)
- `src/data/release.json`, the version that the page shows

Git ignores these files.

## The examples

The part "Examples" of the page shows the three worked examples of the folder `examples`.
`scripts/pack-examples.mjs` runs before each build. It builds the wizard of each example and writes:

- `public/examples/<folder>.zip`: the folder of the example, with the built wizard in it
- `public/examples/<folder>/wizard.html` and `docs.html`: the wizard and the document, to open in the browser
- `public/examples/dmn-workbench-examples.zip`: all the examples
- `public/schemas/*.schema.json`: a copy of `docs/schemas/`, the JSON Schemas of the Submit message of a wizard. The web page is their public address.
- `src/data/examples.json`: the numbers that the page shows

Git ignores these files too. The script needs `npm ci` in the root of the repository, because the root
packages build the wizards. The examples come from the source of `main`, not from the tag of a release.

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
