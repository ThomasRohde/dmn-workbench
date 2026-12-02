/**
 * The data of the Help view that the engine can check: FEEL examples with the result that the help
 * shows, the built-in functions by group, examples of problems, and the small table that shows the
 * hit policies. No UI here. `test/help.test.ts` runs every example on the engine.
 */

export interface FeelExample {
  feel: string;
  /** The result as the engine writes it (`formatValue`). */
  result: string;
  /** One short line that says what the example shows. */
  note?: string;
}
export interface FeelGroup {
  id: string;
  title: string;
  intro: string;
  examples: FeelExample[];
}

/** The values that the examples can use by name. They are the first test case of the loan sample. */
export const EXAMPLE_CONTEXT: Record<string, unknown> = {
  Applicant: { age: 34, 'monthly income': 5200, 'credit score': 668, employment: 'Employed' },
  'Loan request': { amount: 180000, rate: 0.041, months: 240 },
};
export const EXAMPLE_CONTEXT_TEXT = [
  'Applicant = {age: 34, monthly income: 5200, credit score: 668, employment: "Employed"}',
  'Loan request = {amount: 180000, rate: 0.041, months: 240}',
];

export const FEEL_GROUPS: FeelGroup[] = [
  {
    id: 'feel-values', title: 'Values',
    intro: 'FEEL has numbers, text, true and false, dates, times, durations, lists, contexts and null. Text goes in double quotes. null means "no value".',
    examples: [
      { feel: '42', result: '42', note: 'A number' },
      { feel: '"Approved"', result: '"Approved"', note: 'Text, in double quotes' },
      { feel: 'true', result: 'true', note: 'true or false' },
      { feel: '[1, 2, 3]', result: '[1, 2, 3]', note: 'A list' },
      { feel: '{name: "Ann", age: 34}', result: '{name: "Ann", age: 34}', note: 'A context: names with values' },
      { feel: 'date("2026-12-01")', result: 'date("2026-12-01")', note: 'A date' },
      { feel: 'null', result: 'null', note: 'No value' },
      { feel: '"Approved" instance of string', result: 'true', note: 'Ask for the type of a value' },
    ],
  },
  {
    id: 'feel-names', title: 'Names with spaces',
    intro: 'A name can have spaces: Loan request, monthly income. You write it as it is, with no quotes. A dot goes into a field. The engine knows the names of the model, so it reads them correctly.',
    examples: [
      { feel: 'Applicant.monthly income', result: '5200', note: 'The field "monthly income" of the input "Applicant"' },
      { feel: 'Applicant.monthly income * 12', result: '62400', note: 'A name with a space in a calculation' },
      { feel: 'Loan request.amount / Loan request.months', result: '750', note: 'Two names with spaces' },
    ],
  },
  {
    id: 'feel-arithmetic', title: 'Arithmetic',
    intro: 'Numbers are decimal numbers with 34 digits. So 0.1 + 0.2 is exactly 0.3. The signs are + - * / and ** (power). + also joins two texts.',
    examples: [
      { feel: '1 + 2 * 3', result: '7', note: '* and / go before + and -' },
      { feel: '(1 + 2) * 3', result: '9', note: 'Brackets change the order' },
      { feel: '2 ** 10', result: '1024', note: 'Power' },
      { feel: '0.1 + 0.2', result: '0.3', note: 'Exact decimal numbers' },
      { feel: '1 / 3', result: '0.3333333333333333333333333333333333', note: '34 digits' },
      { feel: '"Loan " + "request"', result: '"Loan request"', note: '+ joins two texts' },
      { feel: '-Applicant.age', result: '-34', note: 'A minus sign in front' },
    ],
  },
  {
    id: 'feel-comparison', title: 'Comparison and logic',
    intro: 'The signs are = != < <= > >=. One = sign compares. and, or and not() work on true and false.',
    examples: [
      { feel: 'Applicant.credit score >= 620', result: 'true' },
      { feel: 'Applicant.employment = "Student"', result: 'false', note: 'One = sign compares' },
      { feel: 'Applicant.employment != "Student"', result: 'true', note: 'Not equal' },
      { feel: '1 = 1.00', result: 'true', note: 'Numbers compare by value' },
      { feel: 'Applicant.age between 18 and 65', result: 'true', note: 'Both ends are included' },
      { feel: 'Applicant.age >= 18 and Applicant.credit score >= 720', result: 'false', note: 'and: both must be true' },
      { feel: 'Applicant.age < 25 or Applicant.credit score >= 620', result: 'true', note: 'or: one must be true' },
      { feel: 'not(Applicant.age < 25)', result: 'true', note: 'not turns true into false' },
    ],
  },
  {
    id: 'feel-ranges', title: 'Ranges and tests',
    intro: 'A range has two ends. A square bracket includes the end. A round bracket leaves it out. "in" tests a value. The input cells of a decision table are such tests, written without the value: >= 620 or [620..720).',
    examples: [
      { feel: '668 in [620..720)', result: 'true', note: 'From 620, up to but not 720' },
      { feel: '720 in [620..720)', result: 'false', note: 'The round bracket leaves 720 out' },
      { feel: '720 in [620..720]', result: 'true', note: 'The square bracket includes 720' },
      { feel: '668 in (< 620, >= 720)', result: 'false', note: 'A list of tests: one must fit' },
      { feel: '"Student" in ("Student", "Retired")', result: 'true', note: 'One of these values' },
      { feel: 'date("2026-06-15") in [date("2026-01-01")..date("2026-12-31")]', result: 'true', note: 'A range of dates' },
    ],
  },
  {
    id: 'feel-if', title: 'if',
    intro: 'if needs then and else. The condition must be true or false.',
    examples: [
      { feel: 'if Applicant.credit score >= 620 then "Medium" else "High"', result: '"Medium"' },
      { feel: 'if Applicant.age < 25 then "Young" else if Applicant.age < 65 then "Adult" else "Senior"', result: '"Adult"', note: 'One if inside another' },
    ],
  },
  {
    id: 'feel-for', title: 'for',
    intro: 'for makes a new list. It takes each item of a list, or each whole number of a range, and gives one result for it.',
    examples: [
      { feel: 'for x in [1, 2, 3] return x * 2', result: '[2, 4, 6]' },
      { feel: 'for i in 1..4 return i * i', result: '[1, 4, 9, 16]', note: 'The numbers 1 to 4' },
      { feel: 'for a in [1, 2], b in [10, 20] return a + b', result: '[11, 21, 12, 22]', note: 'Two lists: every pair' },
    ],
  },
  {
    id: 'feel-some-every', title: 'some and every',
    intro: 'some is true when one item fits. every is true when all items fit.',
    examples: [
      { feel: 'some x in [1, 5, 9] satisfies x > 8', result: 'true' },
      { feel: 'every x in [1, 5, 9] satisfies x > 8', result: 'false' },
    ],
  },
  {
    id: 'feel-lists', title: 'Lists and filters',
    intro: 'The first item has position 1. A negative position counts from the end. A condition in square brackets is a filter: it keeps the items that fit. In a filter, "item" is the current item.',
    examples: [
      { feel: '[10, 20, 30][1]', result: '10', note: 'The first item' },
      { feel: '[10, 20, 30][-1]', result: '30', note: 'The last item' },
      { feel: '[1, 2, 3, 4, 5][item > 2]', result: '[3, 4, 5]', note: 'A filter' },
      { feel: '[{name: "Ann", age: 34}, {name: "Bo", age: 19}][age >= 21]', result: '[{name: "Ann", age: 34}]', note: 'A filter on a field' },
      { feel: '[{name: "Ann", age: 34}, {name: "Bo", age: 19}].name', result: '["Ann", "Bo"]', note: 'One field of every item' },
      { feel: 'count([10, 20, 30])', result: '3', note: 'How many items' },
    ],
  },
  {
    id: 'feel-contexts', title: 'Contexts',
    intro: 'A context is a list of names with values. A later entry can use an earlier one. A dot reads one entry.',
    examples: [
      { feel: '{net: 2000, tax: net / 4, total: net + tax}', result: '{net: 2000, tax: 500, total: 2500}', note: 'Each entry can use the entries before it' },
      { feel: '{net: 2000, tax: net / 4, total: net + tax}.total', result: '2500', note: 'Read one entry' },
      { feel: '{double: function(x) x * 2, answer: double(21)}.answer', result: '42', note: 'An entry can be a function' },
    ],
  },
  {
    id: 'feel-dates', title: 'Dates and durations',
    intro: 'date(), time() and date and time() make a value from text. A duration is a length of time: P30D is 30 days, PT90M is 90 minutes, P1Y6M is one year and six months. You can add a duration to a date, and you can take one date from another.',
    examples: [
      { feel: 'date("2026-12-01") + duration("P30D")', result: 'date("2026-12-31")', note: '30 days later' },
      { feel: 'date("2026-12-24") - date("2026-12-01")', result: 'duration("P23D")', note: 'The time between two dates' },
      { feel: 'date("2026-12-01") < date("2026-12-24")', result: 'true', note: 'Dates compare' },
      { feel: 'date("2026-12-01").year', result: '2026', note: 'Parts: year, month, day, weekday' },
      { feel: 'date and time("2026-12-01T09:30:00") + duration("PT90M")', result: 'date and time("2026-12-01T11:00:00")', note: '90 minutes later' },
      { feel: 'time("09:30:00").hour', result: '9', note: 'Parts: hour, minute, second' },
      { feel: 'duration("P1Y6M") * 2', result: 'duration("P3Y")', note: 'A duration times a number' },
      { feel: 'years and months duration(date("1990-05-20"), date("2026-12-01")).years', result: '36', note: 'An age in whole years' },
      { feel: 'day of week(date("2026-12-01"))', result: '"Tuesday"' },
    ],
  },
];

