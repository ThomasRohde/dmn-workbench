# Disaster recovery and backup plan for a workload

A worked example for DMN Workbench, from IT. The model makes a disaster recovery and backup plan for one
workload in the cloud. You give the recovery objectives (RTO and RPO), the data stores and what is in
place today. The model gives:

- the recovery strategy: backup and restore, pilot light, warm standby or multi-site active/active;
- the locations: one zone, more than one zone, or more than one Region;
- a backup rule for each data store;
- how often to test the recovery and the backups;
- the findings: each point where the plan of today is below a best practice, with its level of risk.

**This is an example. It is not advice. It is not from AWS and it is not approved by AWS.**

## The source

The AWS Well-Architected Framework, Reliability pillar, read on 5 December 2026:

- REL 9, How do you back up data? Best practices REL09-BP01 to REL09-BP04.
- REL 10, How do you use fault isolation to protect your workload? Best practices REL10-BP01 and REL10-BP02.
- REL 13, How do you plan for disaster recovery (DR)? Best practices REL13-BP01 to REL13-BP05.

Start page: <https://docs.aws.amazon.com/wellarchitected/latest/framework/reliability.html>

## Licence note

The framework is copyright Amazon Web Services, Inc. or its affiliates. Its Notices page gives no open
licence. Thus this example:

- refers to each best practice by its ID and gives a link in the note "Source and date" on the Map;
- gives the content in its own words, with only a few short terms of the framework in quotation marks
  (for example "tens of minutes");
- has no AWS logo, no AWS picture and no name of an AWS product in the rules.

"AWS" and "AWS Well-Architected" are trademarks of Amazon.com, Inc. or its affiliates. The files of this
folder that are not from the framework have the licence of the DMN Workbench repository (MIT).

The IDs and the titles of the best practices can change. Check them against the framework before you use
the model.

## The assumptions

The framework gives words ("minutes", "hours", "regularly"), not numbers. Each number in the model is an
assumption of this example: the limits in minutes between the strategies, the test intervals in months,
and the three grades of the plan. Each one has a line that starts with `Assumption:`. The Coverage view
gives the full list (28 marks), and the note "Assumptions" on the Map gives them by subject.
**Change them to the limits of your organisation.**

## The files

| File | Content |
|---|---|
| `disaster-recovery-plan.dmn` | The model: 15 decisions, 2 business knowledge models, 3 inputs, 3 knowledge sources, 6 Markdown notes. 11 decision tables with 55 rules. Hit policies UNIQUE, FIRST and COLLECT. |
| `disaster-recovery-plan.tests.yaml` | 79 test cases. The name of each case starts with the ID of its best practice. |
| `disaster-recovery-plan.wizard.yaml` | The wizard sidecar: a form wizard with three steps and a list of data stores. |
| `disaster-recovery-plan.wizard.html` | The built wizard. Open it in a browser. It is not in the repository: `npm run examples` builds it, and the download from the web page has it. |
| `disaster-recovery-plan.docs.html` | The documentation of the model, written by Export. |
| `disaster-recovery-plan.diagram.svg` | The diagram, written by Export. |
| `clause-list.md` | Each best practice, its kind, and where it is in the model. |

## First steps

1. Copy the folder to your workspace and open `disaster-recovery-plan.dmn` in DMN Workbench.
2. Read the notes on the Map, from the left to the right.
3. Select a test case in the test rail, for example "Full answer: a weak plan gets each finding".
   The Map then shows the value of each decision.
4. Open `RTO strategy` and change a limit. The test cases at that limit fail: they show what the limit does.
5. Open Coverage. It shows that each rule has a test case and a source.
6. Open the Wizard view and select Preview. Answer the three steps. "Send the plan" shows the message
   that the wizard sends to the page around it.

## Checks

With DMN Workbench 0.9.0: 79 of 79 test cases pass, with no input warning. Coverage: 0 rules with no
test, 0 rules with no source, 0 elements with no source, 0 decisions with no expected value.
The gap check of the three tables of findings reports gaps. That is correct: for those input values
the table gives an empty list, which means "no finding".
