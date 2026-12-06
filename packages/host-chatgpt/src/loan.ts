import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import model from '../../workbench/samples/loan-pre-approval.dmn';
import tests from '../../workbench/samples/loan-pre-approval.tests.yaml';
import wizard from '../../workbench/samples/loan-pre-approval.wizard.yaml';

const name = 'loan-pre-approval.dmn';
let database: DatabaseSync | undefined;
async function store() {
  const { DatabaseSync } = await import('node:sqlite');
  if (database) return database;
  const dir = process.env.DMN_WORKBENCH_SAMPLE_DIR ?? join(homedir(), '.dmn-workbench', 'chatgpt');
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, 'loan.sqlite'));
  try {
    db.exec('PRAGMA busy_timeout = 3000');
    db.exec('CREATE TABLE IF NOT EXISTS sample (id INTEGER PRIMARY KEY, xml TEXT NOT NULL, revision INTEGER NOT NULL)');
    db.prepare('INSERT OR IGNORE INTO sample VALUES (1, ?, 1)').run(model);
    database = db;
    return db;
  } catch (error) { db.close(); throw error; }
}

export async function readLoan() {
  const db = await store();
  const saved = db.prepare('SELECT xml, revision FROM sample WHERE id = 1').get()!;
  return {
    model: name, loan: { content: String(saved.xml), revision: Number(saved.revision) },
    tests: { path: 'loan-pre-approval.tests.yaml', content: tests },
    wizard: { path: 'loan-pre-approval.wizard.yaml', content: wizard },
  };
}

export async function saveLoan(content: string, revision: number) {
  const db = await store();
  const change = db.prepare('UPDATE sample SET xml = ?, revision = revision + 1 WHERE id = 1 AND revision = ?').run(content, revision);
  if (!change.changes) throw new Error('The loan practice copy changed on disk. Your edits are still open.');
  return { revision: revision + 1 };
}
