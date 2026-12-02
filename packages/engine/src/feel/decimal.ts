/**
 * Exact decimal arithmetic for FEEL numbers, with 34 significant digits (as the DMN standard asks).
 *
 * A FEEL number is a JavaScript number when it has 15 significant digits or fewer (such a value
 * goes through a JavaScript number without change), and a FeelDecimal when it needs more digits.
 * Addition, subtraction, multiplication, division and whole-number powers are calculated on the
 * decimal digits, not in binary, so 0.1 + 0.2 is exactly 0.3 and 1 / 3 has 34 digits.
 */

const PRECISION = 34;
const SAFE_DIGITS = 15;

/** A number with more than 15 significant digits: coefficient * 10^exponent. */
export class FeelDecimal {
  constructor(public readonly coefficient: bigint, public readonly exponent: number) {}
  toString(): string {
    return plain(this.coefficient, this.exponent);
  }
  toNumber(): number {
    return Number(`${this.coefficient}e${this.exponent}`);
  }
}

export type Num = number | FeelDecimal;
export type RoundingMode = 'even' | 'up' | 'down' | 'halfUp' | 'halfDown' | 'floor' | 'ceiling';

interface Dec {
  c: bigint;
  e: number;
}

const TEN = BigInt(10);
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const pow10cache: bigint[] = [ONE];
function pow10(n: number): bigint {
  for (let i = pow10cache.length; i <= n; i++) pow10cache.push(pow10cache[i - 1] * TEN);
  return pow10cache[n];
}

const abs = (c: bigint) => (c < ZERO ? -c : c);
const digitCount = (c: bigint) => (c === ZERO ? 1 : abs(c).toString().length);

function plain(c: bigint, e: number): string {
  const neg = c < ZERO;
  let s = abs(c).toString();
  if (e >= 0) s += '0'.repeat(e);
  else {
    const at = s.length + e;
    s = at > 0 ? `${s.slice(0, at)}.${s.slice(at)}` : `0.${'0'.repeat(-at)}${s}`;
    s = s.replace(/0+$/, '').replace(/\.$/, '');
  }
  return (neg && s !== '0' ? '-' : '') + s;
}

/** Divides by 10^drop and rounds. `sticky` says that digits were already lost below. */
function shiftRound(c: bigint, drop: number, mode: RoundingMode, sticky = false): bigint {
  if (drop <= 0) return c;
  const neg = c < ZERO;
  const a = abs(c);
  const unit = pow10(drop);
  let q = a / unit;
  const r = a % unit;
  const half = unit / TWO;
  const more = r > half || (r === half && sticky);
  const tie = r === half && !sticky;
  const some = r !== ZERO || sticky;
  let up = false;
  switch (mode) {
    case 'even':
      up = more || (tie && q % TWO === ONE);
      break;
    case 'halfUp':
      up = more || tie;
      break;
    case 'halfDown':
      up = more;
      break;
    case 'up':
      up = some;
      break;
    case 'down':
      up = false;
      break;
    case 'floor':
      up = neg && some;
      break;
    case 'ceiling':
      up = !neg && some;
      break;
  }
  if (up) q += ONE;
  return neg ? -q : q;
}

function fit(d: Dec, sticky = false): Dec {
  let { c, e } = d;
  const n = digitCount(c);
  if (n > PRECISION) {
    c = shiftRound(c, n - PRECISION, 'even', sticky);
    e += n - PRECISION;
  }
  if (c === ZERO) return { c, e: 0 };
  while (c % TEN === ZERO) {
    c /= TEN;
    e++;
  }
  return { c, e };
}

function toNum(d: Dec, sticky = false): Num | null {
  const f = fit(d, sticky);
  if (f.c === ZERO) return 0;
  if (digitCount(f.c) <= SAFE_DIGITS) {
    // A JavaScript number holds the value only inside its own range. A very small value would turn
    // into 0 and a very large one into Infinity, so those stay exact decimals.
    const n = Number(`${f.c}e${f.e}`);
    const size = Math.abs(n);
    if (Number.isFinite(n) && size >= 1e-290 && size <= 1e290) return n;
  }
  if (f.e > 6000 || f.e < -6000) return null;
  return new FeelDecimal(f.c, f.e);
}

function parseDec(text: string): Dec | null {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text.trim());
  if (!m || (!m[2] && !m[3])) return null;
  const frac = m[3] ?? '';
  const c = BigInt((m[2] || '0') + frac);
  return { c: m[1] === '-' ? -c : c, e: Number(m[4] ?? 0) - frac.length };
}

function toDec(n: Num): Dec {
  if (n instanceof FeelDecimal) return { c: n.coefficient, e: n.exponent };
  if (Number.isSafeInteger(n)) return { c: BigInt(n), e: 0 };
  return parseDec(String(n)) ?? { c: ZERO, e: 0 };
}

/** Brings two values to the same exponent. */
function align(a: Dec, b: Dec): [bigint, bigint, number] {
  if (a.e === b.e) return [a.c, b.c, a.e];
  // Zero has no digits to line up: the other value keeps its own exponent.
  if (a.c === ZERO) return [ZERO, b.c, b.e];
  if (b.c === ZERO) return [a.c, ZERO, a.e];
  // A very large distance cannot change the 34 digits; avoid giant numbers.
  if (Math.abs(a.e - b.e) > 5000) return a.e > b.e ? [a.c * pow10(80), b.c === ZERO ? ZERO : b.c < ZERO ? -ONE : ONE, a.e - 80] : [a.c === ZERO ? ZERO : a.c < ZERO ? -ONE : ONE, b.c * pow10(80), b.e - 80];
  return a.e > b.e ? [a.c * pow10(a.e - b.e), b.c, b.e] : [a.c, b.c * pow10(b.e - a.e), a.e];
}

