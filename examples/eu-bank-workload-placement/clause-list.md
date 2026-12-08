# Clause list: Example EU Bank policy EXAMPLE-EU-BANK-1.0 (fictional)

The policy is fictional: see [`fictional-bank-policy.md`](fictional-bank-policy.md). Each rule of the six models
has the ID of its clause in its annotation, and each element has a `Source:` line. A rule number is the row of
the decision table, from 1.

| Clause | Kind | In a few words | In the model |
|---|---|---|---|
| FP-VAL-01 | Rule | The request is complete and correct: IDs, references, numbers, values, evidence references. `UNKNOWN` asks for the assessment. | `eligibility`: `Workload checks` rules 1–3, `Service checks` rules 1–4, 6, 7, 9, `Component checks` rules 1–3, 5, `Dependency checks` rules 1–6, `Request checks` rules 1, 2, 6, 7, and the helpers `Missing values`, `Valid identifier`, `Whole number in range`. Root: `Input findings` |
| FP-VAL-02 | Rule | BRRD `YES` with DORA `NO` is inconsistent. | `eligibility`: `Service checks` rule 5. Root: `Input findings` |
| FP-VAL-03 | Rule | Waves 1 to 6, a predecessor in an earlier wave, each component in a scope, one durable store for `SINGLE_DURABLE_STORE`. | `eligibility`: `Service checks` rule 10, `Component checks` rules 4 and 8, `Dependency checks` rule 7. Root: `Input findings` |
| FP-REC-01 | Rule | The RTO from the BIA, and the strictest objective wins. The scenarios of a component. | `recovery`: `Service requirements`. `eligibility`: `Pattern rejection reasons` rule 6. Root: `Effective service requirements` |
| FP-REC-02 | Rule | Minimum viable bank: RTO 30, RPO 0, area loss. | `recovery`: `Classification caps` rule 1 |
| FP-REC-03 | Rule | BRRD critical function: RTO 60, RPO 5, area loss. | `recovery`: `Classification caps` rule 2 |
| FP-REC-04 | Rule | DORA critical or important function: RTO 120, RPO 15, area loss. | `recovery`: `Classification caps` rule 3 |
| FP-REC-05 | Rule | The scope of a service follows hard dependencies, from consumer to supplier only. What each component must give. | `recovery`: `Hard suppliers`, `Service scope`, `Component requirement`. Root: `Service component scopes`, `Component requirements` |
| FP-REC-06 | Rule | The full recovery time of a service, and the recovery ceiling of a component. | `planning`: `Service recovery`, `Service recovery reasons` rule 1, `Plan check` rule 5. `eligibility`: `Pattern rejection reasons` rule 7. `recovery`: `Component requirement`. Root: `Component requirements` |
| FP-REC-07 | Rule | The data loss of a service; null for a service with no durable component; no atomic recovery across stores. | `planning`: `Service recovery`, `Service recovery reasons` rule 2, `Plan check` rule 6. `eligibility`: `Pattern rejection reasons` rule 8, `Service checks` rule 11 |
| FP-SCN-01 | Rule | Only local failure and area loss are automated. | `eligibility`: `Service checks` rule 8 |
| FP-CAT-01 to FP-CAT-17 | Definition | The 17 patterns, one row each. | `catalogue`: `Pattern` rules 1–17, and the decision `Pattern catalogue` |
| FP-CAT-18 | Limit | The envelope (1 000 GiB, 1 000 operations a second), capacity at the end of the recovery, synchronous commit. | `catalogue`: `Qualification envelope`, `Pattern ids`, `Pattern catalogue`, `Pattern` rules 14 and 17. `eligibility`: `Component checks` rule 6, `Pattern rejection reasons` rules 9 and 10. `planning`: `Service recovery reasons` rule 3, `Plan check` rule 7 |
| FP-CAT-19 | Definition | The 4 platforms; a bank-owned component stays off AWS and Azure. | `catalogue`: `Platform profile` rules 1–4. `eligibility`: `Pattern rejection reasons` rule 3 |
| FP-ELIG-01 | Rule | A pattern qualifies when each check passes; every reason is collected. | `eligibility`: `Pattern rejection reasons` rules 1 and 2, `Component candidates`. `planning`: `Search findings`. Root: `Component candidates`, `Search findings` |
| FP-LINK-01 | Definition | A link within one platform. | `catalogue`: `Link row` rules 1–4, `Link profile`. `planning`: `Link check`, `Evaluate plan` |
| FP-LINK-02 | Rule | No link between AWS and Azure. | `catalogue`: `Link row` rule 5. `planning`: `Link rejection reasons` rule 1, `Plan check` rule 2 |
| FP-LINK-03 | Definition | AWS / PRIVATE. | `catalogue`: `Link row` rule 7 |
| FP-LINK-04 | Definition | AZURE / PRIVATE. | `catalogue`: `Link row` rule 9 |
| FP-LINK-05 | Definition | AWS / MAINFRAME. | `catalogue`: `Link row` rule 6 |
| FP-LINK-06 | Definition | AZURE / MAINFRAME. | `catalogue`: `Link row` rule 8 |
| FP-LINK-07 | Definition | PRIVATE / MAINFRAME. | `catalogue`: `Link row` rule 10 |
| FP-PLAN-01 | Rule | A complete plan is checked as a whole: placement mode, links, latency, scenarios of links, services. | `planning`: `Placement mode reasons` rule 1, `Link rejection reasons` rules 2 and 3, `Link check`, `Evaluate plan`, `Plan check` rules 1, 3 and 4, `Search findings`. Root: `Feasible placements`, `Search findings` |
| FP-PLAN-02 | Limit | At most 4 services, 6 components, 12 dependencies and 20 000 complete plans. No partial search. | `eligibility`: `Request facts`, `Request checks` rules 3–5. `planning`: `Expand partial plans`, `Complete assignments`, `Search plans`, `Search findings`. Root: `Input findings`, `Plan search summary`, `Feasible placements`, `Search findings` |
| FP-PLAN-03 | Rule | Fixed platform, fixed pattern, no exception for a current placement. The five ranking criteria. | `eligibility`: `Component checks` rule 7, `Pattern rejection reasons` rules 4 and 5. `planning`: `Evaluate plan`, `Plan precedes` rules 1–10, `Search plans`. Root: `Feasible placements` |
| FP-GOV-01 | Rule | The evidence that applies; pending evidence makes the plan provisional. | `planning`: `Assurance facts`, `Assurance checks` rules 1–7, `With assurance`. Root: `Assurance findings`, `Placement recommendation` |
| FP-OUT-01 | Rule | The order of the statuses, the order of the findings, and the form of the result. | Root: `Result status` rules 1–7, `Placement recommendation`. `planning`: `Finding precedes` rules 1–8, `Text order`, `Topics not assessed`. `recovery`: `Id precedes`. `eligibility`: `Value text` |

