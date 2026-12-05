// Makes the key pair that signs the update list of the desktop app. Run it one time: node scripts/update-key.mjs
//
// The private key goes to the secret UPDATE_SIGNING_KEY of the repository on GitHub (with the gh program).
// It is never written to a file and never shown. The public key is added to
// packages/host-desktop/update-keys.json: commit that file. The app has the public keys built in, and it
// installs an update only when the update list of the release has a signature of one of them.
//
// To change the key: run this again. The file keeps the old public keys, so that an app with the old key
// still takes the release that brings the new key. Remove an old key from the file when it must not count
// any more.
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = fileURLToPath(new URL('../packages/host-desktop/update-keys.json', import.meta.url));
const repository = process.argv[2] ?? 'ThomasRohde/dmn-workbench';
const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const secret = spawnSync('gh', ['secret', 'set', 'UPDATE_SIGNING_KEY', '--repo', repository], { input: privateKey.export({ type: 'pkcs8', format: 'pem' }), encoding: 'utf8', shell: process.platform === 'win32' });
if (secret.status !== 0) {
  console.error('The secret was not set. Is the gh program installed and signed in?\n' + (secret.stderr || secret.error || ''));
  process.exit(1);
}
const keys = JSON.parse(readFileSync(file, 'utf8'));
keys.unshift(publicKey.export({ type: 'spki', format: 'der' }).toString('base64'));
writeFileSync(file, JSON.stringify(keys, null, 2) + '\n');
console.log(`The secret UPDATE_SIGNING_KEY of ${repository} is set.\nThe public key is in packages/host-desktop/update-keys.json. Commit that file.`);
