# EU bank workload placement

A worked example for DMN Workbench, from banking IT. A bank plans one new or changed workload: its business
services, its components (up to six) and the dependencies between them. The model gives:

- one placement for each component: a platform (AWS, Azure, the private cloud of the bank, or the mainframe) and a
  recovery pattern of the approved catalogue;
- the full recovery time and the data loss of each business service, step by step;
- up to three alternatives, ranked by fixed rules;
- the status: `RECOMMENDED`, `REVIEW_REQUIRED` (evidence is still needed), `NO_FEASIBLE_PLACEMENT`,
  `INVALID_INPUT`, `INFORMATION_REQUIRED`, `UNSUPPORTED_REQUIREMENT` or `MODEL_LIMIT_EXCEEDED`;
- the findings, each with the clause of the policy, and the topics that the model does not assess.

The model searches **every complete plan** (at most 20 000), and checks each plan as a whole. It does not choose
the cheapest pattern for each component and then hope that the plan works.

**This is an example. It is not advice. It is not an instruction to deploy infrastructure.**

## Everything in the policy is fictional

Example EU Bank and its policy EXAMPLE-EU-BANK-1.0 are fictional. Every number of this example is invented:
the recovery caps, the pattern values (recovery time, data loss, capacity), the costs, the link latencies, the
platform approvals and the size limits. They are **not** vendor service levels and **not** regulatory thresholds.
[`fictional-bank-policy.md`](fictional-bank-policy.md) gives the full policy, and
[`clause-list.md`](clause-list.md) says where each clause is in the model.

Some placements are excluded only because this fictional bank has not approved them. For example, the catalogue
has no zero-data-loss public-cloud pattern for the loss of a region, and no direct link between AWS and Azure.
These are choices of the sample bank. They are not technical or legal facts.

## The real sources: terminology only

The model uses real texts only for words and principles. No number, threshold, approval or cost comes from them.
Each one is a knowledge source on the Map.

