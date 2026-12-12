# Policy tools

Open **Coverage** and select **Policy tools**. In **Go to** you can also search for each tool by name.
Use the open model, including unsaved edits. Each page keeps its draft while you visit the other pages.
Closing the window clears the drafts. Accept a proposal to change the editor. Save to write files.

## Ask the owner for a decision

1. Open **Basket check**. Select **Send questions** and the **Shipping** decision.
2. Select a question and change its title to “Ten cups”. Give the basket one line with product Cup, price 4
   and quantity 10. Select another question. Give it two lines of five cups each at the same price.
3. Edit or remove the other questions. Check each example. Use invented facts only. Check the names and
   the choices too. Changing the decision starts new questions.
4. Confirm the examples and download the HTML file. Check it before you send it. Record the question
   number in its file name. Workbench never sends it.
5. The policy owner opens the HTML file in a browser. It works offline. For each example the owner gives the
   expected result or selects **Unclear**. A reason is optional. **Save my answers** checks the JSON
   of a list, group or quoted answer before it downloads one file. Correct the marked answer and try again.
6. In **Read answers**, select that file or paste its text. Check the number against the page you sent.
   Read up to ten files together to find different answers for the same facts. Check with the owners if they
   disagree. Select the new answers you want. Review the tests, including any that fail, before you accept.

A service can have several results. Choose the one to ask about. The page starts with up to five distinct
examples made from the input types. A small choice set can give fewer examples. Each example must run.
The page includes the names, the example inputs, the time and the question number. It omits the model,
the test file and the calculated results. An input may itself contain sensitive information.

Use `true` or `false` for a yes or no answer. Type `null` for an empty result. Give a list or group as JSON.
Use quotes for text that looks like a number or a special value. For example, `"10"` is text. Give ordinary
text such as `Courier` with or without quotes. A reason becomes the description of the proposed test.

### What the return check means

| Mark | Meaning |
|---|---|
| New | The answer can be selected for review. |
| Unclear | The owner has a question or needs more facts. |
| Already tested | A saved test expects this answer for these inputs. |
| Repeated | Another return gives this answer for these inputs. |
| Conflict | A saved test or another return gives a different answer. Workbench shows the other value. |
| Stale | The logic of the model or of an import, or a fixed test clock, differs. Select **I checked that the stale questions still fit** to select it. The question must still run on the open model. |

These checks compare the result name, the complete inputs and the given values. They use exact values.
The normal test run still uses the test file rules for precision and partial groups. If there is no fixed
`now` in the test file, new tests use the time of each run. Check the time before you accept a date-sensitive
test. Workbench never changes the clock of the other tests.

A decision service with input decisions takes their values from each answer. The test file runs the whole
model, which works out those decisions itself, unless the service is the one chosen for export. So Workbench
makes tests of such a service only when that service is chosen in **Export** (**Save the choice**). Otherwise
**Review selected tests** says what to do and proposes nothing.

The JSON file has type `dmn-policy-answers` and version `1`. Its `packet` holds `name`, `model`, `engine`,
`decision`, `result`, `clock` and `questions`. Each question has an `id`, a `title` and `inputs`. The top-level
`id` is the SHA-256 hash of `JSON.stringify(packet)` in UTF-8. The first 12 digits appear in both file names.
The model stamp covers the model and all loaded imports without the diagram. A layout change keeps the stamp.
A change of the logic, a type, a name or a note gives a new stamp. A return from another Workbench version
is not stale. It shows the version as a note, because the answer is about the facts.
Each entry in `answers` must match one question by `id` and give `unclear`, `text` and `reason`.
The number detects changes to the questions. Anyone with the page can make answers or compute another
number. Confirm who sent the file separately. Open only pages from people you trust.

## Teach a decision table

Start with the two examples in **Teach a table**. Keep the destination local. Change express delivery from
false to true. The answer changes from Standard to Courier. The highlighted input is the difference
between these examples. An example can show several differences. They do not prove which one caused the answer.

Use one result and one to six inputs. Give at least two distinct choices for each input. Separate choices
with commas. Use one type per column (number, text or true and false). The list has room for 256 combinations.
If two examples have the same inputs and different answers, check for a missing fact. Expand the list of gaps
and select one to give its answer.

**Review table and tests** makes a proposal with one UNIQUE table. Each example gives one rule and one test.
An existing input with the same name and type can be reused. Other inputs are new. The editor runs the table
against the examples first. Combinations without an answer have no rule. There is no default. Accept both
the table and the tests together, or reject both. One undo removes the accepted change.

## Follow a revised clause

Choose a document and clause. Paste the proposed paragraph. The report uses the exact source marks in
the open model, including rule annotations and connected notes. It follows information and knowledge
requirements and lists the decision services that use the affected elements. A service selected for export
has a mark. The report also shows assumptions on these elements. A link opens the element in Focus.

A case marked **Reached** used the element or matched the rule. **Related** means that the case checks
a result on that path. Select a case to see the inputs, the model result and the stored expectation, if any.
When a waiting proposal has the same case, inputs and clock setting, you can compare that answer too.
A person must decide what the new words mean. Give your expected result and a note to propose another test.
The paragraph and note become the description. Review them before sharing the tests. The original source,
rules and expectations stay in place.
