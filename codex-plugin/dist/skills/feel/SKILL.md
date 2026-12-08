---
name: feel
description: Use when you write, correct or explain a FEEL expression or a decision table cell (a unary test) in a DMN model. It gives the FEEL syntax that DMN Workbench evaluates, the difference between an expression and a unary test, the usual mistakes, and how to check FEEL through the workbench.
---

# FEEL in DMN Workbench

FEEL is the expression language of DMN. In a model, FEEL is in two places, with two different forms:

| Place | Form | Example |
|---|---|---|
| A literal expression, an output cell, a default output, a context entry | An **expression**: it gives a value. | `if Affordability then "Approved" else "Referred"` |
| An input cell of a decision table, the allowed values of a type | **Unary tests**: they test the value of the column. | `>= 720`, `[620..720)`, `"Gold", "Silver"`, `-` |

Do not mix them. An input cell does not repeat the column expression: write `>= 720`, not
`Applicant.credit score >= 720`.

## Check your FEEL

Do not trust FEEL that you did not check. With the workbench:

- `evaluate_case` evaluates the model for input values and gives each result with its reason.
- The answer of `propose_change` lists the problems of the proposed model. A FEEL syntax error or an
  unknown name is in that list. Correct it and propose again.
- `get_rule` gives the problems of one rule.

## Values

| Kind | How to write it |
|---|---|
| Number | `42`, `0.041`, `-3`. No thousands separator, and a point for decimals. |
| Text | `"High"`. Always double quotes. |
| Boolean | `true`, `false` |
| Date | `date("2026-01-31")` |
| Time | `time("14:30:00")` |
| Date and time | `date and time("2026-01-31T14:30:00")` |
| Duration | `duration("P10D")` (days and time), `duration("P1Y6M")` (years and months) |
| List | `[1, 2, 3]`. The first item is `list[1]`: positions start at 1. `list[-1]` is the last item. |
| Context | `{amount: 100, currency: "DKK"}`. Read a field with a point: `Order.amount`. |
| Range | `[1..10]`, `(1..10)`, `[1..10)`. A round bracket leaves the end value out. |
| No value | `null` |

Names can have spaces: `Applicant.monthly income`, `Credit risk category`. A name must be a name of
the model: an input data element, a decision that the element requires, a parameter, or a field of a
type. A decision can read another element only when it has a requirement to it. Add the requirement
with `add_requirement`, or give `requires` in `add_element`.

## Expressions

These examples are checked by the tests of the project against the engine.

<!-- feel examples: start -->
| Expression | Result |
|---|---|
| `1 + 2 * 3` | `7` |
| `2 ** 10` | `1024` |
| `0.1 + 0.2` | `0.3` |
| `10 / 4` | `2.5` |
| `"Dear " + "Ann"` | `"Dear Ann"` |
| `if 5 > 3 then "yes" else "no"` | `"yes"` |
| `5 between 1 and 10` | `true` |
| `"b" in ["a", "b"]` | `true` |
| `5 in [1..10]` | `true` |
| `not(true)` | `false` |
| `true and false` | `false` |
| `[1, 2, 3][2]` | `2` |
| `[1, 2, 3, 4][item > 2]` | `[3, 4]` |
| `[{n: 1, ok: true}, {n: 2, ok: false}][ok].n` | `[1]` |
| `for x in [1, 2, 3] return x * 2` | `[2, 4, 6]` |
| `some x in [1, 2, 3] satisfies x > 2` | `true` |
| `every x in [1, 2, 3] satisfies x > 2` | `false` |
| `sum([1, 2, 3])` | `6` |
| `count([1, 2, 3])` | `3` |
| `min([4, 2, 9])` | `2` |
| `max(4, 2, 9)` | `9` |
| `mean([1, 2, 3])` | `2` |
| `decimal(1100.2567, 2)` | `1100.26` |
| `round half up(2.5, 0)` | `3` |
| `floor(2.7)` | `2` |
| `ceiling(2.1)` | `3` |
| `abs(-5)` | `5` |
| `modulo(10, 3)` | `1` |
| `string length("abc")` | `3` |
| `upper case("abc")` | `"ABC"` |
| `substring("abcdef", 2, 3)` | `"bcd"` |
| `contains("abcdef", "cd")` | `true` |
| `starts with("abcdef", "ab")` | `true` |
| `replace("a-b", "-", "+")` | `"a+b"` |
| `string(42)` | `"42"` |
| `number("42")` | `42` |
| `append([1, 2], 3)` | `[1, 2, 3]` |
| `list contains([1, 2], 2)` | `true` |
| `distinct values([1, 1, 2])` | `[1, 2]` |
| `sort([3, 1, 2], function(a, b) a < b)` | `[1, 2, 3]` |
| `date("2026-03-01") + duration("P10D")` | `date("2026-03-11")` |
| `date("2026-03-01").year` | `2026` |
| `date("2026-03-11") - date("2026-03-01")` | `duration("P10D")` |
| `date("2026-03-01") < date("2026-03-11")` | `true` |
| `{a: 1, b: 2}.b` | `2` |
| `{base: 100, total: base * 1.25}.total` | `125` |
| `1 + null` | `null` |
| `null = null` | `true` |
| `"a" = 1` | `null` |
| `median([600, 700, 650])` | `650` |
| `max([1, 3, 2])` | `3` |
| `max([])` | `null` |
| `count([true, false, true][item = true])` | `2` |
| `[{front: 31, back: 43}, {front: 37, back: 47}][front >= 37].back` | `[47]` |
| `some l in [{front: 31}, {front: 37}] satisfies 35 <= l.front` | `true` |
| `min(for s in [[600, 650], [700]] return min(s))` | `600` |
<!-- feel examples: end -->