export function isNum(v: unknown): v is Num {
  return typeof v === 'number' || v instanceof FeelDecimal;
}

/** Reads a number from text. Null when the text is not a number. */
export function parseNum(text: string): Num | null {
  const d = parseDec(text);
  return d ? toNum(d) : null;
}

export function numToNumber(n: Num): number {
  return typeof n === 'number' ? n : n.toNumber();
}

export function numToString(n: Num): string {
  if (n instanceof FeelDecimal) return n.toString();
  const d = toDec(n);
  return Number.isFinite(n) ? plain(d.c, d.e) : String(n);
}

export function numCompare(a: Num, b: Num): number {
  if (typeof a === 'number' && typeof b === 'number') return a < b ? -1 : a > b ? 1 : 0;
  const [x, y] = align(toDec(a), toDec(b));
  return x < y ? -1 : x > y ? 1 : 0;
}

export function numNegate(a: Num): Num {
  return typeof a === 'number' ? -a : new FeelDecimal(-a.coefficient, a.exponent);
}

export function numAbs(a: Num): Num {
  return typeof a === 'number' ? Math.abs(a) : new FeelDecimal(abs(a.coefficient), a.exponent);
}

export function numIsInteger(a: Num): boolean {
  if (typeof a === 'number') return Number.isInteger(a);
  return a.exponent >= 0;
}

export function numAdd(a: Num, b: Num): Num | null {
  if (typeof a === 'number' && typeof b === 'number' && Number.isSafeInteger(a) && Number.isSafeInteger(b)) {
    const s = a + b;
    if (Number.isSafeInteger(s) && Math.abs(s) < 1e15) return s;
  }
  const [x, y, e] = align(toDec(a), toDec(b));
  return toNum({ c: x + y, e });
}

export function numSubtract(a: Num, b: Num): Num | null {
  return numAdd(a, numNegate(b));
}

export function numMultiply(a: Num, b: Num): Num | null {
  if (typeof a === 'number' && typeof b === 'number' && Number.isSafeInteger(a) && Number.isSafeInteger(b)) {
    const p = a * b;
    if (Number.isSafeInteger(p) && Math.abs(p) < 1e15) return p;
  }
  const x = toDec(a);
  const y = toDec(b);
  return toNum({ c: x.c * y.c, e: x.e + y.e });
}

/** Null when the divisor is zero. */
export function numDivide(a: Num, b: Num): Num | null {
  const x = toDec(a);
  const y = toDec(b);
  if (y.c === ZERO) return null;
  if (x.c === ZERO) return 0;
  const shift = Math.max(0, PRECISION + 3 + digitCount(y.c) - digitCount(x.c));
  const neg = x.c < ZERO !== y.c < ZERO;
  const top = abs(x.c) * pow10(shift);
  const bottom = abs(y.c);
  const q = top / bottom;
  const sticky = top % bottom !== ZERO;
  return toNum({ c: neg ? -q : q, e: x.e - y.e - shift }, sticky);
}

/** Null when there is no valid result (for example 0 ** -1). */
export function numPower(a: Num, b: Num): Num | null {
  if (numIsInteger(b) && Math.abs(numToNumber(b)) <= 100000) {
    let n = Math.abs(numToNumber(b));
    let result: Num | null = 1;
    let base: Num | null = a;
    while (n > 0 && result !== null && base !== null) {
      if (n % 2 === 1) result = numMultiply(result, base);
      n = Math.floor(n / 2);
      if (n > 0) base = numMultiply(base, base);
    }
    if (result === null || base === null) return null;
    return numToNumber(b) < 0 ? numDivide(1, result) : result;
  }
  // A power that is not a whole number is calculated in binary. An exact number that a binary number
  // cannot hold (it would become 0 or Infinity) has no honest result this way.
  const x = numToNumber(a);
  const y = numToNumber(b);
  const lost = (exact: Num, binary: number) => exact instanceof FeelDecimal && (!Number.isFinite(binary) || binary === 0);
  if (lost(a, x) || lost(b, y)) return null;
  const v = Math.pow(x, y);
  return Number.isFinite(v) ? Number(v.toPrecision(SAFE_DIGITS)) : null;
}

/** Rounds to `scale` digits after the decimal point. */
export function numRound(a: Num, scale: number, mode: RoundingMode): Num | null {
  const d = toDec(a);
  if (d.e >= -scale) return a;
  return toNum({ c: shiftRound(d.c, -scale - d.e, mode), e: -scale });
}

/**
 * a - b * floor(a / b). Null when b is zero.
 * The remainder is taken on the whole digits of both values, with no rounded quotient in between,
 * so it is exact also when the quotient has more than 34 digits (modulo(1e40, 3) = 1).
 */
export function numModulo(a: Num, b: Num): Num | null {
  const x = toDec(a);
  const y = toDec(b);
  if (y.c === ZERO) return null;
  if (x.c === ZERO) return 0;
  // Too far apart to write out all digits: no exact answer is possible here.
  if (Math.abs(x.e - y.e) > 12000) return null;
  const e = Math.min(x.e, y.e);
  const top = x.c * pow10(x.e - e);
  const bottom = y.c * pow10(y.e - e);
  let rest = top % bottom;
  // The result takes the sign of the divisor, as floor division gives it.
  if (rest !== ZERO && rest < ZERO !== bottom < ZERO) rest += bottom;
  return toNum({ c: rest, e });
}
