# Worked example: PSD2, exemptions from strong customer authentication

This example shows a full DMN model made from a legal text. It answers one question:

> Must the payment service provider apply strong customer authentication (SCA) for this action, or does an exemption apply?

The model follows Articles 10 to 18 and the Annex of Commission Delegated Regulation (EU) 2018/389. It is an example of how to use DMN Workbench. It is not legal advice.

## Source

- Commission Delegated Regulation (EU) 2018/389 of 27 November 2017, OJ L 69, 13.3.2018, p. 23. <https://eur-lex.europa.eu/eli/reg_del/2018/389/oj>
- Commission Delegated Regulation (EU) 2022/2360 of 3 August 2022, OJ L 312, 5.12.2022, p. 1. <https://eur-lex.europa.eu/eli/reg_del/2022/2360/oj>

The model follows the text **as amended by Regulation 2022/2360**, which applies from 25 July 2023. This amendment changed Article 10 (180 days in place of 90 days) and added Article 10a (access through an account information service provider). The wording of Article 10 and of Article 10a in the model was compared with the consolidated text of 25 July 2023 on EUR-Lex on 5 December 2026 (<https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02018R0389-20230725>).

© European Union, 1998-2026. The text of EU law comes from EUR-Lex and is reused under the Creative Commons Attribution 4.0 International licence (CC BY 4.0). The model gives each rule in its own words, with short quotations. Only the texts in the Official Journal of the European Union are authentic.

## Files

| File | What it is |
|---|---|
| `psd2-sca-exemptions.dmn` | The model: 22 decisions, 4 business knowledge models, 1 decision service, 6 Markdown notes |
| `psd2-sca-exemptions.tests.yaml` | 139 test cases. Each name starts with the clause that it tests |
| `psd2-sca-exemptions.wizard.yaml` | The sidecar of the guided wizard: 30 questions, help, results, record |
| `psd2-sca-exemptions.wizard.html` | The built wizard. One file. Open it in a browser. It is not in the repository: `npm run examples` builds it, and the download from the web page has it |
| `psd2-sca-exemptions.docs.html` | The documentation export of the model |
| `psd2-sca-exemptions.diagram.svg` | The Map as a picture |
| `clause-list.md` | Each clause of the text, and where it is in the model |
| `executive-description.md` | A description of the model for executives, as the skill `executive-description` gives it |

## First steps

1. Open `psd2-sca-exemptions.wizard.html` in a browser. Answer the questions. The wizard asks only the questions that can still change the result, 6 questions on average.
2. Open the folder in DMN Workbench. Read the notes on the Map first: "What this model decides" and "How to read the Map".
3. Open the decision "Strong customer authentication". Run the tests in the test rail.
4. Open the Coverage view. Each rule has a source and a test.
5. Change a limit, for example EUR 30 in "Low-value exemption", and see which tests fail.

## How the model is made

- Each exemption is one decision table. Each table has one rule for each reason that stops the exemption, and one last rule for "the exemption applies". Thus the result always gives the reason and the clause.
- "Exemptions that apply" collects the exemptions (hit policy COLLECT). "Strong customer authentication" gives the result: Required, Not required, or Must not be applied (Article 10a).
- The limits of Articles 11 and 16 use one business knowledge model, "Cumulative limits".
- The guided wizard uses the decision "SCA guide". It calls the decision service "SCA check" two times, with the best and the worst value for each answer that is not given. When the two results are the same, the check is decided.

## Numbers

- 152 rules: 102 from the Regulation, 50 for the guide and the titles. No rule without a test. No rule without a source.
- 139 tests pass. No input warning.
- 9 assumptions. Each one starts with `Assumption:` in the model, and has a test case.
- A check of 6000 random sets of answers: the guide gave the same result as the full decision each time.

## Assumptions

1. Each action in the model is in the scope of Article 97(1) of Directive (EU) 2015/2366. The Directive is not a part of the model.
2. "Complies with Article 2" and "monitors fraud data" (Article 21(1)) are one yes/no value each.
3. Articles 11 and 16: "(a) and (b) or (c)" is read as "(a), and one of (b) and (c)".
4. Article 11(c): the number counts this payment too. This is the stricter reading.
5. Article 10a does not depend on Article 2 or on Article 21(1).
6. Article 10a: when paragraph 2 and paragraph 3 apply at the same time, paragraph 2 wins.
7. Annex: a payment that is not card-based and not a credit transfer has no exemption threshold value.
8. Article 20(2) and (3) are one yes/no value.
9. The duties of Article 13(1) and Article 14(1) win when an exemption applies at the same time.

## Not in the model

The duties of Articles 18(3), 19(2), 19(3), 20(1), 20(4), 21(2) and the contingency mechanism of Article 10a(4) are not decisions for one action. See `clause-list.md`.

## Submit

The wizard has a Submit button for a page that embeds it. In `psd2-sca-exemptions.wizard.yaml`, change `export.submit.targetOrigin` to the address of your page, then build the wizard again.
