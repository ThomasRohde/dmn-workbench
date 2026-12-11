/**
 * The text of a fixed clock for `now()` and `today()` (the `now` option): a date and time with a time zone
 * offset ("2026-12-09T10:00:00Z", "2026-12-09T23:30:00+01:00"), or a date alone (its start, in UTC). A date and
 * time without an offset is refused: it would be another instant on each computer, and `today()` another date.
 */
export type ClockResult = { now: Date; nowOffset: number; error?: undefined } | { error: string; now?: undefined; nowOffset?: undefined };

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

/**
 * Reads a clock text into the `now` and `nowOffset` options of the engine. `label` names the text in a problem,
 * for example `--now` or `"now"`.
 */
export function parseClock(text: string, label = '"now"'): ClockResult {
  const t = String(text).trim();
  const example = 'for example 2026-12-09T10:00:00Z (UTC) or 2026-12-09T10:00:00+01:00';
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?)?$/i.exec(t);
  if (!m) return { error: `${label} must be a date and time as ISO text with a time zone offset, ${example}, not ${JSON.stringify(text)}.` };
  const [, y, mo, d, h, mi, s, frac, zone] = m;
  if (h !== undefined && zone === undefined) return { error: `${label} ${JSON.stringify(t)} has no time zone offset: add Z for UTC, or the offset of the place, ${example}.` };
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  const hour = Number(h ?? 0);
  const minute = Number(mi ?? 0);
  const second = Number(s ?? 0);
  const inMonth = month === 2 && leap(year) ? 29 : DAYS_IN_MONTH[month - 1];
  if (month < 1 || month > 12 || day < 1 || day > inMonth || hour > 23 || minute > 59 || second > 59)
    return { error: `${label} ${JSON.stringify(t)} is not a real date and time.` };
  let offset = 0;
  if (zone && zone.toUpperCase() !== 'Z') {
    const oh = Number(zone.slice(1, 3));
    const om = Number(zone.slice(4, 6));
    if (oh > 14 || om > 59) return { error: `${label} ${JSON.stringify(t)} has a time zone offset that does not exist.` };
    offset = (zone[0] === '-' ? -1 : 1) * (oh * 3600 + om * 60);
  }
  const at = new Date(0);
  at.setUTCFullYear(year, month - 1, day);
  at.setUTCHours(hour, minute, second, frac ? Math.floor(Number(frac) * 1000) : 0);
  return { now: new Date(at.getTime() - offset * 1000), nowOffset: offset };
}