export interface BuiltinInfo {
  name: string;
  /** One line that says what the function does. The common functions have it. */
  use?: string;
  /** A call that shows the function. The help shows its result, computed by the engine. */
  example?: string;
  result?: string;
}
export interface BuiltinGroup { id: string; title: string; functions: BuiltinInfo[] }

export const BUILTIN_GROUPS: BuiltinGroup[] = [
  {
    id: 'fn-conversion', title: 'Make a value',
    functions: [
      { name: 'date', use: 'A date from text, or from year, month and day.', example: 'date(2026, 12, 1)', result: 'date("2026-12-01")' },
      { name: 'time', use: 'A time from text, or from hour, minute and second.', example: 'time("14:30:00")', result: 'time("14:30:00")' },
      { name: 'date and time', use: 'A date with a time.', example: 'date and time("2026-12-01T14:30:00")', result: 'date and time("2026-12-01T14:30:00")' },
      { name: 'duration', use: 'A length of time from text.', example: 'duration("P2DT12H")', result: 'duration("P2DT12H")' },
      { name: 'years and months duration', use: 'The whole years and months between two dates.', example: 'years and months duration(date("2025-01-15"), date("2026-12-01"))', result: 'duration("P1Y10M")' },
      { name: 'number', use: 'A number from text.', example: 'number("1200.50")', result: '1200.5' },
      { name: 'string', use: 'Text from any value.', example: 'string(1200.5)', result: '"1200.5"' },
      { name: 'context', use: 'A context from a list of key and value pairs.', example: 'context([{key: "a", value: 1}])', result: '{a: 1}' },
    ],
  },
  {
    id: 'fn-text', title: 'Text',
    functions: [
      { name: 'string length', use: 'The number of characters.', example: 'string length("Approved")', result: '8' },
      { name: 'upper case', use: 'All letters as capital letters.', example: 'upper case("high")', result: '"HIGH"' },
      { name: 'lower case', use: 'All letters as small letters.', example: 'lower case("HIGH")', result: '"high"' },
      { name: 'substring', use: 'A part of a text: from a position, with a length.', example: 'substring("Approved", 1, 3)', result: '"App"' },
      { name: 'substring before', use: 'The text before a mark.', example: 'substring before("ann@example.com", "@")', result: '"ann"' },
      { name: 'substring after', use: 'The text after a mark.', example: 'substring after("ann@example.com", "@")', result: '"example.com"' },
      { name: 'contains', use: 'True when the text has this part.', example: 'contains("Self-employed", "employ")', result: 'true' },
      { name: 'starts with', use: 'True when the text starts with this part.', example: 'starts with("Self-employed", "Self")', result: 'true' },
      { name: 'ends with', use: 'True when the text ends with this part.', example: 'ends with("Self-employed", "ed")', result: 'true' },
      { name: 'replace', use: 'Put another text where a pattern fits.', example: 'replace("2026-12-01", "-", "/")', result: '"2026/12/01"' },
      { name: 'matches', use: 'True when the text fits a pattern (a regular expression).', example: 'matches("DK-1234", "[A-Z]{2}-[0-9]+")', result: 'true' },
      { name: 'split', use: 'Cut a text into a list.', example: 'split("a,b,c", ",")', result: '["a", "b", "c"]' },
      { name: 'string join', use: 'Join a list of texts into one text.', example: 'string join(["a", "b", "c"], ", ")', result: '"a, b, c"' },
    ],
  },
  {
    id: 'fn-number', title: 'Numbers',
    functions: [
      { name: 'decimal', use: 'Round to a number of decimals (half to even).', example: 'decimal(1100.2657, 2)', result: '1100.27' },
      { name: 'round half up', use: 'Round to a number of decimals, 5 goes up.', example: 'round half up(2.125, 2)', result: '2.13' },
      { name: 'round half down', use: 'Round to a number of decimals, 5 goes down.', example: 'round half down(2.125, 2)', result: '2.12' },
      { name: 'round up', use: 'Round away from zero.', example: 'round up(2.121, 2)', result: '2.13' },
      { name: 'round down', use: 'Round towards zero.', example: 'round down(2.129, 2)', result: '2.12' },
      { name: 'floor', use: 'The whole number below.', example: 'floor(2.7)', result: '2' },
      { name: 'ceiling', use: 'The whole number above.', example: 'ceiling(2.1)', result: '3' },
      { name: 'abs', use: 'The number without its sign.', example: 'abs(-5)', result: '5' },
      { name: 'modulo', use: 'What is left after a division.', example: 'modulo(17, 5)', result: '2' },
      { name: 'sqrt', use: 'The square root.', example: 'sqrt(16)', result: '4' },
      { name: 'log', use: 'The natural logarithm.' },
      { name: 'exp', use: 'e to the power of the number.' },
      { name: 'odd', use: 'True for an odd number.', example: 'odd(7)', result: 'true' },
      { name: 'even', use: 'True for an even number.', example: 'even(7)', result: 'false' },
    ],
  },
  {
    id: 'fn-list', title: 'Lists',
    functions: [
      { name: 'count', use: 'How many items.', example: 'count([4, 8, 15])', result: '3' },
      { name: 'sum', use: 'All numbers added.', example: 'sum([4, 8, 15])', result: '27' },
      { name: 'min', use: 'The smallest item.', example: 'min([4, 8, 15])', result: '4' },
      { name: 'max', use: 'The largest item.', example: 'max([4, 8, 15])', result: '15' },
      { name: 'mean', use: 'The average.', example: 'mean([4, 8, 15])', result: '9' },
      { name: 'median', use: 'The middle value.', example: 'median([4, 8, 15])', result: '8' },
      { name: 'product', use: 'All numbers multiplied.', example: 'product([2, 3, 4])', result: '24' },
      { name: 'stddev', use: 'The standard deviation.' },
      { name: 'mode', use: 'The values that come most often.', example: 'mode([1, 2, 2, 3])', result: '[2]' },
      { name: 'list contains', use: 'True when the list has this value.', example: 'list contains(["Low", "High"], "High")', result: 'true' },
      { name: 'all', use: 'True when every item is true.', example: 'all([true, false])', result: 'false' },
      { name: 'any', use: 'True when one item is true.', example: 'any([true, false])', result: 'true' },
      { name: 'append', use: 'Add items at the end.', example: 'append([1, 2], 3)', result: '[1, 2, 3]' },
      { name: 'concatenate', use: 'Join lists.', example: 'concatenate([1, 2], [3])', result: '[1, 2, 3]' },
      { name: 'insert before', use: 'Put an item at a position.', example: 'insert before([1, 3], 2, 2)', result: '[1, 2, 3]' },
      { name: 'remove', use: 'Take out the item at a position.', example: 'remove([1, 2, 3], 2)', result: '[1, 3]' },
      { name: 'list replace', use: 'Put another item at a position.', example: 'list replace([1, 2, 3], 2, 9)', result: '[1, 9, 3]' },
      { name: 'sublist', use: 'A part of a list: from a position, with a length.', example: 'sublist([1, 2, 3, 4], 2, 2)', result: '[2, 3]' },
      { name: 'reverse', use: 'The list from the end to the start.', example: 'reverse([1, 2, 3])', result: '[3, 2, 1]' },
      { name: 'index of', use: 'The positions of a value.', example: 'index of([1, 2, 1], 1)', result: '[1, 3]' },
      { name: 'union', use: 'Join lists and drop values that come twice.', example: 'union([1, 2], [2, 3])', result: '[1, 2, 3]' },
      { name: 'distinct values', use: 'Drop values that come twice.', example: 'distinct values([1, 2, 2, 3])', result: '[1, 2, 3]' },
      { name: 'flatten', use: 'Lists inside lists become one list.', example: 'flatten([[1, 2], [3]])', result: '[1, 2, 3]' },
      { name: 'sort', use: 'Sort with a function that says which item comes first.', example: 'sort([3, 1, 2], function(a, b) a < b)', result: '[1, 2, 3]' },
    ],
  },
  {
    id: 'fn-logic', title: 'True and false',
    functions: [
      { name: 'not', use: 'Turns true into false and false into true.', example: 'not(true)', result: 'false' },
      { name: 'is', use: 'True when two values are the same and of the same kind.', example: 'is(date("2026-12-01"), date("2026-12-01"))', result: 'true' },
    ],
  },
  {
    id: 'fn-date', title: 'Dates and times',
    functions: [
      { name: 'today', use: 'The date of today. The result changes every day, so be careful with it in a test case.' },
      { name: 'now', use: 'The date and time of this moment.' },
      { name: 'day of week', use: 'The name of the weekday.', example: 'day of week(date("2026-12-01"))', result: '"Tuesday"' },
      { name: 'month of year', use: 'The name of the month.', example: 'month of year(date("2026-12-01"))', result: '"December"' },
      { name: 'day of year', use: 'The number of the day in the year.', example: 'day of year(date("2026-12-01"))', result: '335' },
      { name: 'week of year', use: 'The number of the week (ISO).', example: 'week of year(date("2026-12-01"))', result: '49' },
    ],
  },
  {
    id: 'fn-context', title: 'Contexts',
    functions: [
      { name: 'get value', use: 'The value of one entry, by its name as text.', example: 'get value({a: 1, b: 2}, "b")', result: '2' },
      { name: 'get entries', use: 'All entries as a list of key and value pairs.', example: 'get entries({a: 1})', result: '[{key: "a", value: 1}]' },
      { name: 'context put', use: 'A copy of the context with one entry set.', example: 'context put({a: 1}, "b", 2)', result: '{a: 1, b: 2}' },
      { name: 'context merge', use: 'One context from a list of contexts.', example: 'context merge([{a: 1}, {b: 2}])', result: '{a: 1, b: 2}' },
    ],
  },
  {
    id: 'fn-range', title: 'Ranges and points in time',
    functions: [
      { name: 'before', use: 'True when the first value or range ends before the second starts.', example: 'before([1..5], [6..9])', result: 'true' },
      { name: 'after', use: 'True when the first value or range starts after the second ends.', example: 'after(10, [1..5])', result: 'true' },
      { name: 'includes', use: 'True when the range holds the value or the other range.', example: 'includes([1..10], 5)', result: 'true' },
      { name: 'during', use: 'True when the value or range lies inside the range.', example: 'during(5, [1..10])', result: 'true' },
      { name: 'overlaps', use: 'True when two ranges share a part.', example: 'overlaps([1..5], [4..9])', result: 'true' },
      { name: 'meets', use: 'True when the first range ends where the second starts.', example: 'meets([1..5], [5..9])', result: 'true' },
      { name: 'coincides', use: 'True when two values or ranges are the same.', example: 'coincides([1..5], [1..5])', result: 'true' },
      { name: 'range', use: 'A range from text.', example: '5 in range("[1..10]")', result: 'true' },
      { name: 'met by' }, { name: 'overlaps before' }, { name: 'overlaps after' }, { name: 'starts' }, { name: 'started by' }, { name: 'finishes' }, { name: 'finished by' },
    ],
  },
];

