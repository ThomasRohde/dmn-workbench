import { createHash, randomUUID } from 'node:crypto';
import { accessSync, closeSync, constants, fchmodSync, fsyncSync, lstatSync, openSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { readdir, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { store } from './loan';

const digest = (content: Buffer | string) => createHash('sha256').update(content).digest('hex');
const isModel = (name: string) => name.toLowerCase().endsWith('.dmn');

export async function browseModels(folder = homedir()) {
  if (!isAbsolute(folder)) throw new Error('Enter the full folder path.');
  const path = await realpath(folder);
  const items = (await readdir(path, { withFileTypes: true }))
    .filter(item => !item.name.startsWith('.') && (item.isDirectory() || (item.isFile() && isModel(item.name))))
    .map(item => ({ name: item.name, path: join(path, item.name), folder: item.isDirectory() }))
    .sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name));
  return { path, parent: dirname(path), items };
}

export async function recentModels() {
  const db = await store();
  return db.prepare('SELECT path FROM recent ORDER BY id DESC LIMIT 10').all().map(row => String(row.path));
}

export async function rememberModel(path: string) {
  const db = await store();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR REPLACE INTO recent(path) VALUES (?)').run(path);
    db.exec('DELETE FROM recent WHERE id NOT IN (SELECT id FROM recent ORDER BY id DESC LIMIT 10)');
    db.exec('COMMIT');
  } catch (error) { db.exec('ROLLBACK'); throw error; }
}

function inspect(path: string) {
  if (!isAbsolute(path) || !isModel(path)) throw new Error('Choose a local .dmn file.');
  const stat = lstatSync(path);
  if (!stat.isFile() || stat.size > 4_000_000) throw new Error('Choose a regular DMN file under 4 MB.');
  return stat;
}

export function readModel(path: string) {
  inspect(path);
  const destination = realpathSync(path);
  inspect(destination);
  const bytes = readFileSync(destination);
  return { model: basename(destination), destination, local: { content: bytes.toString('utf8'), etag: digest(bytes) } };
}

export async function saveModel(path: string, content: string, expected: string) {
  if (Buffer.byteLength(content) > 4_000_000) throw new Error('The model exceeds the 4 MB save limit.');
  const db = await store();
  // Serialize competing plugin processes. Replace the selected file atomically, retaining its permissions.
  db.exec('BEGIN IMMEDIATE');
  const temp = join(dirname(path), '.dmn-workbench-' + randomUUID() + '.tmp');
  let created = false;
  try {
    const stat = inspect(path);
    accessSync(path, constants.W_OK);
    const fd = openSync(temp, 'wx', 0o600);
    created = true;
    try {
      writeFileSync(fd, content);
      fchmodSync(fd, stat.mode & 0o777);
      fsyncSync(fd);
    } finally { closeSync(fd); }
    if (realpathSync(path) !== path || digest(readFileSync(path)) !== expected) {
      throw new Error('The model changed on disk. Your edits are still open.');
    }
    renameSync(temp, path);
    created = false;
    db.exec('COMMIT');
    return { etag: digest(content) };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  } finally { if (created) unlinkSync(temp); }
}
