# Clause list: AWS Well-Architected Framework, Reliability pillar, REL 9, REL 10 and REL 13

Read on 5 December 2026 at <https://docs.aws.amazon.com/wellarchitected/latest/framework/reliability.html>.
The column "In a few words" gives the content in the words of this example, not in the words of AWS.
The level of risk is the level that the framework gives for a best practice that is not in place.

| Reference | Risk | Kind | In a few words | In the model |
|---|---|---|---|---|
| REL09-BP01 | High | Rule | Find all data that needs a backup, and back it up or make it again from its sources. The backup interval comes from the recovery point objective. Keep a copy at a second location. | Yes: `Backup method`, `Backup rules`, `Unprotected data stores`, `Backup findings` rules 1 and 4. Assumption: scheduled backups from an objective of 1 hour |
| REL09-BP02 | High | Rule | Protect and encrypt the backups. | Yes, simpler: one yes/no answer, `Backup findings` rule 3 |
| REL09-BP03 | Medium | Rule | Make backups automatically. | Yes: `Backup findings` rule 2 |
| REL09-BP04 | Medium | Rule | Restore data from the backups at regular times and check it. | Yes: `Test intervals`, `Backup findings` rules 5 and 6. Assumption: the intervals in months |
| REL10-BP01 | High | Rule | Put the workload in more than one location. More than one zone is the usual choice. More than one Region only when it is necessary. | Yes: `Locations`, `Location findings` rules 1 and 2 |
| REL10-BP02 | Medium | Rule | Automate the recovery of the parts that can be only in one location. | Yes: `Location findings` rule 4, `Locations` rule 5 (assumption) |
| REL10-BP03 | not read | Rule | Use bulkheads to limit the effect of a failure. | No: this is about the design of the workload, not about the recovery plan |
| REL13-BP01 | High | Rule | Give each workload a recovery time objective and a recovery point objective that come from the impact on the business. Not zero, not too lenient, not stricter than necessary. | Yes: `Objectives check`, `Recovery findings` rules 1 to 4. Assumption: what "too lenient" and "stricter than necessary" mean |
| REL13-BP01 | High | Definition | The two objectives. Four example categories of impact. | Yes: the fields of `Workload`, the type `tImpact` |
| REL13-BP01 | High | Duty | Look at the objectives of the workloads that this one depends on, at contracts and at times of the year. | No: note "Not in the model" |
| REL13-BP02 | High | Rule | Use a recovery strategy that meets the objectives: backup and restore, pilot light, warm standby or multi-site active/active. Do not go higher than necessary. | Yes: `RTO strategy`, `RPO strategy`, `Strategy level`, `Recovery strategy`, `Strategy gap`, `Recovery findings` rule 5. Assumption: each limit in minutes |
| REL13-BP02 | High | Rule | Replication does not replace a backup. | Yes: `Backup method` rules 3 and 5 |
| REL13-BP02 | High | Rule | When the data must stay within one Region, more than one zone still protects against most disasters. | Yes: `Locations` rule 2. Assumption: `Location findings` rule 3 makes the conflict a finding |
| REL13-BP02 | High | Definition | AWS Elastic Disaster Recovery as a possible replacement for pilot light or warm standby. | No: the model names no product |
| REL13-BP03 | High | Rule | Test the recovery regularly, to show that the objectives can be met. | Yes: `Test intervals`, `Recovery findings` rules 6 and 7. Assumption: the intervals in months |
| REL13-BP04 | High | Rule | Keep the recovery location equal to the primary location. | Yes: `Recovery findings` rule 9. Applied only for pilot light and higher |
| REL13-BP05 | Medium | Rule | Automate the recovery. | Yes: `Recovery findings` rule 8 |

## Numbers

- 14 clauses in the model, of 17. 3 clauses are left out, each with a reason above.
- 55 rules in 11 decision tables. Each rule has a source or a line `Assumption:`. 79 test cases reach all 55 rules.
- 28 marks `Assumption:` in the model. The note "Assumptions" on the Map gives them by subject.

## Open questions for the owner of the model

1. Which limits in minutes does your organisation use between the four strategies?
2. Which test intervals does your organisation use for each category of impact?
3. Is one zone acceptable for a workload with low impact?
4. Do you want different objectives for the loss of a zone and for the loss of a Region?

## Not read

- The two pictures of REL13-BP01 (the example matrix and the worksheet). The model does not use their numbers.
- REL10-BP03, and the other questions of the Reliability pillar.
