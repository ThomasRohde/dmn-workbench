import { defineConfig } from 'astro/config';

// The page is served at https://thomasrohde.github.io/dmn-workbench/
export default defineConfig({
  site: 'https://thomasrohde.github.io',
  base: '/dmn-workbench',
  trailingSlash: 'always',
});