| | Source | What the model takes from it | Read on 8 December 2026 |
|---|---|---|---|
| S1 | [Directive 2014/59/EU (BRRD), Article 2(1)(35)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX%3A02014L0059-20260511) | The term "critical function" | No: the server gives the page only to a browser |
| S2 | [Single Resolution Board, Critical functions](https://www.srb.europa.eu/en/content/critical-functions) | How resolution planning identifies a critical function | Yes |
| S3 | [Regulation (EU) 2022/2554 (DORA)](https://eur-lex.europa.eu/eli/reg/2022/2554/oj) | "Critical or important function" (Article 3(22)); recital 70; the link from BIA to recovery objectives (Articles 11 and 12) | No: the server gives the page only to a browser |
| S4 | [Report "Uavhengig bankberedskap"](https://www.regjeringen.no/contentassets/880f0552b3a54e89a12517c9f4d8a0c7/rapport-fra-prosjekt-uavhengig-bankberedskap.pdf) | The term "minimum viable bank", and independent recovery | No: the site asks for a check for persons first |
| S5 | [AWS, Disaster recovery options in the cloud](https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html) | The four recovery approaches: backup and restore, pilot light, warm standby, multi-site active/active | Yes |
| S6 | [Azure, Availability zones and regions](https://learn.microsoft.com/en-us/azure/well-architected/resiliency/regions-availability-zones) and [Zonal resources and zone resiliency](https://learn.microsoft.com/en-us/azure/reliability/availability-zones-zonal-resource-resiliency) | A zonal recovery is not a regional recovery | Yes |
| S7 | [IBM GDPS](https://www.ibm.com/products/gdps) | Synchronous (GDPS Metro) and asynchronous (GDPS Global-GM) copies across sites | Yes |

The addresses of S1, S3 and S4 come from the handoff of this example. Check those three texts before you rely
on what the model says about them.

"AWS", "Azure" and "IBM" are trademarks of their owners. They are used here only to name the platforms. Nothing
in this example is from AWS, Microsoft or IBM, or approved by them.

## The files

The six models are in one folder, because a model finds its imported models in its own folder.

| File | Content |
|---|---|
| `workload-placement.dmn` | The root model: 11 decisions, 5 inputs, 8 knowledge sources, 1 Markdown note. One decision table (`Result status`, FIRST, 7 rules). It imports the five other models. |
| `placement-types.dmn` | Import alias `types`: the 69 data types of the request, the plans, the findings and the result. |
| `recovery-policy.dmn` | Import alias `recovery`: the recovery objectives of each service (BIA and caps, the strictest wins), the hard-dependency scope and what each component must give. 6 business knowledge models, 1 table (COLLECT, 3 rules). |
| `platform-catalogue.dmn` | Import alias `catalogue`: the 4 platforms, the 17 patterns and the 10 platform pairs. 1 decision, 6 business knowledge models, 3 tables (31 rules). |
| `component-eligibility.dmn` | Import alias `eligibility`: the checks of the request, and which patterns qualify for each component, with every reason for the others. 16 business knowledge models, 6 tables (46 rules). |
| `placement-planning.dmn` | Import alias `planning`: the search of complete plans, the links, the recovery of each service, the ranking, the evidence and the order of the findings. 18 business knowledge models, 7 tables (39 rules). |
| `workload-placement.tests.yaml` | 53 test cases: the 35 acceptance fixtures F01 to F35, and 18 cases X01 to X18 for the rules that the fixtures do not reach. |
| `workload-placement.wizard.yaml` | The wizard sidecar: a form wizard with five steps, and the placement page. |
| `workload-placement.wizard.html` | The built wizard, with the five imported models in it. It works with no network. It is not in the repository: `npm run examples` builds it, and the download from the web page has it. |
| `workload-placement.docs.html` | The documentation of the root model, written by Export. |
| `workload-placement.diagram.svg` | The diagram of the root model, written by Export. |
| `fictional-bank-policy.md` | The fictional policy EXAMPLE-EU-BANK-1.0, clause by clause. |
| `clause-list.md` | Each clause, and where it is in the model. |

In total: 12 decisions, 46 business knowledge models, 18 decision tables with 126 rules. Hit policies UNIQUE,
FIRST and COLLECT.

## First steps

1. Copy the folder to your workspace and open `workload-placement.dmn` in DMN Workbench. The workbench loads the
   five imported models from the same folder.
2. Read the note on the Map. It gives the decisions in the order in which the model works.
3. Select the test case "F01 Four platforms with service-specific recovery scopes" in the test rail. It is the
   flagship: four components on four platforms. The minimum payment service recovers in 24 minutes with no
   data loss (objective 30 and 0). The reporting service recovers in 258 minutes with 60 minutes of data loss
   (objective 480 and 60). The plan costs 27 units.
4. Open `Placement recommendation` and read the `serviceRecovery` of the plan: 5 minutes to declare the incident,
   the slowest required link, the slowest component of each recovery wave, and 5 minutes to validate.
5. Open Coverage. Each rule of the root model has a test case and a source. The rules of the imported models
   are tested by `packages/workbench/test/eu-bank-placement.test.ts`.
6. Open the Wizard view and select Preview. Fill in the steps, or select a test case first and use its values.
   Change "Placement mode" to "One platform": the same workload then has no feasible placement, and the
   findings say which check each plan fails.

## Limits of this model

- At most 4 business services, 6 components and 12 dependencies, and at most 20 000 complete plans. A larger
  request gets `MODEL_LIMIT_EXCEEDED`. That does not prove that no placement exists. The model never searches
  only a part of the plans.
- Only two failure scenarios are automated: the loss of one location (local failure) and the loss of one region
  or area (area loss). A provider outage and cyber corruption get `UNSUPPORTED_REQUIREMENT`.
- No atomic recovery across more than one durable store.
- A component is not rewritten: its runtime is fixed. The model does not choose a runtime for it.
- The model checks network round trips between platforms, not the full response time of an application.
- The model does not classify a function. It takes the approved assessments as input. `UNKNOWN` is never read
  as `NO`.
- The search runs in the model, in FEEL, and it is slow for a large plan space: about 1 second for each 1 000
  complete plans. A request at the limit of 20 000 plans took 22 seconds with Node.js on a laptop, and the page
  waits that long in the workbench and in the wizard. The 53 test cases are small: each one takes less than
  0.1 second.

## Checks

With DMN Workbench 1.11.0: 53 of 53 test cases pass, with no input warning. Coverage of the root model:
0 rules with no test, 0 rules with no source, 0 elements with no source, 0 decisions with no expected value.
Each imported model has no error, and each of its elements and rules has a source.
`packages/workbench/test/eu-bank-placement.test.ts` reaches each rule of each table of the imported models,
checks that the order of the input lists does not change the result, and checks the catalogue against the
companion data of the handoff.
