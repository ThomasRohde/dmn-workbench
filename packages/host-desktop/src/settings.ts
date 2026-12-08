/**
 * What the desktop app keeps between runs, in one JSON file in the data folder of the user:
 * the folders that were open, the secret token of the MCP server (and if it is asked for), its port, the theme, the size of the window,
 * and if the app looks for a new version at the start (and when it last did).
 * The token and the port stay the same, so that the settings of an assistant stay valid after a new start.
 */
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { replaceWith } from '@dmn-workbench/host-core';
import { dirname } from 'node:path';

/** The theme of the app: as the system has it, or always light, or always dark. */
export type ThemeChoice = 'system' | 'light' | 'dark';
export const isThemeChoice = (value: unknown): value is ThemeChoice => value === 'system' || value === 'light' || value === 'dark';
export interface WindowPlace { width: number; height: number; x?: number; y?: number; maximized?: boolean }
export interface Settings {
  /** The folders that were open, the last one first. */
  recent: string[];
  /** The secret that an MCP client sends. */
  token: string;
  /** False: the user chose that a program of this computer can connect without the token. */
  tokenRequired: boolean;
  /** The port of the MCP server. 0: not chosen yet. */
  port: number;
  theme: ThemeChoice;
  window?: WindowPlace;
  /** False: the user turned the check for a new version at the start off. */
  updateCheck: boolean;
  /** When the app last looked for a new version (milliseconds since 1970). */
  lastUpdateCheck?: number;
}

export const MAX_RECENT = 8;
export const newToken = () => randomBytes(32).toString('hex');
const isPort = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 65535;
const isSize = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** The settings from a text. A text with a fault, or a part with a fault, gives the default for that part. */
export function parseSettings(text: string | null): Settings {
  let raw: Record<string, unknown> = {};
  try { const parsed: unknown = text ? JSON.parse(text) : {}; if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) raw = parsed as Record<string, unknown>; } catch { /* a broken file: start new */ }
  const recent = Array.isArray(raw.recent) ? raw.recent.filter((folder): folder is string => typeof folder === 'string' && folder.length > 0).slice(0, MAX_RECENT) : [];
  const token = typeof raw.token === 'string' && /^[0-9a-f]{32,}$/.test(raw.token) ? raw.token : newToken();
  const settings: Settings = { recent, token, tokenRequired: raw.tokenRequired !== false, port: isPort(raw.port) ? raw.port : 0, theme: isThemeChoice(raw.theme) ? raw.theme : 'system', updateCheck: raw.updateCheck !== false };
  if (typeof raw.lastUpdateCheck === 'number' && Number.isFinite(raw.lastUpdateCheck) && raw.lastUpdateCheck > 0) settings.lastUpdateCheck = raw.lastUpdateCheck;
  const place = raw.window as Record<string, unknown> | undefined;
  if (place && typeof place === 'object' && isSize(place.width) && isSize(place.height) && place.width >= 400 && place.height >= 300) {
    settings.window = { width: Math.round(place.width), height: Math.round(place.height), ...(isSize(place.x) && isSize(place.y) ? { x: Math.round(place.x), y: Math.round(place.y) } : {}), ...(place.maximized === true ? { maximized: true } : {}) };
  }
  return settings;
}

export function readSettings(file: string): Settings {
  let text: string | null = null;
  try { text = readFileSync(file, 'utf8'); } catch { /* no file yet */ }
  return parseSettings(text);
}

/** Write the file in one step, so that a stop in the middle leaves the old file. */
export function writeSettings(file: string, settings: Settings): void {
  mkdirSync(dirname(file), { recursive: true });
  const part = file + '.part';
  writeFileSync(part, JSON.stringify(settings, null, 2) + '\n', { mode: 0o600 });
  replaceWith(part, file);
}

/** Windows does not care about the case of a path, or about the kind of slash at its end. */
const same = (a: string, b: string) => a.replace(/[\\/]+$/, '').toLowerCase() === b.replace(/[\\/]+$/, '').toLowerCase();

/** The list with `folder` at the first place. */
export const addRecent = (recent: string[], folder: string): string[] => [folder, ...recent.filter(other => !same(other, folder))].slice(0, MAX_RECENT);
export const removeRecent = (recent: string[], folder: string): string[] => recent.filter(other => !same(other, folder));
