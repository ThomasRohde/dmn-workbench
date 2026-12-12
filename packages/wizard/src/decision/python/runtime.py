# ---------------------------------------------------------------------------------------------------------------
# The FEEL runtime of DMN Workbench, in Python (standard library only, Python 3.9 or later).
#
# It is a port of the decision engine of DMN Workbench (TypeScript). The build of the target "python" writes the
# model below it as data, and checks this module against the engine with each test case of the model: a result
# that is not the same stops the build. MIT licence.
# ---------------------------------------------------------------------------------------------------------------
import bisect as _bisect
import decimal as _decimal
import json as _json
import math as _math
import re as _re
import sys as _sys
import time as _time
import unicodedata as _unicodedata
from decimal import Decimal

D = Decimal
_CTX = _decimal.Context(prec=34, rounding=_decimal.ROUND_HALF_EVEN, Emax=999999, Emin=-999999)
_D0 = Decimal(0)
# A function may call itself 150 levels deep, as in the engine. In Python that takes about 13 frames a level, more
# than the 1,000 that Python allows: decide allows more frames while it runs. Only from Python 3.11, where a call of
# Python code takes no C stack (with Python 3.9 and 3.10 a deep call stops sooner, with another message).
_FRAMES = 4000 if _sys.version_info >= (3, 11) else 0
_D1 = Decimal(1)


# ---------------------------------------------------------------- values

class FDate(object):
    __slots__ = ('year', 'month', 'day')

    def __init__(self, year, month, day):
        self.year, self.month, self.day = int(year), int(month), int(day)

    def __str__(self):
        return '%s-%02d-%02d' % (_pad_year(self.year), self.month, self.day)


class FTime(object):
    __slots__ = ('hour', 'minute', 'second', 'offset', 'zone')

    def __init__(self, hour, minute, second, offset=None, zone=None):
        self.hour, self.minute, self.second = int(hour), int(minute), _num(second)
        self.offset, self.zone = offset, zone

    def __str__(self):
        return _clock(self.hour, self.minute, self.second) + _zone_text(self.offset, self.zone)


class FDateTime(object):
    __slots__ = ('year', 'month', 'day', 'hour', 'minute', 'second', 'offset', 'zone')

    def __init__(self, year, month, day, hour=0, minute=0, second=_D0, offset=None, zone=None):
        self.year, self.month, self.day = int(year), int(month), int(day)
        self.hour, self.minute, self.second = int(hour), int(minute), _num(second)
        self.offset, self.zone = offset, zone

    def __str__(self):
        return '%s-%02d-%02dT%s%s' % (_pad_year(self.year), self.month, self.day, _clock(self.hour, self.minute, self.second), _zone_text(self.offset, self.zone))


class FYM(object):
    """A years and months duration: a number of months."""
    __slots__ = ('months',)

    def __init__(self, months):
        self.months = int(months)

    def __str__(self):
        m = abs(self.months)
        y, r = m // 12, m % 12
        return ('-' if self.months < 0 else '') + 'P' + ('%dY' % y if y else '') + ('%dM' % r if (r or not y) else '')


class FDT(object):
    """A days and time duration: a number of seconds."""
    __slots__ = ('seconds',)

    def __init__(self, seconds):
        self.seconds = _num(seconds)

    def __str__(self):
        # as the engine: the seconds as decimal text first (15 digits at most), then the parts
        w, _, f = num_text(_js_round(float(abs(self.seconds)))).partition('.')
        whole = int(w)
        d = whole // 86400
        whole -= d * 86400
        h = whole // 3600
        whole -= h * 3600
        mi = whole // 60
        whole -= mi * 60
        s = '%d.%s' % (whole, f) if f else str(whole)
        out = ('-' if self.seconds < 0 else '') + 'P' + ('%dD' % d if d else '')
        if h or mi or s != '0' or not d:
            out += 'T' + ('%dH' % h if h else '') + ('%dM' % mi if mi else '') + ((s + 'S') if (s != '0' or (not h and not mi and not d)) else '')
        return out


class FRange(object):
    __slots__ = ('low', 'li', 'high', 'hi', 'form')

    def __init__(self, low, li, high, hi, form=''):
        self.low, self.li, self.high, self.hi, self.form = low, li, high, hi, form

    def __str__(self):
        if self.form in ('=', '!='):
            return '%s %s' % (self.form, fmt(self.low))
        if self.form != 'null':
            if self.low is None and self.high is not None:
                return '%s %s' % ('<=' if self.hi else '<', fmt(self.high))
            if self.high is None and self.low is not None:
                return '%s %s' % ('>=' if self.li else '>', fmt(self.low))
        return '%s%s..%s%s' % ('[' if self.li else '(', fmt(self.low), fmt(self.high), ']' if self.hi else ')')


class FFunc(object):
    __slots__ = ('name', 'params', 'fn', 'signatures')

    def __init__(self, name, params, fn, signatures=None):
        self.name, self.params, self.fn, self.signatures = name, list(params), fn, signatures

    def invoke(self, args, names=None):
        return self.fn(args, names)

    def __str__(self):
        return 'function %s(%s)' % (self.name, ', '.join(self.params))


def _num(v):
    if isinstance(v, Decimal):
        return v
    if isinstance(v, bool):
        raise TypeError('a boolean is not a number')
    if isinstance(v, int):
        return Decimal(v)
    if isinstance(v, float):
        return float_num(v)
    return Decimal(v)


class _JsNum(Decimal):
    """A number that the engine keeps as a binary number of JavaScript, but with more than 15 digits or beyond 1e-290
    to 1e290: a number of JSON or Excel such as 0.30000000000000004, or the result of a binary calculation. A
    function that needs a binary number (time(), a list position) takes it, as in the engine. A calculation with it
    gives a plain Decimal, as the engine gives an exact decimal."""
    __slots__ = ()


def _as_binary(d):
    """Marks a number that the engine keeps as a binary number (see _JsNum)."""
    return d if d is None or isinstance(d, _JsNum) or _js_number(d) else _JsNum(d)


def _keep(src, d):
    """-x and abs(x) of a binary number stay binary numbers, as in the engine."""
    return _JsNum(d) if isinstance(src, _JsNum) else d


def float_num(f):
    """A number from Excel or JSON (a binary float) as the shortest decimal that gives the same float."""
    if f != f or f in (float('inf'), float('-inf')):
        return None
    # a safe whole number as it is; any other number by its shortest digits, as String(n) of the engine gives them
    # (72057594037927950, not the 72057594037927952 of the binary number)
    if f == int(f) and abs(f) <= 9007199254740991:
        return _as_binary(Decimal(int(f)))
    return _as_binary(_norm(Decimal(repr(f))))


def is_num(v):
    return isinstance(v, Decimal)


_SAFE = Decimal(9007199254740991)


_TINY = Decimal('1e-290')
_HUGE = Decimal('1e290')


def _js_number(v):
    """A number that the engine keeps as a number of JavaScript: 15 significant digits or fewer, and not
    so small or so large that a binary number cannot hold it (the engine keeps those as exact decimals), or a number
    that is a binary number already (_JsNum)."""
    if isinstance(v, _JsNum):
        return True
    return (is_num(v) and v.is_finite() and len(v.normalize(_CTX).as_tuple().digits) <= 15
            and (v.is_zero() or _TINY <= v.copy_abs() <= _HUGE))


_SURROGATE = _re.compile('[\ud800-\udfff]')


def _utf16(s):
    """A text as JavaScript keeps it: the two halves of a surrogate pair side by side are one character."""
    if _SURROGATE.search(s):
        return s.encode('utf-16-le', 'surrogatepass').decode('utf-16-le', 'surrogatepass')
    return s


def _js_dumps(s):
    """A text in JSON as JSON.stringify writes it: a lone half of a surrogate pair as \\uXXXX."""
    return _SURROGATE.sub(lambda m: '\\u%04x' % ord(m.group()), _json.dumps(s, ensure_ascii=False))


def _js_cut(text, most):
    """The text cut to `most` UTF-16 units, the last one "…", as the engine (JavaScript) cuts it."""
    if not most:
        return text
    units = text.encode('utf-16-le', 'surrogatepass')
    if len(units) <= 2 * most:
        return text
    return units[:2 * (most - 1)].decode('utf-16-le', 'surrogatepass') + '\u2026'


def _countable(v):
    """A whole number that the engine can count with in a loop (2^53 - 1 at most, as in JavaScript)."""
    return _js_number(v) and is_int(v) and v.copy_abs() <= _SAFE


def _neg(v):
    """-v with no rounding: the sign of a Decimal changes without the context of 28 digits (an int as it is)."""
    return _keep(v, v.copy_negate()) if isinstance(v, Decimal) else -v


def _abs(v):
    return _keep(v, v.copy_abs()) if isinstance(v, Decimal) else abs(v)


def is_int(v):
    return isinstance(v, Decimal) and v.is_finite() and v == v.to_integral_value()


_WIDE = _decimal.Context(prec=34, rounding=_decimal.ROUND_HALF_EVEN, Emax=_decimal.MAX_EMAX, Emin=_decimal.MIN_EMIN)


def _bounded(d):
    """A number as the engine keeps it: 34 significant digits, and None (no value) when its exponent, without the
    zeros at the end, is beyond 6000 or -6000."""
    if d is None or not d.is_finite():
        return None
    d = _WIDE.plus(d)
    if d.is_zero():
        return _D0
    e = d.normalize(_WIDE).as_tuple().exponent
    if e > 6000 or e < -6000:
        return None
    return _norm(d)


def _norm(d):
    """Takes away the zeros at the end: 1.50 is 1.5, 100 stays 100."""
    if not d.is_finite():
        return d
    if d.is_zero():
        return _D0
    t = d.as_tuple()
    if d == d.to_integral_value() and t.exponent >= 0:
        # 1E+40 is 1 and 40 zeros: the context needs a digit for each zero (a giant exponent stays as it is)
        if t.exponent > 1000:
            return d
        return d.quantize(_D1, context=_decimal.Context(prec=max(34, len(t.digits) + t.exponent + 1), Emax=999999, Emin=-999999))
    return d.normalize(_CTX)


def num_text(n):
    """A number as FEEL text: 1100.26, 0.001, 1000000 (never with an exponent)."""
    if not n.is_finite():
        # a number literal beyond the bounds of the engine (1e6001) is Infinity there
        return 'NaN' if n.is_nan() else '-Infinity' if n < 0 else 'Infinity'
    n = _norm(n)
    sign, digits, exp = n.as_tuple()
    s = ''.join(map(str, digits)) or '0'
    if exp >= 0:
        s = s + '0' * exp
    else:
        at = len(s) + exp
        s = (s[:at] + '.' + s[at:]) if at > 0 else ('0.' + '0' * (-at) + s)
        s = s.rstrip('0').rstrip('.')
    return ('-' if sign and s != '0' else '') + s


def _js_round(f):
    """roundNumber of the engine for a binary number: a whole number below 2^53 as it is, else 15 significant
    digits. None for Infinity and NaN."""
    if f != f or f in (float('inf'), float('-inf')):
        return None
    if f == int(f) and abs(f) < 9007199254740992:
        return _as_binary(Decimal(int(f)))
    # Number(x.toPrecision(15)): the 15 digits become a binary number again (a very small number has fewer digits)
    return _as_binary(_norm(Decimal(repr(float(_precision15(f))))))


def _precision15(f):
    """x.toPrecision(15) of JavaScript, as text: the exact value of the binary number with 15 significant digits,
    and a value just between two (1.000030517578125) away from zero. ('%.15g' of Python takes the even digit there.)"""
    d = Decimal.from_float(f)
    if d.is_zero():
        return '0'
    # the context of the module (_CTX), not the one of the program that imports it
    return str(d.quantize(Decimal((0, (1,), d.adjusted() - 14)), rounding=_decimal.ROUND_HALF_UP, context=_CTX))


def _fit_duration(d):
    """The duration when the engine can hold it exactly: the months or the seconds at most 2^53 - 1. None for a
    larger one."""
    if d is None:
        return None
    n = d.months if isinstance(d, FYM) else d.seconds
    if isinstance(n, Decimal) and not n.is_finite():
        return None
    return d if abs(n) <= _SAFE else None


def _float15(f):
    """The result of a binary calculation (sqrt, log, exp) with 15 significant digits, as the engine gives it."""
    if f != f or f in (float('inf'), float('-inf')):
        return None
    return _as_binary(_norm(Decimal(repr(float(_precision15(f))))))


def _exact(text):
    """Decimal(text), or None when its exponent is beyond the Decimal of Python (about 1e18)."""
    try:
        return Decimal(text)
    except (ArithmeticError, ValueError):
        return None


def num_parse(text):
    if not _re.match(r'^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\Z', text):
        return None
    d = _exact(text)
    if d is None:
        # an exponent such as 1e999999999999999999999: beyond the bounds of the engine, so no value; zero stays zero
        return _D0 if not _re.search('[1-9]', _re.split('[eE]', text)[0]) else None
    return _bounded(d)


def _pad_year(y):
    return ('-%04d' % -y) if y < 0 else ('%04d' % y)


def _clock(h, m, s):
    # as the engine writes the seconds (a binary number): nine digits after the point at most (toFixed(9), half
    # up), and a fraction that rounds up to 1 stays .999999999
    sf = float(s)
    whole = _math.floor(sf)
    frac = format(Decimal(sf - whole).quantize(Decimal('1e-9'), rounding=_decimal.ROUND_HALF_UP), 'f')
    if frac.startswith('1'):
        frac = '0.999999999'
    frac = _re.sub(r'\.?0+$', '', frac)
    return '%02d:%02d:%02d%s' % (h, m, whole, '' if frac == '0' else frac[1:])


