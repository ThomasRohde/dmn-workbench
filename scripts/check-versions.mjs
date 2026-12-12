// Checks that every part of the product has the same version number.
// Run: node scripts/check-versions.mjs [expected]   (for example the tag of a release, v0.3.0)
// The npm package @trohde/dmn (packages/wizard-cli) is not a part here: since 1.26.2 it has its own version and its
// own release (tag dmn-v<version>, see CONTRIBUTING.md).
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path)).version;
// const NAME = '1.2.3' with any quotes and any spaces around the equals sign
const QUOTE = '[\'"`]';
const escapeForPattern = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const inSource = (path, name) =>
  new RegExp(String.raw`\b${escapeForPattern(name)}\s*=\s*${QUOTE}([^'"\`]+)${QUOTE}`).exec(read(path))?.[1];

const marketplace = JSON.parse(read('.github/plugin/marketplace.json'));
const claudeMarketplace = JSON.parse(read('.claude-plugin/marketplace.json'));
const found = {
  'package.json': json('package.json'),
  'plugin/plugin.json': json('plugin/plugin.json'),
  '.github/plugin/marketplace.json (metadata)': marketplace.metadata?.version,
  '.github/plugin/marketplace.json (the plugin)': marketplace.plugins?.[0]?.version,
  'packages/engine/package.json': json('packages/engine/package.json'),
  'packages/wizard/package.json': json('packages/wizard/package.json'),
  'packages/preview/package.json': json('packages/preview/package.json'),
  'packages/workbench/package.json': json('packages/workbench/package.json'),
  'packages/engine/src/index.ts (ENGINE_VERSION)': inSource('packages/engine/src/index.ts', 'ENGINE_VERSION'),
  'packages/wizard/src/version.ts (WIZARD_VERSION)': inSource('packages/wizard/src/version.ts', 'WIZARD_VERSION'),
  'packages/host-core/package.json': json('packages/host-core/package.json'),
  'packages/host-canvas/package.json': json('packages/host-canvas/package.json'),
  'packages/host-mcp/package.json': json('packages/host-mcp/package.json'),
  'packages/host-chat/package.json': json('packages/host-chat/package.json'),
  'packages/host-chat/plugin.json': json('packages/host-chat/plugin.json'),
  'packages/host-chat/claude/manifest.json': json('packages/host-chat/claude/manifest.json'),
  // the Codex plugin that Codex installs from the repository (built, committed)
  'codex-plugin/plugin.json': json('codex-plugin/plugin.json'),
  'codex-plugin/.codex-plugin/plugin.json': json('codex-plugin/.codex-plugin/plugin.json'),
  '.claude-plugin/marketplace.json (metadata)': claudeMarketplace.metadata?.version,
  '.claude-plugin/marketplace.json (the plugin)': claudeMarketplace.plugins?.[0]?.version,
  'claude-plugin/.claude-plugin/plugin.json': json('claude-plugin/.claude-plugin/plugin.json'),
  'packages/host-desktop/package.json': json('packages/host-desktop/package.json'),
  'packages/host-core/src/version.ts (HOST_VERSION)': inSource('packages/host-core/src/version.ts', 'HOST_VERSION'),
  // the built file: it must be the build of this source
  'plugin/extensions/dmn-workbench/extension.mjs (HOST_VERSION)': inSource('plugin/extensions/dmn-workbench/extension.mjs', 'HOST_VERSION'),
};
const expected = (process.argv[2] ?? found['package.json'] ?? '').replace(/^v/, '');
const wrong = Object.entries(found).filter(([, version]) => version !== expected);
if (wrong.length) {
  console.error(`The version must be ${expected} in every part. These are different:`);
  for (const [where, version] of wrong) console.error(`  ${where}: ${version ?? '(not found)'}`);
  process.exit(1);
}
console.log(`Every part has version ${expected}.`);