The aliases are the imports of the root model: `types` (`placement-types.dmn`), `recovery`
(`recovery-policy.dmn`), `catalogue` (`platform-catalogue.dmn`), `eligibility` (`component-eligibility.dmn`) and
`planning` (`placement-planning.dmn`).

## Clauses that this example adds to the register of the handoff

The handoff gives a minimum register. Three clauses are added, so that each rule has one clear source:

- **FP-SCN-01**: the four failure scenarios, and which two are automated. The handoff describes them in its text
  but gives them no clause.
- **FP-CAT-19**: the platforms and the hosting boundary. The handoff gives them in its catalogue but no clause.
- **FP-ELIG-01**: the candidate test of a component (runtime and state kind).

## The real sources

The real sources give terminology and principles only. No rule has a real source as its only source.

| ID | Source | Used for |
|---|---|---|
| S1 | BRRD, Article 2(1)(35) | The term "critical function" (the glossary of the wizard, and the field `supportsResolutionCriticalFunction`) |
| S2 | Single Resolution Board, Critical functions | How resolution planning identifies a critical function |
| S3 | DORA: recital 70, Articles 3(22), 11(5), 12(6) and 12(7), 28 to 30 | "Critical or important function", and the reason for FP-VAL-02 |
| S4 | Report "Uavhengig bankberedskap" | The term "minimum viable bank" |
| S5 | AWS, Disaster recovery options in the cloud | The names of the recovery approaches |
| S6 | Azure, Availability zones and regions; Zonal resources and zone resiliency | A zonal recovery is not a regional recovery |
| S7 | IBM GDPS | The names "GDPS Metro" (synchronous) and "GDPS Global-GM" (asynchronous) |

The pages of S2, S5, S6 and S7 were read on 8 December 2026. The pages of S1, S3 and S4 could not be read by a
program on that day. Their addresses are from the handoff of this example: check them before you rely on them.

## Numbers

- 43 clauses: FP-VAL-01 to 03, FP-REC-01 to 07, FP-SCN-01, FP-CAT-01 to 19, FP-ELIG-01, FP-LINK-01 to 07,
  FP-PLAN-01 to 03, FP-GOV-01, FP-OUT-01. Each one is in the model.
- 126 rules in 18 decision tables. Each rule has a clause.
- 53 test cases reach each rule of the root model. `packages/workbench/test/eu-bank-placement.test.ts` reaches
  each rule of the imported models.

## Open questions for the owner of the model

1. Do you want a zero-data-loss public-cloud pattern for area loss? This catalogue has none.
2. Must a provider outage or cyber corruption be automated, or do they stay outside the model?
3. Is a bound of 20 000 plans right? A search at the bound takes about 20 seconds.
4. Must the model check the full response time of an application, and not only the network round trip?
