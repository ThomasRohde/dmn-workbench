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

## Publish

`.github/workflows/pages.yml` builds the page and publishes it on GitHub Pages. It runs:

- after a change in `site/` on `main`
- after each run of the Release workflow that passed, so that the page gets the new version
- by hand (Actions, Pages, Run workflow)

On a pull request it only builds the page.

## Screenshots

The screenshots in `src/assets/shots` are 1440 by 900 pixels at scale 2. They show the sample models
of `packages/workbench/samples` in the development server, with the font Inter. Do not use a
screenshot that shows a font or a logo that is not free to use, or a path of your computer.

## Icons

`public/favicon.svg` is a copy of `packages/host-desktop/build/icon.svg`. The PNG files (`favicon-32.png`, `favicon-192.png`, `apple-touch-icon.png`) are made from that drawing. If the logo changes, copy the SVG again and make the PNG files again. The apple-touch icon has square corners, because iOS rounds the corners itself.