export interface ProblemExample {
  /** The FEEL text that gives the problem. */
  feel: string;
  /** The code of the problem that the engine reports. */
  code: string;
  /** A short name for the kind of problem. */
  title: string;
  /** What to do about it. */
  fix: string;
}

/** Problems of FEEL text. The help shows the message that the engine gives for each text. */
export const PROBLEM_EXAMPLES: ProblemExample[] = [
  { feel: 'Applicant.age +', code: 'FEEL_SYNTAX', title: 'The text is not complete', fix: 'Something is missing: a value, a bracket, a quote, or "then" and "else" after "if". The message says where. Finish the expression.' },
  { feel: 'Applicant.age + bonus', code: 'UNKNOWN_NAME', title: 'A name is not known', fix: 'The name is not an input, a decision or a function that this element reads. Check the spelling. Or draw a line on the Map from the node with that name to this node.' },
  { feel: 'Applicant.salary', code: 'UNKNOWN_FIELD', title: 'A field is not there', fix: 'The value has no field with this name. Check the spelling, or add the field to the data type.' },
  { feel: '"Score: " + Applicant.credit score', code: 'BAD_OPERAND', title: 'Two values do not fit together', fix: 'You cannot add a text and a number. Change the number into text first: string(Applicant.credit score).' },
  { feel: 'if Applicant.age then "Adult" else "Child"', code: 'BAD_CONDITION', title: 'The condition is not true or false', fix: 'The part after "if" must be a test, such as Applicant.age >= 18.' },
  { feel: '[10, 20, 30][0]', code: 'BAD_INDEX', title: 'A list position is wrong', fix: 'The first item has position 1. Position 0 does not exist. Use -1 for the last item.' },
  { feel: 'substring("Approved")', code: 'BAD_ARGUMENT', title: 'A function got the wrong values', fix: 'The message says what the function takes. Give it the right number and kind of values.' },
];