def _zone_text(offset, zone):
    if zone:
        return '@' + zone
    if offset is None:
        return ''
    if offset == 0:
        return 'Z'
    a = abs(offset)
    text = '%s%02d:%02d' % ('-' if offset < 0 else '+', a // 3600, (a % 3600) // 60)
    # the seconds as the engine writes them: a binary number (a time offset can have a fraction of a second)
    s = _math.fmod(float(a), 60)
    if s:
        text += ':' + ('0' if s < 10 else '') + _js_str(s)
    return text


def _js_str(f):
    """String() of JavaScript for a binary number: the shortest digits that give the number, so 1.2345678901234567e19
    is 12345678901234567000 (not 12345678901234567168)."""
    if f != f:
        return 'NaN'
    if f in (float('inf'), float('-inf')):
        return 'Infinity' if f > 0 else '-Infinity'
    if f == int(f) and abs(f) < 1e21:
        return '0' if f == 0 else format(Decimal(repr(f)).to_integral_value(), 'f')
    return _re.sub(r'e([+-])0*(?=[0-9])', lambda m: 'e' + m.group(1), repr(f))


# ---------------------------------------------------------------- calendar

def days_from_civil(y, m, d):
    y -= 1 if m <= 2 else 0
    era = y // 400
    yoe = y - era * 400
    doy = (153 * (m + (-3 if m > 2 else 9)) + 2) // 5 + d - 1
    doe = yoe * 365 + yoe // 4 - yoe // 100 + doy
    return era * 146097 + doe - 719468


def civil_from_days(z):
    z += 719468
    era = z // 146097
    doe = z - era * 146097
    yoe = (doe - doe // 1460 + doe // 36524 - doe // 146096) // 365
    y = yoe + era * 400
    doy = doe - (365 * yoe + yoe // 4 - yoe // 100)
    mp = (5 * doy + 2) // 153
    day = doy - (153 * mp + 2) // 5 + 1
    month = mp + 3 if mp < 10 else mp - 9
    return (y + (1 if month <= 2 else 0), month, day)


def is_leap(y):
    return (y % 4 == 0 and y % 100 != 0) or y % 400 == 0


def days_in_month(y, m):
    return (29 if is_leap(y) else 28) if m == 2 else (30 if m in (4, 6, 9, 11) else 31)


def valid_date(y, m, d):
    return 1 <= m <= 12 and 1 <= d <= days_in_month(y, m)


_ZONES = {}
_ZONE_NAMES = {}
# files of the zone data of Python that are no zones (JavaScript does not take them)
_NOT_ZONES = ('factory', 'posixrules', 'localtime')


def _zone_info(zone):
    """The zone data (ZoneInfo) of an IANA zone name, found as JavaScript (the engine) finds it: the case of the
    letters does not count (europe/copenhagen is Europe/Copenhagen). None when Python does not know the zone."""
    if zone in _ZONES:
        return _ZONES[zone]
    found = None
    low = zone.lower()
    if low not in _NOT_ZONES and not low.startswith(('posix/', 'right/')):
        try:
            from zoneinfo import ZoneInfo
            try:
                found = ZoneInfo(zone)
            except Exception:
                if not _ZONE_NAMES:
                    from zoneinfo import available_timezones
                    for name in sorted(available_timezones()):
                        _ZONE_NAMES.setdefault(name.lower(), name)
                name = _ZONE_NAMES.get(low)
                found = ZoneInfo(name) if name else None
        except Exception:
            found = None
    if len(_ZONES) > 1000:
        _ZONES.clear()
    _ZONES[zone] = found
    return found


# 400 years of the calendar in seconds: the days of the week and the leap years repeat after them
_CYCLE = 146097 * 86400
# the range of a Date of JavaScript (8.64e15 milliseconds), in seconds
_DATE_RANGE = 8640000000000


def zone_offset(zone, local_seconds, at_instant=False):
    """The offset (seconds east of UTC) of an IANA zone at a wall-clock time. None when the zone is not known.

    The engine has offsets in all of the range of a Date of JavaScript (about the years -271821 to 275760), and none
    beyond it. Python's datetime has the years 1 to 9999 only. Before the first change of a zone and after its last
    rule, its offsets repeat every 400 years, so Python takes the same time 400 years (or a multiple) nearer."""
    z = _zone_info(zone)
    if z is None:
        return None
    import datetime as _dt

    def offset_at(utc_seconds):
        u = int(utc_seconds)
        if abs(u) > _DATE_RANGE:
            raise ValueError('beyond the range of a Date of JavaScript')
        year = civil_from_days(u // 86400)[0]
        if year > 9998:
            u -= -(-(year - 9998) // 400) * _CYCLE
        elif year < 2:
            u += -(-(2 - year) // 400) * _CYCLE
        t = _dt.datetime(1970, 1, 1, tzinfo=_dt.timezone.utc) + _dt.timedelta(seconds=u)
        return int(t.astimezone(z).utcoffset().total_seconds())
    try:
        if at_instant:
            return offset_at(local_seconds)
        off = offset_at(local_seconds)
        return offset_at(local_seconds - off)
    except Exception:
        return None


def local_seconds(v):
    days = days_from_civil(v.year, v.month, v.day)
    if isinstance(v, FDateTime):
        return days * 86400 + v.hour * 3600 + v.minute * 60 + v.second
    return Decimal(days * 86400)


def offset_of(v):
    if v.zone:
        local = local_seconds(v) if isinstance(v, FDateTime) else v.hour * 3600 + v.minute * 60 + v.second + 86400 * 365 * 30
        o = zone_offset(v.zone, int(_math.floor(local)))
        return o or 0
    return v.offset or 0


def epoch_seconds(v):
    return local_seconds(v) - offset_of(v) if isinstance(v, FDateTime) else local_seconds(v)


def datetime_from_local(total, offset, zone):
    f = float(total)
    whole = _math.floor(f)
    return _datetime_from_parts(whole, f - whole, offset, zone)


def time_seconds(t):
    return t.hour * 3600 + t.minute * 60 + t.second


# Seconds as (whole seconds, fraction), as the engine counts them: a time since 1970 (about 1.8e9 seconds) in one
# binary number keeps only about 7 digits of a fraction of a second, so the engine keeps the two apart. The
# fraction is a binary number, as in the engine.
def _second_parts(whole, second, offset):
    sec = float(second)
    off = float(offset)
    s = _math.floor(sec)
    o = _math.floor(off)
    return whole + s - o, (sec - s) - (off - o)


def _epoch_parts(v):
    days = days_from_civil(v.year, v.month, v.day) * 86400
    if isinstance(v, FDateTime):
        return _second_parts(days + v.hour * 3600 + v.minute * 60, v.second, offset_of(v))
    return days, 0.0


def _time_parts(t):
    return _second_parts(t.hour * 3600 + t.minute * 60, t.second, offset_of(t))


def _seconds_between(a, b):
    return float(a[0] - b[0]) + (a[1] - b[1])


def _millis(p):
    return p[0] * 1000 + _math.floor(p[1] * 1000 + 0.001)


def _datetime_from_parts(whole, fraction, offset, zone):
    carry = _math.floor(fraction)
    total = whole + carry
    days = total // 86400
    rest = total - days * 86400
    y, m, d = civil_from_days(days)
    h = rest // 3600
    rest -= h * 3600
    mi = rest // 60
    return FDateTime(y, m, d, h, mi, _js_round(float(rest - mi * 60) + (fraction - carry)), offset, zone)


def _time_from_parts(whole, fraction, offset, zone):
    carry = _math.floor(fraction)
    s = (whole + carry) % 86400
    h = s // 3600
    s -= h * 3600
    mi = s // 60
    return FTime(h, mi, _js_round(float(s - mi * 60) + (fraction - carry)), offset, zone)


def time_from_seconds(total, offset, zone):
    f = float(total)
    whole = _math.floor(f)
    return _time_from_parts(whole, f - whole, offset, zone)


_DATE_RE = _re.compile(r'^(-?(?:[0-9]{4}|[1-9][0-9]{4,8}))-([0-9]{2})-([0-9]{2})\Z')
_TIME_RE = _re.compile(r'^([0-9]{2}):([0-9]{2}):([0-9]{2})(\.[0-9]+)?(Z|[+-][0-9]{2}:[0-9]{2}(?::[0-9]{2})?|@[A-Za-z0-9_+\-/]+)?\Z')
_DUR_RE = _re.compile(r'^(-)?P(?:([0-9]+)Y)?(?:([0-9]+)M)?(?:([0-9]+)D)?(?:T(?:([0-9]+)H)?(?:([0-9]+)M)?(?:([0-9]+(?:\.[0-9]*)?)S)?)?\Z')


def parse_date(s):
    m = _DATE_RE.match(s)
    if not m:
        return None
    y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
    return FDate(y, mo, d) if valid_date(y, mo, d) and abs(y) <= 999999999 else None


def parse_time(s):
    m = _TIME_RE.match(s)
    if not m:
        return None
    h, mi = int(m.group(1)), int(m.group(2))
    # in binary, as the engine reads the seconds: 59.99999999999999999 is 60, so not a valid time
    sec = float(m.group(3)) + (float('0' + m.group(4)) if m.group(4) else 0.0)
    if h > 23 or mi > 59 or sec >= 60:
        return None
    offset, zone = None, None
    z = m.group(5)
    if z:
        if z == 'Z':
            offset = 0
        elif z[0] == '@':
            zone = z[1:]
            if zone_offset(zone, 0) is None:
                return None
        else:
            p = [int(x) for x in z[1:].split(':')]
            if p[0] > 18 or p[1] > 59:
                return None
            offset = (-1 if z[0] == '-' else 1) * (p[0] * 3600 + p[1] * 60 + (p[2] if len(p) > 2 else 0))
    return FTime(h, mi, float_num(sec), offset, zone)


def parse_datetime(s):
    i = s.find('T')
    if i < 0:
        d = parse_date(s)
        return FDateTime(d.year, d.month, d.day) if d else None
    d = parse_date(s[:i])
    rest = s[i + 1:]
    if d and _re.match(r'^24:00:00(\.0+)?', rest):
        y, m, dd = civil_from_days(days_from_civil(d.year, d.month, d.day) + 1)
        d = FDate(y, m, dd)
        rest = '00' + rest[2:]
    t = parse_time(rest)
    return FDateTime(d.year, d.month, d.day, t.hour, t.minute, t.second, t.offset, t.zone) if d and t else None


def parse_duration(s):
    m = _DUR_RE.match(s)
    if not m or s in ('P', '-P') or s.endswith('T'):
        return None
    sign = -1 if m.group(1) else 1
    ym = m.group(2) is not None or m.group(3) is not None
    dt = any(m.group(i) is not None for i in (4, 5, 6, 7))
    if ym and dt:
        return None
    if ym:
        # in binary, as the engine reads the parts (Number): a part with very many digits is Infinity, so no value
        f = sign * (float(m.group(2) or 0) * 12 + float(m.group(3) or 0))
        return _fit_duration(FYM(int(f))) if _math.isfinite(f) and abs(f) <= 9007199254740991 else None
    if dt:
        # in binary, as the engine adds the parts: PT1.0000000000000001S is PT1S
        f = sign * (float(m.group(4) or 0) * 86400 + float(m.group(5) or 0) * 3600 + float(m.group(6) or 0) * 60 + float(m.group(7) or 0))
        secs = float_num(f)
        return None if secs is None else _fit_duration(FDT(secs))
    return None


# ---------------------------------------------------------------- types, equality, order

def type_of(v):
    if v is None:
        return 'null'
    if isinstance(v, bool):
        return 'boolean'
    if isinstance(v, Decimal):
        return 'number'
    if isinstance(v, str):
        return 'string'
    if isinstance(v, list):
        return 'list'
    if isinstance(v, dict):
        return 'context'
    if isinstance(v, FDate):
        return 'date'
    if isinstance(v, FTime):
        return 'time'
    if isinstance(v, FDateTime):
        return 'date and time'
    if isinstance(v, FYM):
        return 'years and months duration'
    if isinstance(v, FDT):
        return 'days and time duration'
    if isinstance(v, FRange):
        return 'range'
    if isinstance(v, FFunc):
        return 'function'
    return 'context'


def is_context(v):
    return isinstance(v, dict)


def feel_equals(a, b):
    ta, tb = type_of(a), type_of(b)
    if ta == 'null' or tb == 'null':
        return ta == tb
    if ta != tb:
        return None
    if ta == 'number':
        return a == b
    if ta in ('boolean', 'string'):
        return a == b
    if ta == 'list':
        if len(a) != len(b):
            return False
        return all(feel_equals(x, y) is True for x, y in zip(a, b))
    if ta == 'context':
        if len(a) != len(b):
            return False
        return all(k in b and feel_equals(a[k], b[k]) is True for k in a)
    if ta == 'range':
        return a.form == b.form and a.li == b.li and a.hi == b.hi and feel_equals(a.low, b.low) is True and feel_equals(a.high, b.high) is True
    if ta == 'function':
        return a is b
    if ta in ('time', 'date and time'):
        c = feel_compare(a, b)
        if c is None:
            return None
        if c == 0:
            return True

        def ms(v):
            return _millis(_epoch_parts(v) if isinstance(v, FDateTime) else _time_parts(v))
        return abs(c) < 0.001 and ms(a) == ms(b)
    c = feel_compare(a, b)
    return None if c is None else c == 0


def _text_less(a, b):
    """a < b as JavaScript (the engine) compares texts: by UTF-16 code units, where a character above U+FFFF is
    two units (D800-DFFF), so it comes before U+E000 to U+FFFF. Python compares code points."""
    if (a and max(a) > '\uffff') or (b and max(b) > '\uffff'):
        return a.encode('utf-16-be', 'surrogatepass') < b.encode('utf-16-be', 'surrogatepass')
    return a < b


def feel_compare(a, b):
    ta = type_of(a)
    if ta != type_of(b):
        return None
    if ta == 'number':
        return -1 if a < b else (1 if a > b else 0)
    if ta == 'string':
        return 0 if a == b else (-1 if _text_less(a, b) else 1)
    if ta == 'date':
        return epoch_seconds(a) - epoch_seconds(b)
    if ta == 'date and time':
        return _seconds_between(_epoch_parts(a), _epoch_parts(b))
    if ta == 'time':
        return _seconds_between(_time_parts(a), _time_parts(b))
    if ta == 'years and months duration':
        return a.months - b.months
    if ta == 'days and time duration':
        return a.seconds - b.seconds
    return None


def range_includes(r, v):
    if v is None or r.form == 'null':
        return None
    if r.form == '!=':
        eq = feel_equals(v, r.low)
        return None if eq is None else not eq
    if r.low is not None:
        c = feel_compare(v, r.low)
        if c is None:
            return None
        if c < 0 or (c == 0 and not r.li):
            return False
    if r.high is not None:
        c = feel_compare(v, r.high)
        if c is None:
            return None
        if c > 0 or (c == 0 and not r.hi):
            return False
    return True


_NAME_RE = _re.compile(r'^[A-Za-z_][A-Za-z0-9_]*$')


_INDEX_KEY = _re.compile(r'(?:0|[1-9][0-9]{0,9})\Z')


def _js_keys(d):
    """The keys of a context in the order of Object.keys of JavaScript: keys that are list positions (0 to
    4294967294, no leading zero) first, from small to large, then the other keys in the order they came in."""
    first = [k for k in d if isinstance(k, str) and _INDEX_KEY.match(k) and int(k) <= 4294967294]
    if not first:
        return list(d)
    first.sort(key=int)
    seen = set(first)
    return first + [k for k in d if k not in seen]


def fmt(v):
    """A value as FEEL text: "Medium", 1100.26, date("2026-01-01"), [1, 2]."""
    t = type_of(v)
    if t == 'null':
        return 'null'
    if t == 'boolean':
        return 'true' if v else 'false'
    if t == 'number':
        return num_text(v)
    if t == 'string':
        return _js_dumps(v)
    if t == 'list':
        return '[' + ', '.join(fmt(x) for x in v) + ']'
    if t == 'context':
        return '{' + ', '.join('%s: %s' % (k if _NAME_RE.match(k) else _js_dumps(k), fmt(v[k])) for k in _js_keys(v)) + '}'
    if t == 'date':
        return 'date("%s")' % v
    if t == 'time':
        return 'time("%s")' % v
    if t == 'date and time':
        return 'date and time("%s")' % v
    if t in ('years and months duration', 'days and time duration'):
        return 'duration("%s")' % v
    return str(v)


def value_text(v):
    """The text that the FEEL function string() gives."""
    t = type_of(v)
    if t == 'string':
        return v
    if t in ('date', 'time', 'date and time', 'years and months duration', 'days and time duration'):
        return str(v)
    return fmt(v)


def _infinite_paths(value, path, out, depth=0):
    """The paths of the numbers in a result that are too large for a binary number (JSON shows them as null)."""
    if depth > 20 or len(out) > 5:
        return
    if is_num(value):
        if abs(float(value)) == float('inf'):
            out.append(path)
    elif isinstance(value, list):
        for i, x in enumerate(value):
            _infinite_paths(x, '%s[%d]' % (path, i + 1), out, depth + 1)
    elif isinstance(value, dict):
        for k in _js_keys(value):
            _infinite_paths(value[k], '%s.%s' % (path, k), out, depth + 1)


def to_json(v):
    """A FEEL value as plain JSON: numbers stay Decimal (json_text writes them), dates and durations are ISO text."""
    t = type_of(v)
    if t == 'null':
        return None
    if t in ('number', 'boolean', 'string'):
        return v
    if t == 'list':
        return [to_json(x) for x in v]
    if t == 'context':
        return dict((k, to_json(v[k])) for k in _js_keys(v))
    return str(v)


def from_json(v):
    if v is None:
        return None
    if isinstance(v, bool) or isinstance(v, str):
        return v
    if isinstance(v, (int, float, Decimal)):
        n = _num(v) if not isinstance(v, float) else float_num(v)
        return n if n is None or n.is_finite() else None
    if isinstance(v, (list, tuple)):
        return [from_json(x) for x in v]
    if isinstance(v, dict):
        return dict((str(k), from_json(x)) for k, x in v.items())
    if isinstance(v, (FDate, FTime, FDateTime, FYM, FDT, FRange, FFunc)):
        return v
    try:
        import datetime as _dt
        if isinstance(v, _dt.datetime):
            return FDateTime(v.year, v.month, v.day, v.hour, v.minute, Decimal(v.second) + Decimal(v.microsecond) / 1000000)
        if isinstance(v, _dt.date):
            return FDate(v.year, v.month, v.day)
    except Exception:
        pass
    return str(v)


class _JsonOut(_json.JSONEncoder):
    def default(self, o):
        if isinstance(o, Decimal):
            return float(o)
        return str(o)


def json_text(v, indent=None):
    """JSON text with each number written as its exact decimal digits (as json.dumps lays it out)."""
    def write(x, level):
        if isinstance(x, Decimal):
            # a number that a binary number cannot hold is null (too large) or 0 (too small), as JSON.stringify
            # writes it
            f = float(x)
            return 'null' if abs(f) == float('inf') else '0' if f == 0 else num_text(x)
        if isinstance(x, dict):
            if not x:
                return '{}'
            parts = ['%s: %s' % (_js_dumps(k if isinstance(k, str) else str(k)), write(x[k], level + 1)) for k in _js_keys(x)]
            ends = '{}'
        elif isinstance(x, (list, tuple)):
            if not x:
                return '[]'
            parts = [write(i, level + 1) for i in x]
            ends = '[]'
        elif isinstance(x, str):
            return _js_dumps(x)
        elif x is None or isinstance(x, (bool, int, float)):
            return _json.dumps(x)
        else:
            return _js_dumps(str(x))
        if indent is None:
            return ends[0] + ', '.join(parts) + ends[1]
        pad = '\n' + ' ' * (indent * (level + 1))
        return ends[0] + pad + (',' + pad).join(parts) + '\n' + ' ' * (indent * level) + ends[1]
    return write(v, 0)


def describe_value(v):
    return '%s (%s)' % (fmt(v)[:40], type_of(v))


# ---------------------------------------------------------------- the runtime of one evaluation

class Rt(object):
    """Warnings, the clock and the type checks of one evaluation."""

    def __init__(self, now=None, now_offset=None):
        self.warnings = []
        self.muted = 0
        self.now = now
        self.now_offset = now_offset
        self.resolve_type = None
        self.depth = 0
        # the name of the element whose logic runs now: a warning belongs to it
        self.where = None
        # the cell of a decision table whose text runs now ("Rule 3, input column 2: "), or '': a warning starts with it
        self.cell = ''
        # the call of a function that runs now: the place of a warning without a place of its own
        self.span = None

    def warn(self, code, message, span=None):
        # the place (a node of the FEEL text) tells two warnings with the same text apart, as in the engine
        if self.muted == 0:
            self.warnings.append((code, self.cell + message, self.where, span if span is not None else self.span))
        return None


class Scope(object):
    __slots__ = ('vars', 'parent')

    def __init__(self, vars, parent=None):
        self.vars, self.parent = vars, parent

    def lookup(self, name):
        s = self
        while s is not None:
            if name in s.vars:
                return True, s.vars[name]
            s = s.parent
        return False, None


class _Stop(Exception):
    pass


# The tree of an expression is a list: its first item says the kind (see the model data below).

def evaluate(node, scope, rt):
    k = node[0]
    if k == 'n':
        return Decimal(node[1])
    if k == 's':
        return node[1]
    if k == 'b':
        return node[1]
    if k == '0':
        return None
    if k == 'v':
        return _name(node[1], scope, rt, node)
    if k == '@':
        v = parse_date(node[1]) or parse_datetime(node[1]) or parse_time(node[1]) or parse_duration(node[1])
        return v if v is not None else rt.warn('BAD_LITERAL', '@"%s" is not a valid date, time or duration.' % node[1], node)
    if k == 'l':
        return [evaluate(i, scope, rt) for i in node[1]]
    if k == 'c':
        ctx = {}
        inner = Scope(ctx, scope)
        for key, value in node[1]:
            if key in ctx:
                return rt.warn('DUPLICATE_KEY', 'The key "%s" is in the context two times.' % key, node)
            ctx[key] = evaluate(value, inner, rt)
        return ctx
    if k == 'r':
        low = evaluate(node[1], scope, rt)
        high = evaluate(node[2], scope, rt)
        if low is not None and high is not None and feel_compare(low, high) is None:
            return rt.warn('BAD_RANGE', 'The two ends of the range are of different kinds: %s and %s.' % (describe_value(low), describe_value(high)), node)
        return FRange(low, node[3], high, node[4], 'null' if low is None or high is None else '')
    if k == 'u':
        v = evaluate(node[2], scope, rt)
        op = node[1]
        if op == '<':
            return FRange(None, False, v, False)
        if op == '<=':
            return FRange(None, False, v, True)
        if op == '>':
            return FRange(v, False, None, False)
        if op == '>=':
            return FRange(v, True, None, False)
        return FRange(v, True, v, True, '=' if op == '=' else '!=')
    if k == 'neg':
        v = evaluate(node[1], scope, rt)
        if v is None:
            return None
        if is_num(v):
            return _keep(v, v.copy_negate())
        if isinstance(v, FYM):
            return FYM(_neg(v.months))
        if isinstance(v, FDT):
            return FDT(_neg(v.seconds))
        return rt.warn('BAD_OPERAND', "'-' needs a number or a duration, but got %s." % describe_value(v), node)
    if k in _BINARY:
        return _binary(node, scope, rt)
    if k == 'btw':
        v = evaluate(node[1], scope, rt)
        low = evaluate(node[2], scope, rt)
        high = evaluate(node[3], scope, rt)
        if v is None or low is None or high is None:
            return None
        a, b = feel_compare(v, low), feel_compare(v, high)
        if a is None or b is None:
            return rt.warn('BAD_OPERAND', "'between' cannot compare %s with %s and %s." % (describe_value(v), describe_value(low), describe_value(high)), node)
        return a >= 0 and b <= 0
    if k == 'in':
        return match_tests(node[2], evaluate(node[1], scope, rt), scope, rt)
    if k == 'is':
        r = conforms(evaluate(node[1], scope, rt), node[2], rt)
        if r is None:
            t = node[2]
            return rt.warn('UNKNOWN_TYPE', 'The type "%s" is not known.' % (t[1] if t[0] == 'T' else t[0]), node)
        return r
    if k == '.':
        return member(evaluate(node[1], scope, rt), node[2], rt, node)
    if k == '[]':
        return _filter(node, scope, rt)
    if k == '()':
        return _call(node, scope, rt)
    if k == 'if':
        c = evaluate(node[1], scope, rt)
        if c is not None and not isinstance(c, bool):
            rt.warn('BAD_CONDITION', "The condition of 'if' must be true or false, but it is %s." % describe_value(c), node[1])
        return evaluate(node[2] if c is True else node[3], scope, rt)
    if k == 'for':
        results = []

        def body(inner):
            results.append(evaluate(node[2], inner, rt))
            return True
        ok = _iterate(node[1], 0, scope, rt, {'partial': results}, body)
        return results if ok else None
    if k in ('some', 'every'):
        every = k == 'every'
        state = {'null': False, 'decided': None}

        def body(inner):
            r = evaluate(node[2], inner, rt)
            if r is (not every):
                state['decided'] = not every
                return False
            if r is not every:
                state['null'] = True
            return True
        ok = _iterate(node[1], 0, scope, rt, {}, body)
        if not ok:
            return None
        if state['decided'] is not None:
            return state['decided']
        return None if state['null'] else every
    if k == 'fn':
        if node[3]:
            return rt.warn('UNSUPPORTED', 'External functions (Java, PMML) are not supported.', node)
        params = [p[0] for p in node[1]]

        def run(args, names=None):
            vars = {}
            for i, name in enumerate(params):
                value = args[i] if i < len(args) else None
                t = node[1][i][1]
                if value is not None and t:
                    if isinstance(value, list) and len(value) == 1 and t[0] != 'Tl' and conforms(value, t, rt) is False and conforms(value[0], t, rt) is True:
                        value = value[0]
                    elif not isinstance(value, list) and t[0] == 'Tl' and conforms([value], t, rt) is True:
                        value = [value]
                    if conforms(value, t, rt) is False:
                        return rt.warn('BAD_ARGUMENT', 'The function was called with %s for the parameter "%s", which does not fit its declared type. So the call gives null.' % (describe_value(value), name), node)
                vars[name] = value
            return evaluate(node[2], Scope(vars, scope), rt)
        return FFunc('function', params, run)
    if k in ('ut', '-'):
        return rt.warn('BAD_EXPRESSION', 'A test of an input value cannot be used as an expression.', node)
    raise ValueError('unknown node ' + repr(k))


def _name(name, scope, rt, node=None):
    found, v = scope.lookup(name)
    if found:
        return v
    b = builtin(name, rt)
    if b is not None:
        return b
    if '.' in name:
        parts = [p.strip() for p in name.split('.')]
        for k in range(len(parts) - 1, 0, -1):
            found, head = scope.lookup('.'.join(parts[:k]))
            if not found:
                continue
            for p in parts[k:]:
                head = member(head, p, rt, node)
            return head
    return rt.warn('UNKNOWN_NAME', "'?' can only be used in a test of an input value." if name == '?' else 'The name "%s" is not known here.' % name, node)


_BINARY = set(['+', '-', '*', '/', '**', 'and', 'or', '=', '!=', '<', '<=', '>', '>='])
_WORDS = {'+': 'add', '-': 'subtract', '*': 'multiply', '/': 'divide', '**': 'raise to a power'}


def _binary(node, scope, rt):
    chain = []
    first = node
    while first[0] in _BINARY:
        chain.append(first)
        first = first[1]
    value = evaluate(first, scope, rt)
    for n in reversed(chain):
        value = _apply_binary(n, value, scope, rt)
    return value


def _apply_binary(node, l, scope, rt):
    op = node[0]
    if op in ('and', 'or'):
        stop = op == 'or'
        if l is stop:
            return stop
        r = evaluate(node[2], scope, rt)
        if r is stop:
            return stop
        return (not stop) if isinstance(l, bool) and isinstance(r, bool) else None
    r = evaluate(node[2], scope, rt)
    if op in ('=', '!='):
        eq = feel_equals(l, r)
        if eq is None:
            return rt.warn('BAD_COMPARE', "'%s' cannot compare %s with %s: they are of different kinds." % (op, describe_value(l), describe_value(r)), node)
        return eq if op == '=' else not eq
    if l is None or r is None:
        return None
    if op in ('<', '<=', '>', '>='):
        c = feel_compare(l, r)
        if c is None:
            return rt.warn('BAD_COMPARE', "'%s' cannot compare %s with %s." % (op, describe_value(l), describe_value(r)), node)
        return compare_result(op, c)
    v = arithmetic(op, l, r)
    if isinstance(v, (FYM, FDT)):
        v = _fit_duration(v)
    # a date has a year of at most 9 digits, as in date()
    if isinstance(v, (FDate, FDateTime)) and abs(v.year) > 999999999:
        v = None
    if v is _NO_FIT:
        return rt.warn('BAD_OPERAND', "'%s' cannot %s %s and %s." % (op, _WORDS[op], describe_value(l), describe_value(r)), node)
    if v is None:
        zero = (is_num(r) and r.is_zero()) or (isinstance(r, FYM) and r.months == 0) or (isinstance(r, FDT) and r.seconds.is_zero())
        return rt.warn('NO_RESULT', 'Division by zero.' if op == '/' and zero else "'%s' has no valid result for %s and %s." % (op, describe_value(l), describe_value(r)), node)
    return v


def compare_result(op, c):
    if op == '<':
        return c < 0
    if op == '<=':
        return c <= 0
    if op == '>':
        return c > 0
    if op == '>=':
        return c >= 0
    if op == '=':
        return c == 0
    return c != 0


def add_months(d, months):
    total = d.year * 12 + (d.month - 1) + months
    y = total // 12
    m = total - y * 12 + 1
    day = min(d.day, days_in_month(y, m))
    if isinstance(d, FDateTime):
        return FDateTime(y, m, day, d.hour, d.minute, d.second, d.offset, d.zone)
    return FDate(y, m, day)


def add_seconds(d, seconds):
    if isinstance(d, FDate):
        y, m, dd = civil_from_days(days_from_civil(d.year, d.month, d.day) + int(_math.floor(seconds / 86400)))
        return FDate(y, m, dd)
    # the whole seconds and the fractions apart, as the engine (see _second_parts)
    f = float(seconds)
    ws = _math.floor(f)
    sec = float(d.second)
    s0 = _math.floor(sec)
    fraction = (sec - s0) + (f - ws)
    if isinstance(d, FTime):
        return _time_from_parts(d.hour * 3600 + d.minute * 60 + s0 + ws, fraction, d.offset, d.zone)
    local = days_from_civil(d.year, d.month, d.day) * 86400 + d.hour * 3600 + d.minute * 60 + s0
    if d.zone:
        instant = local - offset_of(d) + ws
        offset = zone_offset(d.zone, int(instant + _math.floor(fraction)), True)
        if offset is not None:
            return _datetime_from_parts(instant + offset, fraction, d.offset, d.zone)
    return _datetime_from_parts(local + ws, fraction, d.offset, d.zone)


_NO_FIT = object()


def _num_op(op, a, b):
    try:
        if op == '+':
            r = _CTX.add(a, b)
        elif op == '-':
            r = _CTX.subtract(a, b)
        elif op == '*':
            r = _CTX.multiply(a, b)
        elif op == '/':
            if b.is_zero():
                return None
            r = _CTX.divide(a, b)
        else:
            return num_power(a, b)
    except (_decimal.InvalidOperation, _decimal.Overflow, _decimal.DivisionByZero, _decimal.Underflow):
        return None
    return _bounded(r)


def num_power(a, b):
    if is_int(b) and abs(b) <= 100000:
        # Repeated squaring with a rounding after each multiplication, step by step as the engine does, so that
        # the last digit is the same (1.01 ** 100).
        n = int(abs(b))
        result, base = _D1, a
        while n > 0 and result is not None and base is not None:
            if n % 2 == 1:
                result = _num_op('*', result, base)
            n //= 2
            if n > 0:
                base = _num_op('*', base, base)
        if result is None or base is None:
            return None
        return _num_op('/', _D1, result) if b < 0 else result
    # A power that is not a whole number is calculated in binary, as in the engine. An exact number that a binary
    # number cannot hold (it would become 0 or Infinity) has no honest result this way.
    x, y = float(a), float(b)

    def lost(exact, binary):
        return not _js_number(exact) and (binary == 0 or _math.isinf(binary))
    if lost(a, x) or lost(b, y):
        return None
    try:
        v = _math.pow(x, y)
    except (ValueError, OverflowError):
        return None
    return _float15(v)


def _ym_of(f):
    """Math.trunc of the engine as a years and months duration. None for Infinity and NaN."""
    return None if f != f or f in (float('inf'), float('-inf')) else FYM(int(_math.trunc(f)))


def _dt_of(f):
    """roundNumber of the engine as a days and time duration. None for Infinity and NaN."""
    s = _js_round(f)
    return None if s is None else FDT(s)


def arithmetic(op, l, r):
    if is_num(l) and is_num(r):
        return _num_op(op, l, r)

    def is_date(v):
        return isinstance(v, (FDate, FDateTime))
    if op == '+':
        if isinstance(l, str) and isinstance(r, str):
            return _utf16(l + r)
        if isinstance(l, FYM) and isinstance(r, FYM):
            return FYM(l.months + r.months)
        if isinstance(l, FDT) and isinstance(r, FDT):
            return _dt_of(float(l.seconds) + float(r.seconds))
        if is_date(l) and isinstance(r, FYM):
            return add_months(l, r.months)
        if is_date(r) and isinstance(l, FYM):
            return add_months(r, l.months)
        if (is_date(l) or isinstance(l, FTime)) and isinstance(r, FDT):
            return add_seconds(l, r.seconds)
        if (is_date(r) or isinstance(r, FTime)) and isinstance(l, FDT):
            return add_seconds(r, l.seconds)
        return _NO_FIT
    if op == '-':
        if isinstance(l, FYM) and isinstance(r, FYM):
            return FYM(l.months - r.months)
        if isinstance(l, FDT) and isinstance(r, FDT):
            return _dt_of(float(l.seconds) - float(r.seconds))
        if is_date(l) and is_date(r):
            def zoned(v):
                return not isinstance(v, FDateTime) or v.offset is not None or v.zone is not None
            if isinstance(l, FDateTime) or isinstance(r, FDateTime):
                if zoned(l) != zoned(r):
                    return None
            return FDT(_js_round(_seconds_between(_epoch_parts(l), _epoch_parts(r))))
        if isinstance(l, FTime) and isinstance(r, FTime):
            return FDT(_js_round(_seconds_between(_time_parts(l), _time_parts(r))))
        if is_date(l) and isinstance(r, FYM):
            return add_months(l, -r.months)
        if (is_date(l) or isinstance(l, FTime)) and isinstance(r, FDT):
            return add_seconds(l, -r.seconds)
        return _NO_FIT
    # Durations are multiplied and divided as binary numbers (a number becomes a binary number first), as in the
    # engine.
    if op == '*':
        if isinstance(l, FYM) and is_num(r):
            return _ym_of(float(l.months) * float(r))
        if isinstance(r, FYM) and is_num(l):
            return _ym_of(float(r.months) * float(l))
        if isinstance(l, FDT) and is_num(r):
            return _dt_of(float(l.seconds) * float(r))
        if isinstance(r, FDT) and is_num(l):
            return _dt_of(float(r.seconds) * float(l))
        return _NO_FIT
    if op == '/':
        if isinstance(l, FYM) and is_num(r):
            return None if float(r) == 0 else _ym_of(float(l.months) / float(r))
        if isinstance(l, FDT) and is_num(r):
            return None if float(r) == 0 else _dt_of(float(l.seconds) / float(r))
        if isinstance(l, FYM) and isinstance(r, FYM):
            return None if r.months == 0 else _js_round(float(l.months) / float(r.months))
        if isinstance(l, FDT) and isinstance(r, FDT):
            return None if r.seconds.is_zero() else _js_round(float(l.seconds) / float(r.seconds))
        return _NO_FIT
    return _NO_FIT


def member(base, name, rt, span=None):
    if base is None:
        return None
    if isinstance(base, list):
        return [member(i, name, rt, span) for i in base]
    if isinstance(base, dict):
        if name in base:
            return base[name]
        return rt.warn('UNKNOWN_FIELD', 'There is no field "%s" here. The fields are: %s.' % (name, ', '.join(_js_keys(base)) or '(none)'), span)
    if isinstance(base, (FDate, FDateTime)):
        if name == 'year':
            return Decimal(base.year)
        if name == 'month':
            return Decimal(base.month)
        if name == 'day':
            return Decimal(base.day)
        if name == 'weekday':
            return Decimal(((days_from_civil(base.year, base.month, base.day) + 3) % 7) + 1)
    if isinstance(base, (FTime, FDateTime)):
        if name == 'hour':
            return Decimal(base.hour)
        if name == 'minute':
            return Decimal(base.minute)
        if name == 'second':
            return base.second
        if name == 'time offset':
            return None if base.offset is None and not base.zone else FDT(offset_of(base))
        if name == 'timezone':
            return base.zone
    if isinstance(base, FYM):
        if name == 'years':
            return Decimal(int(base.months / 12))
        if name == 'months':
            return Decimal(int(_math.fmod(base.months, 12)))
    if isinstance(base, FDT):
        # in binary, as the engine: P1DT0.1S has 0.100000000005821 seconds
        s = float(base.seconds)
        if name == 'days':
            return Decimal(int(s / 86400))
        if name == 'hours':
            return Decimal(int(_math.fmod(s, 86400) / 3600))
        if name == 'minutes':
            return Decimal(int(_math.fmod(s, 3600) / 60))
        if name == 'seconds':
            return _js_round(_math.fmod(s, 60))
    if isinstance(base, FRange):
        if name == 'start':
            return base.low
        if name == 'end':
            return base.high
        if name == 'start included':
            return base.li
        if name == 'end included':
            return base.hi
    return rt.warn('UNKNOWN_FIELD', 'A value of type %s has no field "%s".' % (type_of(base), name), span)


def _filter(node, scope, rt):
    base = evaluate(node[1], scope, rt)
    if base is None:
        return None
    items = base if isinstance(base, list) else [base]
    rt.muted += 1
    try:
        index = evaluate(node[2], scope, rt)
    finally:
        rt.muted -= 1
    # as the engine: only a number of JavaScript is a position; another number (1e6000) is a condition for each item
    if _js_number(index):
        if not is_int(index) or index.is_zero():
            return rt.warn('BAD_INDEX', 'A list position must be a whole number and not 0, but it is %s.' % _js_str(float(index)), node[2])
        i = int(index) - 1 if index > 0 else len(items) + int(index)
        return items[i] if 0 <= i < len(items) else None
    out = []
    for item in items:
        vars = dict([('item', item)] + list(item.items())) if isinstance(item, dict) else {'item': item}
        r = evaluate(node[2], Scope(vars, scope), rt)
        if _js_number(r) and is_int(r) and not r.is_zero():
            i = int(r) - 1 if r > 0 else len(items) + int(r)
            return items[i] if 0 <= i < len(items) else None
        if r is True:
            out.append(item)
    return out


def _call(node, scope, rt):
    fn_node = node[1]
    fn_name = fn_node[1] if fn_node[0] == 'v' else (fn_node[2] if fn_node[0] == '.' else 'the function')
    fn = evaluate(fn_node, scope, rt)
    if not isinstance(fn, FFunc) and fn is not None and fn_node[0] == 'v':
        fn = builtin(fn_node[1], rt) or fn
    args = positional_args = [evaluate(a, scope, rt) for a in node[2]]
    if not isinstance(fn, FFunc):
        if fn is not None:
            rt.warn('NOT_A_FUNCTION', '"%s" is not a function, it is %s.' % (fn_name, describe_value(fn)), fn_node)
        return None
    names = node[3]
    if names:
        sigs = fn.signatures or [fn.params]
        sig = None
        for s in sigs:
            if all((n in s) or ((n + '...') in s) for n in names):
                sig = s
                break
        if sig is None:
            known = ' or '.join('(%s)' % ', '.join(s) for s in sigs)
            return rt.warn('BAD_ARGUMENT', '"%s" has no parameter with one of these names: %s. Its parameters are %s.' % (fn_name, ', '.join(names), known), node)
        places = [sig.index(n) if n in sig else sig.index(n + '...') for n in names]
        args = [None] * (max(places) + 1)
        for i, p in enumerate(places):
            args[p] = positional_args[i]
    before = rt.span
    rt.span = node
    try:
        return fn.invoke(args, names) if names else fn.invoke(args)
    finally:
        rt.span = before


def _iterate(iterators, index, scope, rt, extra, body):
    state = {'stopped': False}

    def step(i, s):
        if i == len(iterators):
            if not body(s):
                state['stopped'] = True
            return True
        name, src, to = iterators[i]
        first = evaluate(src, s, rt)
        if to is not None:
            last = evaluate(to, s, rt)
            if isinstance(first, FDate) and isinstance(last, FDate):
                a = days_from_civil(first.year, first.month, first.day)
                b = days_from_civil(last.year, last.month, last.day)
                if abs(b - a) > 1000000:
                    rt.warn('BAD_ITERATION', 'The range in the loop is too large (more than 1,000,000 steps).', src)
                    return False
                stepv = 1 if a <= b else -1
                for n in range(a, b + stepv, stepv):
                    y, m, d = civil_from_days(n)
                    if not step(i + 1, Scope({name: FDate(y, m, d)}, s)):
                        return False
                    if state['stopped']:
                        return True
                return True
            if not _countable(first) or not _countable(last):
                rt.warn('BAD_ITERATION', 'A range in a loop needs two whole numbers, but got %s and %s.' % (describe_value(first), describe_value(last)), src)
                return False
            if abs(last - first) > 1000000:
                rt.warn('BAD_ITERATION', 'The range in the loop is too large (more than 1,000,000 steps).', src)
                return False
            a, b = int(first), int(last)
            # the engine counts with numbers of JavaScript: 1000000000000001 is a binary number too
            values = [_as_binary(Decimal(n)) for n in (range(a, b + 1) if a <= b else range(a, b - 1, -1))]
        elif isinstance(first, list):
            values = first
        elif isinstance(first, FRange) and _js_number(first.low) and _js_number(first.high):
            if first.low.to_integral_value(_decimal.ROUND_FLOOR).copy_abs() > _SAFE or first.high.to_integral_value(_decimal.ROUND_CEILING).copy_abs() > _SAFE:
                rt.warn('BAD_ITERATION', 'A range in a loop needs numbers that are not larger than 9007199254740991, but got %s and %s.' % (describe_value(first.low), describe_value(first.high)), src)
                return False
            # the engine counts in binary: -0.9 + 1 is 0.09999999999999998
            low, high = float(first.low), float(first.high)
            if high - low > 1000000:
                rt.warn('BAD_ITERATION', 'The range in the loop is too large (more than 1,000,000 steps).', src)
                return False
            if low > high:
                rt.warn('BAD_ITERATION', 'The range %s starts after its end, so a loop cannot go through it.' % first, src)
                return False
            values = []
            n = low if first.li else low + 1
            while (n <= high) if first.hi else (n < high):
                values.append(float_num(n))
                n += 1
        elif isinstance(first, FRange):
            rt.warn('BAD_ITERATION', 'A loop can go through a range of whole numbers only, but the range is %s.' % first, src)
            return False
        elif first is None:
            rt.warn('BAD_ITERATION', '"%s" cannot go through the list, because the list is null.' % name, src)
            return False
        else:
            values = [first]
        for v in values:
            if not step(i + 1, Scope({name: v}, s)):
                return False
            if state['stopped']:
                return True
        return True
    return step(index, Scope(extra, scope))


_TYPE_ALIASES = {
    'dateTime': 'date and time',
    'dayTimeDuration': 'days and time duration',
    'yearMonthDuration': 'years and months duration',
}
_BASE_TYPES = set(['number', 'string', 'boolean', 'date', 'time', 'date and time', 'days and time duration', 'years and months duration', 'context', 'list', 'function', 'range'])


def conforms(v, t, rt):
    """Is the value of this type (a type tree: ["T", name], ["Tl", of], ["Tr", of], ["Tc", fields], ["Tf", ...])?"""
    kind = type_of(v)
    if t[0] == 'T':
        name = _TYPE_ALIASES.get(t[1], t[1])
        if name == 'Null':
            return v is None
        if name == 'Any':
            return v is not None
        if name in _BASE_TYPES:
            return kind == name
        if name == 'duration':
            return kind in ('days and time duration', 'years and months duration')
        check = rt.resolve_type(name) if rt.resolve_type else None
        return check(v) if check else None
    if t[0] == 'Tl':
        if not isinstance(v, list):
            return False
        for item in v:
            r = conforms(item, t[1], rt)
            if r is not True:
                return r
        return True
    if t[0] == 'Tr':
        if not isinstance(v, FRange):
            return False
        return conforms(v.low if v.low is not None else v.high, t[1], rt)
    if t[0] == 'Tc':
        if not isinstance(v, dict):
            return False
        for fname, ftype in t[1]:
            if fname not in v:
                return False
            if v[fname] is None:
                continue
            r = conforms(v[fname], ftype, rt)
            if r is not True:
                return r
        return True
    if t[0] == 'Tf':
        return isinstance(v, FFunc)
    return None


def _uses_input(node):
    if isinstance(node, list):
        if len(node) == 2 and node[0] == 'v' and node[1] == '?':
            return True
        return any(_uses_input(x) for x in node if isinstance(x, list))
    return False


def match_tests(tests, value, scope, rt):
    saw_null = False
    for t in tests:
        r = match_test(t, value, scope, rt)
        if r is True:
            return True
        if r is None:
            saw_null = True
    return None if saw_null else False


def match_test(test, value, scope, rt):
    k = test[0]
    if k == '-':
        return True
    if k == 'ut':
        r = match_tests(test[1], value, scope, rt)
        return (None if r is None else not r) if test[2] else r
    if k == 'u':
        limit = evaluate(test[2], scope, rt)
        op = test[1]
        if op in ('=', '!='):
            eq = feel_equals(value, limit)
            return None if eq is None else (eq if op == '=' else not eq)
        if value is None or limit is None:
            return None
        c = feel_compare(value, limit)
        if c is None:
            return rt.warn('BAD_COMPARE', "The test '%s %s' cannot be used on %s." % (op, fmt(limit), describe_value(value)), test)
        return compare_result(op, c)
    v = evaluate(test, Scope({'?': value}, scope), rt)
    if _uses_input(test):
        if v is None or isinstance(v, bool):
            return v
        return rt.warn('BAD_TEST', "A test with '?' must give true or false, but it gives %s." % describe_value(v), test)
    if isinstance(v, FRange):
        r = range_includes(v, value)
        if r is None and value is not None and v.form != 'null':
            rt.warn('BAD_COMPARE', 'The range %s cannot be used on %s.' % (v, describe_value(value)), test)
        return r
    if isinstance(v, list):
        if isinstance(value, list) and feel_equals(value, v) is True:
            return True
        for item in v:
            if (range_includes(item, value) is True) if isinstance(item, FRange) else (feel_equals(value, item) is True):
                return True
        return False
    if isinstance(v, bool) and not isinstance(value, bool) and value is not None:
        return v
    eq = feel_equals(value, v)
    if eq is None:
        return rt.warn('BAD_COMPARE', 'The test value %s cannot be compared with the input %s.' % (describe_value(v), describe_value(value)), test)
    return eq


# ---------------------------------------------------------------- built-in functions

def _bad(rt, name, message):
    return rt.warn('BAD_ARGUMENT', '%s: %s' % (name, message))


def _typed(name, kinds, fn, mini=None):
    if mini is None:
        mini = len(kinds)

    def run(a, rt, names=None):
        if len(a) < mini:
            return _bad(rt, name, 'needs %d argument%s, but got %d.' % (mini, '' if mini == 1 else 's', len(a)))
        a = list(a)
        for i in range(min(len(kinds), len(a))):
            want = kinds[i]
            if not want:
                continue
            v = a[i]
            if v is None:
                if i < mini:
                    return None
                continue
            t = type_of(v)
            if want not in ('list', 'any') and isinstance(v, list) and len(v) == 1:
                a[i] = v[0]
                t = type_of(a[i])
            elif want == 'list' and t != 'list':
                a[i] = [v]
                t = 'list'
            # A position or a count with decimals loses the decimals. As in the engine, only a number of JavaScript
            # counts as whole: any other number is first made binary (1e6000 becomes Infinity, which is not whole).
            if want == 'integer' and t == 'number' and not (_js_number(a[i]) and is_int(a[i])):
                f = float(a[i])
                a[i] = Decimal(int(_math.trunc(f))) if _math.isfinite(f) else Decimal('NaN')
            x = a[i]
            if want == 'integer':
                ok = is_int(x)
            elif want == 'date':
                ok = t in ('date', 'date and time')
            elif want == 'any':
                ok = True
            else:
                ok = t == want
            if not ok:
                return _bad(rt, name, 'argument %d must be %s, but it is %s.' % (i + 1, 'a whole number' if want == 'integer' else 'of type ' + want, describe_value(v)))
        # A function that works in binary (sqrt, log, exp) gets a binary number. An exact number can be
        # larger or smaller than a binary number can hold: then there is no honest result, as in the engine.
        for i, want in enumerate(kinds):
            if want == 'number' and i < len(a) and is_num(a[i]) and not _js_number(a[i]):
                f = float(a[i])
                if f == 0 or f in (float('inf'), float('-inf')):
                    return _bad(rt, name, 'argument %d (%s) is too large or too small for this function.' % (i + 1, describe_value(a[i])))
        return fn(a, rt)
    return run


def _list_arg(a):
    return a[0] if len(a) == 1 and isinstance(a[0], list) else a


def _numbers(name, a, rt):
    items = _list_arg(a)
    for v in items:
        if not is_num(v):
            if v is not None:
                _bad(rt, name, 'all items must be numbers, but one is %s.' % describe_value(v))
            else:
                _bad(rt, name, 'one item of the list is null.')
            return None
    return items


def _fold(items, start, op):
    total = start
    for n in items:
        if total is None:
            return None
        total = _num_op(op, total, n)
    return total


_MODES = {
    'even': _decimal.ROUND_HALF_EVEN, 'up': _decimal.ROUND_UP, 'down': _decimal.ROUND_DOWN, 'halfUp': _decimal.ROUND_HALF_UP,
    'halfDown': _decimal.ROUND_HALF_DOWN, 'floor': _decimal.ROUND_FLOOR, 'ceiling': _decimal.ROUND_CEILING,
}


def num_round(n, scale, mode):
    if n.as_tuple().exponent >= -scale:
        return n
    q = Decimal(1).scaleb(-scale)
    # the result keeps the engine's bounds: round up(1, -6001) has an exponent beyond 6000, so no value
    return _bounded(n.quantize(q, rounding=_MODES[mode], context=_decimal.Context(prec=max(34, n.adjusted() + scale + 3))))


def _rounding(name, mode, optional):
    def run(a, rt, names=None):
        n = a[0] if len(a) > 0 else None
        scale = a[1] if len(a) > 1 else None
        if n is None or (scale is None and not optional):
            need = 1 if optional else 2
            return _bad(rt, name, 'needs %d argument%s, but got %d.' % (need, '' if optional else 's', len(a))) if len(a) < need else None
        if len(a) >= 2 and scale is None:
            return None
        if not is_num(n):
            return _bad(rt, name, 'argument 1 must be of type number, but it is %s.' % describe_value(n))
        # as the engine: the scale is compared and cut as a binary number (2.9999999999999999 is 3)
        if scale is not None and (not is_num(scale) or float(scale) < -6111 or float(scale) > 6176):
            return _bad(rt, name, 'argument 2 must be a whole number between -6111 and 6176, but it is %s.' % describe_value(scale))
        return num_round(n, 0 if scale is None else int(_math.trunc(float(scale))), mode)
    return run


def _modulo(x, y):
    if y.is_zero():
        return None
    if x.is_zero():
        return _D0
    ctx = _decimal.Context(prec=max(34, abs(x.adjusted() - y.adjusted()) + 40))
    rest = ctx.remainder(x, y)
    if not rest.is_zero() and (rest < 0) != (y < 0):
        rest = ctx.add(rest, y)
    return _norm(_CTX.plus(rest))


_BLOCKS = {
    'BasicLatin': '\\u0000-\\u007F', 'Latin-1Supplement': '\\u0080-\\u00FF', 'LatinExtended-A': '\\u0100-\\u017F',
    'LatinExtended-B': '\\u0180-\\u024F', 'IPAExtensions': '\\u0250-\\u02AF', 'Greek': '\\u0370-\\u03FF',
    'GreekandCoptic': '\\u0370-\\u03FF', 'Cyrillic': '\\u0400-\\u04FF', 'Armenian': '\\u0530-\\u058F',
    'Hebrew': '\\u0590-\\u05FF', 'Arabic': '\\u0600-\\u06FF', 'Devanagari': '\\u0900-\\u097F', 'Thai': '\\u0E00-\\u0E7F',
    'GeneralPunctuation': '\\u2000-\\u206F', 'CurrencySymbols': '\\u20A0-\\u20CF', 'Hiragana': '\\u3040-\\u309F',
    'Katakana': '\\u30A0-\\u30FF', 'CJKUnifiedIdeographs': '\\u4E00-\\u9FFF',
}


_CATEGORIES = {}
_CATEGORY_NAME = _re.compile(r'^(?:L[ultmo]?|M[nce]?|N[dlo]?|P[cdseifo]?|Z[slp]?|S[mcko]?|C[cfson]?)$')
# the long names of the categories, as the patterns of JavaScript (the engine) take them too
_CATEGORY_LONG = dict(x.split('=') for x in (
    'Letter=L Cased_Letter=LC Uppercase_Letter=Lu Lowercase_Letter=Ll Titlecase_Letter=Lt Modifier_Letter=Lm Other_Letter=Lo '
    'Mark=M Combining_Mark=M Nonspacing_Mark=Mn Spacing_Mark=Mc Enclosing_Mark=Me Number=N Decimal_Number=Nd digit=Nd '
    'Letter_Number=Nl Other_Number=No Punctuation=P punct=P Connector_Punctuation=Pc Dash_Punctuation=Pd '
    'Open_Punctuation=Ps Close_Punctuation=Pe Initial_Punctuation=Pi Final_Punctuation=Pf Other_Punctuation=Po '
    'Symbol=S Math_Symbol=Sm Currency_Symbol=Sc Modifier_Symbol=Sk Other_Symbol=So Separator=Z Space_Separator=Zs '
    'Line_Separator=Zl Paragraph_Separator=Zp Other=C Control=Cc cntrl=Cc Format=Cf Surrogate=Cs Private_Use=Co '
    'Unassigned=Cn').split())


def _category_ranges(name):
    """The code points of a Unicode general category (L, Lu, Nd, ...) as ranges, as the engine that made the module
    knows them (see _unicode_data; without that data, as unicodedata of Python knows them). None for another name."""
    for head in ('General_Category=', 'gc='):
        if name.startswith(head):
            name = name[len(head):]
    name = _CATEGORY_LONG.get(name, name)
    if name != 'LC' and not _CATEGORY_NAME.match(name):
        return None
    if not _CATEGORIES:
        found = {}
        u = _ENGINE_UNICODE
        if u is not None:
            for a, end, cat in zip(u['starts'], u['starts'][1:] + [0x110000], u['names']):
                found.setdefault(cat, []).append([a, end - 1])
        else:
            last = None
            for cp in range(0x110000):
                cat = _unicodedata.category(chr(cp))
                if cat == last:
                    found[cat][-1][1] = cp
                else:
                    found.setdefault(cat, []).append([cp, cp])
                    last = cat
        for cat, ranges in found.items():
            _CATEGORIES[cat] = ranges
            _CATEGORIES.setdefault(cat[0], []).extend(ranges)
        _CATEGORIES['LC'] = found.get('Lu', []) + found.get('Ll', []) + found.get('Lt', [])
        for cat in list(_CATEGORIES):
            _CATEGORIES[cat] = sorted(_CATEGORIES[cat])
    return _CATEGORIES.get(name, [])



# The Unicode data of the engine that made the module (see _unicode_data), or None.
_ENGINE_UNICODE = None


def _unicode_data(version, text):
    """Takes the Unicode data of the engine (the JavaScript) that made the module: the general category of each code
    point and the upper and lower case of each character. Python can know another version of Unicode (unicodedata):
    \\p{...} takes the categories of the engine, and upper case, lower case and the flag i give no value for a
    character whose case letters are not the same in Python (see _unicode_odd)."""
    global _ENGINE_UNICODE
    cats, upper, lower = text.split('|')
    starts, names, at = [], [], 0
    for m in _re.finditer(r'([A-Z][a-z])([0-9a-z]+)', cats):
        starts.append(at)
        names.append(m.group(1))
        at += int(m.group(2), 36)
    if at != 0x110000:
        raise ValueError('The Unicode data of the module is not complete.')
    _ENGINE_UNICODE = {'version': version, 'starts': starts, 'names': names, 'upper': _case_map(upper),
                       'lower': _case_map(lower)}
    _CATEGORIES.clear()


def _case_map(text):
    """The case of each character that has one, from the text of _unicode_data."""
    out, cp = {}, 0
    for token in text.split():
        token, _, times = token.partition('*')
        for _ in range(int(times, 36) if times else 1):
            if ':' in token:
                gap, delta = token.split(':')
                cp += int(gap, 36)
                out[chr(cp)] = chr(cp + int(delta, 36))
            else:
                gap, cps = token.split('=')
                cp += int(gap, 36)
                out[chr(cp)] = ''.join(chr(int(x, 36)) for x in cps.split('.'))
    return out


def _gc(c):
    """The general category of a character, as the engine knows it (without its data, as Python knows it)."""
    u = _ENGINE_UNICODE
    if u is None:
        return _unicodedata.category(c)
    return u['names'][_bisect.bisect_right(u['starts'], ord(c)) - 1]


def _unicode_odd(text, categories=False):
    """The first character of the text whose upper or lower case (with categories: or general category) Python gives
    in another way than the engine that made the module, because the two know other versions of Unicode. None when
    there is no such character."""
    u = _ENGINE_UNICODE
    if u is None or text.isascii():
        return None
    seen = set()
    for c in text:
        if c in seen or c < '\x80':
            continue
        seen.add(c)
        if c.upper() != u['upper'].get(c, c) or c.lower() != u['lower'].get(c, c):
            return c
        if categories and _unicodedata.category(c) != _gc(c):
            return c
    return None


def _unicode_problem(c):
    """The message for a character of _unicode_odd."""
    return ('Python (Unicode %s) and the engine that made this module (Unicode %s) do not give the same Unicode data '
            'for "%s" (U+%04X)' % (_unicodedata.unidata_version, _ENGINE_UNICODE['version'] or '?', c, ord(c)))


def _case_text(name, text, rt):
    """upper case and lower case: as Python gives them, or no value when Python and the engine know the case letters
    of a character of the text in another way. lower case also looks at the general categories when the text has a
    sigma: the end of a word (final sigma) depends on the letters around it."""
    upper = name == 'upper case'
    odd = _unicode_odd(text, categories=not upper and '\u03a3' in text)
    if odd is not None:
        return _bad(rt, name, _unicode_problem(odd) + '.')
    return text.upper() if upper else text.lower()

# the binary properties of Unicode that JavaScript knows (ECMAScript, table of binary Unicode property aliases)
_JS_BINARY = frozenset('''ASCII ASCII_Hex_Digit AHex Alphabetic Alpha Any Assigned Bidi_Control Bidi_C Bidi_Mirrored Bidi_M
Case_Ignorable CI Cased Changes_When_Casefolded CWCF Changes_When_Casemapped CWCM Changes_When_Lowercased CWL
Changes_When_NFKC_Casefolded CWKCF Changes_When_Titlecased CWT Changes_When_Uppercased CWU Dash
Default_Ignorable_Code_Point DI Deprecated Dep Diacritic Dia Emoji Emoji_Component EComp Emoji_Modifier EMod
Emoji_Modifier_Base EBase Emoji_Presentation EPres Extended_Pictographic ExtPict Extender Ext Grapheme_Base Gr_Base
Grapheme_Extend Gr_Ext Hex_Digit Hex IDS_Binary_Operator IDSB IDS_Trinary_Operator IDST ID_Continue IDC ID_Start IDS
Ideographic Ideo Join_Control Join_C Logical_Order_Exception LOE Lowercase Lower Math Noncharacter_Code_Point NChar
Pattern_Syntax Pat_Syn Pattern_White_Space Pat_WS Quotation_Mark QMark Radical Regional_Indicator RI
Sentence_Terminal STerm Soft_Dotted SD Terminal_Punctuation Term Unified_Ideograph UIdeo Uppercase Upper
Variation_Selector VS White_Space space XID_Continue XIDC XID_Start XIDS'''.split())


def _js_property(name):
    """A name in \\p{...} that JavaScript knows with the flag u, other than a general category."""
    head, eq, value = name.partition('=')
    if eq:
        return head in ('Script', 'sc', 'Script_Extensions', 'scx') and bool(value)
    return name in _JS_BINARY


def _other_property(name):
    """The code points of \\p{ASCII}, \\p{Any} and \\p{Assigned} (the properties that need no data). None for another
    name."""
    if name == 'ASCII':
        return [[0, 0x7F]]
    if name == 'Any':
        return [[0, 0x10FFFF]]
    if name == 'Assigned':
        unassigned = _category_ranges('Cn')
        out, at = [], 0
        for a, b in unassigned:
            if a > at:
                out.append([at, a - 1])
            at = max(at, b + 1)
        if at <= 0x10FFFF:
            out.append([at, 0x10FFFF])
        return out
    return None


def _class_body(ranges, negated=False):
    """Ranges of code points as the body of a character class ([...] without the brackets)."""
    if negated:
        out = []
        at = 0
        for a, b in ranges:
            if a > at:
                out.append([at, a - 1])
            at = max(at, b + 1)
        if at <= 0x10FFFF:
            out.append([at, 0x10FFFF])
        ranges = out
    return ''.join('\\U%08x' % a if a == b else '\\U%08x-\\U%08x' % (a, b) for a, b in ranges)


# The classes \d, \w and \s as the patterns of JavaScript (the engine) know them: ASCII digits, ASCII
# letters of words and the white space of JavaScript. In Python they take all of Unicode.
_DIGITS = '0123456789'
_HEX = '0123456789abcdefABCDEF'
_SHORT = {
    'd': [[0x30, 0x39]],
    'w': [[0x30, 0x39], [0x41, 0x5A], [0x5F, 0x5F], [0x61, 0x7A]],
    's': [[0x09, 0x0D], [0x20, 0x20], [0xA0, 0xA0], [0x1680, 0x1680], [0x2000, 0x200A], [0x2028, 0x2029],
          [0x202F, 0x202F], [0x205F, 0x205F], [0x3000, 0x3000], [0xFEFF, 0xFEFF]],
}
# With the flags i and u, \w of JavaScript also takes the two letters that fold to a letter of \w: long s and Kelvin.
_WORD_CI = [[0x30, 0x39], [0x41, 0x5A], [0x5F, 0x5F], [0x61, 0x7A], [0x17F, 0x17F], [0x212A, 0x212A]]
# The ends of lines of JavaScript, for '.', '^' and '$'. In Python only '\n' ends a line.
_LINE_END = '\\n\\r\\u2028\\u2029'
# The characters that JavaScript takes after '\' with the flag u, as the character itself.
_SYNTAX = '^$\\.*+?()[]{}|/'
_QUANTIFIER = _re.compile(r'\{\d+(,\d*)?\}')

# The flag i of JavaScript. With the flag u (the engine tries it first), two characters are the same when
# their simple case foldings (CaseFolding.txt, status C and S) are the same. str.casefold() gives the full
# folding; where that is more than one character, the simple folding is one of these, or the character itself.
# Without the flag u (the engine's fallback for a pattern that is not valid with u), two characters of one
# code unit are the same when their upper case letters are, and a letter above 127 does not become ASCII.
_FOLD_SIMPLE = {0x1E9E: 0xDF, 0x1FBC: 0x1FB3, 0x1FCC: 0x1FC3, 0x1FFC: 0x1FF3, 0x1FD3: 0x390, 0x1FE3: 0x3B0, 0xFB05: 0xFB06}
_FOLD_SIMPLE.update({b + k: b - 8 + k for b in (0x1F88, 0x1F98, 0x1FA8) for k in range(8)})
_CASE_GROUPS = {}


def _case_groups(unicode):
    """The characters that are the same with the flag i, as a map from a character to all of its group."""
    table = _CASE_GROUPS.get(unicode)
    if table is None:
        groups = {}
        for cp in range(0x110000 if unicode else 0x10000):
            if 0xD800 <= cp <= 0xDFFF:
                continue
            c = chr(cp)
            if unicode:
                f = c.casefold()
                if len(f) != 1:
                    f = chr(_FOLD_SIMPLE.get(cp, cp))
            else:
                f = c.upper()
                if len(f) != 1 or (cp >= 128 and ord(f) < 128):
                    f = c
            groups.setdefault(f, []).append(c)
        table = {}
        for g in groups.values():
            if len(g) > 1:
                members = ''.join(sorted(g))
                for c in members:
                    table[c] = members
        _CASE_GROUPS[unicode] = table
    return table


def _lit(ch, ci, unicode=True):
    """One character as a pattern; with the flag i, a class of the characters that are the same."""
    g = _case_groups(unicode).get(ch) if ci else None
    if g:
        return '[%s]' % ''.join('\\U%08x' % ord(c) for c in g)
    return _re.escape(ch)


def _ci_extra(body, unicode=True):
    """With the flag i, the characters to add to a class: those that are the same as a character of the
    class and are not in it. JavaScript matches a character when the class has one that is the same."""
    try:
        r = _re.compile('[%s]' % body)
    except Exception:
        return ''
    extra = []
    for g in set(_case_groups(unicode).values()):
        inside = [r.match(c) is not None for c in g]
        if any(inside) and not all(inside):
            extra.extend('\\U%08x' % ord(c) for c, x in zip(g, inside) if not x)
    return ''.join(sorted(extra))


def _js_space(ch):
    """True for a white space character of JavaScript (\\s in the engine)."""
    cp = ord(ch)
    return any(a <= cp <= b for a, b in _SHORT['s'])


def _from_xpath(pattern, free, dotall=False, multiline=False, ci=False, unicode=True):
    """A pattern in the XPath dialect of FEEL as a Python pattern that matches as the pattern of the engine
    (JavaScript) matches, also with the flag i (ci). None when the pattern is not valid.

    The engine gives JavaScript the pattern with the flag u. When JavaScript refuses it with u, the engine
    takes it without u, where \\p{L} is the text p{L} and the flag i compares upper case letters (unicode False).
    """
    # without the flag u, JavaScript matches the UTF-16 units of the text: an emoji is two characters (see _units)
    s = list(pattern if unicode else _units(pattern))
    st = {'i': 0, 'groups': 0, 'assert': False, 'nonu': False, 'quant': False, 'cib': False,
          'all': 0, 'inner': None, 'inner_lb': None, 'stale': set(), 'refs': set(), 'nums': {}, 'props': []}
    # 0: a group that does not capture, n: group n, '=': a lookahead, another text: a named group
    open_groups = []
    # for each open group: how many groups that capture (named too) were before it, and whether it captures
    spans = []
    closed = set()
    names = set(_re.findall(r'\(\?<([^=!>][^>]*)>', pattern))
    closed_names = set()
    word = '[%s]' % _class_body(_WORD_CI if ci and unicode else _SHORT['w'])

    def not_unicode():
        """A part that JavaScript refuses with the flag u."""
        st['nonu'] = True

    def make_class(body, negated):
        if not body:
            # [] matches nothing and [^] any character, as in JavaScript
            return '(?s:.)' if negated else '(?!)'
        extra = _ci_extra(body, unicode) if ci else ''
        if not extra:
            return '[%s%s]' % ('^' if negated else '', body)
        if negated:
            return '(?:(?![%s])[^%s])' % (extra, body)
        return '(?:[%s]|[%s])' % (body, extra)

    def repeats_at(k):
        """A repeat that can take a group more than once: *, +, {2}, {1,}, {0,3}; not ? or {0,1}."""
        if k >= len(s):
            return False
        if s[k] in '*+':
            return True
        m = _QUANTIFIER.match(''.join(s[k:k + 40])) if s[k] == '{' else None
        if m is None:
            return False
        low, comma, high = m.group(0)[1:-1].partition(',')
        return int(high or low) >= 2 if (high or not comma) else True

    def quantifier_at(k):
        return k < len(s) and (s[k] in '*+?' or (s[k] == '{' and _QUANTIFIER.match(''.join(s[k:k + 40])) is not None))

    def escape(in_class):
        i = st['i']
        if free and not in_class:
            while i + 1 < len(s) and _js_space(s[i + 1]):
                del s[i + 1]
        c = s[i + 1] if i + 1 < len(s) else None
        if c is None:
            return None
        if c in _DIGITS:
            if in_class or c == '0':
                return None
            n = int(c)
            i += 2
            while i < len(s) and s[i] in _DIGITS and (n * 10 + int(s[i])) in closed:
                n = n * 10 + int(s[i])
                i += 1
            st['i'] = i
            if n not in closed:
                return None
            # JavaScript: a group that did not take part in the match gives the empty text (Python fails)
            st['cib'] = st['cib'] or ci
            st['refs'].add(n)
            return '(?(%d)(?i:\\%d))' % (n, n) if ci else '(?(%d)\\%d)' % (n, n)
        if c in ('p', 'P'):
            if i + 2 >= len(s) or s[i + 2] != '{':
                return None
            try:
                end = s.index('}', i)
            except ValueError:
                return None
            prop = ''.join(s[i + 3:end])
            if free:
                prop = ''.join(ch for ch in prop if not _js_space(ch))
            if any(_js_space(ch) for ch in prop):
                return None
            st['i'] = end + 1
            if prop.startswith('Is'):
                block = _BLOCKS.get(prop[2:])
                if not block:
                    return None
                if in_class:
                    return block if c == 'p' else None
                return make_class(block, c == 'P')
            ranges = _category_ranges(prop) if unicode else None
            if ranges is None and unicode:
                ranges = _other_property(prop)
                if ranges is None and _js_property(prop):
                    # JavaScript knows it, Python has no data for it: the pattern is refused below (when JavaScript
                    # takes the pattern with the flag u)
                    st['props'].append('\\%s{%s}' % (c, prop))
                    ranges = []
            if ranges is None:
                # JavaScript refuses an unknown name with the flag u, and without it \p{Xy} is the text p{Xy}
                if unicode:
                    not_unicode()
                text = '%s{%s}' % (c, prop)
                return _re.escape(text) if in_class else ''.join(_lit(ch, ci, unicode) for ch in text)
            body = _class_body(ranges, c == 'P')
            return body if in_class else make_class(body, False)
        st['i'] = i + 2
        if c in ('i', 'c', 'I', 'C'):
            if unicode:
                letters = _class_body(_category_ranges('L'))
                chars = letters + '_:' if c in ('i', 'I') else letters + _class_body(_category_ranges('N')) + '._:\\-'
            else:
                # the engine writes \p{L} and \p{N} in the class: without the flag u, the characters p { L N }
                chars = _re.escape('p{L}_:' if c in ('i', 'I') else 'p{L}{N}._:-')
            if c in ('i', 'c'):
                return chars if in_class else make_class(chars, False)
            return None if in_class else make_class(chars, True)
        if c == '-':
            return '\\-' if in_class else '-'
        if c.lower() in _SHORT:
            ranges = _WORD_CI if ci and unicode and c.lower() == 'w' else _SHORT[c.lower()]
            body = _class_body(ranges, c.isupper())
            return body if in_class else make_class(body, False)
        if c in ('b', 'B'):
            if in_class:
                if c == 'b':
                    return '\\x08'
                if unicode:
                    not_unicode()
                return 'B'
            # a border of a word of ASCII letters (and long s and Kelvin with the flags i and u), as in JavaScript
            st['assert'] = True
            if c == 'b':
                return '(?:(?<=%s)(?!%s)|(?<!%s)(?=%s))' % (word, word, word, word)
            return '(?:(?<=%s)(?=%s)|(?<!%s)(?!%s))' % (word, word, word, word)
        if c == 'u' and unicode and i + 2 < len(s) and s[i + 2] == '{':
            # a code point, \u{1F600}
            end = ''.join(s).find('}', i + 3)
            digits = ''.join(s[i + 3:end]) if end > 0 else ''
            if digits and all(ch in _HEX for ch in digits) and int(digits, 16) <= 0x10FFFF:
                st['i'] = end + 1
                cp = int(digits, 16)
                return '\\U%08x' % cp if in_class else _lit(chr(cp), ci, unicode)
        if c == 'k' and names and not in_class:
            # a reference to a named group, \k<name>
            end = ''.join(s).find('>', i + 3) if i + 2 < len(s) and s[i + 2] == '<' else -1
            name = ''.join(s[i + 3:end]) if end > 0 else ''
            if name not in names:
                return None
            st['i'] = end + 1
            if name not in closed_names:
                # a group that is not matched yet: JavaScript matches the empty text
                return '(?:)'
            ref = '(?P=%s)' % name
            st['cib'] = st['cib'] or ci
            st['refs'].add(st['nums'].get(name))
            return '(?(%s)%s)' % (name, '(?i:%s)' % ref if ci else ref)
        if c in ('x', 'u'):
            n = 2 if c == 'x' else 4
            hexa = ''.join(s[i + 2:i + 2 + n])
            if len(hexa) == n and all(ch in _HEX for ch in hexa):
                st['i'] = i + 2 + n
                low = ''.join(s[i + 6:i + 12])
                if (c == 'u' and unicode and 0xD800 <= int(hexa, 16) <= 0xDBFF and _re.match(r'\\u[dD][c-fC-F][0-9a-fA-F]{2}\Z', low)):
                    # with the flag u, JavaScript reads \uD83D\uDE00 as one character
                    st['i'] = i + 12
                    cp = 0x10000 + ((int(hexa, 16) - 0xD800) << 10) + (int(low[2:], 16) - 0xDC00)
                    return '\\U%08x' % cp if in_class else _lit(chr(cp), ci, unicode)
                return '\\' + c + hexa if in_class else _lit(chr(int(hexa, 16)), ci, unicode)
        if c in 'fnrtv':
            return '\\' + c
        if c in _SYNTAX:
            return '\\' + c
        # JavaScript refuses another escaped character with the flag u (\A, \k, \@), and without it takes the
        # character itself.
        if unicode:
            not_unicode()
        return _re.escape(c) if in_class else _lit(c, ci, unicode)

    def char_class():
        st['i'] += 1
        body = ''
        negated = False
        if st['i'] < len(s) and s[st['i']] == '^':
            negated = True
            st['i'] += 1
        while True:
            if st['i'] >= len(s):
                return None
            c = s[st['i']]
            if c == ']':
                st['i'] += 1
                return make_class(body, negated)
            if c == '-' and st['i'] + 1 < len(s) and s[st['i'] + 1] == '[':
                st['i'] += 1
                away = char_class()
                if away is None or st['i'] >= len(s) or s[st['i']] != ']':
                    return None
                st['i'] += 1
                return '(?:(?!%s)%s)' % (away, make_class(body, negated))
            if c == '-' and body and st['i'] + 2 < len(s) and s[st['i'] + 1] == '\\' and s[st['i'] + 2] in 'dDwWsS':
                # a range to a class such as \d: JavaScript refuses it with the flag u; without it, '-' is the character
                if unicode:
                    not_unicode()
                body += '\\-'
                st['i'] += 1
                continue
            if c == '\\':
                short = st['i'] + 1 < len(s) and s[st['i'] + 1] in 'dDwWsS'
                e = escape(True)
                if e is None:
                    return None
                body += e
                # a range from a class such as \d: the same
                if short and st['i'] + 1 < len(s) and s[st['i']] == '-' and s[st['i'] + 1] not in (']', '['):
                    if unicode:
                        not_unicode()
                    body += '\\-'
                    st['i'] += 1
            else:
                body += '\\[' if c == '[' else '\\' + c if c in '&~|' else c
                st['i'] += 1

    out = ''
    while st['i'] < len(s):
        c = s[st['i']]
        if free and _js_space(c):
            st['i'] += 1
            continue
        # JavaScript forgets the text of a group inside a repeated group at each repeat; Python keeps the text of an
        # earlier repeat. Such groups are marked, so that a use of their text can be refused.
        inner, st['inner'] = st['inner'], None
        if inner and repeats_at(st['i']):
            st['stale'] |= inner
        # JavaScript reads a look-behind from right to left: of a repeated group inside it, the text of the first
        # repeat stays, in Python the text of the last. These groups are marked too.
        inner_lb, st['inner_lb'] = st['inner_lb'], None
        if inner_lb and repeats_at(st['i']):
            st['stale'] |= inner_lb
        if st['assert']:
            # JavaScript does not repeat ^, $, \b and \B
            st['assert'] = False
            if quantifier_at(st['i']):
                return None
        quant, st['quant'] = st['quant'], False
        if quantifier_at(st['i']):
            # a repeat after a repeat: only '?' (as few as possible); Python takes a+ and a{2}+ too, JavaScript does not
            if quant == 'lazy' or (quant and s[st['i']] != '?'):
                return None
            st['quant'] = 'lazy' if quant else True
        if c == '\\':
            e = escape(False)
            if e is None:
                return None
            out += e
        elif c == '[':
            k = char_class()
            if k is None:
                return None
            out += k
        elif c == '.':
            out += '(?s:.)' if dotall else '[^%s]' % _LINE_END
            st['i'] += 1
        elif c == '^':
            out += '(?<![^%s])' % _LINE_END if multiline else '\\A'
            st['i'] += 1
            st['assert'] = True
        elif c == '$':
            out += '(?![^%s])' % _LINE_END if multiline else '\\Z'
            st['i'] += 1
            st['assert'] = True
        elif c == '{':
            m = _QUANTIFIER.match(''.join(s[st['i']:st['i'] + 40]))
            if m is None:
                # not a count: JavaScript refuses it with the flag u; without it, the character '{'
                if unicode:
                    not_unicode()
                out += '\\{'
                st['i'] += 1
            else:
                out += m.group(0)
                st['i'] += len(m.group(0))
        elif c in '}]':
            if unicode:
                not_unicode()
            out += '\\' + c
            st['i'] += 1
        elif c == '(':
            ahead = ''.join(s[st['i'] + 1:st['i'] + 4])
            capturing = not ahead.startswith('?') or (ahead[:2] == '?<' and ahead[2:3] not in ('=', '!', ''))
            spans.append((st['all'], capturing))
            if capturing:
                st['all'] += 1
            if st['i'] + 1 < len(s) and s[st['i'] + 1] == '?':
                nxt = ''.join(s[st['i'] + 2:st['i'] + 4])
                if nxt[:1] in ('=', '!'):
                    open_groups.append('=')
                elif nxt[:1] not in (':', '<') or nxt in ('<',):
                    # JavaScript knows (?: (?= (?! (?<= (?<! and (?<name> only
                    return None
                elif nxt[:1] == '<' and nxt[1:2] not in ('=', '!', ''):
                    # a named group of JavaScript, (?<name>...)
                    end = ''.join(s).find('>', st['i'] + 3)
                    if end < 0:
                        return None
                    name = ''.join(s[st['i'] + 3:end])
                    st['nums'][name] = st['all']
                    open_groups.append(name)
                    out += '(?P<%s>' % name
                    st['i'] = end + 1
                    continue
                else:
                    # a look-behind keeps where it starts in the Python pattern; other groups that do not capture: 0
                    open_groups.append(('lb', len(out), nxt[1]) if nxt in ('<=', '<!') else 0)
            else:
                st['groups'] += 1
                open_groups.append(st['groups'])
            out += c
            st['i'] += 1
        elif c == ')':
            g = open_groups.pop() if open_groups else 0
            # the groups that capture inside this group: a repeat right after it makes them "stale" groups
            base, capturing = spans.pop() if spans else (st['all'], False)
            st['inner'] = set(range(base + (2 if capturing else 1), st['all'] + 1))
            # inside a look-behind (the nearest look-around), the group itself too
            around = next((x for x in reversed(open_groups) if x == '=' or isinstance(x, tuple)), None)
            st['inner_lb'] = set(range(base + 1, st['all'] + 1)) if isinstance(around, tuple) and around[2] == '=' else None
            if isinstance(g, tuple):
                # JavaScript never repeats a look-behind
                st['assert'] = True
                # JavaScript takes a look-behind whose choices have other lengths, (?<=ab|c); Python needs one length.
                # One look-behind per choice is the same test.
                choices = _top_choices(out[g[1] + 4:])
                if len(choices) > 1:
                    if g[2] == '=':
                        out = out[:g[1]] + '(?:%s)' % '|'.join('(?<=%s)' % x for x in choices)
                    else:
                        out = out[:g[1]] + ''.join('(?<!%s)' % x for x in choices)
                    st['i'] += 1
                    continue
            elif g == '=':
                # JavaScript repeats a lookahead only without the flag u
                if unicode and quantifier_at(st['i'] + 1):
                    not_unicode()
            elif isinstance(g, str):
                closed_names.add(g)
            elif g:
                closed.add(g)
            out += c
            st['i'] += 1
        else:
            # a letter with the flag i: all the letters that are the same
            out += _lit(c, True, unicode) if ci and _case_groups(unicode).get(c) else c
            st['i'] += 1
    if st['nonu']:
        return _from_xpath(pattern, free, dotall, multiline, ci, False)
    if st['props']:
        raise _RegexLimit('the pattern "%s" has the Unicode property %s, which the Python target cannot run: Python has no '
                          'data of the scripts and of the binary properties of Unicode (other than ASCII, Any and '
                          'Assigned).' % (pattern, st['props'][0]))
    if st['refs'] & st['stale']:
        raise _RegexLimit('the pattern "%s" has a back reference to a group inside a repeated group (or to a repeated '
                          'group inside a look-behind): JavaScript and Python keep other texts of such a group (JavaScript '
                          'forgets the text at each repeat and reads a look-behind from right to left), so the Python '
                          'target cannot run it.' % pattern)
    # marks (comments of the pattern) for _regexp and replace: no flag u (match the UTF-16 units), the stale groups,
    # a back reference with the flag i
    return (('' if unicode else '(?#nu)') + out + ('(?#st:%s)' % ','.join(str(n) for n in sorted(st['stale'])) if st['stale'] else '')
            + ('(?#cib%s)' % ('u' if unicode else '') if st['cib'] else ''))


def _top_choices(p):
    """The choices (a|b) of a Python pattern that are not inside a group or a class."""
    parts, depth, in_class, start, i = [], 0, False, 0, 0
    while i < len(p):
        c = p[i]
        if c == '\\':
            i += 2
            continue
        if in_class:
            in_class = c != ']'
        elif c == '[':
            in_class = True
        elif c == '(':
            depth += 1
        elif c == ')':
            depth -= 1
        elif c == '|' and depth == 0:
            parts.append(p[start:i])
            start = i + 1
        i += 1
    parts.append(p[start:])
    return parts


_REGEXPS = {}
_STALE = _re.compile(r'\(\?#st:([0-9,]+)\)')


class _RegexLimit(Exception):
    """A pattern that JavaScript runs and the re module of Python cannot run in the same way."""


def _stale_groups(r):
    """The groups of a compiled pattern that are inside a repeated group, or repeated inside a look-behind (see
    _from_xpath)."""
    m = _STALE.search(r.pattern)
    return set(int(n) for n in m.group(1).split(',')) if m else set()


def _regexp(rt, name, pattern, flags, text=None):
    # The flag i is not the flag of Python: the pattern itself takes the case folding of JavaScript.
    key = (pattern, flags)
    if key not in _REGEXPS:
        if len(_REGEXPS) > 500:
            _REGEXPS.clear()
        _REGEXPS[key] = _compile_regexp(pattern, flags)
    r = _REGEXPS[key]
    if isinstance(r, str):
        return _bad(rt, name, r)
    if isinstance(flags, str) and 'i' in flags:
        # the flag i takes the case letters of Python: no result when they are not those of the engine
        odd = _unicode_odd(pattern + (text or ''))
        if odd is not None:
            return _bad(rt, name, '%s, and the pattern "%s" has the flag i; the Python target cannot run it.'
                        % (_unicode_problem(odd), pattern))
    if text is not None and r.pattern.endswith(('(?#cib)', '(?#cibu)')):
        # With the flag i, Python compares the letters of a back reference by their lower case, JavaScript by case
        # folding. For a few letters (long s, dotted I, final sigma, ...) these differ: no result, not another one.
        odd = _backref_odd(r.pattern.endswith('(?#cibu)'))
        letters = set(text)
        for ch in sorted(letters):
            other = odd.get(ch)
            if other and not other.isdisjoint(letters):
                return _bad(rt, name, 'the pattern "%s" has a back reference with the flag i, and the text has the letters '
                            '"%s" and "%s", which Python compares in another way than the engine; the Python target '
                            'cannot run it.' % (pattern, ch, min(other & letters)))
    return r


_BACKREF_ODD = {}


def _backref_odd(unicode):
    """For each letter, the letters that a back reference with the flag i takes as the same in Python (simple lower
    case) but not in JavaScript (case folding with the flag u, upper case without it), or the other way round: dotted
    I and i, long s and s, final sigma and sigma, ..."""
    odd = _BACKREF_ODD.get(unicode)
    if odd is None:
        try:
            from _sre import unicode_tolower as low
        except ImportError:  # not CPython
            def low(cp):
                t = chr(cp).lower()
                return ord(t) if len(t) == 1 else cp
        lower = {}
        for cp in range(0x110000):
            if 0xD800 <= cp <= 0xDFFF:
                continue
            k = low(cp)
            if k != cp:
                lower.setdefault(k, set()).add(chr(cp))
        for k, members in lower.items():
            if low(k) == k:
                members.add(chr(k))
        groups = _case_groups(unicode)
        odd = {}
        for c in set(groups) | set(ch for m in lower.values() for ch in m):
            differ = set(groups.get(c, c)) ^ (lower.get(low(ord(c)), set()) | set([c]))
            if differ:
                odd[c] = frozenset(differ)
        _BACKREF_ODD[unicode] = odd
    return odd


def _compile_regexp(pattern, flags):
    """The compiled pattern, or the text of the problem."""
    free = dotall = multiline = ci = False
    if isinstance(flags, str):
        for c in flags:
            if c == 'i':
                ci = True
            elif c == 's':
                dotall = True
            elif c == 'm':
                multiline = True
            elif c == 'x':
                free = True
            elif c != 'q':
                return 'the flag "%s" is not known. Use i, s, m or x.' % c
        # the engine gives i, s and m to RegExp of JavaScript, which refuses a flag two times
        if any(flags.count(c) > 1 for c in 'ism'):
            return 'the pattern "%s" is not a valid regular expression.' % pattern
    if isinstance(flags, str) and 'q' in flags:
        p = ''.join(_lit(ch, ci) for ch in pattern)
    else:
        try:
            p = _from_xpath(pattern, free, dotall, multiline, ci)
        except _RegexLimit as e:
            return str(e)
    try:
        if p is not None:
            return _re.compile(p)
    except Exception as e:
        # JavaScript takes a look-behind of any length (?<=a+) and a back reference inside it; Python does not.
        if 'look-behind' in str(e) or 'lookbehind' in str(e):
            return ('the pattern "%s" has a look-behind that the Python target cannot run: its length can vary (such as '
                    '(?<=a+)) or it has a back reference inside.' % pattern)
    return 'the pattern "%s" is not a valid regular expression.' % pattern


def _to_date(v):
    if isinstance(v, FDate):
        return v
    if isinstance(v, FDateTime):
        return FDate(v.year, v.month, v.day)
    return None


_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']


def _weekday(d):
    return ((days_from_civil(d.year, d.month, d.day) + 3) % 7) + 1


def _week_of_year(d):
    days = days_from_civil(d.year, d.month, d.day)
    thursday = days - (_weekday(d) - 1) + 3
    y = civil_from_days(thursday)[0]
    return (thursday - days_from_civil(y, 1, 1)) // 7 + 1


class _Incomparable(Exception):
    pass


def _range_fn(name, test):
    def run(a, rt, names=None):
        if len(a) < 2 or a[0] is None or a[1] is None:
            return None

        def cmp(x, y):
            c = feel_compare(x, y)
            if c is None:
                raise _Incomparable()
            return c
        try:
            r = test(a[0], a[1], lambda x, y: cmp(x, y) < 0, lambda x, y: cmp(x, y) == 0)
        except _Incomparable:
            return _bad(rt, name, 'cannot compare %s with %s.' % (describe_value(a[0]), describe_value(a[1])))
        if r is None:
            return _bad(rt, name, 'cannot be used on %s and %s.' % (describe_value(a[0]), describe_value(a[1])))
        return r
    return run


def _R(v):
    return isinstance(v, FRange)


def _before(a, b, lt, eq):
    if _R(a) and _R(b):
        return lt(a.high, b.low) or (eq(a.high, b.low) and (not a.hi or not b.li))
    if _R(a):
        return lt(a.high, b) or (eq(a.high, b) and not a.hi)
    if _R(b):
        return lt(a, b.low) or (eq(a, b.low) and not b.li)
    return lt(a, b)


def _flip(fn):
    return lambda a, b, lt, eq: fn(b, a, lt, eq)


def _meets(a, b, lt, eq):
    return (a.hi and b.li and eq(a.high, b.low)) if _R(a) and _R(b) else None


def _overlaps_before(a, b, lt, eq):
    if not (_R(a) and _R(b)):
        return None
    return ((lt(a.low, b.low) or (eq(a.low, b.low) and a.li and not b.li)) and
            (lt(b.low, a.high) or (eq(a.high, b.low) and a.hi and b.li)) and
            (lt(a.high, b.high) or (eq(a.high, b.high) and (not a.hi or b.hi))))


def _overlaps(a, b, lt, eq):
    if not (_R(a) and _R(b)):
        return None
    return ((lt(b.low, a.high) or (eq(a.high, b.low) and a.hi and b.li)) and
            (lt(a.low, b.high) or (eq(a.low, b.high) and a.li and b.hi)))


def _finishes(a, b, lt, eq):
    if not _R(b):
        return None
    if not _R(a):
        return b.hi and eq(a, b.high)
    return a.hi == b.hi and eq(a.high, b.high) and (lt(b.low, a.low) or (eq(a.low, b.low) and (not a.li or b.li)))


def _includes(a, b, lt, eq):
    if not _R(a):
        return None
    if not _R(b):
        return range_includes(a, b) is True
    return ((lt(a.low, b.low) or (eq(a.low, b.low) and (a.li or not b.li))) and
            (lt(b.high, a.high) or (eq(a.high, b.high) and (a.hi or not b.hi))))


def _starts(a, b, lt, eq):
    if not _R(b):
        return None
    if not _R(a):
        return b.li and eq(a, b.low)
    return a.li == b.li and eq(a.low, b.low) and (lt(a.high, b.high) or (eq(a.high, b.high) and (not a.hi or b.hi)))


def _coincides(a, b, lt, eq):
    return (feel_equals(a, b) is True) if _R(a) == _R(b) else None


def _extreme(name, a, rt, sign):
    items = _list_arg(a)
    if not items:
        return None
    best = items[0]
    for v in items:
        if v is None:
            return _bad(rt, name, 'one item of the list is null.')
        c = feel_compare(v, best)
        if c is None:
            return _bad(rt, name, 'cannot compare %s with %s.' % (describe_value(v), describe_value(best)))
        if c * sign > 0:
            best = v
    return best


def _all_any(items, want):
    saw_other = False
    for v in items:
        if v is (not want):
            return not want
        if v is not want:
            saw_other = True
    return None if saw_other else want


def _distinct(items):
    out = []
    for v in items:
        if not any(feel_equals(x, v) is True for x in out):
            out.append(v)
    return out


def _parity(name, a, rt, want):
    v = a[0] if a else None
    if v is None:
        return None
    if not is_num(v) or not is_int(v):
        return _bad(rt, name, 'needs a whole number, but got %s.' % describe_value(v))
    return int(v.copy_abs()) % 2 == want


def _b_date(a, rt, names=None):
    if len(a) >= 3:
        if a[0] is None or a[1] is None or a[2] is None:
            return None
        if not all(is_int(x) for x in a[:3]) or not valid_date(int(a[0]), int(a[1]), int(a[2])) or abs(a[0]) > 999999999:
            return _bad(rt, 'date', '%s is not a valid year, month and day.' % ', '.join(fmt(x) for x in a))
        return FDate(int(a[0]), int(a[1]), int(a[2]))
    v = a[0] if a else None
    if v is None:
        return None
    if isinstance(v, str):
        return parse_date(v) or _bad(rt, 'date', '"%s" is not a valid date. Write it as "2026-01-31".' % v)
    return _to_date(v) or _bad(rt, 'date', 'cannot make a date from %s.' % describe_value(v))


def _b_time(a, rt, names=None):
    if len(a) >= 3:
        if a[0] is None or a[1] is None or a[2] is None:
            return None
        off = a[3] if len(a) > 3 else None
        if not is_int(a[0]) or not is_int(a[1]) or not _js_number(a[2]) or not (0 <= a[0] <= 23) or not (0 <= a[1] <= 59) or not (0 <= a[2] < 60) or (off is not None and not isinstance(off, FDT)):
            return _bad(rt, 'time', '%s is not a valid hour, minute, second and offset.' % ', '.join(fmt(x) for x in a))
        return FTime(int(a[0]), int(a[1]), a[2], off.seconds if off else None)
    v = a[0] if a else None
    if v is None:
        return None
    if isinstance(v, str):
        return parse_time(v) or _bad(rt, 'time', '"%s" is not a valid time. Write it as "13:45:00".' % v)
    if isinstance(v, FTime):
        return v
    if isinstance(v, FDateTime):
        return FTime(v.hour, v.minute, v.second, v.offset, v.zone)
    if isinstance(v, FDate):
        return FTime(0, 0, _D0, 0)
    return _bad(rt, 'time', 'cannot make a time from %s.' % describe_value(v))


def _b_datetime(a, rt, names=None):
    if len(a) >= 2:
        d = _to_date(a[0])
        t = a[1]
        if a[0] is None or t is None:
            return None
        if not d or not isinstance(t, FTime):
            return _bad(rt, 'date and time', 'needs a date and a time, but got %s and %s.' % (describe_value(a[0]), describe_value(t)))
        return FDateTime(d.year, d.month, d.day, t.hour, t.minute, t.second, t.offset, t.zone)
    v = a[0] if a else None
    if v is None:
        return None
    if isinstance(v, str):
        return parse_datetime(v) or _bad(rt, 'date and time', '"%s" is not a valid date and time. Write it as "2026-01-31T13:45:00".' % v)
    if isinstance(v, FDateTime):
        return v
    if isinstance(v, FDate):
        return FDateTime(v.year, v.month, v.day)
    return _bad(rt, 'date and time', 'cannot make a date and time from %s.' % describe_value(v))


def _b_duration(a, rt, names=None):
    v = a[0] if a else None
    if v is None:
        return None
    if isinstance(v, (FYM, FDT)):
        return v
    if not isinstance(v, str):
        return _bad(rt, 'duration', 'needs a text such as "P1D" or "P2Y6M", but got %s.' % describe_value(v))
    return parse_duration(v) or _bad(rt, 'duration', '"%s" is not a valid duration. Write it as "P1DT2H" (days and time) or "P2Y6M" (years and months).' % v)


def _ym_between(a, rt):
    f, t = a[0], a[1]
    months = (t.year - f.year) * 12 + (t.month - f.month)
    cmp = t.day - f.day
    if months > 0 and cmp < 0:
        months -= 1
    elif months < 0 and cmp > 0:
        months += 1
    return FYM(months)


def _b_number(a, rt, names=None):
    v = a[0] if a else None
    if v is None:
        return None
    group = a[1] if len(a) > 1 else None
    dec = a[2] if len(a) > 2 else None
    if group is not None and (not isinstance(group, str) or group not in ('', ' ', ',', '.')):
        return _bad(rt, 'number', 'the grouping separator must be a space, a comma or a period, but it is %s.' % describe_value(group))
    if dec is not None and (not isinstance(dec, str) or dec not in ('.', ',')):
        return _bad(rt, 'number', 'the decimal separator must be a period or a comma, but it is %s.' % describe_value(dec))
    if group is not None and group == dec:
        return _bad(rt, 'number', 'the grouping separator and the decimal separator must be different.')
    if is_num(v):
        return v
    if not isinstance(v, str):
        return _bad(rt, 'number', 'cannot make a number from %s.' % describe_value(v))
    s = _js_trim(v)
    if isinstance(group, str) and group != '':
        s = s.replace(group, '')
    if isinstance(dec, str) and dec != '.':
        s = s.replace(dec, '.', 1)
    if not _NUMBER_TEXT.match(s):
        return _bad(rt, 'number', '"%s" is not a number.' % v)
    # As the engine: a number out of range gives null with no problem.
    return num_parse(s)


_NUMBER_TEXT = _re.compile(r'[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\Z')


def _js_trim(s):
    """The text without white space at the start and end, as trim() of JavaScript."""
    i, j = 0, len(s)
    while i < j and _js_space(s[i]):
        i += 1
    while j > i and _js_space(s[j - 1]):
        j -= 1
    return s[i:j]


def _b_context(a, rt, names=None):
    items = a[0] if a else None
    if items is None:
        return None
    out = {}
    for e in (items if isinstance(items, list) else [items]):
        if not isinstance(e, dict) or not isinstance(e.get('key'), str) or 'value' not in e:
            return _bad(rt, 'context', 'each entry must be a context with "key" and "value".')
        if e['key'] in out:
            return _bad(rt, 'context', 'the key "%s" is there two times.' % e['key'])
        out[e['key']] = e['value']
    return out


def _units(s):
    """The text with one character for each UTF-16 unit, as JavaScript searches a text (half of a surrogate
    pair can match)."""
    if all(ord(c) <= 0xFFFF for c in s):
        return s
    b = s.encode('utf-16-le', 'surrogatepass')
    return ''.join(chr(b[i] | b[i + 1] << 8) for i in range(0, len(b), 2))


def _substring_before(a, rt):
    s, t = _units(a[0]), _units(a[1])
    i = s.find(t)
    return '' if i < 0 else _utf16(s[:i])


def _substring_after(a, rt):
    s, t = _units(a[0]), _units(a[1])
    i = s.find(t)
    return '' if i < 0 else _utf16(s[i + len(t):])


def _substring(a, rt):
    c = a[0]
    start = int(a[1])
    if start == 0:
        return _bad(rt, 'substring', 'the start position cannot be 0. Positions start at 1.')
    frm = start - 1 if start > 0 else max(0, len(c) + start)
    ln = a[2] if len(a) > 2 else None
    if ln is not None and ln < 0:
        return _bad(rt, 'substring', 'the length cannot be negative.')
    return c[frm:] if ln is None else c[frm:frm + int(ln)]


def _b_replace(a, rt):
    r = _regexp(rt, 'replace', a[1], a[3] if len(a) > 3 else None, a[0])
    if r is None:
        return None
    # XPath writes the whole match as $0, JavaScript as $&
    template = a[2].replace('$0', '$&')
    # As JavaScript replaces all: after an empty match the next search starts one character later.
    # (Python's sub can also match a text that starts where an empty match was.)
    text = _units(a[0]) if _no_u(r) else a[0]
    out = []
    last = pos = 0
    stale = _stale_groups(r)
    while pos <= len(text):
        m = r.search(text, pos)
        if m is None:
            break
        out.append(text[last:m.start()])
        try:
            out.append(_substitute(template, m, stale))
        except _RegexLimit:
            return _bad(rt, 'replace', 'the pattern "%s" has a group inside a repeated group (or a repeated group '
                        'inside a look-behind), and the replacement uses its text: JavaScript and Python keep other '
                        'texts of such a group, so the Python target cannot run it.' % a[1])
        last = m.end()
        pos = m.end() + 1 if m.end() == m.start() else m.end()
    out.append(text[last:])
    return _utf16(''.join(out))


def _substitute(template, m, stale=()):
    """The text for one match, as String.prototype.replace of JavaScript makes it ($1, $12, $$, $&, $`, $' and
    $<name>)."""
    out = []
    groups = m.re.groups
    names = m.re.groupindex
    i = 0
    while i < len(template):
        c = template[i]
        d = template[i + 1] if i + 1 < len(template) else ''
        if c != '$' or not d:
            out.append(c)
            i += 1
        elif d == '$':
            out.append('$')
            i += 2
        elif d == '&':
            out.append(m.group(0))
            i += 2
        elif d == '`':
            out.append(m.string[:m.start()])
            i += 2
        elif d == "'":
            out.append(m.string[m.end():])
            i += 2
        elif d == '<' and names:
            # a named group: its text, or nothing for a group that did not match or a name that is not a group;
            # with no '>' after it, the text $<
            end = template.find('>', i + 2)
            if end < 0:
                out.append('$<')
                i += 2
            else:
                index = names.get(template[i + 2:end])
                if index in stale:
                    raise _RegexLimit()
                out.append((m.group(index) or '') if index else '')
                i = end + 1
        elif d in '0123456789':
            count = 2 if i + 2 < len(template) and template[i + 2] in '0123456789' else 1
            index = int(template[i + 1:i + 1 + count])
            if index > groups and count == 2:
                count, index = 1, int(d)
            if 1 <= index <= groups and index in stale:
                raise _RegexLimit()
            out.append((m.group(index) or '') if 1 <= index <= groups else template[i:i + 1 + count])
            i += 1 + count
        else:
            out.append('$')
            i += 1
    return ''.join(out)


def _no_u(r):
    """A pattern that JavaScript runs without the flag u: it matches the UTF-16 units of the text."""
    return r.pattern.startswith('(?#nu)')


def _b_matches(a, rt):
    r = _regexp(rt, 'matches', a[1], a[2] if len(a) > 2 else None, a[0])
    return (r.search(_units(a[0]) if _no_u(r) else a[0]) is not None) if r is not None else None


def _b_split(a, rt):
    r = _regexp(rt, 'split', a[1], None)
    if r is None:
        return None
    if _stale_groups(r) and r.search(_units(a[0]) if _no_u(r) else a[0]) is not None:
        return _bad(rt, 'split', 'the pattern "%s" has a group inside a repeated group (or a repeated group inside a '
                    'look-behind): JavaScript and Python keep other texts of such a group, so the Python target cannot '
                    'give the parts of split.' % a[1])
    if _no_u(r):
        return [_utf16(x) if isinstance(x, str) else x for x in _split(r, _units(a[0]))]
    return _split(r, a[0])


def _split(r, s):
    """Splits as String.prototype.split of JavaScript (the engine): split(\"abc\", \"\") is [\"a\", \"b\", \"c\"]."""
    if not s:
        return [] if r.match(s) is not None else ['']
    out = []
    p = q = 0
    while q < len(s):
        m = r.match(s, q)
        if m is None or m.end() == p:
            q += 1
            continue
        out.append(s[p:q])
        out.extend(m.groups())
        p = q = m.end()
    out.append(s[p:])
    return out


def _string_join(a, rt):
    items = [x for x in a[0] if x is not None]
    if not all(isinstance(x, str) for x in items):
        return _bad(rt, 'string join', 'all items of the list must be text.')
    sep = a[1] if len(a) > 1 and a[1] is not None else ''
    pre = a[2] if len(a) > 2 and a[2] is not None else ''
    post = a[3] if len(a) > 3 and a[3] is not None else ''
    return _utf16(pre + sep.join(items) + post)


def _b_sum(a, rt, names=None):
    n = _numbers('sum', a, rt)
    return None if not n else _fold(n, _D0, '+')


def _b_mean(a, rt, names=None):
    n = _numbers('mean', a, rt)
    if not n:
        return None
    total = _fold(n, _D0, '+')
    return None if total is None else _num_op('/', total, Decimal(len(n)))


def _b_product(a, rt, names=None):
    n = _numbers('product', a, rt)
    return None if not n else _fold(n, _D1, '*')


def _b_median(a, rt, names=None):
    n = _numbers('median', a, rt)
    if not n:
        return None
    s = sorted(n)
    mid = len(s) // 2
    if len(s) % 2:
        return s[mid]
    total = _num_op('+', s[mid - 1], s[mid])
    return None if total is None else _num_op('/', total, Decimal(2))


def _b_stddev(a, rt, names=None):
    n = _numbers('stddev', a, rt)
    if n is None:
        return None
    if len(n) < 2:
        return _bad(rt, 'stddev', 'needs two numbers or more.')
    # The mean and the squared distances are calculated on the exact values. Only the square root at the end is binary.
    total = _fold(n, _D0, '+')
    mean = None if total is None else _num_op('/', total, Decimal(len(n)))
    if mean is None:
        return None
    squares = _D0
    distances = []
    for x in n:
        d = _num_op('-', x, mean)
        if d is not None:
            distances.append(abs(float(d)))
        sq = None if d is None else _num_op('*', d, d)
        squares = None if squares is None or sq is None else _num_op('+', squares, sq)
    variance = None if squares is None else _num_op('/', squares, Decimal(len(n) - 1))
    v = float('nan') if variance is None else float(variance)
    if 1e-280 < v < 1e280:
        return _float15(_math.sqrt(v))
    # The squares do not fit a binary number, but the result may: calculate with the distances divided by the largest one.
    largest = max(distances) if distances else float('-inf')
    if len(distances) != len(n) or largest in (float('inf'), float('-inf')):
        return _bad(rt, 'stddev', 'the numbers are too large or too small for this function.')
    if largest == 0:
        return _D0 if all(x == mean for x in n) else _bad(rt, 'stddev', 'the numbers are too large or too small for this function.')
    scaled = 0.0
    for d in distances:
        scaled += (d / largest) * (d / largest)
    result = largest * _math.sqrt(scaled / (len(n) - 1))
    if result in (float('inf'), float('-inf')):
        return _bad(rt, 'stddev', 'the result is too large for a number.')
    return _float15(result)


def _b_mode(a, rt, names=None):
    if not a:
        return _bad(rt, 'mode', 'needs a list or one or more numbers.')
    n = _numbers('mode', a, rt)
    if n is None:
        return None
    groups = []
    for x in sorted(n):
        if groups and groups[-1][0] == x:
            groups[-1][1] += 1
        else:
            groups.append([x, 1])
    top = max([0] + [g[1] for g in groups])
    return [g[0] for g in groups if g[1] == top]


def _sublist(a, rt):
    items = a[0]
    start = int(a[1])
    if start == 0 or abs(start) > len(items):
        return _bad(rt, 'sublist', 'the start position %s is outside the list (%d items).' % (_js_str(float(start)), len(items)))
    frm = start - 1 if start > 0 else len(items) + start
    ln = a[2] if len(a) > 2 else None
    return items[frm:] if ln is None else items[frm:frm + int(ln)]


def _b_append(a, rt, names=None):
    if not a:
        # as the engine: no list is a list of one item that has no value
        return [None]
    if a[0] is None:
        return None
    return (list(a[0]) if isinstance(a[0], list) else [a[0]]) + list(a[1:])


def _b_concatenate(a, rt, names=None):
    out = []
    for l in a:
        if l is None:
            return None
        if isinstance(l, list):
            out.extend(l)
        else:
            out.append(l)
    return out


def _insert_before(a, rt):
    items, pos = a[0], int(a[1])
    if pos == 0 or abs(pos) > len(items):
        return _bad(rt, 'insert before', 'the position %s is outside the list (%d items).' % (_js_str(float(pos)), len(items)))
    i = pos - 1 if pos > 0 else len(items) + pos
    return items[:i] + [a[2] if len(a) > 2 else None] + items[i:]


def _remove(a, rt):
    items, pos = a[0], int(a[1])
    if pos == 0 or abs(pos) > len(items):
        return _bad(rt, 'remove', 'the position %s is outside the list (%d items).' % (_js_str(float(pos)), len(items)))
    i = pos - 1 if pos > 0 else len(items) + pos
    return items[:i] + items[i + 1:]


def _b_list_replace(a, rt, names=None):
    first = a[0] if a else None
    where = a[1] if len(a) > 1 else None
    if first is None or where is None:
        return None
    new = a[2] if len(a) > 2 else None
    items = first if isinstance(first, list) else [first]
    if isinstance(where, FFunc):
        if len(where.params) != 2:
            return _bad(rt, 'list replace', 'the match function must have 2 parameters (the item and the new item), but it has %d.' % len(where.params))
        out = []
        for item in items:
            hit = where.invoke([item, new])
            if not isinstance(hit, bool):
                return _bad(rt, 'list replace', 'the match function must give true or false, but it gave %s.' % describe_value(hit))
            out.append(new if hit else item)
        return out
    if not is_num(where):
        return _bad(rt, 'list replace', 'the position must be a number or a function, but it is %s.' % describe_value(where))
    # as the engine: Math.trunc of the binary number (1.9999999999999999 is 2, 1e6000 is outside)
    f = float(where)
    at = int(_math.trunc(f)) if _math.isfinite(f) else None
    if at is None or at == 0 or abs(at) > len(items):
        return _bad(rt, 'list replace', 'the position %s is outside the list (%d items).' % (fmt(where), len(items)))
    i = at - 1 if at > 0 else len(items) + at
    return [new if n == i else item for n, item in enumerate(items)]


def _flatten(a, rt):
    out = []

    def walk(l):
        for x in l:
            if isinstance(x, list):
                walk(x)
            else:
                out.append(x)
    walk(a[0])
    return out


_MIN_GALLOP = 7


def _js_sort(a, compare):
    """Sorts the list a in place as Array.prototype.sort of JavaScript (the TimSort of V8, which the engine runs): the
    same calls of compare(x, y) in the same order, so a function that compares (a BKM) gives the same calls, and a
    function that is not consistent gives the same list. compare gives a number: below 0 when x comes first."""
    n = len(a)
    if n < 2:
        return a
    runs = []
    state = {'min_gallop': _MIN_GALLOP}

    def binary_insertion(low, start, high):
        if low == start:
            start += 1
        while start < high:
            left, right = low, start
            pivot = a[right]
            while left < right:
                mid = left + ((right - left) >> 1)
                if compare(pivot, a[mid]) < 0:
                    right = mid
                else:
                    left = mid + 1
            for p in range(start, left, -1):
                a[p] = a[p - 1]
            a[left] = pivot
            start += 1

    def count_and_make_run(low_arg, high):
        low = low_arg + 1
        if low == high:
            return 1
        length = 2
        previous = a[low]
        descending = compare(previous, a[low - 1]) < 0
        for i in range(low + 1, high):
            order = compare(a[i], previous)
            if (order >= 0) if descending else (order < 0):
                break
            previous = a[i]
            length += 1
        if descending:
            a[low_arg:low_arg + length] = a[low_arg:low_arg + length][::-1]
        return length

    def gallop_left(arr, key, base, length, hint):
        last, ofs = 0, 1
        if compare(arr[base + hint], key) < 0:
            most = length - hint
            while ofs < most:
                if compare(arr[base + hint + ofs], key) >= 0:
                    break
                last, ofs = ofs, (ofs << 1) + 1
            ofs = min(ofs, most)
            last, ofs = last + hint, ofs + hint
        else:
            most = hint + 1
            while ofs < most:
                if compare(arr[base + hint - ofs], key) < 0:
                    break
                last, ofs = ofs, (ofs << 1) + 1
            ofs = min(ofs, most)
            last, ofs = hint - ofs, hint - last
        last += 1
        while last < ofs:
            m = last + ((ofs - last) >> 1)
            if compare(arr[base + m], key) < 0:
                last = m + 1
            else:
                ofs = m
        return ofs

    def gallop_right(arr, key, base, length, hint):
        last, ofs = 0, 1
        if compare(key, arr[base + hint]) < 0:
            most = hint + 1
            while ofs < most:
                if compare(key, arr[base + hint - ofs]) >= 0:
                    break
                last, ofs = ofs, (ofs << 1) + 1
            ofs = min(ofs, most)
            last, ofs = hint - ofs, hint - last
        else:
            most = length - hint
            while ofs < most:
                if compare(key, arr[base + hint + ofs]) < 0:
                    break
                last, ofs = ofs, (ofs << 1) + 1
            ofs = min(ofs, most)
            last, ofs = last + hint, ofs + hint
        last += 1
        while last < ofs:
            m = last + ((ofs - last) >> 1)
            if compare(key, arr[base + m]) < 0:
                ofs = m
            else:
                last = m + 1
        return ofs

    def merge_low(base_a, len_a, base_b, len_b):
        tmp = a[base_a:base_a + len_a]
        dest, ct, cb = base_a, 0, base_b
        a[dest] = a[cb]
        dest, cb = dest + 1, cb + 1
        len_b -= 1
        label = 'done' if len_b == 0 else ('copy' if len_a == 1 else None)
        if label is None:
            min_gallop = state['min_gallop']
            while label is None:
                wins_a = wins_b = 0
                while True:
                    if compare(a[cb], tmp[ct]) < 0:
                        a[dest] = a[cb]
                        dest, cb, wins_b, len_b, wins_a = dest + 1, cb + 1, wins_b + 1, len_b - 1, 0
                        if len_b == 0:
                            label = 'done'
                            break
                        if wins_b >= min_gallop:
                            break
                    else:
                        a[dest] = tmp[ct]
                        dest, ct, wins_a, len_a, wins_b = dest + 1, ct + 1, wins_a + 1, len_a - 1, 0
                        if len_a == 1:
                            label = 'copy'
                            break
                        if wins_a >= min_gallop:
                            break
                if label:
                    break
                min_gallop += 1
                first = True
                while wins_a >= _MIN_GALLOP or wins_b >= _MIN_GALLOP or first:
                    first = False
                    min_gallop = max(1, min_gallop - 1)
                    state['min_gallop'] = min_gallop
                    wins_a = gallop_right(tmp, a[cb], ct, len_a, 0)
                    if wins_a > 0:
                        a[dest:dest + wins_a] = tmp[ct:ct + wins_a]
                        dest, ct, len_a = dest + wins_a, ct + wins_a, len_a - wins_a
                        if len_a == 1:
                            label = 'copy'
                            break
                        if len_a == 0:
                            label = 'done'
                            break
                    a[dest] = a[cb]
                    dest, cb, len_b = dest + 1, cb + 1, len_b - 1
                    if len_b == 0:
                        label = 'done'
                        break
                    wins_b = gallop_left(a, tmp[ct], cb, len_b, 0)
                    if wins_b > 0:
                        a[dest:dest + wins_b] = a[cb:cb + wins_b]
                        dest, cb, len_b = dest + wins_b, cb + wins_b, len_b - wins_b
                        if len_b == 0:
                            label = 'done'
                            break
                    a[dest] = tmp[ct]
                    dest, ct, len_a = dest + 1, ct + 1, len_a - 1
                    if len_a == 1:
                        label = 'copy'
                        break
                if label:
                    break
                min_gallop += 1
                state['min_gallop'] = min_gallop
        if label == 'done':
            if len_a > 0:
                a[dest:dest + len_a] = tmp[ct:ct + len_a]
        else:
            # the last item of run A belongs at the end of the merge
            a[dest:dest + len_b] = a[cb:cb + len_b]
            a[dest + len_b] = tmp[ct]

    def merge_high(base_a, len_a, base_b, len_b):
        tmp = a[base_b:base_b + len_b]
        dest, ct, ca = base_b + len_b - 1, len_b - 1, base_a + len_a - 1
        a[dest] = a[ca]
        dest, ca = dest - 1, ca - 1
        len_a -= 1
        label = 'done' if len_a == 0 else ('copy' if len_b == 1 else None)
        if label is None:
            min_gallop = state['min_gallop']
            while label is None:
                wins_a = wins_b = 0
                while True:
                    if compare(tmp[ct], a[ca]) < 0:
                        a[dest] = a[ca]
                        dest, ca, wins_a, len_a, wins_b = dest - 1, ca - 1, wins_a + 1, len_a - 1, 0
                        if len_a == 0:
                            label = 'done'
                            break
                        if wins_a >= min_gallop:
                            break
                    else:
                        a[dest] = tmp[ct]
                        dest, ct, wins_b, len_b, wins_a = dest - 1, ct - 1, wins_b + 1, len_b - 1, 0
                        if len_b == 1:
                            label = 'copy'
                            break
                        if wins_b >= min_gallop:
                            break
                if label:
                    break
                min_gallop += 1
                first = True
                while wins_a >= _MIN_GALLOP or wins_b >= _MIN_GALLOP or first:
                    first = False
                    min_gallop = max(1, min_gallop - 1)
                    state['min_gallop'] = min_gallop
                    wins_a = len_a - gallop_right(a, tmp[ct], base_a, len_a, len_a - 1)
                    if wins_a > 0:
                        dest, ca = dest - wins_a, ca - wins_a
                        a[dest + 1:dest + 1 + wins_a] = a[ca + 1:ca + 1 + wins_a]
                        len_a -= wins_a
                        if len_a == 0:
                            label = 'done'
                            break
                    a[dest] = tmp[ct]
                    dest, ct, len_b = dest - 1, ct - 1, len_b - 1
                    if len_b == 1:
                        label = 'copy'
                        break
                    wins_b = len_b - gallop_left(tmp, a[ca], 0, len_b, len_b - 1)
                    if wins_b > 0:
                        dest, ct = dest - wins_b, ct - wins_b
                        a[dest + 1:dest + 1 + wins_b] = tmp[ct + 1:ct + 1 + wins_b]
                        len_b -= wins_b
                        if len_b == 1:
                            label = 'copy'
                            break
                        if len_b == 0:
                            label = 'done'
                            break
                    a[dest] = a[ca]
                    dest, ca, len_a = dest - 1, ca - 1, len_a - 1
                    if len_a == 0:
                        label = 'done'
                        break
                if label:
                    break
                min_gallop += 1
                state['min_gallop'] = min_gallop
        if label == 'done':
            if len_b > 0:
                a[dest - (len_b - 1):dest + 1] = tmp[0:len_b]
        else:
            # the first item of run B belongs at the front of the merge
            dest, ca = dest - len_a, ca - len_a
            a[dest + 1:dest + 1 + len_a] = a[ca + 1:ca + 1 + len_a]
            a[dest] = tmp[ct]

    def merge_at(i):
        base_a, len_a = runs[i]
        base_b, len_b = runs[i + 1]
        runs[i] = [base_a, len_a + len_b]
        del runs[i + 1]
        k = gallop_right(a, a[base_b], base_a, len_a, 0)
        base_a, len_a = base_a + k, len_a - k
        if len_a == 0:
            return
        len_b = gallop_left(a, a[base_a + len_a - 1], base_b, len_b, len_b - 1)
        if len_b == 0:
            return
        if len_a <= len_b:
            merge_low(base_a, len_a, base_b, len_b)
        else:
            merge_high(base_a, len_a, base_b, len_b)

    def established(i):
        return i < 2 or runs[i - 2][1] > runs[i - 1][1] + runs[i][1]

    min_run, r, rest = 0, 0, n
    while rest >= 64:
        r |= rest & 1
        rest >>= 1
    min_run = rest + r
    low, remaining = 0, n
    while remaining != 0:
        length = count_and_make_run(low, low + remaining)
        if length < min_run:
            forced = min(min_run, remaining)
            binary_insertion(low, low + length, low + forced)
            length = forced
        runs.append([low, length])
        while len(runs) > 1:
            i = len(runs) - 2
            if not established(i + 1) or not established(i):
                if runs[i - 1][1] < runs[i + 1][1]:
                    i -= 1
                merge_at(i)
            elif runs[i][1] <= runs[i + 1][1]:
                merge_at(i)
            else:
                break
        low, remaining = low + length, remaining - length
    while len(runs) > 1:
        i = len(runs) - 2
        if i > 0 and runs[i - 1][1] < runs[i + 1][1]:
            i -= 1
        merge_at(i)
    return a


def _sort(a, rt):
    items = list(a[0])
    precedes = a[1] if len(a) > 1 else None
    state = {'failed': False}

    def cmp(x, y):
        if precedes is not None:
            if precedes.invoke([x, y]) is True:
                return -1
            return 1 if precedes.invoke([y, x]) is True else 0
        c = feel_compare(x, y)
        if c is None:
            state['failed'] = True
            return 0
        return -1 if c < 0 else (1 if c > 0 else 0)
    _js_sort(items, cmp)
    return _bad(rt, 'sort', 'the items of the list cannot be compared with each other.') if state['failed'] else items


def _b_abs(a, rt, names=None):
    v = a[0] if a else None
    if v is None:
        return None
    if is_num(v):
        return _keep(v, v.copy_abs())
    if isinstance(v, FYM):
        return FYM(_abs(v.months))
    if isinstance(v, FDT):
        return FDT(_abs(v.seconds))
    return _bad(rt, 'abs', 'needs a number or a duration, but got %s.' % describe_value(v))


def _b_modulo(a, rt, names=None):
    x = a[0] if a else None
    y = a[1] if len(a) > 1 else None
    if x is None or y is None:
        return None
    if not is_num(x) or not is_num(y):
        return _bad(rt, 'modulo', 'needs two numbers, but got %s and %s.' % (describe_value(x), describe_value(y)))
    r = _modulo(x, y)
    return _bad(rt, 'modulo', 'the divisor cannot be 0.') if r is None else r


def _now_seconds(rt):
    return rt.now if rt.now is not None else Decimal(repr(_time.time()))


def _b_now(a, rt, names=None):
    offset = rt.now_offset or 0
    return datetime_from_local(Decimal(int(_math.floor(_now_seconds(rt)))) + offset, offset, None)


def _b_today(a, rt, names=None):
    if rt.now_offset is None:
        t = _time.localtime(float(_now_seconds(rt)))
        return FDate(t.tm_year, t.tm_mon, t.tm_mday)
    y, m, d = civil_from_days(int(_math.floor((_now_seconds(rt) + rt.now_offset) / 86400)))
    return FDate(y, m, d)


def _b_is(a, rt, names=None):
    x = a[0] if a else None
    y = a[1] if len(a) > 1 else None
    if type_of(x) != type_of(y):
        return False
    if isinstance(x, (FTime, FDateTime)):
        return str(x) == str(y)
    return feel_equals(x, y) is True


def _b_range(a, rt, names=None):
    text = a[0] if a else None
    if text is None:
        return None
    if not isinstance(text, str):
        return _bad(rt, 'range', 'needs a text such as "[1..5)", but got %s.' % describe_value(text))
    t = _js_trim(text)
    made = _parse_range(text, rt) if t[:1] in ('[', '(', ']') else None
    if not isinstance(made, FRange):
        return _bad(rt, 'range', '"%s" is not a valid range. Write it as "[1..5)" with fixed values.' % text)
    if made.low is not None and made.high is not None and (feel_compare(made.low, made.high) or 0) > 0:
        return _bad(rt, 'range', '"%s" starts after its end.' % text)
    return made


# range() reads its text as the parser of the engine reads it: a range whose two ends are fixed values (a number,
# a text, @"...", a negative number, or date, time, date and time or duration of texts). Any other text is no range.
_RANGE_OPS = ('**', '<=', '>=', '!=', '..', '->', '+', '-', '*', '/', '(', ')', '[', ']', '{', '}', ',', ':', '.', '<',
              '>', '=', '@')
_NUM_TOKEN = _re.compile(r'([0-9]+(\.[0-9]+)?|\.[0-9]+)([eE][+-]?[0-9]+)?')
_STRING_ESCAPES = {'n': '\n', 't': '\t', 'r': '\r', '"': '"', "'": "'", '\\': '\\', '/': '/', 'b': '\b', 'f': '\f'}
_HEX_TEXT = _re.compile(r'[0-9a-fA-F]+\Z')


def _name_start(c):
    return c in '_?' or _gc(c)[0] == 'L'


def _name_part(c):
    return c in '_?' or _gc(c)[0] in 'LN'


def _feel_string(src, q):
    """A FEEL text from the quote at q, as the lexer of the engine reads it: (value, end) or None."""
    p = q + 1
    out = []
    while True:
        if p >= len(src):
            return None
        c = src[p]
        if c == '"':
            break
        if c == '\\':
            n = src[p + 1:p + 2]
            if n in _STRING_ESCAPES and n:
                out.append(_STRING_ESCAPES[n])
                p += 2
            elif n == 'u' and len(src[p + 2:p + 6]) == 4 and _HEX_TEXT.match(src[p + 2:p + 6]):
                out.append(chr(int(src[p + 2:p + 6], 16)))
                p += 6
            elif n == 'U' and len(src[p + 2:p + 8]) == 6 and _HEX_TEXT.match(src[p + 2:p + 8]):
                cp = int(src[p + 2:p + 8], 16)
                if cp > 0x10FFFF:
                    return None
                out.append(chr(cp))
                p += 8
            else:
                out.append(c)
                p += 1
        else:
            out.append(c)
            p += 1
    return _utf16(''.join(out)), p + 1


def _range_tokens(src):
    """The tokens of a text, as the lexer of the engine makes them: (kind, value, start, end). None at a fault."""
    toks = []
    p, n = 0, len(src)
    while True:
        while True:
            while p < n and _js_space(src[p]):
                p += 1
            if src.startswith('//', p):
                while p < n and src[p] != '\n':
                    p += 1
            elif src.startswith('/*', p):
                e = src.find('*/', p + 2)
                if e < 0:
                    return None
                p = e + 2
            else:
                break
        if p >= n:
            toks.append(('eof', None, n, n))
            return toks
        c = src[p]
        if '0' <= c <= '9' or (c == '.' and '0' <= src[p + 1:p + 2] <= '9' and src[p + 1:p + 2]):
            text = _NUM_TOKEN.match(src[p:p + 400]).group(0)
            v = num_parse(text)
            if v is None:
                return None
            toks.append(('num', v, p, p + len(text)))
            p += len(text)
        elif c == '"' or (c == '@' and src[p + 1:p + 2] == '"'):
            r = _feel_string(src, p if c == '"' else p + 1)
            if r is None:
                return None
            toks.append(('str' if c == '"' else 'temporal', r[0], p, r[1]))
            p = r[1]
        elif _name_start(c):
            e = p + 1
            while e < n and _name_part(src[e]):
                e += 1
            toks.append(('name', src[p:e], p, e))
            p = e
        else:
            op = next((o for o in _RANGE_OPS if src.startswith(o, p)), None)
            if op is None:
                return None
            toks.append(('op', op, p, p + len(op)))
            p += len(op)


def _range_node(text):
    """The parse tree of a range text with fixed ends (see above), or None."""
    toks = _range_tokens(text)
    if toks is None:
        return None
    at = [0]

    def tok():
        return toks[at[0]]

    def is_op(s):
        return tok()[0] == 'op' and tok()[1] == s

    def known_name():
        # the names of the engine: date and time, date, time, duration (words apart by white space)
        t = tok()
        if t[0] != 'name' or t[1] not in ('date', 'time', 'duration'):
            return None
        if t[1] == 'date' and at[0] + 2 < len(toks):
            a, b = toks[at[0] + 1], toks[at[0] + 2]
            if (a[0] == 'name' and a[1] == 'and' and b[0] == 'name' and b[1] == 'time' and a[2] > t[3] and b[2] > a[3]
                    and all(_js_space(ch) for ch in text[t[3]:a[2]] + text[a[3]:b[2]])):
                at[0] += 3
                return 'date and time'
        at[0] += 1
        return t[1]

    def end():
        # a fixed end, or None
        t = tok()
        if is_op('('):
            at[0] += 1
            node = end()
            if node is None or not is_op(')'):
                return None
            at[0] += 1
            return node
        if is_op('-'):
            at[0] += 1
            node = end()
            return ['neg', node] if node is not None and node[0] == 'n' else None
        if t[0] == 'num':
            at[0] += 1
            return ['n', t[1]]
        if t[0] == 'str':
            at[0] += 1
            return ['s', t[1]]
        if t[0] == 'temporal':
            at[0] += 1
            return ['@', t[1]]
        name = known_name()
        if name is None or not is_op('('):
            return None
        at[0] += 1
        args, names = [], None
        if not is_op(')'):
            while True:
                words = []
                save = at[0]
                while tok()[0] == 'name':
                    words.append(tok()[1])
                    at[0] += 1
                if words and is_op(':'):
                    at[0] += 1
                    if names is None:
                        if args:
                            return None
                        names = []
                    names.append(' '.join(words))
                else:
                    at[0] = save
                    if names is not None:
                        return None
                arg = end()
                if arg is None or arg[0] != 's':
                    return None
                args.append(arg)
                if not is_op(','):
                    break
                at[0] += 1
        if not is_op(')'):
            return None
        at[0] += 1
        return ['()', ['v', name], args, names]

    opening = tok()
    if opening[0] != 'op' or opening[1] not in ('[', '(', ']'):
        return None
    at[0] += 1
    low = end()
    if low is None or not is_op('..'):
        return None
    at[0] += 1
    high = end()
    if high is None or tok()[0] != 'op' or tok()[1] not in (']', ')', '['):
        return None
    closing = tok()[1]
    at[0] += 1
    if tok()[0] != 'eof':
        return None
    return ['r', low, high, opening[1] == '[', closing == ']']


def _parse_range(text, rt):
    node = _range_node(text)
    if node is None:
        return None
    rt.muted += 1
    try:
        return evaluate(node, Scope({}), rt)
    except Exception:
        return None
    finally:
        rt.muted -= 1


def _b_get_value(a, rt, names=None):
    m = a[0] if a else None
    key = a[1] if len(a) > 1 else None
    if m is None or key is None:
        return None
    if not isinstance(m, dict):
        return _bad(rt, 'get value', 'the first argument must be a context, but it is %s.' % describe_value(m))
    cur = m
    for k in (key if isinstance(key, list) else [key]):
        if not isinstance(k, str) or cur is None or not isinstance(cur, dict):
            return None
        cur = cur.get(k)
    return cur


def _b_context_put(a, rt, names=None):
    ctx = a[0] if a else None
    key = a[1] if len(a) > 1 else None
    if ctx is None or key is None:
        return None
    if len(a) < 3:
        return _bad(rt, 'context put', 'needs 3 arguments (the context, the key and the value), but got %d.' % len(a))
    if names and 'key' in names and isinstance(key, list):
        return _bad(rt, 'context put', 'the argument "key" must be one text. Use "keys" for a list of keys.')
    if not isinstance(ctx, dict):
        return _bad(rt, 'context put', 'the first argument must be a context, but it is %s.' % describe_value(ctx))

    def put(c, keys):
        k = keys[0]
        if not isinstance(k, str):
            return _bad(rt, 'context put', 'a key must be text.')
        out = dict(c)
        if len(keys) == 1:
            out[k] = a[2]
            return out
        inner = c.get(k)
        if not isinstance(inner, dict):
            return _bad(rt, 'context put', '"%s" is not a context.' % k)
        nxt = put(inner, keys[1:])
        if nxt is None:
            return None
        out[k] = nxt
        return out
    keys = key if isinstance(key, list) else [key]
    return put(ctx, keys) if keys else _bad(rt, 'context put', 'the list of keys is empty.')


def _context_merge(a, rt):
    out = {}
    for c in a[0]:
        if not isinstance(c, dict):
            return _bad(rt, 'context merge', 'all items of the list must be contexts.')
        out.update(c)
    return out


def _w(fn):
    return lambda a, rt, names=None: fn(a, rt)


_RANGE_PARAMS = [['a', 'b'], ['point', 'range'], ['range', 'point'], ['range1', 'range2'], ['point1', 'point2']]

BUILTINS = {
    'date': ([['from'], ['year', 'month', 'day']], _b_date),
    'time': ([['from'], ['hour', 'minute', 'second', 'offset']], _b_time),
    'date and time': ([['from'], ['date', 'time']], _b_datetime),
    'duration': ([['from']], _b_duration),
    'years and months duration': ([['from', 'to']], _typed('years and months duration', ['date', 'date'], _ym_between)),
    'number': ([['from', 'grouping separator', 'decimal separator']], _b_number),
    'string': ([['from']], lambda a, rt, names=None: None if not a or a[0] is None else value_text(a[0])),
    'context': ([['entries']], _b_context),
    'not': ([['negand']], lambda a, rt, names=None: (not a[0]) if a and isinstance(a[0], bool) else None),
    'substring': ([['string', 'start position', 'length']], _typed('substring', ['string', 'integer', 'integer'], _substring, 2)),
    'string length': ([['string']], _typed('string length', ['string'], lambda a, rt: Decimal(len(a[0])))),
    'upper case': ([['string']], _typed('upper case', ['string'], lambda a, rt: _case_text('upper case', a[0], rt))),
    'lower case': ([['string']], _typed('lower case', ['string'], lambda a, rt: _case_text('lower case', a[0], rt))),
    'substring before': ([['string', 'match']], _typed('substring before', ['string', 'string'], _substring_before)),
    'substring after': ([['string', 'match']], _typed('substring after', ['string', 'string'], _substring_after)),
    'replace': ([['input', 'pattern', 'replacement', 'flags']], _typed('replace', ['string', 'string', 'string', 'string'], _b_replace, 3)),
    'contains': ([['string', 'match']], _typed('contains', ['string', 'string'], lambda a, rt: _units(a[1]) in _units(a[0]))),
    'starts with': ([['string', 'match']], _typed('starts with', ['string', 'string'], lambda a, rt: _units(a[0]).startswith(_units(a[1])))),
    'ends with': ([['string', 'match']], _typed('ends with', ['string', 'string'], lambda a, rt: _units(a[0]).endswith(_units(a[1])))),
    'matches': ([['input', 'pattern', 'flags']], _typed('matches', ['string', 'string', 'string'], _b_matches, 2)),
    'split': ([['string', 'delimiter']], _typed('split', ['string', 'string'], _b_split)),
    'string join': ([['list', 'delimiter']], _typed('string join', ['list', 'string', 'string', 'string'], _string_join, 1)),
    'list contains': ([['list', 'element']], _typed('list contains', ['list', 'any'], lambda a, rt: any(feel_equals(x, a[1] if len(a) > 1 else None) is True for x in a[0]), 1)),
    'count': ([['list']], _typed('count', ['list'], lambda a, rt: Decimal(len(a[0])))),
    'min': ([['list'], ['c1', 'cs...']], lambda a, rt, names=None: _extreme('min', a, rt, -1)),
    'max': ([['list'], ['c1', 'cs...']], lambda a, rt, names=None: _extreme('max', a, rt, 1)),
    'sum': ([['list'], ['n1', 'ns...']], _b_sum),
    'mean': ([['list'], ['n1', 'ns...']], _b_mean),
    'product': ([['list'], ['n1', 'ns...']], _b_product),
    'median': ([['list'], ['n1', 'ns...']], _b_median),
    'stddev': ([['list'], ['n1', 'ns...']], _b_stddev),
    'mode': ([['list'], ['n1', 'ns...']], _b_mode),
    'all': ([['list'], ['b1', 'bs...']], lambda a, rt, names=None: _bad(rt, 'all', 'needs a list or one or more values.') if not a else _all_any(_list_arg(a), True)),
    'any': ([['list'], ['b1', 'bs...']], lambda a, rt, names=None: _bad(rt, 'any', 'needs a list or one or more values.') if not a else _all_any(_list_arg(a), False)),
    'sublist': ([['list', 'start position', 'length']], _typed('sublist', ['list', 'integer', 'integer'], _sublist, 2)),
    'append': ([['list', 'item...']], _b_append),
    'concatenate': ([['list...']], _b_concatenate),
    'insert before': ([['list', 'position', 'newItem']], _typed('insert before', ['list', 'integer', 'any'], _insert_before, 2)),
    'remove': ([['list', 'position']], _typed('remove', ['list', 'integer'], _remove)),
    'list replace': ([['list', 'position', 'newItem'], ['list', 'match', 'newItem']], _b_list_replace),
    'reverse': ([['list']], _typed('reverse', ['list'], lambda a, rt: list(reversed(a[0])))),
    'index of': ([['list', 'match']], _typed('index of', ['list', 'any'], lambda a, rt: [Decimal(i + 1) for i, x in enumerate(a[0]) if feel_equals(x, a[1] if len(a) > 1 else None) is True], 1)),
    'union': ([['list...']], lambda a, rt, names=None: None if any(l is None for l in a) else _distinct([x for l in a for x in (l if isinstance(l, list) else [l])])),
    'distinct values': ([['list']], _typed('distinct values', ['list'], lambda a, rt: _distinct(a[0]))),
    'flatten': ([['list']], _typed('flatten', ['list'], _flatten)),
    'sort': ([['list', 'precedes']], _typed('sort', ['list', 'function'], _sort, 1)),
    'decimal': ([['n', 'scale']], _rounding('decimal', 'even', False)),
    'floor': ([['n', 'scale']], _rounding('floor', 'floor', True)),
    'ceiling': ([['n', 'scale']], _rounding('ceiling', 'ceiling', True)),
    'round up': ([['n', 'scale']], _rounding('round up', 'up', True)),
    'round down': ([['n', 'scale']], _rounding('round down', 'down', True)),
    'round half up': ([['n', 'scale']], _rounding('round half up', 'halfUp', True)),
    'round half down': ([['n', 'scale']], _rounding('round half down', 'halfDown', True)),
    'abs': ([['n']], _b_abs),
    'modulo': ([['dividend', 'divisor']], _b_modulo),
    'sqrt': ([['number']], _typed('sqrt', ['number'], lambda a, rt: _bad(rt, 'sqrt', 'the number cannot be negative.') if a[0] < 0 else _float15(_math.sqrt(float(a[0]))))),
    'log': ([['number']], _typed('log', ['number'], lambda a, rt: _bad(rt, 'log', 'the number must be more than 0.') if a[0] <= 0 else _float15(_math.log(float(a[0]))))),
    'exp': ([['number']], _typed('exp', ['number'], lambda a, rt: _exp(float(a[0]), rt))),
    'odd': ([['number']], lambda a, rt, names=None: _parity('odd', a, rt, 1)),
    'even': ([['number']], lambda a, rt, names=None: _parity('even', a, rt, 0)),
    'now': ([[]], _b_now),
    'today': ([[]], _b_today),
    'day of week': ([['date']], _typed('day of week', ['date'], lambda a, rt: _DAYS[_weekday(a[0]) - 1])),
    'day of year': ([['date']], _typed('day of year', ['date'], lambda a, rt: Decimal(days_from_civil(a[0].year, a[0].month, a[0].day) - days_from_civil(a[0].year, 1, 1) + 1))),
    'week of year': ([['date']], _typed('week of year', ['date'], lambda a, rt: Decimal(_week_of_year(a[0])))),
    'month of year': ([['date']], _typed('month of year', ['date'], lambda a, rt: _MONTHS[a[0].month - 1])),
    'is': ([['value1', 'value2']], _b_is),
    'range': ([['from']], _b_range),
    'before': (_RANGE_PARAMS, _range_fn('before', _before)),
    'after': (_RANGE_PARAMS, _range_fn('after', _flip(_before))),
    'meets': (_RANGE_PARAMS, _range_fn('meets', _meets)),
    'met by': (_RANGE_PARAMS, _range_fn('met by', _flip(_meets))),
    'overlaps': (_RANGE_PARAMS, _range_fn('overlaps', _overlaps)),
    'overlaps before': (_RANGE_PARAMS, _range_fn('overlaps before', _overlaps_before)),
    'overlaps after': (_RANGE_PARAMS, _range_fn('overlaps after', _flip(_overlaps_before))),
    'finishes': (_RANGE_PARAMS, _range_fn('finishes', _finishes)),
    'finished by': (_RANGE_PARAMS, _range_fn('finished by', _flip(_finishes))),
    'includes': (_RANGE_PARAMS, _range_fn('includes', _includes)),
    'during': (_RANGE_PARAMS, _range_fn('during', _flip(_includes))),
    'starts': (_RANGE_PARAMS, _range_fn('starts', _starts)),
    'started by': (_RANGE_PARAMS, _range_fn('started by', _flip(_starts))),
    'coincides': (_RANGE_PARAMS, _range_fn('coincides', _coincides)),
    'get value': ([['m', 'key']], _b_get_value),
    'get entries': ([['m']], _typed('get entries', ['context'], lambda a, rt: [{'key': k, 'value': a[0][k]} for k in _js_keys(a[0])])),
    'context put': ([['context', 'key', 'value'], ['context', 'keys', 'value']], _b_context_put),
    'context merge': ([['contexts']], _typed('context merge', ['list'], _context_merge)),
}


def _exp(x, rt):
    """exp() as the engine gives it: beyond about exp(709.78) the binary result is Infinity, so no value."""
    try:
        v = _math.exp(x)
    except OverflowError:
        v = float('inf')
    return _bad(rt, 'exp', 'the result is too large for a number.') if _math.isinf(v) else _float15(v)


_BUILTIN_CACHE = {}


def builtin(name, rt):
    entry = BUILTINS.get(name)
    if entry is None:
        return None
    sigs, fn = entry
    open_end = any(p.endswith('...') for s in sigs for p in s)
    most = max(len(s) for s in sigs)

    def run(args, names=None):
        if not open_end and len(args) > most:
            return rt.warn('BAD_ARGUMENT', '%s: takes %d argument%s at most, but got %d.' % (name, most, '' if most == 1 else 's', len(args)))
        try:
            return fn(list(args), rt, names)
        except TypeError:
            return fn(list(args), rt)
    return FFunc(name, sigs[0] if sigs else [], run, sigs)


# ---------------------------------------------------------------- the model: types and input values
#
# The model data (written by the build) has the elements of the DRG by key, with their logic as trees of FEEL:
#   input data      {"k": "i", "id", "name", "vn", "t"}
#   decision        {"k": "d", "id", "name", "vn", "t", "req": [keys], "know": [keys], "x": expression}
#   BKM             {"k": "b", "id", "name", "vn", "know": [keys], "x": function expression or null}
#   decision service {"k": "s", "id", "name", "vn", "t", "in": [keys], "dec": [keys], "out": [keys]}
# The key ("id") is the id for an element of the main model, and "namespace#id" for an element of a model that it
# imports; such an element also has "u" (its model in "units") and "qn" (its name as the main model sees it, for
# example "rates.Base rate"). "vn" is the name that FEEL uses for the element in its own model. A FEEL text is a
# tree, null (no text) or ["!", message] (a syntax error). "units": the main model, then each imported model, as the
# engine loads them: {"ns", "types", "links": [[import name, unit]], "ids", "names", "paths"}. The types are by
# name: {"n", "t", "l" (a list), "f" (the fields), "av", "avt", "tc", "tct"}. "inputs": the keys of the input data.

_SIMPLE = {
    'number': 'number', 'string': 'string', 'boolean': 'boolean', 'date': 'date', 'time': 'time',
    'date and time': 'date and time', 'dateTime': 'date and time',
    'days and time duration': 'days and time duration', 'dayTimeDuration': 'days and time duration',
    'years and months duration': 'years and months duration', 'yearMonthDuration': 'years and months duration',
    'integer': 'number', 'long': 'number', 'double': 'number',
}

# The problems that make a result wrong: an error of the model, and a fault while it runs (as the decider says).
_ERROR_CODES = set([
    'FEEL_SYNTAX', 'UNKNOWN_NAME', 'NOT_A_FUNCTION', 'UNKNOWN_TYPE', 'UNSUPPORTED', 'BAD_EXPRESSION', 'CYCLE',
    'BROKEN_LINK', 'IMPORT_MISSING', 'IMPORT_NAMESPACE_MISMATCH', 'IMPORT_ELEMENT_MISSING', 'NO_LOGIC', 'RECURSION',
    'TOO_DEEP', 'HIT_POLICY_UNIQUE', 'HIT_POLICY_ANY', 'HIT_POLICY_PRIORITY', 'HIT_POLICY_COLLECT',
])
_FAULTS = set([
    'NO_RESULT', 'BAD_OPERAND', 'BAD_COMPARE', 'BAD_ITERATION', 'BAD_ARGUMENT', 'BAD_TEST', 'BAD_RANGE', 'BAD_INDEX',
    'BAD_CONDITION', 'TYPE_MISMATCH', 'UNKNOWN_FIELD',
])
_NUM_TEXT = _re.compile(r'^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)([eE][+-]?[0-9]+)?\Z')
_MISSING = object()


def _norm_name(name):
    """A name as the engine keeps it: trim() of JavaScript, and each run of white space (\\s of JavaScript) one space."""
    if name.isascii():
        return _re.sub(r'[\t\n\v\f\r ]+', ' ', name.strip('\t\n\v\f\r '))
    out = []
    space = False
    for ch in _js_trim(name):
        if _js_space(ch):
            space = True
            continue
        if space:
            out.append(' ')
            space = False
        out.append(ch)
    return ''.join(out)


def _json_shape(v):
    """A value as JSON.stringify of JavaScript writes it, to compare two values given for one input."""
    if isinstance(v, bool):
        return ('b', v)
    if v is None or isinstance(v, str):
        return v
    if isinstance(v, (int, float, Decimal)):
        f = float(v)
        return None if f != f or f in (float('inf'), float('-inf')) else ('n', f)
    if isinstance(v, dict):
        return ('o', tuple((k, _json_shape(v[k])) for k in _js_keys(v)))
    if isinstance(v, (list, tuple)):
        return ('a', tuple(_json_shape(x) for x in v))
    return ('x', repr(v))


def _and_list(items):
    items = list(items)
    return ''.join(items) if len(items) <= 1 else '%s and %s' % (', '.join(items[:-1]), items[-1])


def _rule_numbers(rules):
    return _and_list([str(r + 1) for r in rules])


def date_as_datetime(value, ref):
    """A date where a date and time is asked for is midnight in UTC on that date."""
    if isinstance(value, FDate) and _SIMPLE.get(ref) == 'date and time':
        return FDateTime(value.year, value.month, value.day, 0, 0, _D0, 0)
    return value


def _issues_since(warnings, element):
    """The issues of warnings: one of each code, text, element and place (the node that warned), as the engine."""
    out = []
    seen = set()
    for w in warnings:
        where = w[2] or element
        key = (w[0], w[1], where, id(w[3]) if w[3] is not None else None)
        if key not in seen:
            seen.add(key)
            out.append(_issue(w[0], w[1], where))
    return out


def _issue(code, message, where, severity=None, input_id=None):
    sev = severity or ('error' if code in _ERROR_CODES else 'warning')
    out = {'severity': sev, 'code': code, 'message': message}
    if where:
        out['element'] = where
    if input_id is not None:
        out['input'] = input_id
    return out


def _is_fault(issue):
    return issue['severity'] == 'error' or issue['code'] in _FAULTS


def issue_text(issue):
    where = issue.get('element')
    return '%s: %s' % (where, issue['message']) if where and where not in issue['message'] else issue['message']


class Model(object):
    """A DMN model as data: its elements, its types, and the facts of its decisions for decide()."""

    def __init__(self, data):
        self.data = data
        self.el = data['elements']
        self.units = data['units']
        for unit in self.units:
            unit['ids'] = set(unit['ids'])
            unit['names'] = set(unit['names'])
        self.by_ns = {}
        for i, unit in enumerate(self.units):
            self.by_ns.setdefault(unit['ns'], i)
        self.inputs = [self.el[k] for k in data['inputs']]

    def aliases(self, u, target):
        """The import names under which the model u sees the model target ('' for an import without a name)."""
        out = []
        for name, t in self.units[u]['links']:
            if t == target and name not in out:
                out.append(name)
        return out

    def find(self, u, ref, seen=None):
        """True when a name or id means an element of the model u: also a qualified name ("rates.Base rate"),
        "namespace#id" or "namespace#name" of an imported model (findQualified of the engine)."""
        seen = set() if seen is None else seen
        if u in seen:
            return False
        seen.add(u)
        unit = self.units[u]
        if ref in unit['ids'] or _norm_name(ref) in unit['names']:
            return True
        at = ref.rfind('#')
        if at >= 0:
            t = self.by_ns.get(ref[:at])
            if t is not None and ref[at + 1:] in self.units[t]['ids']:
                return True
            if t is not None and at > 0 and _norm_name(ref[at + 1:]) in self.units[t]['names']:
                return True
        name = _norm_name(ref)
        for alias, t in unit['links']:
            if alias == '':
                if self.find(t, ref, seen):
                    return True
            elif name.startswith(alias + '.') and self.find(t, _js_trim(name[len(alias) + 1:])):
                return True
        return False

    # ------------------------------------------------------------ types

    def lookup_type(self, u, ref, seen=None):
        """The type that a type name means in the model u, with the model of the type: (type, unit), or None. A type
        of an imported model is "import.type" (the plain name for an import without a name)."""
        if not ref:
            return None
        unit = self.units[u]
        t = unit['types'].get(ref)
        if t is not None:
            return t, u
        if not unit['links'] or (seen is not None and u in seen):
            return None
        for alias, target in unit['links']:
            found = None
            if alias == '':
                found = self.lookup_type(target, ref, (seen or set()) | set([u]))
            elif ref.startswith(alias + '.'):
                found = self.lookup_type(target, _js_trim(ref[len(alias) + 1:]))
            if found is not None:
                return found
        return None

    def is_collection(self, u, ref):
        found = self.lookup_type(u, ref)
        i = 0
        while found is not None and i < 20:
            t, tu = found
            if t['l']:
                return True
            found = None if (t['f'] or not t.get('t')) else self.lookup_type(tu, t['t'])
            i += 1
        return False

    def mismatch(self, u, value, ref, rt, depth=0, exact=False):
        """Why a value does not fit a type of the model u, or None when it fits."""
        if value is None or not ref or ref == 'Any' or depth > 20:
            return None
        simple = _SIMPLE.get(ref)
        if simple:
            kind = type_of(value)
            return None if kind == simple else '%s is of type %s, not %s' % (fmt(value), kind, simple)
        found = self.lookup_type(u, ref)
        return self._item_mismatch(found[1], value, found[0], rt, depth, False, exact) if found is not None else None

    @staticmethod
    def _tests_ok(node, value, rt):
        rt.muted += 1
        try:
            return match_test(node, value, Scope({}), rt) is True
        except RecursionError:
            return False
        finally:
            rt.muted -= 1

    def _item_mismatch(self, u, value, item, rt, depth, element, exact=False):
        if value is None:
            return None
        if item['l'] and not element:
            if not isinstance(value, list):
                return '%s is not a list' % fmt(value)
            for x in value:
                m = self._item_mismatch(u, x, item, rt, depth + 1, True, exact)
                if m:
                    return m
            if not exact and item.get('tc') is not None and not self._tests_ok(item['tc'], value, rt):
                return '%s does not meet the constraint %s' % (fmt(value), item['tct'])
            return None
        if item['f']:
            if not isinstance(value, dict):
                return '%s does not have the fields of %s' % (fmt(value), item['n'])
            for c in item['f']:
                if exact and c['n'] not in value:
                    return 'the field "%s" is missing' % c['n']
                m = self._item_mismatch(u, value.get(c['n']), c, rt, depth + 1, False, exact)
                if m:
                    return 'field "%s": %s' % (c['n'], m)
        else:
            m = self.mismatch(u, value, item.get('t'), rt, depth + 1, exact)
            if m:
                return m
        if exact:
            return None
        for key, text in (('av', 'avt'), ('tc', 'tct')):
            if key == 'tc' and element and item['l']:
                continue
            node = item.get(key)
            if node is not None and not self._tests_ok(node, value, rt):
                return '%s is not one of the allowed values (%s)' % (fmt(value), item[text])
        return None

    def coerce(self, u, v, ref, label, report, rt, depth=0):
        """A value as it is given (JSON, a cell) in a type of the model u. Reports a value that does not fit."""
        if v is None:
            return None
        if not ref or ref == 'Any' or depth > 20:
            return from_json(v)
        simple = _SIMPLE.get(ref)
        if simple:
            return self._coerce_simple(v, simple, label, report)
        found = self.lookup_type(u, ref)
        return self._coerce_item(found[1], v, found[0], label, report, rt, depth, False) if found is not None else from_json(v)

    def _coerce_item(self, u, v, item, label, report, rt, depth, element):
        if v is None:
            return None
        if item['l'] and not element:
            if not isinstance(v, (list, tuple)):
                report('INPUT_TYPE', 'The input "%s" must be a list, but the value is %s.' % (label, fmt(from_json(v))), label)
                return None
            items = [self._coerce_item(u, x, item, '%s[%d]' % (label, i + 1), report, rt, depth + 1, True) for i, x in enumerate(v)]
            if item.get('tc') is not None and not self._tests_ok(item['tc'], items, rt):
                report('INPUT_NOT_ALLOWED', 'The list %s does not meet the constraint of "%s": %s.' % (fmt(items), label, item['tct']), label)
            return items
        if item['f']:
            if not isinstance(v, dict):
                report('INPUT_TYPE', 'The input "%s" must have the fields %s, but the value is %s.' % (label, _and_list(c['n'] for c in item['f']), fmt(from_json(v))), label)
                return None
            ctx = {}
            for c in item['f']:
                ctx[c['n']] = self._coerce_item(u, v.get(c['n']), c, '%s.%s' % (label, c['n']), report, rt, depth + 1, False)
            names = set(c['n'] for c in item['f'])
            for key in _js_keys(v):
                if key not in names:
                    report('INPUT_FIELD', 'The input "%s" has the field "%s", but its type has no field with this name, so the value is not used. The fields are %s.' % (label, key, _and_list(c['n'] for c in item['f'])), '%s.%s' % (label, key))
            value = ctx
        else:
            value = self.coerce(u, v, item.get('t'), label, report, rt, depth + 1)
        if value is not None:
            for key, text, word in (('av', 'avt', 'Allowed values'), ('tc', 'tct', 'Constraint')):
                if key == 'tc' and element and item['l']:
                    continue
                node = item.get(key)
                if node is not None and not self._tests_ok(node, value, rt):
                    report('INPUT_NOT_ALLOWED', 'The value %s is not allowed for "%s". %s: %s.' % (fmt(value), label, word, item[text]), label)
        return value

    _HINTS = {
        'number': ' Write a number such as 1250.5, with no unit.',
        'boolean': ' Write true or false.',
        'date': ' Write a date as "2026-01-31".',
        'time': ' Write a time as "13:45:00".',
        'date and time': ' Write it as "2026-01-31T13:45:00".',
        'days and time duration': ' Write it as "P1DT2H".',
        'years and months duration': ' Write it as "P2Y6M".',
    }

    def _coerce_simple(self, v, kind, label, report):
        if isinstance(v, float) and (v != v or v in (float('inf'), float('-inf'))):
            report('INPUT_TYPE', 'The input "%s" is a number that is too large: a number can be at most about 1.8e308.' % label, label)
            return None
        value = from_json(v)
        if type_of(value) == kind:
            return value
        if isinstance(value, str):
            s = _js_trim(value)
            parsed = None
            if kind == 'number':
                parsed = num_parse(s) if _NUM_TEXT.match(s) else None
            elif kind == 'boolean':
                parsed = True if s == 'true' else (False if s == 'false' else None)
            elif kind == 'date':
                parsed = parse_date(s)
            elif kind == 'time':
                parsed = parse_time(s[:5] + ':00' + s[5:] if _re.match(r'^[0-9]{2}:[0-9]{2}(?![:0-9])', s) else s)
            elif kind == 'date and time':
                parsed = parse_datetime(_re.sub(r'(T[0-9]{2}:[0-9]{2})(?![:0-9])', r'\1:00', s, count=1))
            else:
                d = parse_duration(s)
                parsed = d if d is not None and type_of(d) == kind else None
            if parsed is not None:
                return parsed
        if kind == 'date' and isinstance(value, FDateTime):
            return FDate(value.year, value.month, value.day)
        if kind == 'date and time' and isinstance(value, FDate):
            return FDateTime(value.year, value.month, value.day, 0, 0, _D0, None)
        report('INPUT_TYPE', 'The input "%s" must be of type %s, but the value is %s.%s' % (label, kind, fmt(value), self._HINTS.get(kind, '')), label)
        return None


# ---------------------------------------------------------------- the model: evaluation

class Run(object):
    """One evaluation of the model (a port of the Run of the engine)."""

    def __init__(self, model, rt, parent=None):
        self.m = model
        self.rt = rt
        self.inputs = {}
        self.missing = set()
        self.given = {}
        self.unknown = []
        self.overrides = {}
        self.results = {}
        self.visiting = []
        self.functions = {}
        self.structural = []
        self.graph_issues = {}
        self.depth = 0
        self.last_service = None
        # each call of a BKM or a decision service (the first 500), with the decision whose logic made it
        self.invocations = parent.invocations if parent is not None else []
        self.caller = parent.caller if parent is not None else None
        # the model whose logic runs now (0: the main model): type names and links mean something else in each model.
        # A run inside a decision service shares it with the run that called the service.
        self.cur = parent.cur if parent is not None else [0]
        if parent is None:
            cur = self.cur
            rt.resolve_type = lambda name: ((lambda v: model.mismatch(cur[0], v, name, rt, 0, True) is None) if model.lookup_type(cur[0], name) is not None else None)

    def within(self, u, fn):
        """Runs fn as logic of the model u."""
        before = self.cur[0]
        self.cur[0] = u
        try:
            return fn()
        finally:
            self.cur[0] = before

    def load_inputs(self, values, issues):
        m = self.m
        root = m.units[0]
        used = set()
        for e in m.inputs:
            u = e.get('u', 0)
            state = {'raw': None, 'found': False, 'conflict': False}

            def take(v, key, state=state):
                used.add(key)
                if not state['found']:
                    state['raw'], state['found'] = v, True
                elif not state['conflict']:
                    state['conflict'] = _json_shape(v) != _json_shape(state['raw'])
            if u == 0:
                used.add(e['name'])
                used.add(e['id'])
                state['found'] = e['name'] in values or e['id'] in values
                state['raw'] = values[e['name']] if e['name'] in values else values.get(e['id'])
            else:
                # an input of an imported model is one input, also when the model is imported under two names: its
                # value can be given by namespace, under each qualified name, or nested under the import names
                unit = m.units[u]
                ns = unit['ns']
                for key in ('%s#%s' % (ns, e['id'][len(ns) + 1:]), '%s#%s' % (ns, e['name'])):
                    if key in values:
                        take(values[key], key)
                for path in unit['paths']:
                    parts = [p for p in path if p != '']
                    if not parts:
                        # imported without a name: the plain name, unless the main model has an element with that name
                        if _norm_name(e['name']) not in root['names'] and e['name'] in values:
                            take(values[e['name']], e['name'])
                        continue
                    flat = '.'.join(parts + [e['name']])
                    if flat in values:
                        take(values[flat], flat)
                    node = values
                    for p in parts:
                        node = node[p] if isinstance(node, dict) and p in node else None
                    if isinstance(node, dict) and e['name'] in node:
                        take(node[e['name']], parts[0])
            raw, found = state['raw'], state['found']
            if not found:
                self.missing.add(e['id'])
            label = e.get('qn', e['name'])
            if found and label not in self.given:
                self.given[label] = raw
            if state['conflict']:
                issues.append(_issue('INPUT_CONFLICT', 'The input "%s" got different values under different names. It is one input, so the first value is used.' % label, e['name'], 'warning', e['id']))

            def report(code, message, path=None, e=e):
                issues.append(_issue(code, message, e['name'], 'warning' if code == 'INPUT_FIELD' else 'error', e['id']))
            self.inputs[e['id']] = m.coerce(u, raw, e.get('t'), label, report, self.rt)
        # a value nested under an import name ({"rates": {...}}) is not reported when a part of it is not used
        for alias, _ in root['links']:
            if alias != '':
                used.add(alias)
        for key in _js_keys(values):
            if key in used or m.find(0, key):
                continue
            self.unknown.append(key)
            issues.append(_issue('UNKNOWN_INPUT', 'The input value "%s" is not used: the model has no input data element with this name.' % key, None, 'warning'))

    def warn_at(self, where, code, message):
        saved = self.rt.where, self.rt.cell
        self.rt.where, self.rt.cell = where, ''
        try:
            return self.rt.warn(code, message)
        finally:
            self.rt.where, self.rt.cell = saved

    def at_cell(self, label, fn):
        """Runs fn with the cell of a decision table as the place of its warnings."""
        saved = self.rt.cell
        self.rt.cell = label
        try:
            return fn()
        finally:
            self.rt.cell = saved

    def expr(self, node, scope):
        """A FEEL text: null for no text, a warning for a syntax error."""
        if node is None:
            return None
        if node[0] == '!':
            return self.rt.warn('FEEL_SYNTAX', node[1])
        try:
            return evaluate(node, scope, self.rt)
        except RecursionError:
            return self.rt.warn('TOO_DEEP', 'The expression is nested too deeply, or a function calls itself too many times. The result is null.')

    def tests(self, node, value, scope):
        if node[0] == '!':
            return self.rt.warn('FEEL_SYNTAX', node[1])
        try:
            return match_test(node, value, scope, self.rt)
        except RecursionError:
            return self.rt.warn('TOO_DEEP', 'The expression is nested too deeply, or a function calls itself too many times. The result is null.')

    # ------------------------------------------------------------ the graph

    def decision(self, d):
        did = d['id']
        if did in self.overrides:
            return self.overrides[did]
        done = self.results.get(did)
        if done is not None:
            return done['value']
        if did in self.visiting:
            return None
        self.visiting.append(did)
        result = {'id': did, 'name': d['name'], 'value': None, 'table': None, 'issues': []}
        structural = []
        variables = {}
        saved = self.rt.where
        saved_cell = self.rt.cell
        self.rt.cell = ''
        u = d.get('u', 0)
        before = self.cur[0]
        self.cur[0] = u
        try:
            for rid in d['req']:
                target = self.m.el[rid]
                if target['k'] == 'd' and rid in self.visiting:
                    loop = [self.m.el[x].get('qn', self.m.el[x]['name']) for x in self.visiting[self.visiting.index(rid):]] + [target.get('qn', target['name'])]
                    structural.append(_issue('CYCLE', 'There is a loop in the requirements: %s. A decision cannot need itself.' % ' → '.join(loop), d['name']))
                    self.bind(variables, u, target, None)
                    continue
                if target['k'] == 'i':
                    self.bind(variables, u, target, self.overrides[rid] if rid in self.overrides else self.inputs.get(rid))
                else:
                    self.bind(variables, u, target, self.decision(target))
            self.knowledge(d, variables, structural)
            start = len(self.rt.warnings)
            value = None
            if d.get('x') is None:
                structural.append(_issue('NO_LOGIC', 'The decision "%s" has no logic yet, so it has no result.' % d['name'], d['name']))
            else:
                trace = {}
                self.rt.where = d['name']
                outer = self.caller
                self.caller = did
                try:
                    value = self.expression(d['x'], Scope(variables), d['name'], trace)
                finally:
                    self.caller = outer
                result['table'] = trace.get('table')
                value = self.fit_type(value, d['t'] if 't' in d else d['x'].get('t'), 'The result of "%s"' % d['name'])
            result['value'] = value
            result['issues'] = structural + _issues_since(self.rt.warnings[start:], d['name'])
            self.structural.extend(structural)
        finally:
            self.rt.where = saved
            self.rt.cell = saved_cell
            self.visiting.pop()
            self.cur[0] = before
        self.results[did] = result
        return result['value']

    def bind(self, variables, u, target, value):
        """Puts the value of a required element into variables under the name that the logic of the model u uses."""
        name = target['vn']
        tu = target.get('u', 0)
        if tu == u:
            variables[name] = value
            return
        for alias in self.m.aliases(u, tu):
            if alias == '':
                # imported without a name: the plain name, but an element of the model itself with that name wins
                if name not in self.m.units[u]['names']:
                    variables[name] = value
                continue
            # "rates.Base rate": the import name is a context with the required elements of the imported model
            holder = variables.get(alias)
            if not isinstance(holder, dict):
                holder = variables[alias] = {}
            holder[name] = value

    def fit_type(self, value, ref, what):
        if value is None or not ref:
            return value
        value = date_as_datetime(value, ref)
        m = self.m
        u = self.cur[0]
        if isinstance(value, list) and len(value) == 1 and not m.is_collection(u, ref) and (ref in _SIMPLE or m.lookup_type(u, ref) is not None):
            if m.mismatch(u, value[0], ref, self.rt) is None:
                return value[0]
        why = m.mismatch(u, value, ref, self.rt)
        if not why:
            return value
        if m.is_collection(u, ref) and not isinstance(value, list) and m.mismatch(u, [value], ref, self.rt) is None:
            return [value]
        return self.rt.warn('TYPE_MISMATCH', '%s does not fit its type %s: %s. So the result is null.' % (what, ref, why))

    def knowledge(self, e, variables, structural):
        u = e.get('u', 0)
        for kid in e.get('know', []):
            target = self.m.el[kid]
            self.bind(variables, u, target, self.callable(target))
            for s in self.graph_issues.get(kid, []):
                if s not in structural:
                    structural.append(s)

    def _fit_argument(self, value, ref, u=None):
        m = self.m
        u = self.cur[0] if u is None else u
        if isinstance(value, list) and len(value) == 1 and not m.is_collection(u, ref) and m.mismatch(u, value[0], ref, self.rt) is None:
            return value[0]
        if not isinstance(value, list) and m.is_collection(u, ref) and m.mismatch(u, [value], ref, self.rt) is None:
            return [value]
        return value

    def recorded(self, e, params, invoke):
        """Wraps the function of a BKM or a decision service so that each call is written to the list of calls."""
        name = e['name']

        def call(args, names=None):
            value = invoke(args, names)
            if len(self.invocations) < 500:
                named = {}
                for i, p in enumerate(params):
                    named[p] = to_json(args[i] if i < len(args) else None)
                self.invocations.append({'function': name, 'caller': self.caller, 'arguments': named, 'result': to_json(value)})
            return value
        return call

    def callable(self, e):
        eid = e['id']
        fn = self.functions.get(eid)
        if fn is not None:
            return fn
        name = e['name']
        if e['k'] == 'b':
            logic = e.get('x')
            if logic is None or logic.get('body') is None:
                fn = FFunc(name, [], self.recorded(e, [], lambda args, names=None: self.warn_at(name, 'NO_LOGIC', 'The BKM "%s" has no logic yet, so a call gives null.' % name)))
            else:
                holder = {}
                params = [p[0] for p in logic['params']]
                fn = FFunc(name, params, self.recorded(e, params, lambda args, names=None: holder['fn'].invoke(args, names)))
                self.functions[eid] = fn
                variables = {e['vn']: fn}
                structural = []
                self.knowledge(e, variables, structural)
                self.graph_issues[eid] = structural
                # the body runs as logic of the model that the BKM belongs to, also when another model calls it
                holder['fn'] = self.within(e.get('u', 0), lambda: self.function_value(name, logic, Scope(variables), name))
                return fn
        else:
            u = e.get('u', 0)
            ids = list(e['in']) + list(e['dec'])
            params = [self.m.el[i]['vn'] for i in ids]
            # each output has the name of its decision; an output of an imported model with the name of another output
            # has the name with the import name ("other.Out"), so that no value is lost
            count = {}
            for oid in e['out']:
                count[self.m.el[oid]['name']] = count.get(self.m.el[oid]['name'], 0) + 1

            def run_call(args, names):
                saved = self.rt.where, self.rt.cell
                self.rt.where, self.rt.cell = name, ''
                try:
                    inner = Run(self.m, self.rt, self)
                    inner.inputs = self.inputs
                    if len(args) > len(ids) or (len(args) < len(ids) and names is None):
                        return self.rt.warn('BAD_ARGUMENT', '"%s" takes %d value%s (%s), but the call gives %d. So the call gives null.' % (name, len(ids), '' if len(ids) == 1 else 's', ', '.join(params) or 'none', len(args)))
                    for i, tid in enumerate(ids):
                        value = args[i] if i < len(args) else None
                        target = self.m.el[tid]
                        ref = target.get('t')
                        if value is not None and ref:
                            tu = target.get('u', 0)
                            value = self._fit_argument(value, ref, tu)
                            why = self.m.mismatch(tu, value, ref, self.rt)
                            if why:
                                return self.rt.warn('BAD_ARGUMENT', '"%s" was called with a value that does not fit "%s" of type %s: %s. So the call gives null.' % (name, params[i], ref, why))
                        inner.overrides[tid] = value
                    out = {}
                    for oid in e['out']:
                        target = self.m.el[oid]
                        tu = target.get('u', 0)
                        alias = '' if tu == u else next((a for a in self.m.aliases(u, tu) if a != ''), '')
                        key = '%s.%s' % (alias, target['name']) if count[target['name']] > 1 and alias else target['name']
                        out[key] = inner.decision(target)
                    for s in inner.structural:
                        self.warn_at(s.get('element'), s['code'], s['message'])
                    self.last_service = inner.results
                    keys = list(out)
                    return self.fit_type(out[keys[0]] if len(keys) == 1 else out, e.get('t'), 'The result of the decision service "%s"' % name)
                finally:
                    self.rt.where, self.rt.cell = saved

            def call(args, names=None):
                return self.within(u, lambda: run_call(args, names))
            fn = FFunc(name, params, self.recorded(e, params, call))
        self.functions[eid] = fn
        return fn

    def function_value(self, name, fdef, scope, where):
        params = [p[0] for p in fdef['params']]

        def call(args, names=None):
            saved = self.rt.where, self.rt.cell
            self.rt.where, self.rt.cell = where, ''
            try:
                if fdef.get('fk') and fdef['fk'] != 'FEEL':
                    return self.rt.warn('UNSUPPORTED', '"%s" is a %s function. Only FEEL functions can be evaluated.' % (name, fdef['fk']))
                if fdef.get('body') is None:
                    return None
                if self.depth > 150:
                    return self.rt.warn('RECURSION', '"%s" calls itself too many times (more than 150 levels).' % name)
                variables = {}
                for i, p in enumerate(fdef['params']):
                    value = args[i] if i < len(args) else None
                    ref = p[1]
                    if value is not None and ref:
                        value = date_as_datetime(self._fit_argument(value, ref), ref)
                        why = self.m.mismatch(self.cur[0], value, ref, self.rt)
                        if why:
                            return self.rt.warn('BAD_ARGUMENT', '"%s" was called with a value that does not fit the parameter "%s" of type %s: %s. So the call gives null.' % (name, p[2], ref, why))
                    variables[p[0]] = value
                self.depth += 1
                try:
                    result = self.expression(fdef['body'], Scope(variables, scope), where, {})
                    what = 'The result of "%s"' % name
                    return self.fit_type(self.fit_type(result, fdef['body'].get('t'), what), fdef.get('t'), what)
                finally:
                    self.depth -= 1
            finally:
                self.rt.where, self.rt.cell = saved
        # the function belongs to the model whose logic made it: its types are the types of that model
        home = self.cur[0]

        def run(args, names=None):
            return call(args, names) if self.cur[0] == home else self.within(home, lambda: call(args, names))
        return FFunc(name, params, run)

    # ------------------------------------------------------------ boxed expressions

    def expression(self, x, scope, where, trace):
        value = self.expression_value(x, scope, where, trace)
        if x.get('t') and x['k'] != 'fn':
            return self.fit_type(value, x['t'], 'The value of an expression in "%s"' % where)
        return value

    def expression_value(self, x, scope, where, trace):
        k = x['k']
        if k == 'lit':
            if x.get('e') is None:
                return self.rt.warn('EMPTY_EXPRESSION', '"%s" has an empty expression, so the result is null.' % where)
            return self.expr(x['e'], scope)
        if k == 'table':
            return self.table(x, scope, where, trace)
        if k == 'fn':
            return self.function_value(where, x, scope, where)
        if k == 'ctx':
            ctx = {}
            inner = Scope(ctx, scope)
            for name, ref, entry in x['entries']:
                v = self.expression(entry, inner, where, {}) if entry is not None else None
                if name is None:
                    return v
                ctx[_norm_name(name)] = self.fit_type(v, ref, 'The context entry "%s"' % name)
            return ctx
        if k == 'call':
            fn = self.expression(x['callee'], scope, where, {}) if x.get('callee') is not None else None
            if not isinstance(fn, FFunc):
                return self.rt.warn('NOT_A_FUNCTION', 'The invocation in "%s" calls "%s", but that is not a function that is known here.' % (where, x.get('calleeText') or 'the function'))
            sigs = fn.signatures or [fn.params]
            names = [_norm_name(b[0]) for b in x['bind']]
            params = next((s for s in sigs if all(n in s for n in names)), fn.params)
            args = [None] * len(params)
            last = -1
            for bname, entry in x['bind']:
                n = _norm_name(bname)
                v = self.expression(entry, scope, where, {}) if entry is not None else None
                if n not in params:
                    self.rt.warn('BAD_ARGUMENT', '"%s" has no parameter "%s". Its parameters are: %s.' % (fn.name, bname, ' or '.join(', '.join(s) or '(none)' for s in sigs)))
                else:
                    at = params.index(n)
                    args[at] = v
                    last = max(last, at)
            if fn.signatures:
                args = args[:last + 1]
            return fn.invoke(args)
        if k == 'list':
            return [self.expression(i, scope, where, {}) for i in x['items']]
        if k == 'rel':
            rows = []
            for cells in x['rows']:
                row = {}
                for i, (cname, ref) in enumerate(x['cols']):
                    entry = cells[i] if i < len(cells) else None
                    v = self.expression(entry, scope, where, {}) if entry is not None else None
                    row[_norm_name(cname)] = self.fit_type(v, ref, 'The value in the relation column "%s"' % cname)
                rows.append(row)
            return rows
        if k == 'boxed':
            return self.boxed(x['kind'], x.get('var') or '', x['parts'], scope, where)
        return self.rt.warn('UNSUPPORTED', '"%s" uses a boxed "%s" expression. It cannot be evaluated yet.' % (where, x.get('what', k)))

    def boxed(self, kind, iterator, parts, scope, where):
        def run(name, s):
            e = parts.get('body' if name in ('return', 'satisfies') else name)
            return self.expression(e, s, where, {}) if e is not None else None
        variable = _norm_name(iterator or 'item')

        def not_boolean(what, v):
            return self.rt.warn('BAD_CONDITION', '%s must give true or false, but it gave %s. So the result is null.' % (what, fmt(v)))

        def items():
            v = run('in', scope)
            return None if v is None else (v if isinstance(v, list) else [v])
        if kind == 'conditional':
            c = run('if', scope)
            if c is not None and not isinstance(c, bool):
                return not_boolean('The condition of the boxed "if"', c)
            return run('then' if c is True else 'else', scope)
        if kind == 'filter':
            lst = items()
            if lst is None:
                return None
            kept = []
            for item in lst:
                variables = dict([('item', item)] + list(item.items())) if isinstance(item, dict) else {'item': item}
                m = run('match', Scope(variables, scope))
                if m is not None and not isinstance(m, bool):
                    return not_boolean('The test of the boxed filter', m)
                if m is True:
                    kept.append(item)
            return kept
        if kind == 'for':
            lst = items()
            return None if lst is None else [run('return', Scope({variable: item}, scope)) for item in lst]
        if kind in ('some', 'every'):
            lst = items()
            if lst is None:
                return None
            results = [run('satisfies', Scope({variable: item}, scope)) for item in lst]
            odd = next((r for r in results if r is not None and not isinstance(r, bool)), _MISSING)
            if odd is not _MISSING:
                return not_boolean('The test of the boxed "%s"' % kind, odd)
            want = kind == 'every'
            if any(r is (not want) for r in results):
                return not want
            return want if all(r is want for r in results) else None
        return self.rt.warn('UNSUPPORTED', '"%s" uses a boxed "%s" expression. It cannot be evaluated yet.' % (where, kind))

    # ------------------------------------------------------------ decision tables

    def table(self, t, scope, where, trace):
        rt = self.rt
        input_values = [self.at_cell('Input column %d: ' % (c + 1), lambda n=n: self.expr(n, scope)) for c, n in enumerate(t['in'])]
        matched = []
        for r, rule in enumerate(t['rules']):
            every = True
            for column in range(len(t['in'])):
                node = rule['in'][column] if column < len(rule['in']) else None
                m = True if node is None else self.at_cell('Rule %d, input column %d: ' % (r + 1, column + 1), lambda: self.tests(node, input_values[column], scope))
                if m is not True:
                    every = False
            if every:
                matched.append(r)

        def output_of(r):
            values = []
            for column, o in enumerate(t['out']):
                outs = t['rules'][r]['out']
                label = 'Rule %d, output column %d: ' % (r + 1, column + 1)
                values.append(self.at_cell(label, lambda: self.fit_type(self.expr(outs[column] if column < len(outs) else None, scope), o.get('t'), 'The output')))
            return self.combine(t['out'], values)
        info = {'inputs': input_values, 'matched': matched, 'selected': matched, 'default': False}
        trace['table'] = info

        def fail(code, message):
            info['selected'] = []
            return rt.warn(code, message)
        hp = t['hp']
        agg = t.get('agg')
        multi = hp in ('COLLECT', 'RULE ORDER', 'OUTPUT ORDER')
        if not matched:
            info['default'] = True
            if hp == 'COLLECT' and agg == 'COUNT':
                return _D0
            defaults = [self.at_cell('Output column %d: ' % (c + 1), lambda o=o: self.fit_type(self.expr(o['def'], scope), o.get('t'), 'The default output')) if o.get('def') is not None else None for c, o in enumerate(t['out'])]
            has_default = any(o.get('def') is not None for o in t['out'])
            if multi:
                if agg:
                    return self.combine(t['out'], defaults) if has_default else None
                return [self.combine(t['out'], defaults)] if has_default else []
            if has_default:
                return self.combine(t['out'], defaults)
            rt.warn('NO_RULE_MATCHED', 'No rule of "%s" matches these inputs (%s), so the result is null.' % (where, ', '.join('%s = %s' % (text, fmt(v)) for text, v in zip(t['inText'], input_values))))
            return None
        if hp == 'UNIQUE':
            if len(matched) > 1:
                return fail('HIT_POLICY_UNIQUE', 'Rules %s of "%s" all match. With hit policy UNIQUE only one rule may match, so the result is null.' % (_rule_numbers(matched), where))
            return output_of(matched[0])
        if hp == 'FIRST':
            info['selected'] = [matched[0]]
            return output_of(matched[0])
        if hp == 'ANY':
            outputs = [output_of(r) for r in matched]
            if any(feel_equals(o, outputs[0]) is not True for o in outputs):
                return fail('HIT_POLICY_ANY', 'Rules %s of "%s" match but give different outputs. With hit policy ANY all matching rules must give the same output, so the result is null.' % (_rule_numbers(matched), where))
            return outputs[0]
        if hp in ('PRIORITY', 'OUTPUT ORDER'):
            order = self.priority_order(t, matched, scope, output_of)
            if order is None:
                return fail('HIT_POLICY_PRIORITY', 'Hit policy %s of "%s" needs a list of output values. The order of the list is the priority.' % (hp, where))
            if hp == 'PRIORITY':
                info['selected'] = [order[0][0]]
                return order[0][1]
            info['selected'] = [o[0] for o in order]
            return [o[1] for o in order]
        if hp == 'RULE ORDER':
            return [output_of(r) for r in matched]
        outputs = [output_of(r) for r in matched]
        if not agg:
            return outputs
        if agg == 'COUNT':
            return Decimal(len(outputs))
        if len(t['out']) > 1:
            return fail('HIT_POLICY_COLLECT', 'Hit policy COLLECT with %s works only with one output column.' % agg)
        if agg == 'SUM':
            if not all(is_num(o) for o in outputs):
                return fail('HIT_POLICY_COLLECT', 'COLLECT with SUM needs numbers, but the matching rules of "%s" give %s.' % (where, fmt(outputs)))
            total = _D0
            for o in outputs:
                total = None if total is None else _num_op('+', total, o)
            return total
        best = outputs[0]
        for o in outputs:
            c = None if (o is None or best is None) else feel_compare(o, best)
            if c is None:
                return fail('HIT_POLICY_COLLECT', 'COLLECT with %s cannot compare the outputs %s of "%s".' % (agg, fmt(outputs), where))
            if (c < 0) if agg == 'MIN' else (c > 0):
                best = o
        return best

    @staticmethod
    def combine(outputs, values):
        if len(outputs) == 1:
            return values[0]
        return dict((_norm_name(o.get('name') or 'output %d' % (i + 1)), values[i]) for i, o in enumerate(outputs))

    def priority_order(self, t, matched, scope, output_of):
        lists = []
        for c, o in enumerate(t['out']):
            node = o.get('ov')
            if node is None:
                lists.append(None)
                continue
            label = 'Output column %d: ' % (c + 1)
            if node[0] == '!':
                self.at_cell(label, lambda: self.rt.warn('FEEL_SYNTAX', node[1]))
                lists.append(None)
                continue
            if node[0] != 'ut':
                lists.append(None)
                continue
            lists.append(self.at_cell(label, lambda: [evaluate(n, scope, self.rt) for n in node[1]]))
        if not any(l is not None for l in lists):
            return None
        big = 2 ** 53 - 1

        def rank(value):
            out = []
            for i, l in enumerate(lists):
                if l is None:
                    out.append(0)
                    continue
                if len(t['out']) == 1:
                    v = value
                elif isinstance(value, dict):
                    v = value.get(_norm_name(t['out'][i].get('name') or 'output %d' % (i + 1)))
                else:
                    v = None
                at = next((n for n, x in enumerate(l) if feel_equals(x, v) is True), -1)
                out.append(big if at < 0 else at)
            return out
        rows = []
        for r in matched:
            value = output_of(r)
            rows.append((r, value, rank(value)))
        rows.sort(key=lambda x: (x[2], x[0]))
        return rows


# ---------------------------------------------------------------- the clock of now() and today()

_CLOCK_RE = _re.compile(r'^([0-9]{4})-([0-9]{2})-([0-9]{2})(?:T([0-9]{2}):([0-9]{2})(?::([0-9]{2})(\.[0-9]{1,9})?)?(Z|[+-][0-9]{2}:[0-9]{2})?)?\Z', _re.I)


def parse_clock(text, label='"now"'):
    """The text of a fixed clock: (seconds since 1970, offset in seconds), or a text that says what is wrong."""
    t = _js_trim(str(text))
    example = 'for example 2026-12-09T10:00:00Z (UTC) or 2026-12-09T10:00:00+01:00'
    m = _CLOCK_RE.match(t)
    if not m:
        return '%s must be a date and time as ISO text with a time zone offset, %s, not %s.' % (label, example, _json.dumps(text))
    y, mo, d, h, mi, s, frac, zone = m.groups()
    if h is not None and zone is None:
        return '%s %s has no time zone offset: add Z for UTC, or the offset of the place, %s.' % (label, _json.dumps(t), example)
    year, month, day = int(y), int(mo), int(d)
    hour, minute, second = int(h or 0), int(mi or 0), int(s or 0)
    if not (1 <= month <= 12) or day < 1 or day > days_in_month(year, month) or hour > 23 or minute > 59 or second > 59:
        return '%s %s is not a real date and time.' % (label, _json.dumps(t))
    offset = 0
    if zone and zone.upper() != 'Z':
        oh, om = int(zone[1:3]), int(zone[4:6])
        if oh > 14 or om > 59:
            return '%s %s has a time zone offset that does not exist.' % (label, _json.dumps(t))
        offset = (-1 if zone[0] == '-' else 1) * (oh * 3600 + om * 60)
    ms = int(_math.floor(float(frac) * 1000)) if frac else 0
    total = days_from_civil(year, month, day) * 86400 + hour * 3600 + minute * 60 + second - offset
    return (Decimal(total) + Decimal(ms) / 1000, offset)


# ---------------------------------------------------------------- decide: a decision with JSON values

MAX_WHY = 16


def short_number(text, places=4):
    """The text of a decimal number with at most `places` decimals (half up); below 1 the leading zeros do not count."""
    m = _re.match(r'^(-?)(\d+)\.(\d+)$', text)
    if m and _re.match(r'^0+$', m.group(2)):
        places += len(_re.match(r'^0*', m.group(3)).group(0))
    if not m or len(m.group(3)) <= places:
        return text
    digits = [int(c) for c in m.group(2) + m.group(3)[:places]]
    if m.group(3)[places] >= '5':
        i = len(digits) - 1
        while i >= 0 and digits[i] == 9:
            digits[i] = 0
            i -= 1
        if i >= 0:
            digits[i] += 1
        else:
            digits.insert(0, 1)
    whole = ''.join(str(x) for x in digits[:len(digits) - places]) or '0'
    frac = ''.join(str(x) for x in digits[len(digits) - places:]).rstrip('0')
    out = '%s.%s' % (whole, frac) if frac else whole
    return ('-' if m.group(1) and _re.search(r'[1-9]', out) else '') + out


def show(value, most=0):
    text = fmt(value)
    if type_of(value) == 'number':
        text = short_number(text)
    return _js_cut(text, most)


def phrase(entry):
    e = entry.strip()
    for pattern, words in ((r'^>=\s*(.+)$', 'is %s or more'), (r'^<=\s*(.+)$', 'is %s or less'), (r'^>\s*(.+)$', 'is more than %s'), (r'^<\s*(.+)$', 'is below %s')):
        m = _re.match(pattern, e, _re.S)
        if m:
            return words % m.group(1)
    if _re.match(r'^[\[\(\]].*\.\..*[\]\)\[]$', e, _re.S):
        return 'is in %s' % e
    m = _re.match(r'^not\s*\((.+)\)$', e, _re.S)
    if m:
        return 'is not %s' % m.group(1)
    if _re.match(r'^"(?:[^"\\]|\\.)*"(\s*,\s*"(?:[^"\\]|\\.)*")+$', e) or _re.match(r'^-?[\d.]+(\s*,\s*-?[\d.]+)+$', e):
        return 'is one of %s' % e
    if _re.match(r'^(true|false|null|-?[\d.]+|"(?:[^"\\]|\\.)*")$', e):
        return 'is %s' % e
    return 'matches %s' % e


_POLICY_LABELS = {'UNIQUE': 'Unique', 'FIRST': 'First', 'PRIORITY': 'Priority', 'ANY': 'Any', 'COLLECT': 'Collect', 'RULE ORDER': 'Rule order', 'OUTPUT ORDER': 'Output order'}


def why_text(t, trace, value):
    """"Rule 2 matched. Credit score 668 is in [620..720)." for a decision table."""
    rules = trace['selected'] or trace['matched']
    labels = t['why']['labels']

    def inputs():
        return ', '.join('%s %s' % (labels[i], show(trace['inputs'][i], 30)) for i in range(len(labels)))
    if not rules:
        return 'No rule matched.' + (' The default output was used.' if trace['default'] and value is not None else '') + (' Inputs: %s.' % inputs() if labels else '')

    def reasons(r):
        entries = t['why']['entries'][r] if r < len(t['why']['entries']) else []
        out = []
        for i in range(len(labels)):
            entry = entries[i] if i < len(entries) and entries[i] is not None else '-'
            if entry.strip() and entry.strip() != '-':
                out.append('%s %s %s' % (labels[i], show(trace['inputs'][i], 30), phrase(entry)))
        return out
    policy = _POLICY_LABELS.get(t['hp'], t['hp'])
    if len(rules) == 1:
        rs = reasons(rules[0])
        sentence = ' and '.join(rs) + '.' if rs else 'It accepts every input.'
        others = [r for r in trace['matched'] if r != rules[0]]
        text = 'Rule %d matched. %s%s' % (rules[0] + 1, sentence[0].upper(), sentence[1:])
        if others:
            more = 'Rule %d matched too' % (others[0] + 1) if len(others) == 1 else 'Rules %s and %d matched too' % (', '.join(str(r + 1) for r in others[:-1]), others[-1] + 1)
            text += ' %s; hit policy %s chose rule %d.' % (more, policy, rules[0] + 1)
        return text
    return 'Rules %s and %d matched (hit policy %s).' % (', '.join(str(r + 1) for r in rules[:-1]), rules[-1] + 1, policy)


def rule_notes(t, trace):
    rules = trace['selected'] or trace['matched']
    out = []
    for r in rules:
        for line in (t['why']['notes'][r] if r < len(t['why']['notes']) else []):
            if line not in out:
                out.append(line)
    return out


def _absent_fields(schema, value, path, out, depth=0):
    """The fields of a structure that a value leaves out, by path (null is given; a field that is not there is not)."""
    if value is None or depth > 8 or not isinstance(schema, dict):
        return
    props = schema.get('properties')
    if isinstance(props, dict) and isinstance(value, dict):
        for field, s in props.items():
            at = '%s.%s' % (path, field)
            if field not in value:
                out.append(dict([('name', at)] + ([('description', s['description'])] if isinstance(s, dict) and isinstance(s.get('description'), str) else []) + [('schema', s)]))
            else:
                _absent_fields(s, value[field], at, out, depth + 1)
    elif schema.get('type') == 'array' and isinstance(schema.get('items'), dict) and isinstance(value, list):
        for i, item in enumerate(value):
            _absent_fields(schema['items'], item, '%s[%d]' % (path, i + 1), out, depth + 1)


def _dedupe(items):
    out = []
    for x in items:
        if x not in out:
            out.append(x)
    return out


class Decider(object):
    """decide(inputs) for the decisions of the model, as the decision script of DMN Workbench does it."""

    def __init__(self, data):
        self.model = Model(data)
        self.facts = data['decide']

    @property
    def decisions(self):
        return [self.facts['items'][n]['info'] for n in self.facts['offered']]

    def info(self, name):
        item = self.facts['items'].get(name)
        return item['info'] if item else None

    def _find(self, name):
        offered = self.facts['offered']
        if not name:
            if len(offered) == 1:
                return self.facts['items'][offered[0]]
            return 'Name the decision: %s.' % ', '.join('"%s"' % n for n in offered)
        item = self.facts['items'].get(name)
        if item is not None:
            return item
        others = self.facts.get('others') or []
        more = ' Other decisions of the model: %s.' % ', '.join('"%s"' % n for n in others) if others else ''
        return '"%s" is not a decision of this model. The decisions: %s.%s' % (name, ', '.join('"%s"' % n for n in offered), more)

    def decide(self, inputs, decision=None, explain='brief', allow_missing=False, now=None):
        limit = _sys.getrecursionlimit()
        if limit >= _FRAMES:
            return self._decide(inputs, decision, explain, allow_missing, now)
        _sys.setrecursionlimit(_FRAMES)
        try:
            return self._decide(inputs, decision, explain, allow_missing, now)
        finally:
            _sys.setrecursionlimit(limit)

    def _decide(self, inputs, decision, explain, allow_missing, now):
        if now is not None:
            clock = parse_clock(now)
            if isinstance(clock, str):
                return {'decision': decision or '', 'status': 'error', 'problems': [clock]}
            rt = Rt(clock[0], clock[1])
        else:
            rt = Rt()
        item = self._find(decision)
        if isinstance(item, str):
            return {'decision': decision or '', 'status': 'error', 'problems': [item]}
        name = item['info']['name']
        if not isinstance(inputs, dict):
            return {'decision': name, 'status': 'error', 'problems': ['The inputs must be a JSON object with a value for each input, by input name.']}
        if explain not in ('none', 'brief', 'full'):
            return {'decision': name, 'status': 'error', 'problems': ['"explain" must be none, brief or full, not %s.' % _json.dumps(explain)]}
        if item.get('service'):
            return self._call_service(item, inputs, rt, explain, allow_missing)
        known = item['info']['inputs']
        ids = item['inputIds']
        problems = []
        known_names = set(i['name'] for i in known)
        for key in _js_keys(inputs):
            if key in known_names:
                continue
            if key in self.facts['modelInputs']:
                problems.append('"%s" is an input of the model, but "%s" does not use it.' % (key, name))
            elif key in self.facts['elementNames']:
                problems.append('"%s" is a decision of the model, not an input: the model makes its value, so the value given for it is not used.' % key)
        run = Run(self.model, rt)
        issues = []
        run.load_inputs(inputs, issues)
        missing = [i for i in known if ids[i['name']] in run.missing]
        missing_names = set(i['name'] for i in missing)
        unknown = ['The input value "%s" is not used: the model has no input data element with this name.%s' % (k, self._wrap_hint(k, inputs)) for k in run.unknown]
        absent = []
        for i in known:
            if i['name'] not in missing_names:
                _absent_fields(i['schema'], run.given.get(i['name']), i['name'], absent)
        known_ids = set(ids.values())
        wrong = _dedupe(issue_text(x) for x in issues if x.get('input') in known_ids)
        if (missing or absent) and not allow_missing:
            out = {'decision': name, 'status': 'needs-input', 'needs': missing + absent}
            if problems or unknown or wrong:
                out['problems'] = problems + unknown + wrong
            return out
        refused = _dedupe(issue_text(x) for x in issues if x['severity'] == 'error')
        if refused:
            return {'decision': name, 'status': 'error', 'problems': problems + unknown + refused}
        empty = [i['name'] for i in missing] + [a['name'] for a in absent]
        if empty:
            problems.append('No value for %s: read as null.' % ', '.join('"%s"' % n for n in empty))
        for did, _ in item['targets']:
            run.decision(self.model.el[did])
        all_issues = issues + list(run.structural) + [_issue(w[0], w[1], w[2]) for w in rt.warnings]
        result = {}
        for did, rname in item['targets']:
            r = run.results.get(did)
            result[rname] = to_json(r['value']) if r else None
        for x in all_issues:
            text = issue_text(x)
            if text not in problems:
                problems.append(text)
        failed = any(_is_fault(x) for x in all_issues)
        out = {'decision': name, 'status': 'decided', 'result': result}
        if explain != 'none':
            out['why'] = self._brief_why([t[0] for t in item['targets']], run.results)
        if explain == 'full':
            out['trace'] = self._trace([t[0] for t in item['targets']], run.results, run.invocations)
        return self._finish(out, failed, problems)

    @staticmethod
    def _wrap_hint(key, inputs):
        if key == 'inputs' and isinstance(inputs.get('inputs'), dict):
            return ' Give the input values at the top level of the case ({"<input name>": <value>, …}), not inside "inputs". The "example" of describe has them in its "inputs".'
        return ''

    @staticmethod
    def _finish(out, failed, problems):
        # a number that JSON cannot hold: the result would show null
        huge = []
        result = out.get('result') or {}
        for k in _js_keys(result):
            _infinite_paths(result[k], k, huge)
        if huge:
            problems.append('The result %s is a number that is too large for JSON (more than about 1.8e308).' % ', '.join('"%s"' % h for h in huge))
        if failed or huge:
            out['status'] = 'error'
            out.pop('result', None)
            out.pop('why', None)
        if problems:
            out['problems'] = problems
        return out

    def _call_service(self, item, inputs, rt, explain, allow_missing):
        info = item['info']
        params = info['inputs']
        name = info['name']
        problems = []
        names = set(p['name'] for p in params)
        for key in _js_keys(inputs):
            if key in names:
                continue
            via = [p['fromDecision']['name'] for p in params if p.get('fromDecision') and key in p['fromDecision']['inputs']]
            if via:
                hint = ' It is an input of %s: make %s first with decide --decision "%s", and give the result as the value of "%s".' % (' and '.join('"%s"' % v for v in via), 'these decisions' if len(via) > 1 else 'that decision', via[0], via[0])
            else:
                hint = self._wrap_hint(key, inputs)
            problems.append('"%s" is not a parameter of "%s": it is not used.%s' % (key, name, hint))
        input_keys = set(item['inputKeys'])
        probe = Run(self.model, Rt())
        read = []
        probe.load_inputs(inputs, read)
        wrong = _dedupe(issue_text(x) for x in read if x['severity'] == 'error' and x.get('input') in input_keys)
        missing = [p for p in params if p['name'] not in inputs]
        for p in params:
            _absent_fields(p['schema'], inputs.get(p['name']), p['name'], missing)
        if missing and not allow_missing:
            out = {'decision': name, 'status': 'needs-input', 'needs': missing}
            if problems or wrong:
                out['problems'] = problems + wrong
            return out
        if missing:
            problems.append('No value for %s: read as null.' % ', '.join('"%s"' % m['name'] for m in missing))
        # one call of the service, as the engine makes it (the values in the types of the parameters)
        ds = self.model.el[item['service']]
        run = Run(self.model, rt)
        issues = []
        run.load_inputs({}, issues)
        fn = run.callable(ds)
        refs = list(ds['in']) + list(ds['dec'])
        values = []
        for i, p in enumerate(fn.params):
            target = self.model.el[refs[i]]

            def report(code, message, path=None):
                issues.append(_issue(code, message, ds['name'], 'warning' if code == 'INPUT_FIELD' else 'error'))
            values.append(self.model.coerce(target.get('u', 0), inputs.get(params[i]['name']) if i < len(params) else None, target.get('t'), p, report, rt))
        value = fn.invoke(values)
        all_issues = issues + list(run.structural) + [_issue(w[0], w[1], w[2]) for w in rt.warnings]
        targets = item['targets']
        one = value[0] if len(targets) > 1 and isinstance(value, list) and len(value) == 1 else value
        result = {}
        if len(targets) == 1:
            result[targets[0][1]] = to_json(value)
        else:
            for did, rname in targets:
                # the call names an output of an imported model with the import name when another output has its name
                dname = self.model.el[did]['name']
                key = rname if rname != dname and sum(1 for t, _ in targets if self.model.el[t]['name'] == dname) > 1 else dname
                result[rname] = to_json(one.get(key)) if isinstance(one, dict) else None
        for text in wrong + [issue_text(x) for x in all_issues]:
            if text not in problems:
                problems.append(text)
        failed = bool(wrong) or any(_is_fault(x) for x in all_issues)
        out = {'decision': name, 'status': 'decided', 'result': result}
        if explain != 'none':
            given = [self.model.el[i].get('qn', self.model.el[i]['name']) for i in ds['dec']]
            inside = run.last_service or {}
            reasons = self._brief_why([t[0] for t in targets], inside)
            head = '"%s" is a decision service: it ran as one call%s.' % (name, ', with the values given for %s' % ', '.join('"%s"' % n for n in given) if given else '')
            out['why'] = [head] + (reasons or ['%s is %s.' % (rname, show(from_json(result[rname]), 200)) for _, rname in targets])
        if explain == 'full':
            out['trace'] = self._trace([t[0] for t in targets], run.last_service or {}, run.invocations)
        return self._finish(out, failed, problems)

    _LOGIC = {'table': 'decision table', 'lit': 'FEEL', 'fn': 'function', 'ctx': 'context', 'call': 'invocation', 'list': 'list', 'rel': 'relation', 'unsup': 'unsupported'}

    def _step(self, did, results):
        r = results.get(did)
        if r is None:
            return None
        d = self.model.el[did]
        x = d.get('x')
        k = x.get('k') if x else None
        logic = 'none' if x is None else (x.get('kind') if k == 'boxed' else self._LOGIC.get(k, k))
        step = {'decision': d.get('qn', d['name']), 'value': to_json(r['value']), 'logic': logic}
        if k == 'table' and r.get('table'):
            step['why'] = why_text(x, r['table'], r['value'])
            rules = r['table']['selected'] or r['table']['matched']
            if rules:
                step['rules'] = [n + 1 for n in rules]
            notes = rule_notes(x, r['table'])
            if notes:
                step['notes'] = notes
        elif k == 'lit':
            step['why'] = 'FEEL: %s' % (x.get('text') or '').strip()
        if r['issues']:
            step['problems'] = [issue_text(i) for i in r['issues']]
        return step

    def _trace(self, targets, results, invocations):
        """explain full: each decision under the results that ran, the deepest first, and each call of a function."""
        order = []
        seen = set()
        queue = list(targets)
        while queue:
            did = queue.pop(0)
            if did in seen:
                continue
            seen.add(did)
            order.append(did)
            queue.extend(rid for rid in self.model.el[did]['req'] if self.model.el[rid]['k'] == 'd')
        steps = [s for s in (self._step(did, results) for did in order) if s is not None]
        steps.reverse()
        calls = []
        for c in invocations:
            call = {'function': c['function']}
            if c['caller'] is not None and c['caller'] in self.model.el and 'u' not in self.model.el[c['caller']]:
                call['calledBy'] = self.model.el[c['caller']]['name']
            call['arguments'] = c['arguments']
            call['result'] = c['result']
            calls.append(call)
        return {'decisions': steps, 'calls': calls}

    def _reason(self, did, results):
        r = results.get(did)
        if r is None:
            return None
        d = self.model.el[did]
        x = d.get('x') or {}
        notes = ''
        if x.get('k') == 'table' and r.get('table'):
            logic = why_text(x, r['table'], r['value'])
            n = rule_notes(x, r['table'])
            if n:
                notes = ' Notes: %s' % ' | '.join(n)
        elif x.get('k') == 'lit':
            text = 'FEEL: %s' % _js_trim(x.get('text') or '')
            logic = _js_cut(text, 200)
        else:
            logic = ''
        return ('%s is %s. %s%s' % (d.get('qn', d['name']), show(r['value'], 200), logic, notes)).strip()

    def _brief_why(self, targets, results):
        lines = []
        seen = set()

        def add(did):
            if did is None or did in seen or len(lines) >= MAX_WHY:
                return False
            line = self._reason(did, results)
            if not line:
                return False
            seen.add(did)
            lines.append(line)
            return True
        for did in targets:
            add(did)

        def is_table(did):
            return (self.model.el[did].get('x') or {}).get('k') == 'table'
        queue = [did for did in targets if not is_table(did)]
        while queue and len(lines) < MAX_WHY:
            did = queue.pop(0)
            for rid in self.model.el[did]['req']:
                if self.model.el[rid]['k'] == 'd' and add(rid) and not is_table(rid):
                    queue.append(rid)
        return lines


# ---------------------------------------------------------------- the API of the module

MODEL = None
# The name and version of the module, and where it comes from (the build sets them below the runtime).
PACKAGE = None
IDENTITY = None


def load(data):
    """Reads the model data (the build puts it at the end of this file)."""
    global MODEL
    MODEL = Decider(data)
    return MODEL


def decide(inputs, decision=None, explain='brief', allow_missing=False, now=None):
    """Makes a decision. `inputs`: a dict with a value for each input, by name (as JSON gives them).

    Returns a dict: "decision", "status" (decided, needs-input or error), "result" (the value of each result, by
    name), "why" (the reason lines), "needs" (the inputs to give), "problems". Numbers are Decimal: json_text()
    writes them exactly.
    """
    return MODEL.decide(inputs, decision, explain, allow_missing, now)


def describe():
    """The decisions that the model offers: for each one its inputs and results, with a JSON Schema each."""
    out = {'model': MODEL.model.data['model'], 'decisions': MODEL.decisions, 'otherDecisions': MODEL.facts.get('others', [])}
    if IDENTITY:
        out = dict([('package', PACKAGE), ('identity', IDENTITY)] + list(out.items()))
    return out


def _no_constant(name):
    raise ValueError('%s is not a JSON value.' % name)


def _read_json(text):
    """JSON as the engine reads it (JSON.parse of JavaScript): each number is a binary number, so 1e-400 is 0,
    1e400 is too large, and 12345678901234567890 is 12345678901234567000. NaN and Infinity are not JSON. A number
    in a JSON string ("1e-400") stays exact, as in the engine."""
    return _json.loads(text, parse_float=float, parse_int=float, parse_constant=_no_constant)


# ---------------------------------------------------------------- Excel: the helpers of =PY cells
#
# In a workbook with Python in Excel, a row of cases gives its inputs as cells under a header row of input names
# ("Request.amount" for a field of a structure). A blank cell: the value is missing. "#null": null. A list: a;b;c, or
# JSON text. assess(header, row) gives one row: the status, the value of each result, a message and the reason.

def _plain(v):
    """A cell value as pandas or numpy gives it, as a plain Python value. None for a blank cell."""
    if v is None:
        return None
    if type(v).__name__ in ('NaTType', 'NAType'):
        return None
    if hasattr(v, 'to_pydatetime'):
        try:
            return v.to_pydatetime()
        except Exception:
            return None
    if hasattr(v, 'item') and not isinstance(v, (str, bytes, list, dict)):
        try:
            v = v.item()
        except Exception:
            pass
    if isinstance(v, float) and v != v:
        return None
    return v


def _cells(x):
    """The cells of one row: a DataFrame or Series of one row, a list, or one value."""
    if x is None:
        return []
    if hasattr(x, 'columns') and hasattr(x, 'values'):
        rows = x.values.tolist()
        return [_plain(v) for v in (rows[0] if rows else [])]
    if hasattr(x, 'tolist'):
        x = x.tolist()
    if isinstance(x, (list, tuple)):
        if x and isinstance(x[0], (list, tuple)):
            x = x[0]
        return [_plain(v) for v in x]
    return [_plain(x)]


def _schema_type(schema):
    if not isinstance(schema, dict):
        return None
    if isinstance(schema.get('type'), str):
        return schema['type']
    enum = schema.get('enum')
    if isinstance(enum, list) and enum:
        return 'number' if isinstance(enum[0], (int, float)) and not isinstance(enum[0], bool) else 'string'
    return None


def _cell_value(v, schema, separator=';', expected=False):
    """The value of a cell by the type of its input: _MISSING for a blank cell, None for #null. A number typed as text
    in the cell of an input stays text: the input is read as the engine reads a number in a text (34 digits, and
    an error beyond 1e6000). `expected`: the cell of an expected result, where such a text is the number."""
    import datetime as _dt
    kind = _schema_type(schema)
    if v is None:
        return _MISSING
    if isinstance(v, str):
        t = _js_trim(v)
        if t == '':
            return _MISSING
        if t.lower() == '#null':
            return None
        if kind in ('array', 'object', None) and t[:1] in ('[', '{'):
            try:
                return _read_json(t)
            except ValueError:
                return t
        if kind in ('number', 'integer'):
            n = _exact(t) if expected and _NUM_TEXT.match(t) else None
            return t if n is None else n
        if kind == 'boolean':
            return True if t.lower() == 'true' else (False if t.lower() == 'false' else t)
        if kind == 'array':
            items = schema.get('items') if isinstance(schema.get('items'), dict) else {}
            out = [_cell_value(x, items, separator, expected) for x in t.split(separator)]
            return [x for x in out if x is not _MISSING]
        return t
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        if kind == 'string':
            return num_text(float_num(float(v)))
        if kind == 'array':
            return [v]
        return v
    if isinstance(v, _dt.datetime):
        if kind == 'string':
            # a date cell: the text of a date for a date input, of a date and time for a date and time input
            midnight = (v.hour, v.minute, v.second, v.microsecond) == (0, 0, 0, 0)
            if schema.get('format') == 'date' or (midnight and 'T' not in str(schema.get('pattern', ''))):
                return v.date().isoformat()
            return v.replace(microsecond=0).isoformat() if not v.microsecond else v.isoformat()
        return v
    return v


def _fields_of(rest, schema, depth=0):
    """The fields of the rest of a column name, read against the field names of the type (the longest first)."""
    if rest == '':
        return [], schema
    props = schema.get('properties') if isinstance(schema, dict) else None
    if not isinstance(props, dict) or depth > 30:
        return None
    for f in sorted(props, key=len, reverse=True):
        if rest != f and not rest.startswith(f + '.'):
            continue
        below = _fields_of(rest[len(f) + 1:], props[f], depth + 1)
        if below is not None:
            return [f] + below[0], below[1]
    return None


def _input_of(path, info):
    """The input and the fields of a column name: "Request.amount" is the field amount of the input Request. A name
    of an input or a field can have a dot ("net.income"): the longest name that fits comes first."""
    for i in sorted(info['inputs'], key=lambda x: len(x['name']), reverse=True):
        if path != i['name'] and not path.startswith(i['name'] + '.'):
            continue
        found = _fields_of(path[len(i['name']) + 1:], i['schema'])
        if found is not None:
            return i['name'], found[0], found[1]
    return None


def case_inputs(header, row, decision=None):
    """The inputs of a row of cells, by the names in the header row. Columns that are not inputs are not read."""
    item = MODEL._find(decision)
    if isinstance(item, str):
        raise ValueError(item)
    info = item['info']
    names = _cells(header)
    values = _cells(row)
    inputs = {}
    for i, name in enumerate(names):
        if name is None or i >= len(values):
            continue
        target = _input_of(str(name).strip(), info)
        if target is None:
            continue
        input_name, fields, schema = target
        value = _cell_value(values[i], schema)
        if value is _MISSING:
            continue
        if not fields:
            inputs[input_name] = value
            continue
        node = inputs.setdefault(input_name, {})
        if not isinstance(node, dict):
            continue
        for f in fields[:-1]:
            node = node.setdefault(f, {})
            if not isinstance(node, dict):
                break
        else:
            node[fields[-1]] = value
    return inputs


def _excel_value(v):
    """A result value for a cell: a number, a text, true or false; a list or a structure as JSON text."""
    if v is None:
        return ''
    if isinstance(v, bool):
        return v
    if isinstance(v, Decimal):
        return int(v) if v == v.to_integral_value() and abs(v) < Decimal(10) ** 15 else float(v)
    if isinstance(v, (int, float, str)):
        return v
    return json_text(v)


_STATUS_WORDS = {'decided': 'decided', 'needs-input': 'needs input', 'error': 'error'}


def columns(decision=None):
    """The header of the columns that assess() fills: Status, each result, Message, Why."""
    item = MODEL._find(decision)
    if isinstance(item, str):
        raise ValueError(item)
    return [['Status'] + [r['name'] for r in item['info']['results']] + ['Message', 'Why']]


def assess(header, row, decision=None, now=None):
    """One row of cases: [[status, result 1, result 2, ..., message, why]]. A row with no input values stays blank."""
    item = MODEL._find(decision)
    if isinstance(item, str):
        return [['error', item, '']]
    results = item['info']['results']
    inputs = case_inputs(header, row, decision)
    # a row with no values stays blank; a decision with no inputs is made at once
    if not inputs and item['info']['inputs']:
        return [[''] * (len(results) + 3)]
    out = decide(inputs, decision, 'brief', False, now)
    status = out['status']
    values = [_excel_value(out['result'].get(r['name'])) if status == 'decided' else '' for r in results]
    if status == 'needs-input':
        message = 'Give a value for: %s.' % ', '.join(n['name'] for n in out.get('needs', []))
        if out.get('problems'):
            message += ' ' + ' '.join(out['problems'])
    elif status == 'error':
        message = ' '.join(out.get('problems') or [])
    else:
        message = ''
    return [[_STATUS_WORDS.get(status, status)] + values + [message[:30000], '\n'.join(out.get('why') or [])[:30000]]]


_YM_TEXT = _re.compile(r'^(-?)P(?:([0-9]+)Y)?(?:([0-9]+)M)?\Z')
_DT_TEXT = _re.compile(r'^(-?)P(?:([0-9]+)D)?(?:T(?:([0-9]+)H)?(?:([0-9]+)M)?(?:([0-9]+(?:\.[0-9]+)?)S)?)?\Z')


def _same_text(e, a):
    """A text result: equal, or the same duration or time in another form ("PT36H" and "P1DT12H", "+00:00" and "Z")."""
    if e == a:
        return True
    # a part with very many digits is compared as text (int() of Python refuses 4,300 digits)
    big = lambda x: any(g is not None and len(g) > 40 for g in x.groups()[1:])
    m, n = _YM_TEXT.match(e), _YM_TEXT.match(a)
    if m and n and not big(m) and not big(n) and (m.group(2) or m.group(3)) and (n.group(2) or n.group(3)):
        months = lambda x: (-1 if x.group(1) else 1) * (int(x.group(2) or 0) * 12 + int(x.group(3) or 0))
        return months(m) == months(n)
    m, n = _DT_TEXT.match(e), _DT_TEXT.match(a)
    if m and n and not big(m) and not big(n) and any(m.group(i) for i in range(2, 6)) and any(n.group(i) for i in range(2, 6)):
        secs = lambda x: (-1 if x.group(1) else 1) * (int(x.group(2) or 0) * 86400 + int(x.group(3) or 0) * 3600 + int(x.group(4) or 0) * 60 + Decimal(x.group(5) or 0))
        return secs(m) == secs(n)
    utc = lambda t: t[:-6] + 'Z' if _re.search(r'\d{2}:\d{2}(:\d{2}(\.\d+)?)?[+-]00:00$', t) else t
    return utc(e) == utc(a)


def _same(a, e):
    """Is the actual value what the test case expects? The rule of `dmn test`: a number at the precision of the
    expected number, a structure by the fields that the test case gives, a list item by item."""
    if isinstance(e, bool) or isinstance(a, bool):
        return isinstance(a, bool) and isinstance(e, bool) and a == e
    if isinstance(e, (int, float, Decimal)):
        if isinstance(a, str) and _NUM_TEXT.match(_js_trim(a)):
            a = _exact(_js_trim(a))
        if not isinstance(a, (int, float, Decimal)):
            return False
        x, y = _num(a), _num(e)
        if x is None or y is None:
            return x is y
        try:
            if x == y or abs(x - y) <= Decimal('1e-9') * abs(y):
                return True
        except ArithmeticError:
            return False
        try:
            exponent = y.normalize().as_tuple().exponent
            places = -exponent if isinstance(exponent, int) and exponent < 0 else 0
            return places > 0 and x.quantize(Decimal(1).scaleb(-places), rounding=_decimal.ROUND_HALF_UP) == y
        except ArithmeticError:
            return False
    if isinstance(e, list):
        return isinstance(a, list) and len(a) == len(e) and all(_same(x, y) for x, y in zip(a, e))
    if isinstance(e, dict):
        return isinstance(a, dict) and all(_same(a.get(k, _MISSING), e[k]) for k in e)
    if isinstance(e, str) and isinstance(a, str):
        return _same_text(e, a)
    return e == a or (e is None and a is _MISSING)


def test(header, row, expect_header, expect_row, decision=None, slots=None, now=None):
    """One test case of the sheet "Test cases": [[pass or fail, status, result 1, ..., message, why]]. The case runs
    as `dmn test` runs it (a missing input is read as null); each result with a value in the expected cells must be
    the same. `slots`: the number of result cells (blank cells after the results), so that the message and the
    reason of each part of the sheet are in the same columns."""
    item = MODEL._find(decision)
    if isinstance(item, str):
        return [['fail', 'error'] + [''] * int(slots or 0) + [item, '']]
    results = item['info']['results']
    schemas = dict((r['name'], r.get('schema') or {}) for r in results)
    expected = {}
    names = _cells(expect_header)
    values = _cells(expect_row)
    for i, name in enumerate(names):
        if name is None or i >= len(values) or str(name).strip() not in schemas:
            continue
        value = _cell_value(values[i], schemas[str(name).strip()], expected=True)
        if value is not _MISSING:
            expected[str(name).strip()] = value
    out = decide(case_inputs(header, row, decision), decision, 'brief', True, now)
    status = out['status']
    got = out.get('result') or {}
    wrong = []
    if status != 'decided':
        wrong.append(' '.join(out.get('problems') or ['The status is "%s".' % status]))
    else:
        for name, value in expected.items():
            if not _same(got.get(name), value):
                wrong.append('%s: expected %s, got %s.' % (name, json_text(from_json(value)), json_text(from_json(got.get(name)))))
    if not expected:
        wrong.append('The row has no expected value.')
    values_out = [_excel_value(got.get(r['name'])) if status == 'decided' else '' for r in results]
    values_out += [''] * max(0, int(slots or 0) - len(values_out))
    check = 'fail' if wrong else 'pass'
    return [[check, _STATUS_WORDS.get(status, status)] + values_out + [' '.join(wrong)[:30000], '\n'.join(out.get('why') or [])[:30000]]]


def why(header, row, decision=None, now=None):
    """The reason of the decision of a row, one line for each step."""
    out = decide(case_inputs(header, row, decision), decision, 'brief', False, now)
    return '\n'.join(out.get('why') or out.get('problems') or [])


def assess_table(table, decision=None, now=None):
    """All rows of a table with a header row (xl("A1:H20", headers=True)): a header row and one row for each case."""
    rows = [columns(decision)[0]]
    names = list(table.columns) if hasattr(table, 'columns') else list(table[0])
    data = table.values.tolist() if hasattr(table, 'values') else [list(r) for r in table[1:]]
    for r in data:
        rows.append(assess([names], [r], decision, now)[0])
    return rows


_USAGE = '''Usage:
  python %(file)s decide [inputs.json | -] [--decision NAME] [--explain none|brief|full] [--allow-missing] [--now TIME]
  python %(file)s describe

decide reads the inputs as one JSON object (a file, or - for standard input) and writes the outcome as JSON.
TIME is a date and time with a time zone offset, for example 2026-12-11T10:00:00Z.
Exit code: 0 decided, 1 needs inputs or an error of the decision, 2 a wrong command line or file.'''


def main(argv=None):
    import sys
    # Read and write UTF-8 on each system. On Windows, a pipe or a file uses the code page of the system (for
    # example cp1252): a character such as "→" stopped the output, and UTF-8 inputs could not be read.
    for stream, encoding, errors in ((sys.stdin, 'utf-8-sig', 'strict'), (sys.stdout, 'utf-8', 'strict'), (sys.stderr, 'utf-8', 'backslashreplace')):
        try:
            stream.reconfigure(encoding=encoding, errors=errors)
        except (AttributeError, ValueError, OSError):
            pass  # not a text stream of the system, for example a stream of a test
    argv = list(sys.argv[1:] if argv is None else argv)
    usage = _USAGE % {'file': (sys.argv[0].replace('\\', '/').split('/')[-1] if sys.argv and sys.argv[0] else 'model.py')}

    def fail(message):
        sys.stderr.write(message + '\n')
        return 2
    if not argv or argv[0] in ('-h', '--help', 'help'):
        sys.stdout.write(usage + '\n')
        return 0 if argv else 2
    command, rest = argv[0], argv[1:]
    if command == 'describe':
        sys.stdout.write(json_text(describe(), 2) + '\n')
        return 0
    if command == 'cases':
        # the check of the build: a JSON list of {"inputs", "decision", "now", "allowMissing", "explain"}
        if len(rest) != 1:
            return fail('cases takes one file.')
        with open(rest[0], encoding='utf-8') as f:
            cases = _read_json(f.read())
        out = []
        for c in cases:
            try:
                out.append(decide(c.get('inputs'), c.get('decision'), c.get('explain', 'none'), bool(c.get('allowMissing')), c.get('now')))
            except Exception as e:  # a fault of the port: the check shows it
                out.append({'status': 'crash', 'problems': ['%s: %s' % (type(e).__name__, e)]})
        sys.stdout.write(json_text(out) + '\n')
        return 0
    if command != 'decide':
        return fail('Unknown command "%s".\n%s' % (command, usage))
    opts = {'decision': None, 'explain': 'brief', 'allow_missing': False, 'now': None}
    source = None
    i = 0
    while i < len(rest):
        a = rest[i]
        key, _, value = a.partition('=')
        if key in ('--decision', '--explain', '--now'):
            if not _:
                i += 1
                if i >= len(rest):
                    return fail('%s needs a value.' % key)
                value = rest[i]
            opts[key[2:]] = value
        elif a == '--allow-missing':
            opts['allow_missing'] = True
        elif a.startswith('--'):
            return fail('Unknown option %s.\n%s' % (a, usage))
        elif source is None:
            source = a
        else:
            return fail('decide takes one file of inputs.')
        i += 1
    try:
        if source is None or source == '-':
            text = sys.stdin.read()
        else:
            with open(source, encoding='utf-8-sig') as f:
                text = f.read()
    except (OSError, UnicodeDecodeError) as e:
        # a file that is not there, or not UTF-8, is not a fault of the JSON: say which file (exit code 2)
        where = 'The standard input' if source in (None, '-') else 'The file of inputs "%s"' % source
        return fail('%s cannot be read: %s' % (where, getattr(e, 'strerror', None) or e))
    try:
        inputs = _read_json(text)
    except ValueError as e:
        return fail('The inputs are not a JSON object: %s' % e)
    out = decide(inputs, opts['decision'], opts['explain'], opts['allow_missing'], opts['now'])
    sys.stdout.write(json_text(out, 2) + '\n')
    return 0 if out['status'] == 'decided' else 1
