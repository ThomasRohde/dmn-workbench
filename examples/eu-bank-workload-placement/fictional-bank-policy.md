# Example EU Bank: workload placement and recovery policy

Policy EXAMPLE-EU-BANK-1.0 of 8 December 2026.

**Example EU Bank and this policy are fictional.** Every number, placement restriction, platform approval,
pattern value, latency and cost is invented for this teaching example. These are not vendor service levels and
not regulatory thresholds. The real sources of the README give terminology only.

Each clause has an ID (`FP-...`). The model gives the ID with each rule and each finding.
[`clause-list.md`](clause-list.md) says where each clause is in the model.

## 1. Validation of the request

**FP-VAL-01. The request must be complete and correct.** Each ID starts with a letter and has only letters,
digits, hyphens and underscores. IDs are unique within their list. Each reference (a component of a service,
the consumer and the supplier of a dependency) names a component of the request. Numbers are whole numbers
in their range. Each mandatory value and each evidence reference is present. A classification can be `YES`,
`NO` or `UNKNOWN`; `UNKNOWN` asks for the approved assessment, and the model never reads it as `NO`.

**FP-VAL-02. The two classifications must agree.** DORA recital 70 includes the critical functions of BRRD in
the critical or important functions of DORA. So a service that supports a BRRD critical function (`YES`) but
no DORA critical or important function (`NO`) is an inconsistent input. The reverse is valid. The model does
not repair the input.

**FP-VAL-03. The recovery order and the stores must be possible.** A recovery wave is a whole number from 1
to 6. A recovery predecessor is a hard dependency, and its supplier is in a strictly earlier wave than its
consumer. Each component is in the scope of at least one business service. A service with
`SINGLE_DURABLE_STORE` has at most one durable component in its scope.

## 2. Recovery objectives

**FP-REC-01. The strictest objective wins.** For each business service:

- the RTO from the BIA is the longest disruption that the business accepts, less the safety margin;
- the required RTO is the lowest of the RTO from the BIA and each cap that applies;
- the required RPO is the lowest of the data loss that the business accepts and each cap that applies.

Every cap that applies is used, not only the first one. A service with no classification can have stricter
objectives than a cap.

| Clause | When | RTO cap | RPO cap | Added scenario |
|---|---|---:|---:|---|
| **FP-REC-02** | The service is required for the minimum viable bank | 30 min | 0 min | Area loss |
| **FP-REC-03** | The service supports a BRRD critical function | 60 min | 5 min | Area loss |
| **FP-REC-04** | The service supports a DORA critical or important function | 120 min | 15 min | Area loss |

**FP-REC-05. The scope of a service follows its hard dependencies.** The scope starts with the components
where the minimum service starts. Then the supplier of each hard dependency of a component in the scope is
added, until nothing changes. A scope never grows from a supplier to its consumer: a ledger that serves
payments and reporting does not put reporting in the scope of payments. Each component gets, from the services
whose scope it is in: all their scenarios, the highest capacity, the lowest RPO, and a recovery ceiling of the
lowest RTO less 10 minutes.

**FP-REC-06. The full recovery time of a service.** For each service, with only the components and the hard
links of its scope:

```text
achieved RTO = 5 minutes to detect and declare the incident
             + the recovery time of the slowest required link
             + for each wave 1 to 6: the recovery time of the slowest component of the service in that wave
             + 5 minutes to validate, reconcile and switch the traffic
```

The links recover in parallel, before the waves. The components of one wave recover in parallel. The waves
follow one another. A slow component of another service does not stop this service. The achieved RTO must be
at most the required RTO: equality passes. A service with a required RTO below the 10 fixed minutes is valid,
but no plan can meet it.

**FP-REC-07. The data loss of a service.** The achieved RPO is the highest RPO of the durable components in the
scope. A service with no durable component has no RPO (the value is null, not 0). The achieved RPO must be at
most the required RPO. The highest RPO of the stores is not a proof of consistent transactions across stores:
`RECONCILED_STORES` needs an approved reconciliation (FP-GOV-01), and `ATOMIC_MULTI_STORE` with more than one
durable store is not supported in this version.

## 3. Failure scenarios

**FP-SCN-01. Two scenarios are automated.**