export interface HitPolicyDemo {
  policy: 'UNIQUE' | 'FIRST' | 'PRIORITY' | 'ANY' | 'COLLECT' | 'RULE ORDER' | 'OUTPUT ORDER';
  aggregation?: 'COUNT';
  letter: string;
  label: string;
  /** One line that says what the policy does. */
  line: string;
  /** The result for the demo table and the score 710, as the engine writes it. */
  result: string;
  /** The code of the problem that the engine reports, when it reports one. */
  problem?: string;
}

/** The demo table: three rules on one input. For the score 710, rule 1 and rule 2 match. */
export const HIT_DEMO = {
  input: 'score',
  value: 710,
  outputName: 'Grade',
  /** The order of this list is the priority, for PRIORITY and OUTPUT ORDER. */
  outputValues: '"Good", "Ok", "Low"',
  rules: [
    { when: '>= 620', then: '"Ok"' },
    { when: '>= 700', then: '"Good"' },
    { when: '< 620', then: '"Low"' },
  ],
};

export const HIT_POLICY_DEMOS: HitPolicyDemo[] = [
  { policy: 'UNIQUE', letter: 'U', label: 'Unique', line: 'Only one rule can match. Two matching rules are a mistake in the table.', result: 'null', problem: 'HIT_POLICY_UNIQUE' },
  { policy: 'FIRST', letter: 'F', label: 'First', line: 'The first rule that matches gives the result. So the order of the rules counts.', result: '"Ok"' },
  { policy: 'PRIORITY', letter: 'P', label: 'Priority', line: 'Of the matching rules, the one with the highest output gives the result. The list of output values gives the order.', result: '"Good"' },
  { policy: 'ANY', letter: 'A', label: 'Any', line: 'Many rules can match, but they must all give the same result.', result: 'null', problem: 'HIT_POLICY_ANY' },
  { policy: 'COLLECT', letter: 'C', label: 'Collect', line: 'The results of all matching rules, as a list.', result: '["Ok", "Good"]' },
  { policy: 'COLLECT', aggregation: 'COUNT', letter: 'C#', label: 'Collect as Count', line: 'Collect can also give one number: the sum, the count, the minimum or the maximum.', result: '2' },
  { policy: 'RULE ORDER', letter: 'R', label: 'Rule order', line: 'The results of all matching rules, in the order of the rules.', result: '["Ok", "Good"]' },
  { policy: 'OUTPUT ORDER', letter: 'O', label: 'Output order', line: 'The results of all matching rules, in the order of the list of output values.', result: '["Good", "Ok"]' },
];