## Unary tests (input cells)

The value of the column is tested against the cell.

| Cell | Matches when the value |
|---|---|
| `-` | is anything (the cell does not test) |
| `"High"` | is equal to `"High"` |
| `"Gold", "Silver"` | is one of these (the comma means "or") |
| `>= 720` | is 720 or more |
| `[620..720)` | is from 620 up to, not including, 720 |
| `not("Student", "Retired")` | is none of these |
| `< date("2026-01-01")` | is before the date |
| `true` | is `true` |
| `null` | has no value |
| `< 580, null` | is below 580, or has no value |

In a cell, `?` is the value of the column, for a test that needs a function:
`string length(?) > 3`, `starts with(?, "DK")`.

## The usual mistakes

| Wrong | Right | Why |
|---|---|---|
| `'High'` | `"High"` | Text needs double quotes. |
| `High` in a cell | `"High"` | Without quotes it is a name, not text. The cell then matches nothing or gives an error. |
| `a == b` | `a = b` | Equality is one equals sign. |
| `a && b`, `a \|\| b`, `!a` | `a and b`, `a or b`, `not(a)` | FEEL uses words. |
| `x != null and x > 5` written as `x > 5` | Test for `null` first | A comparison with `null` gives `null`, not `false`. |
| `if a then b` | `if a then b else c` | `else` is necessary. |
| `list[0]` | `list[1]` | Positions start at 1. |
| `1,000.50` | `1000.50` | No thousands separator. |
| `10%` | `0.1` | No percent sign. |
| `Applicant.age >= 18` in an input cell | `>= 18` | The column expression is already `Applicant.age`. |
| `>= 18 and <= 65` in an input cell | `[18..65]` | Use a range in a cell. |
| `amount > 100` in an output cell that must give text | `if amount > 100 then "Large" else "Small"` | An output cell gives the value of the output. |
| `date(2026-01-31)` | `date("2026-01-31")` | The date is text inside the function. |
| A name of an element with no requirement | Add the requirement | A decision reads only what it requires. |

## null

- An operation with `null`, or with values of different kinds, gives `null`: `1 + null`, `"a" = 1`,
  `"5" > 3`. It does not give an error.
- In an input cell, a value of `null` matches only `-` and `null`.
- A decision table with no matching rule gives `null` (or the default output). That is the usual
  cause of an empty result. `analyze_table` finds such gaps.
- A function that gets a value of the wrong kind gives `null` with no error. A list where a number
  is expected (a COLLECT table with no `max()`) is the usual case. `if null > 1 then a else b`
  gives `b`, so the fault can look like a correct answer.

## Types

The base types are `number`, `string`, `boolean`, `date`, `time`, `date and time`,
`days and time duration`, `years and months duration` and `Any`. A model can define its own types
with fields and allowed values (see the skill `dmn-modeling`). Give each element and each column a
type: the check of a table (`analyze_table`) needs the types to find gaps and overlaps.
