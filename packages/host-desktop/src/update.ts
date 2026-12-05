/**
 * The automatic update of the desktop app: the parts that need no Electron, so that a test can check them.
 *
 * The app looks at the releases of the repository on GitHub, at the start and at most one time each day. The
 * program that does the work is electron-updater. It reads the update list of the newest release (latest.yml
 * for Windows, latest-linux.yml for Linux), which names the installer and its hash (SHA-512), and it checks the
 * hash of the file that it gets.
 *
 * On top of that, the release signs the update list with a key of the repository (see scripts/update-key.mjs
 * and scripts/sign-update.mjs). The app has the public keys built in (update-keys.json). When it has a key, it
 * reads the list and the signature of the release itself, and it goes on only when the signature is right and
 * the hash that electron-updater will check is in that list.
 */
import { createPublicKey, verify } from 'node:crypto';

export const REPOSITORY = { owner: 'ThomasRohde', repo: 'dmn-workbench' };
export const DAY = 24 * 60 * 60 * 1000;

/** Is it time for the check at the start? Not when the user turned it off, and not twice in one day. */
export function updateDue(settings: { updateCheck: boolean; lastUpdateCheck?: number }, now: number): boolean {
  if (!settings.updateCheck) return false;
  const last = settings.lastUpdateCheck;
  // a time in the future (the clock was changed) does not stop the check for ever
  return last === undefined || last > now || now - last >= DAY;
}

/**
 * Can this copy of the app update itself? The installed app for Windows, and the AppImage for Linux.
 * The deb package cannot: the system installs it, and the user installs the new file.
 */
export function canUpdate(platform: string, env: Record<string, string | undefined>, packaged: boolean): boolean {
  return packaged && (platform === 'win32' || (platform === 'linux' && !!env.APPIMAGE));
}

/** The name of the update list in a release. Null: no update for this system. */
export const listName = (platform: string): string | null => (platform === 'win32' ? 'latest.yml' : platform === 'linux' ? 'latest-linux.yml' : null);
export const listUrl = (version: string, name: string): string => `https://github.com/${REPOSITORY.owner}/${REPOSITORY.repo}/releases/download/v${encodeURIComponent(version)}/${name}`;

/** Is `signature` (base64) the signature of the text by one of the keys (Ed25519 public keys, base64 of the DER form)? */
export function signatureFits(list: string, signature: string, keys: readonly string[]): boolean {
  const given = Buffer.from(signature.trim(), 'base64');
  if (given.length !== 64) return false;
  for (const key of keys) {
    try {
      if (verify(null, Buffer.from(list, 'utf8'), createPublicKey({ key: Buffer.from(key, 'base64'), format: 'der', type: 'spki' }), given)) return true;
    } catch { /* not a key: try the next one */ }
  }
  return false;
}

/** The hashes (SHA-512) that an update list names. */
export const hashesOf = (list: string): string[] => [...list.matchAll(/^\s*(?:-\s*)?sha512:\s*['"]?([A-Za-z0-9+/=]+)['"]?\s*$/gm)].map(match => match[1]);

/** Does the list name each of the hashes? With no hash to look for, the answer is no. */
export function listHas(list: string, wanted: readonly (string | null | undefined)[]): boolean {
  const known = new Set(hashesOf(list));
  return wanted.length > 0 && wanted.every(hash => typeof hash === 'string' && hash.length > 0 && known.has(hash));
}
