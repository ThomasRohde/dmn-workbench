# Explore a decision

Use **Test cases → Explore**. Choose a decision or a service and a starting case. You can start with
**New case**, enter inputs and select **Use as starting case**. A missing input and a null value are
different. Select **Omit** or **Set null** to try each one.

Select a second saved case or edit the temporary copy. **Lock** keeps an input out of the editor and
the search. Both runs use one time. The test file can fix this time with `now`. The results show changed
steps and the final answer. **All steps** also shows the steps that stayed the same.

Select a step to open its rules, expressions and sources in Focus. **Pin on Map** marks the changed
decisions. Use **Return to Explore** to continue or **Unpin** to stop. Changing the model or the selected
test case clears the comparison. To keep the cases, enter the expected values under **Make two tests**,
review the proposal, accept and save. You decide the expectations.

Select **Present** on the comparison, or **Present a case** in the layout menu, to show the inputs,
the steps and the result. Check that the audience may see the data and the rules. Use the arrow keys to
move through the decision. **Open in Focus** takes you to the step in the editor.

On a failed test, **Show the first difference** opens the results at the first field or list item that
differs. Check the path above the values. A saved service can give a different result from the whole
model when the caller gives the value of an input decision. In that case the link shows the service result.

To try the basket without opening a file, choose **Five-minute lesson** in Help or the layout menu.
Enter your own expectations at the end. You can copy the two tests as YAML. The lesson keeps the
model and tests in memory and leaves the open files alone.

## Does the number of lines matter?

From `packages/workbench/samples`, with the command installed, try the following.

```
dmn explore basket-check.dmn --decision Shipping --case "Many pieces of one product" --split "Basket[1].quantity=6+6"
dmn explore basket-check.dmn --decision Shipping --case "Many pieces of one product" --vary "Basket[1].quantity=2..50" --split "Basket[1].quantity"
dmn explore basket-check.dmn --decision Shipping --case "Many pieces of one product" --vary "Basket[1].quantity=1..20" --want 25
dmn explore basket-check.dmn --decision "Line totals" --case "Large basket" --reverse Basket
```

The first command keeps the total quantity at 12 and copies the other fields of the line. The charge
changes from 25 to 10. The second command compares each quantity with every split into two positive
whole numbers. It checks 1 + 10 and 10 + 1 separately. For this sample 55 of 1,225 comparisons change
the answer. The first is 11 split into 1 and 10. The third command asks for the first quantity with a
charge of 25. The fourth reverses a list.

In the editor, select **Many pieces of one product**, **Shipping** and **Split into 6 + 6**. Select
**Find the first difference** and **Search range**. The first match becomes the pair you can review.
Set **First part** to 2. You can now split the 11 into 2 and 9. **Return to Explore** keeps the split.
**Reset the copy** takes you back to the saved 12.
In **Run in the terminal**, copy the command from a saved example. The command uses the folder that
contains the model. A command without a change runs the starting case only. The command is unavailable
for unsaved files or names that are unsafe to quote.

## Why did the final result stay the same?

Open [Disaster recovery plan](../examples/aws-disaster-recovery/disaster-recovery-plan.dmn).
Select the base case and **Recovery strategy**. Under **Edit the copy and lock inputs**, change
**RTO minutes** from 120 to 240. The RTO strategy changes. The final result stays at Pilot light.
See the comparison of the two strategy levels in the last expression. Use **All steps** to see how
the unchanged RPO of 30 minutes contributes to this result.

## Command options

Use `--case "name"` with the tests next to the file, or add `--tests <file>`. Use `--input file.json`
or `--input -` for one input object. Without either, the command uses the first complete example.
For a model with a single input and no usable example, a range for that input starts at its first value.
Select one decision or service with `--decision` or `--service`. Use `--now` for the evaluation time.

- `--set "field=value"` changes one field. The value is JSON. Before a split, range or reversal this
  sets the starting value. Field names are case-sensitive. List positions start at 1.
- `--vary "field=from..to"` tries numbers in increasing order. `--step` is positive and defaults to 1.
  Other fields stay fixed. A run uses at most 5,000 comparisons.
- `--split "field=a+b"` replaces one line with two lines. Their numbers must add up to the original.
  With `--vary` give only the field name after `--split`. The start must be at least 2.
- `--reverse "list"` tries the opposite order.
- `--want` takes a JSON value for one result, or an object with result names. Only the named results
  have to agree. Without it a match is any change in the result. For a decision with one result, an
  object such as `{"amount": 2}` is the value of that result. Only an object with just the result name
  as its key, such as `{"Price": 2}`, names the result.
- `--json` gives the two runs or a search report with the counts and the first matching pair, if any.

Exit code 0 means the comparison ran, including when there was no match. Code 1 means an error or
an incomplete run. Code 2 means a command line error. An example applies only to the inputs tried.
A case skipped for missing data or a case with an error may hide an earlier match.

## Challenge my tests

```
dmn test basket-check.dmn --decision Shipping --challenge
dmn test basket-check.dmn --decision Shipping --challenge --json
```

The tests must pass first. In a private copy change one parsed comparison with a numeric constant,
for example `<= 10` to `< 10`, or one number end of a range, for example `(1..20]` to `(1..20)`. A limit
between two rules is often such a shared end. Run the tests again. If they still pass, try the number at the limit
in one input field at a time. Try the shortest examples first. Imported models stay the same. The
first version tries up to 32 changes in the main model and 100 examples per change. It does not solve
equations or search for combinations of inputs.

With `--decision` or `--service` the challenge changes only the decisions and business knowledge models that
the selection uses. **Explore → Challenge my tests** does the same for the selected decision or service.
The text report shows the changed line of a long expression. `--json` gives the full text.

- **Caught** lists the tests that fail after the change.
- **Question** gives an example where both models run and the named result differs.
- **Unknown** means the search found no example. The two forms may still give different results.
- **Invalid** means the changed model could not run.

In **Explore → Challenge my tests** the two answers stay hidden until you give your expectation.
Use **Review this test** to check the proposal. The new test for ten cups catches the example change
if you expect a charge of 10. A different expectation may fail against the open model.

For CI, a question, an invalid change, an omitted change or a failed starting suite gives code 1.
A run with no such problems gives code 0. Check the unknowns too. Use `--json` to see both answers,
the number of attempts and the cases that caught a change. Use `--challenge` separately from `--watch`
and the file reporters.

For **Replay**, see [Run one case](run-case.md). Paste a record as JSON and select the original model
from the workspace if you have it. The comparison marks missing or different identity information.
A record never chooses a file for the editor to open.