| Scenario | Automated | Meaning |
|---|---|---|
| `LOCAL_FAILURE` | Yes | The loss of one availability zone, one bank site, or one local compute or storage failure domain. The other locations stay trustworthy. |
| `AREA_LOSS` | Yes | The loss of one AWS or Azure region, or of one area of the bank. The other area, and its control, identity, network and key services, stay trustworthy. |
| `PROVIDER_OUTAGE` | No | A failure of both regions of one cloud provider, or of a common platform dependency. |
| `CYBER_CORRUPTION` | No | Destructive corruption or compromised control, which needs an independent clean recovery. |

Each service gets `LOCAL_FAILURE`. A service with a cap of FP-REC-02 to FP-REC-04 also gets `AREA_LOSS`. A
request for `PROVIDER_OUTAGE` or `CYBER_CORRUPTION` gets `UNSUPPORTED_REQUIREMENT`: the model does not treat
it as an area loss.

## 4. The approved catalogue

**FP-CAT-19. The platforms.**

| Platform | Areas | Bank owned |
|---|---|---|
| AWS | eu-central-1, eu-west-1 | No |
| AZURE | West Europe, North Europe | No |
| PRIVATE | DK-EAST, DK-WEST (fictional areas) | Yes |
| MAINFRAME | DK-EAST, DK-WEST (fictional areas) | Yes |

A component with the hosting boundary `BANK_OWNED` cannot use AWS or Azure, also not for a recovery copy or a
backup. PRIVATE and MAINFRAME use the same two areas, so they share a geographic risk.

**FP-CAT-01 to FP-CAT-17. The patterns.** Each row is one fully specified template. The bank approves only
these rows. Recovery and data loss are in minutes; capacity is the percentage of the normal peak load that runs
when the recovery time is over.

| Clause | ID | Platform | Pattern | Runtimes | State | Scenarios | Recovery | Data loss | Capacity | Cost | Complexity |
|---|---|---|---|---|---|---|---:|---:|---:|---:|---:|
| FP-CAT-01 | AWS-BR | AWS | Cross-region backup and rebuild | Container | Both | Local, area | 240 | 60 | 100 | 1 | 1 |
| FP-CAT-02 | AWS-PL | AWS | Cross-region pilot light | Container | Both | Local, area | 60 | 15 | 100 | 2 | 2 |
| FP-CAT-03 | AWS-WS | AWS | Cross-region warm standby | Container, AWS serverless | Both | Local, area | 20 | 5 | 50 | 4 | 3 |
| FP-CAT-04 | AWS-HS | AWS | Cross-region hot standby | Container, AWS serverless | Both | Local, area | 5 | 1 | 100 | 7 | 4 |
| FP-CAT-05 | AWS-AA | AWS | Cross-region active-active stateless service | Container, AWS serverless | Stateless | Local, area | 1 | none | 100 | 6 | 4 |
| FP-CAT-06 | AWS-ZR | AWS | Multi-AZ service with synchronous zonal data protection | Container, AWS serverless | Both | Local only | 5 | 0 | 100 | 3 | 2 |
| FP-CAT-07 | AZ-BR | AZURE | Second-region backup and rebuild | Container, Windows VM, Azure analytics | Both | Local, area | 240 | 60 | 100 | 1 | 1 |
| FP-CAT-08 | AZ-WS | AZURE | Second-region warm standby | Container, Windows VM, Azure analytics | Both | Local, area | 30 | 5 | 50 | 4 | 3 |
| FP-CAT-09 | AZ-HS | AZURE | Second-region hot standby | Container, Windows VM, Azure analytics | Both | Local, area | 10 | 1 | 100 | 7 | 4 |
| FP-CAT-10 | AZ-AA | AZURE | Second-region active-active stateless service | Container, Windows VM | Stateless | Local, area | 2 | none | 100 | 6 | 4 |
| FP-CAT-11 | AZ-ZR | AZURE | Zone-redundant service with synchronous zonal data protection | Container, Windows VM | Both | Local only | 5 | 0 | 100 | 3 | 2 |
| FP-CAT-12 | PC-BR | PRIVATE | Other-area backup and rebuild | Container, Windows VM | Both | Local, area | 240 | 60 | 100 | 2 | 2 |
| FP-CAT-13 | PC-WS | PRIVATE | Other-area asynchronous warm standby | Container, Windows VM | Both | Local, area | 30 | 5 | 50 | 4 | 3 |
| FP-CAT-14 | PC-SYNC | PRIVATE | Synchronous two-area private-cloud cluster | Container, Windows VM | Both | Local, area | 5 | 0 | 100 | 7 | 4 |
| FP-CAT-15 | MF-BR | MAINFRAME | Other-area immutable backup and batch restart | z/OS CICS DB2 | Durable | Local, area | 480 | 60 | 100 | 3 | 2 |
| FP-CAT-16 | MF-ASYNC | MAINFRAME | GDPS Global-GM style asynchronous recovery | z/OS CICS DB2 | Durable | Local, area | 30 | 1 | 100 | 5 | 3 |
| FP-CAT-17 | MF-SYNC | MAINFRAME | Qualified GDPS Metro style synchronous two-area recovery | z/OS CICS DB2 | Durable | Local, area | 5 | 0 | 100 | 8 | 5 |