/** The DMN text of the demo table with one hit policy. */
export function hitDemoXml(demo: Pick<HitPolicyDemo, 'policy' | 'aggregation'>): string {
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const rules = HIT_DEMO.rules.map((r, i) => `<rule id="rule${i + 1}"><inputEntry id="rule${i + 1}_in"><text>${esc(r.when)}</text></inputEntry><outputEntry id="rule${i + 1}_out"><text>${esc(r.then)}</text></outputEntry></rule>`).join('');
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="help_demo" name="Help demo" namespace="https://example.org/help-demo">',
    `<inputData id="in_score" name="${HIT_DEMO.input}"><variable id="in_score_var" name="${HIT_DEMO.input}" typeRef="number"/></inputData>`,
    `<decision id="d_grade" name="${HIT_DEMO.outputName}"><variable id="d_grade_var" name="${HIT_DEMO.outputName}"/>`,
    '<informationRequirement id="req_1"><requiredInput href="#in_score"/></informationRequirement>',
    `<decisionTable id="table_1" hitPolicy="${demo.policy}"${demo.aggregation ? ` aggregation="${demo.aggregation}"` : ''}>`,
    `<input id="input_1"><inputExpression id="input_1_expr" typeRef="number"><text>${HIT_DEMO.input}</text></inputExpression></input>`,
    `<output id="output_1" name="${HIT_DEMO.outputName}"><outputValues id="output_1_values"><text>${esc(HIT_DEMO.outputValues)}</text></outputValues></output>`,
    rules,
    '</decisionTable></decision></definitions>',
  ].join('');
}
