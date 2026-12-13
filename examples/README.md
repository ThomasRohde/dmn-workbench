# Worked examples

Three full models and a small model to learn with. They show what DMN Workbench is for. Each folder has the model,
its test cases, the sidecar of its wizard, the documentation export, the diagram and a list of the clauses of the
source.

| Folder | From | What it decides |
|---|---|---|
| [`workshop-booking`](workshop-booking/README.md) | A **fictional** workshop desk handbook | Start here. Which room fits, and how early must the host arrive? Three small models show the map, all seven hit policies, boxed expressions, an imported function, a decision service, a form wizard and a guided wizard. 22 test cases for the booking and 4 for the setup lab. The video course [A room for seven](https://thomasrohde.github.io/dmn-workbench/course/) follows this example step by step. |
| [`psd2-sca-exemptions`](psd2-sca-exemptions/README.md) | Banking: Commission Delegated Regulation (EU) 2018/389, Articles 10 to 18 | Must the payment service provider apply strong customer authentication, or does an exemption apply? 22 decisions, 139 test cases, a guided wizard. |
| [`aws-disaster-recovery`](aws-disaster-recovery/README.md) | IT: the Reliability pillar of the AWS Well-Architected Framework | A disaster recovery and backup plan for one workload. 15 decisions, 79 test cases, a form wizard with six steps. |
| [`eu-bank-workload-placement`](eu-bank-workload-placement/README.md) | Banking IT: a **fictional** bank policy, with terminology from BRRD, DORA and public cloud and mainframe recovery guides | Where each component of one workload runs, with which recovery pattern, and the full recovery time of each business service. The root model imports five models of its folder. 12 decisions, 126 rules, 53 test cases, a form wizard with five steps. |

The examples are not advice. Each README says where the text comes from and which assumptions the model makes.

An example can be more than one model. The models of `eu-bank-workload-placement` are in one folder, because a
model finds the models that it imports in its own folder. A model that another model of the folder imports is a
module. A module can have a tests file and a wizard of its own: the setup lab of `workshop-booking` has both.

## Use an example

1. Copy a folder to your workspace, or open the folder `examples` in the desktop app.
2. Open the `.dmn` file. Read the notes on the Map first.
3. Run the tests in the test rail, and open Coverage: each rule has a test case and a source.
4. Open the Wizard view and select Preview.

## Build the wizards

The built wizard files (`<name>.wizard.html`) are not in the repository. From a clone:

```
npm install
npm run examples
```

This writes the five files next to their sidecars. In the workbench, "Build HTML file" in the Wizard view does
the same.

## The examples are tests

`npm test` opens each example: each test case must pass with no input warning, each rule must have a test case
and a source, and each wizard must build with no problem. See `packages/workbench/test/examples.test.ts` and
`packages/wizard/test/examples.test.ts`.