"Both" is stateless and durable. "none": a stateless pattern keeps no data, so it gives no RPO, also not 0.

Three facts follow from the table, and they are choices of this fictional bank:

- Each asynchronous durable pattern has a data loss above 0.
- The two zonal patterns with 0 data loss (AWS-ZR, AZ-ZR) cover a local failure only, not an area loss.
- So the catalogue has **no public-cloud pattern with 0 data loss for an area loss**.

**FP-CAT-18. The envelope of the catalogue.** The values apply only to a component with at most 1 000 GiB of
durable data and at most 1 000 operations a second at normal peak. A larger component gets
`UNSUPPORTED_REQUIREMENT`: the model does not extrapolate, and it does not say that the platform cannot do it.
Capacity means what runs when the recovery time is over: a 50 % pattern does not meet a 51 % requirement. The
capacity for all the components of a request to recover in parallel is reserved. The zero-loss patterns of
PRIVATE and MAINFRAME commit each acknowledged record in both areas before the acknowledgement. This claim does
not cover corruption, or a compromised provider or control.

## 5. Which patterns qualify

**FP-ELIG-01. A pattern qualifies for a component when each check passes.** The model collects every reason
for a pattern that does not qualify:

1. the pattern supports the runtime of the component (the model does not rewrite a component);
2. the pattern supports the state kind;
3. the hosting boundary allows the platform (FP-CAT-19);
4. a fixed platform or a fixed pattern is kept (FP-PLAN-03);
5. the pattern covers each scenario of the component (FP-REC-01, FP-SCN-01);
6. the recovery time is at most the recovery ceiling of the component (FP-REC-06);
7. for a durable component, the data loss is at most its RPO (FP-REC-07);
8. the capacity is at least the capacity of the component, and the component is in the envelope (FP-CAT-18).

## 6. Links between platforms

**FP-LINK-01 to FP-LINK-07. The approved pairs.** The values are fictional worst cases, for the normal
endpoints and for each certified failover combination. They are the same in both directions.

| Clause | Pair | Approved | Highest round trip | Recovery | Cost | Complexity |
|---|---|---|---:|---:|---:|---:|
| FP-LINK-01 | AWS / AWS | Yes | 40 ms | 0 min | 0 | 0 |
| FP-LINK-01 | AZURE / AZURE | Yes | 35 ms | 0 min | 0 | 0 |
| FP-LINK-01 | PRIVATE / PRIVATE | Yes | 8 ms | 0 min | 0 | 0 |
| FP-LINK-01 | MAINFRAME / MAINFRAME | Yes | 8 ms | 0 min | 0 | 0 |
| FP-LINK-02 | AWS / AZURE | **No** | | | | |
| FP-LINK-03 | AWS / PRIVATE | Yes | 35 ms | 3 min | 2 | 1 |
| FP-LINK-04 | AZURE / PRIVATE | Yes | 30 ms | 3 min | 2 | 1 |
| FP-LINK-05 | AWS / MAINFRAME | Yes | 40 ms | 3 min | 2 | 1 |
| FP-LINK-06 | AZURE / MAINFRAME | Yes | 35 ms | 3 min | 2 | 1 |
| FP-LINK-07 | PRIVATE / MAINFRAME | Yes | 8 ms | 1 min | 1 | 1 |

