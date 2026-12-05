# Worked examples

Two full models that show what DMN Workbench is for. Each folder has the model, its test cases, the sidecar
of its wizard, the documentation export, the diagram and a list of the clauses of the source.

| Folder | From | What it decides |
|---|---|---|
| [`psd2-sca-exemptions`](psd2-sca-exemptions/README.md) | Banking: Commission Delegated Regulation (EU) 2018/389, Articles 10 to 18 | Must the payment service provider apply strong customer authentication, or does an exemption apply? 22 decisions, 139 test cases, a guided wizard. |
| [`aws-disaster-recovery`](aws-disaster-recovery/README.md) | IT: the Reliability pillar of the AWS Well-Architected Framework | A disaster recovery and backup plan for one workload. 15 decisions, 79 test cases, a form wizard with three steps. |

The examples are not advice. Each README says where the text comes from and which assumptions the model makes.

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

This writes the two files next to their sidecars. In the workbench, "Build HTML file" in the Wizard view does
the same.

## The examples are tests

`npm test` opens each example: each test case must pass with no input warning, each rule must have a test case
and a source, and each wizard must build with no problem. See `packages/workbench/test/examples.test.ts` and
`packages/wizard/test/examples.test.ts`.
