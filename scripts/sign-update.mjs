// Signs the update list of the desktop app in a release. Run: node scripts/sign-update.mjs <file> [<file> ...]
//
// The private key (Ed25519, PEM) is in the environment variable UPDATE_SIGNING_KEY: the release workflow
// takes it from the secret of the repository (see scripts/update-key.mjs). For each file it writes
// <file>.sig with the signature in base64. With no key it writes nothing and says so: the release then has
// no signature, and an app that has a public key built in does not install that release by itself.
import { createPrivateKey, sign } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (!files.length) { console.error('Give the files to sign.'); process.exit(1); }
const pem = process.env.UPDATE_SIGNING_KEY;
if (!pem || !pem.trim()) { console.log('No key in UPDATE_SIGNING_KEY: the update list is not signed.'); process.exit(0); }
const key = createPrivateKey(pem);
for (const file of files) {
  writeFileSync(file + '.sig', sign(null, readFileSync(file), key).toString('base64') + '\n');
  console.log('Signed: ' + file);
}