AWS and Azure can both be in one plan, when no dependency needs a direct link between them. The round trip is
a network allowance, not the response time of an application. A plan pays the cost and the complexity of a
pair once for each pair of different platforms that a dependency uses, not once for each dependency.

## 7. The plans

**FP-PLAN-01. A complete plan is checked as a whole.** A plan gives one qualified pattern to each component.
A plan fails when:

- the workload asks for one platform (`SINGLE_PLATFORM`) and the plan uses more than one (two regions of one
  provider are one platform);
- a dependency uses a pair that is not approved;
- the worst round trip of a link is above the bound of a synchronous dependency (equality passes);
- a required link does not cover each scenario of the services that need it;
- a service fails its RTO, its RPO or its capacity (FP-REC-06, FP-REC-07, FP-CAT-18).

**FP-PLAN-02. The search has bounds.** At most 4 business services, 6 components and 12 dependencies. The
number of complete plans (the product of the numbers of qualified patterns) is at most 20 000. Above a bound
the result is `MODEL_LIMIT_EXCEEDED`. The model never searches only a part of the plans, and a result above a
bound does not prove that no plan exists. A component with no qualified pattern gives `NO_FEASIBLE_PLACEMENT`.

**FP-PLAN-03. Change permissions and the ranking.** A component with `PLATFORM_FIXED` stays on its current
platform. A component with `PATTERN_FIXED` keeps its platform and its pattern. A current placement gives no
exception from this policy. The feasible plans are sorted by these criteria, in this order, with no weighted
score:

1. the fewest existing components that move to another platform (a new pattern on the same platform is not a
   move; a new component is not a move);
2. the lowest total cost (patterns and pairs);
3. the fewest platforms;
4. the lowest total complexity (patterns and pairs);
5. the plan key in text order (`componentId:patternId` for each component, sorted, joined with `|`), so that
   the order of the input never changes the result.

The result has the preferred plan and up to three alternatives. Cost units are relative values of this
teaching policy. They are not money, prices or a forecast.

## 8. Evidence

**FP-GOV-01. Pending evidence makes the plan provisional.** The model checks the evidence for the preferred plan
and for each alternative:

| Evidence | Needed when |
|---|---|
| The BIA is approved | Always |
| The dependency inventory is verified | Always |
| The platform baseline is approved | Always |
| A recovery exercise passed | Always |
| The cloud controls are approved | The plan uses AWS or Azure |
| The independent recovery of the minimum viable bank is approved | A service is required for the minimum viable bank |
| The data reconciliation is approved | A service has more than one durable component in its scope |

Evidence that is still needed gives a finding with the status `REVIEW_REQUIRED`. It is not a technical failure
of the plan. Replication is not a clean recovery after a cyber attack: the independent recovery of the minimum
viable bank is separate evidence.

## 9. The result

**FP-OUT-01. One status, and a fixed order of the findings.** When there are findings of more than one kind,
the first status of this list applies:

| Status | When |
|---|---|
| `INVALID_INPUT` | Contradictory or malformed input, a bad reference, an impossible recovery order, or a classification conflict |
| `INFORMATION_REQUIRED` | Mandatory information is missing, or a classification is `UNKNOWN` |
| `UNSUPPORTED_REQUIREMENT` | A scenario, atomic recovery, or a size or load outside the model |
| `MODEL_LIMIT_EXCEEDED` | The request or the search is larger than the bounds |
| `NO_FEASIBLE_PLACEMENT` | A valid request with no complete plan that passes every check |
| `REVIEW_REQUIRED` | A feasible preferred plan, but evidence for it is still needed |
| `RECOMMENDED` | A feasible preferred plan with all the evidence that applies |

With `RECOMMENDED` the result has a recommended plan. With `REVIEW_REQUIRED` it has a provisional plan. With
another status it has neither. The findings are sorted: `ERROR` before `WARNING`, then by code, by entity ID and
by message, in text order. The result also lists the topics that the model does not assess.

A recommendation is decision support under this fictional policy. It is not an instruction to deploy
infrastructure.
