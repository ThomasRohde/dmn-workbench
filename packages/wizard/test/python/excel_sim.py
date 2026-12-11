# A stand-in for Python in Excel, for the tests of `--target excel` (standard library only).
#
# It reads a workbook that the build wrote, and runs its =PY cells as Excel does: sheet by sheet, row by row, all
# in one namespace, with xl() giving a range as a table (an object with `values.tolist()`, as a pandas DataFrame
# has), a number as a float, a blank cell as None. The last line of a script is its value. It writes the value of
# each =PY cell as JSON: {"Sheet": {"A1": value}}.
#
#   python excel_sim.py workbook.xlsx
import ast
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', 'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'p': 'http://schemas.microsoft.com/office/spreadsheetml/2023/python'}
REF = re.compile(r'^\$?([A-Z]+)\$?(\d+)$')


def col_index(letters):
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


class Values(object):
    def __init__(self, rows):
        self.rows = rows

    def tolist(self):
        return [list(r) for r in self.rows]


class Table(object):
    """What xl() gives for a range: a table with columns 0, 1, 2 ... (headers=False)."""

    def __init__(self, rows):
        self.values = Values(rows)
        self.columns = list(range(len(rows[0]) if rows else 0))


def read(path):
    z = zipfile.ZipFile(path)
    book = ET.fromstring(z.read('xl/workbook.xml'))
    rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    target = dict((r.get('Id'), r.get('Target')) for r in rels)
    sheets = []
    for s in book.find('m:sheets', NS):
        rid = s.get('{%s}id' % NS['r'])
        root = ET.fromstring(z.read('xl/' + target[rid]))
        cells = {}
        formulas = []
        for c in root.iter('{%s}c' % NS['m']):
            ref = c.get('r')
            f = c.find('m:f', NS)
            if f is not None:
                formulas.append((ref, f.text))
                continue
            t = c.get('t')
            if t == 'inlineStr':
                cells[ref] = ''.join(x.text or '' for x in c.iter('{%s}t' % NS['m']))
            elif t == 'b':
                cells[ref] = c.find('m:v', NS).text == '1'
            else:
                v = c.find('m:v', NS)
                cells[ref] = float(v.text) if v is not None else None
        sheets.append((s.get('name'), cells, formulas))
    py = ET.fromstring(z.read('xl/python.xml'))
    scripts = [s.find('p:code', NS).text or '' for s in py.find('p:pythonScripts', NS)]
    return sheets, scripts


def table(cells, rng):
    a, b = rng.split(':')
    (c1, r1), (c2, r2) = REF.match(a).groups(), REF.match(b).groups()
    rows = []
    for r in range(int(r1), int(r2) + 1):
        rows.append([cells.get('%s%d' % (_letters(c), r)) for c in range(col_index(c1), col_index(c2) + 1)])
    return Table(rows)


def _letters(i):
    s = ''
    n = i + 1
    while n:
        n, rem = divmod(n - 1, 26)
        s = chr(65 + rem) + s
    return s


def run(code, ns):
    tree = ast.parse(code)
    last = tree.body.pop() if tree.body and isinstance(tree.body[-1], ast.Expr) else None
    exec(compile(tree, '<PY>', 'exec'), ns)
    return eval(compile(ast.Expression(last.value), '<PY>', 'eval'), ns) if last is not None else None


def plain(v):
    if isinstance(v, (list, tuple)):
        return [plain(x) for x in v]
    if v is None or isinstance(v, (bool, int, float, str)):
        return v
    return str(v)


def main():
    sheets, scripts = read(sys.argv[1])
    ns = {'__name__': '__main__'}
    out = {}
    for name, cells, formulas in sheets:
        values = out.setdefault(name, {})
        for ref, formula in sorted(formulas, key=lambda f: (int(REF.match(f[0]).group(2)), col_index(REF.match(f[0]).group(1)))):
            m = re.match(r'^_xlfn\._xlws\.PY\((\d+),(\d),(.*)\)$', formula)
            if m is None:  # a formula of Excel (COUNTIF): not Python
                continue
            index, ranges = int(m.group(1)), m.group(3).split(',')
            code = scripts[index]
            for k, rng in enumerate(ranges):
                ns['_xl_arg_%d' % k] = table(cells, rng)
                code = code.replace('xl(%%P%d%%)' % (k + 2), '_xl_arg_%d' % k)
            try:
                values[ref] = plain(run(code, ns))
            except Exception as e:  # Excel shows #PYTHON! and the error
                values[ref] = {'error': '%s: %s' % (type(e).__name__, e)}
    sys.stdout.write(json.dumps(out))


if __name__ == '__main__':
    main()
