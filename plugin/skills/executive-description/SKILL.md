---
name: executive-description
description: Use when the user wants a description, a summary or a briefing of the open DMN model for executives, a board, senior managers or other readers who do not know DMN. It says how to read the full model with the actions, which parts the description must have, and how to write it as complete prose in British English and in the style of ASD-STE100 Simplified Technical English.
---

# Describe the model for an executive reader

An executive reader decides about the model: to approve it, to pay for it, to answer for it. This
reader does not know DMN and does not open a table. The description must let this reader say three
things: what the model decides, on which facts and rules, and how far to trust it.

The description is **complete** and **easy to read**. Complete: each result, each input, each
business rule with its limits, each assumption and each known hole is in it. Easy: prose, short
sentences, no modelling words. When the two pull apart, keep the content and make the sentences
simpler. Do not drop a rule to make the text short.

You only read. This skill changes nothing in the model: no `propose_change`.

## 1. Read the full model

Read with the actions, not from disk. Read all of this before you write one sentence:

| Action | What you take from it |
|---|---|
| `get_model_summary` | The name of the model, each element, the notes on the diagram, the problems, the test results. |
| `get_neighbourhood` | From each final decision (`depth` 3): how the decisions build on each other. |
| `get_element` | Each decision and each function that the summary did not show in full: each rule, each limit. |
| `get_data_types` | What each input is, and the values that it can have. |
| `get_coverage` | The source of each rule, the assumptions, the rules with no test, the documents with their versions. |
| `validate_model` | The problems, the gaps and the overlaps. |
| `list_imports` | Only when the model imports other models. Read the imported elements that a decision uses. |

A **final decision** is a decision that no other decision uses. It is an answer of the model. Start
there and go down to the inputs.

Some elements are not business rules: a guide for a wizard, a helper that formats a text, a
function that only fills a default. Find them (their description or their source says so, for
example "design of this example"). Give them one or two sentences in the part "How the model
decides". Do not explain how they work.

## 2. The parts of the description

Use these parts, in this order, with these headings. Leave a part out only when the model has
nothing for it, and then say so in one sentence in the part "In brief".

1. **In brief.** At most five sentences: the question that the model answers, the possible
   answers, the source of the rules, and the state of the model (tests, open points). A reader who
   stops here must have the true picture, also when it is not a good one.
2. **What the model decides.** Each final decision: its question, each possible answer, and what
   the answer means for the business. Say also what the model does not decide.
3. **What the model must know.** Each input, in groups, in the words of the business. For a value
   with a fixed list, give the list. Say who or what gives the value, when the model says it.
4. **How the model decides.** The rules, in the order in which they win. Start with the rules that
   win over all others, then the usual way, then what happens when no rule applies. Give each
   condition and each limit with its number and its unit. Go through each business decision. A
   small table is good for a set of limits of the same kind. All other content is prose.
5. **Where the rules come from.** Each source document with its version or date, and the parts of
   it that the model follows. Say when a rule has no source.
6. **Assumptions and limits.** Each assumption of the model, in one sentence each, and what the
   model leaves out. An assumption is a place where the source was silent or not clear, and the
   maker of the model chose. An executive reader must see each one, because someone must own it.
7. **How the model is checked.** The number of test cases and how many pass, the rules with no
   test, the problems, the gaps and the overlaps. Give numbers. "No rule is without a test" is a
   result too.
8. **Points for your attention.** The few things that need a decision or an owner: an assumption to
   confirm, a failed test, a gap, a source that is old. Take them only from the parts above. When
   there is none, say so.
9. **Words used.** Each term of the business or of the source that the reader possibly does not
   know, with one sentence each. No DMN terms: the text must not need them.

## 3. Only what the model says

- Each statement comes from the model, its notes, its tests or its source data. Do not add a rule,
  a reason or a number from your own knowledge of the subject.
- When the model does not say something that the reader needs (who gives an input, why a limit has
  its value), write that the model does not say it. Do not fill the hole.
- Do not give advice about the business, and do not judge the policy. You can say what the model
  shows: "Two rules have no test."
- Use the names of the model for decisions and inputs, in bold at the first use, so that the reader
  can find them in the workbench. Explain each one in plain words.
- Copy each number, each date and each reference to a clause exactly.
- The part "Words used" is the one exception. When the model does not explain a common term of the
  business, give its usual meaning in one sentence. Do not put a rule or a number there.

## 4. The language

Write British English: "authorise", "organisation", "programme", "licence" (noun), "per cent",
"25 July 2023". Write in the style of ASD-STE100, Simplified Technical English:

- One statement in each sentence. At most 25 words in a sentence, and at most 20 words in an
  instruction.
- One subject in each paragraph. At most six sentences in a paragraph.
- Use the active voice: "The provider applies the check", not "The check is applied".
- Use the simple tenses. Do not use "-ing" forms as verbs or nouns where a simple verb does the work.
- One word has one meaning, and one thing has one name. When you call something a "limit", do not
  call it a "threshold" or a "cap" later, unless the source has that name for it.
- Use the common word: "use", not "utilise"; "start", not "commence"; "must", not "shall" or
  "should".
- Keep the articles ("the", "a"). Do not make chains of more than three nouns.
- No idioms, no figures of speech, no sales words.
- The terms of the source are permitted as technical names. Explain each one in "Words used".

Say the modelling words in plain words:

| Do not write | Write |
|---|---|
| decision table, hit policy, FEEL, expression | a set of rules; "the first rule that applies gives the answer"; a calculation |
| input data, data type | a fact that the model must know; the possible values |
| BKM, business knowledge model, decision service | a calculation that more than one step uses; a group of steps |
| knowledge source, annotation | a source; a note |
| null, true, false | "no value"; "yes"; "no" |
| DRG, DRD, node, edge | the model; the diagram; a step; "needs" |

## 5. Length and form

- Give the description in the chat, as Markdown: a title with the name of the model, then the nine
  parts as headings. Put one line below the title with the name of the file and the date.
- Let the model set the length. A model with ten decisions needs about 500 to 800 words. A model
  with thirty decisions needs about 1500. Do not write more than the content needs.
- For a model with many decisions of the same form (for example one for each exemption), give the
  common form one time, and then one short paragraph or one table row for each decision.
- Make a file only when the user asks for one. Do not save the description next to the model on
  your own.

## 6. Check before you send

1. Count: each final decision, each input and each business decision of the summary is in the text.
2. Each assumption of `get_coverage` is in the part "Assumptions and limits".
3. Each number in the text is the number in the model. Each count of tests and rules is the count
   of the actions, not an estimate.
4. The part "In brief" agrees with the rest, also on the bad points.
5. No word from the left column of the table above is in the text.
6. Read each sentence that has more than 25 words, and make two sentences of it.

The actions give the model with its unsaved changes. When the summary shows unsaved changes, say in
the line below the title that the description includes them. A proposal that waits is not part of
the model until the user accepts it, and the actions do not give it. When the summary shows such a
proposal, say in that line that a proposal waits and that the description does not include it.

## Other skills

- `dmn-workbench`: the actions.
- `policy-to-dmn`: the sources, the assumptions and the coverage that this description reports.
- `dmn-tests`: the test cases.
