// Browser test of the compiled HTML files. Run: npm run test:browser -w @dmn-workbench/wizard
// Uses the global Playwright install and the Edge browser of the machine.
// It opens the files from file:// and inside a sandboxed iframe, walks routes with keyboard and
// mouse, checks the record, checks narrow and wide screens, and fails on any console error.
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");
const out = resolve(here, "out");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const { buildWizardPackage } = await import(
  pathToFileURL(resolve(root, "scripts/build.mjs")).href
);
await buildWizardPackage({ quiet: true });
const { compileWizard } = await import(
  pathToFileURL(resolve(root, "dist/compile.mjs")).href
);
const build = async (input, name) => {
  const r = await compileWizard({ ...input, outPath: resolve(out, name) });
  assert.ok(r.ok, JSON.stringify(r.problems));
  return pathToFileURL(r.outPath).href;
};
const guidedUrl = await build(
  {
    sidecarPath: resolve(root, "examples/example-report-delivery.wizard.yaml"),
  },
  "guided.html",
);
const formUrl = await build(
  { sidecarPath: resolve(root, "examples/loan-pre-approval.wizard.yaml") },
  "form.html",
);
const bareUrl = await build(
  { dmnPath: resolve(root, "examples/loan-pre-approval.dmn") },
  "form-no-sidecar.html",
);
const fleetUrl = await build(
  { dmnPath: resolve(root, "examples/fleet-insurance.dmn") },
  "fleet-no-sidecar.html",
);
const fleetSidecarUrl = await build(
  { sidecarPath: resolve(root, "examples/fleet-insurance.wizard.yaml") },
  "fleet.html",
);
const text = (name) =>
  readFileSync(resolve(root, "examples", name), "utf8").replace(/\r\n/g, "\n");
const fleetCases = createRequire(resolve(root, "x.js"))("yaml").parse(
  text("fleet-insurance.tests.yaml"),
).cases;
// A worked example of the repository: its model imports five other models of its folder.
const placementDir = resolve(root, "../../examples/eu-bank-workload-placement");
const placementUrl = await build(
  { sidecarPath: resolve(placementDir, "workload-placement.wizard.yaml") },
  "eu-bank-placement.html",
);
// the same example in the document layout (the sidecar has navigation.style columns)
const placementDocUrl = await build(
  {
    sidecarPath: resolve(placementDir, "workload-placement.wizard.yaml"),
    sidecarOverrides: { look: { layout: "document" }, navigation: null },
  },
  "eu-bank-placement-document.html",
);
// the other two worked examples: the test of the widths opens them
const psd2Url = await build(
  {
    sidecarPath: resolve(
      root,
      "../../examples/psd2-sca-exemptions/psd2-sca-exemptions.wizard.yaml",
    ),
  },
  "psd2.html",
);
const recoveryUrl = await build(
  {
    sidecarPath: resolve(
      root,
      "../../examples/aws-disaster-recovery/disaster-recovery-plan.wizard.yaml",
    ),
  },
  "aws-recovery.html",
);
const placementCases = createRequire(resolve(root, "x.js"))("yaml").parse(
  readFileSync(resolve(placementDir, "workload-placement.tests.yaml"), "utf8"),
).cases;
writeFileSync(
  resolve(out, "host.html"),
  '<!doctype html><meta charset="utf-8"><title>Host</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style><iframe id="frame" sandbox="allow-scripts" src="guided.html" title="Wizard"></iframe>',
);
const hostUrl = pathToFileURL(resolve(out, "host.html")).href;
// A form wizard in a frame without "allow-forms", as Microsoft Teams has it.
writeFileSync(
  resolve(out, "host-form.html"),
  '<!doctype html><meta charset="utf-8"><title>Host</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style><iframe id="frame" sandbox="allow-scripts" src="form.html" title="Wizard"></iframe>',
);
const hostFormUrl = pathToFileURL(resolve(out, "host-form.html")).href;
// A wizard with Submit, inside a page that saves the result: the frame is sandboxed and comes from srcdoc, as in a SharePoint web part.
mkdirSync(resolve(out, "submit"), { recursive: true });
writeFileSync(
  resolve(out, "submit/loan-pre-approval.dmn"),
  text("loan-pre-approval.dmn"),
);
const submitYaml = text("loan-pre-approval.wizard.yaml").replace(
  "explicitActions: [print]",
  "explicitActions: [print, submit]\n  submit:\n    targetOrigin: '*'\n    label: Submit assessment",
);
assert.ok(submitYaml.includes("Submit assessment"));
writeFileSync(resolve(out, "submit/loan-pre-approval.wizard.yaml"), submitYaml);
const submitUrl = await build(
  { sidecarPath: resolve(out, "submit/loan-pre-approval.wizard.yaml") },
  "form-submit.html",
);
writeFileSync(
  resolve(out, "host-submit.html"),
  `<!doctype html><meta charset="utf-8"><title>Host</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style><iframe id="frame" sandbox="allow-scripts allow-forms" title="Wizard"></iframe>
<script>
  const frame = document.getElementById('frame');
  window.got = []; window.mode = 'fail';
  window.addEventListener('message', (e) => {
    // the origin of a sandboxed frame is "null": the page knows the frame by its window
    if (e.source !== frame.contentWindow) return;
    window.got.push({ origin: e.origin, data: e.data });
    if (window.mode === 'silent') return;
    // an answer for another submission, then the real answer
    e.source.postMessage({ type: 'dmn-wizard:submitted', id: 'not-this-one', ok: true }, '*');
    e.source.postMessage({ type: 'dmn-wizard:submitted', id: e.data.id, ok: window.mode === 'ok', ...(window.mode === 'ok' ? {} : { message: 'The list is not there.' }) }, '*');
  });
  frame.srcdoc = ${JSON.stringify(readFileSync(resolve(out, "form-submit.html"), "utf8")).replace(/<\/script/gi, "<\\/script")};
</script>`,
);
const hostSubmitUrl = pathToFileURL(resolve(out, "host-submit.html")).href;
// The report guide with the key navigation: own parts, a title for each design, and another progress text.
const yaml = createRequire(resolve(root, "x.js"))("yaml");
mkdirSync(resolve(out, "nav"), { recursive: true });
writeFileSync(
  resolve(out, "nav/example-report-delivery.dmn"),
  text("example-report-delivery.dmn"),
);
const navigationOf = (navigation) => {
  const data = yaml.parse(text("example-report-delivery.wizard.yaml"));
  data.navigation = navigation;
  return yaml.stringify(data);
};
writeFileSync(
  resolve(out, "nav/example-report-delivery.wizard.yaml"),
  navigationOf({
    progress: "answers",
    parts: [
      {
        title: "About the report",
        stages: ["Scope", "Handover", "Requirements"],
      },
      { title: "Designs", stages: ["Designs"], repeat: { title: "{kind}" } },
      { title: "Your choice", stages: ["Comparison"] },
    ],
  }),
);
const navUrl = await build(
  { sidecarPath: resolve(out, "nav/example-report-delivery.wizard.yaml") },
  "guided-navigation.html",
);
writeFileSync(
  resolve(out, "nav/example-report-delivery.wizard.yaml"),
  navigationOf({ style: "none", progress: "none" }),
);
const noOutlineUrl = await build(
  { sidecarPath: resolve(out, "nav/example-report-delivery.wizard.yaml") },
  "guided-no-outline.html",
);
writeFileSync(
  resolve(out, "nav/loan-pre-approval.dmn"),
  text("loan-pre-approval.dmn"),
);
writeFileSync(
  resolve(out, "nav/loan-pre-approval.wizard.yaml"),
  `${text("loan-pre-approval.wizard.yaml")}\nnavigation:\n  style: none\n  progress: none\n`,
);
const formNoStepsUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-no-steps.html",
);
// look.help: the help in a panel at the side, or in the "?" tips.
const lookOf = (help) => {
  const data = yaml.parse(text("example-report-delivery.wizard.yaml"));
  data.look = { help };
  return yaml.stringify(data);
};
writeFileSync(
  resolve(out, "nav/example-report-delivery.wizard.yaml"),
  lookOf("panel"),
);
const helpPanelUrl = await build(
  { sidecarPath: resolve(out, "nav/example-report-delivery.wizard.yaml") },
  "guided-help-panel.html",
);
writeFileSync(
  resolve(out, "nav/example-report-delivery.wizard.yaml"),
  lookOf("tips"),
);
const helpTipsUrl = await build(
  { sidecarPath: resolve(out, "nav/example-report-delivery.wizard.yaml") },
  "guided-help-tips.html",
);
writeFileSync(
  resolve(out, "nav/loan-pre-approval.wizard.yaml"),
  `${text("loan-pre-approval.wizard.yaml")}\nlook:\n  help: tips\n`,
);
const formHelpTipsUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-help-tips.html",
);
// The glossary marks a term in the order that the user reads: the intro of a step before the help of a field.
const glossaryOrderYaml = text("loan-pre-approval.wizard.yaml").replace(
  "    title: The applicant\n",
  "    title: The applicant\n    intro: Have the credit report of the applicant ready.\n",
);
assert.ok(glossaryOrderYaml.includes("Have the credit report"));
writeFileSync(
  resolve(out, "nav/loan-pre-approval.wizard.yaml"),
  glossaryOrderYaml,
);
const glossaryOrderUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-glossary-order.html",
);
// Pages: two inputs on one page (inputs), and one input on two pages (only).
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  data.steps = [
    {
      inputs: ["Loan request", "Applicant"],
      title: "The loan and you",
      fields: {
        "Loan request.amount": { label: "Loan amount", unit: "DKK" },
        "Applicant.monthly income": { label: "Income each month" },
      },
    },
  ];
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const onePageUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-one-page.html",
);
writeFileSync(
  resolve(out, "nav/fleet-insurance.dmn"),
  text("fleet-insurance.dmn"),
);
writeFileSync(
  resolve(out, "nav/fleet-insurance.wizard.yaml"),
  yaml.stringify({
    schemaVersion: 1,
    mode: "form",
    model: { file: "fleet-insurance.dmn", decision: "Quote summary" },
    steps: [
      { input: "Fleet", title: "Vehicles", only: ["vehicles"] },
      { input: "Fleet", title: "Drivers", only: ["drivers"] },
    ],
  }),
);
const splitUrl = await build(
  { sidecarPath: resolve(out, "nav/fleet-insurance.wizard.yaml") },
  "fleet-split.html",
);
// Blocks: a note and a text on a step, sections and a quote on the next one; a quote and a note on a question.
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  data.steps[0].blocks = [
    {
      note: "Use the numbers of the **signed** loan request.",
      tone: "caution",
    },
    { text: "The bank checks each number." },
  ];
  data.steps[1].blocks = [
    { section: "Money", fields: ["monthly income", "credit score"] },
    {
      quote: "A loan must fit the income of the applicant.",
      source: "Lending policy, section 4.2",
    },
    { section: "About you", fields: ["age"] },
  ];
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const formBlocksUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-blocks.html",
);
{
  const data = yaml.parse(text("example-report-delivery.wizard.yaml"));
  data.questions["personal-data"].blocks = [
    {
      quote:
        "Personal data means any information relating to an identified or identifiable natural person.",
      source: "GDPR, Article 4(1)",
    },
    { note: "Not sure? Ask the data protection officer.", place: "below" },
  ];
  writeFileSync(
    resolve(out, "nav/example-report-delivery.wizard.yaml"),
    yaml.stringify(data),
  );
}
const guidedBlocksUrl = await build(
  { sidecarPath: resolve(out, "nav/example-report-delivery.wizard.yaml") },
  "guided-blocks.html",
);
// showIf: the credit score only for a person who is not a student, and a note only for a student; a cell of a row.
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  data.steps[1].fields["credit score"] = {
    ...data.steps[1].fields["credit score"],
    required: true,
    showIf: 'employment != "Student"',
  };
  data.steps[1].blocks = [
    {
      note: "A student loan has its own form. You can still see the answer here.",
      showIf: 'employment = "Student"',
    },
  ];
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const showIfUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-show-if.html",
);
writeFileSync(
  resolve(out, "nav/fleet-insurance.wizard.yaml"),
  yaml.stringify({
    schemaVersion: 1,
    mode: "form",
    model: { file: "fleet-insurance.dmn", decision: "Quote summary" },
    steps: [
      {
        input: "Fleet",
        fields: { "vehicles.garaged": { showIf: "mileage > 10000" } },
      },
    ],
  }),
);
const showIfFleetUrl = await build(
  { sidecarPath: resolve(out, "nav/fleet-insurance.wizard.yaml") },
  "fleet-show-if.html",
);
// A long form (6 steps): the outline at the left, with sections of the page; one section has a showIf.
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  const loanFields = data.steps[0].fields;
  const you = data.steps[1].fields;
  data.steps = [
    {
      input: "Loan request",
      title: "Amount",
      only: ["amount"],
      fields: { amount: loanFields.amount },
    },
    {
      input: "Loan request",
      title: "Rate",
      only: ["rate"],
      fields: { rate: loanFields.rate },
    },
    {
      input: "Loan request",
      title: "Term",
      only: ["months"],
      fields: { months: loanFields.months },
    },
    {
      input: "Applicant",
      title: "Age",
      only: ["age"],
      fields: { age: you.age },
    },
    {
      input: "Applicant",
      title: "Income",
      only: ["monthly income"],
      fields: { "monthly income": you["monthly income"] },
    },
    {
      input: "Applicant",
      title: "Work and credit",
      only: ["employment", "credit score"],
      fields: {
        employment: you.employment,
        "credit score": you["credit score"],
      },
      blocks: [
        { section: "Work", fields: ["employment"] },
        {
          section: "Credit",
          fields: ["credit score"],
          showIf: 'employment != "Student"',
        },
      ],
    },
  ];
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
  // the same six steps with the default style (tabs), and as columns and as an overview
  for (const style of ["tabs", "columns", "overview"])
    writeFileSync(
      resolve(out, `nav/loan-long-${style}.wizard.yaml`),
      yaml.stringify(
        style === "tabs" ? data : { ...data, navigation: { style } },
      ),
    );
  // the overview with a required age: a step that loses a required value is open again
  {
    const overview = structuredClone({
      ...data,
      navigation: { style: "overview" },
    });
    overview.steps[3].fields.age = {
      ...overview.steps[3].fields.age,
      required: true,
    };
    writeFileSync(
      resolve(out, "nav/loan-long-overview.wizard.yaml"),
      yaml.stringify(overview),
    );
  }
  data.navigation = { style: "outline" };
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const longFormUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-long.html",
);
const longTabsUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-long-tabs.wizard.yaml") },
  "form-long-tabs.html",
);
const longColumnsUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-long-columns.wizard.yaml") },
  "form-long-columns.html",
);
const longOverviewUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-long-overview.wizard.yaml") },
  "form-long-overview.html",
);
// A form with 40 steps: a model with 40 text inputs, one step for each
{
  const names = Array.from({ length: 40 }, (_, i) => `Input ${i + 1}`);
  writeFileSync(
    resolve(out, "nav/forty.dmn"),
    `<definitions xmlns="https://www.omg.org/spec/DMN/20240513/MODEL/" id="m" name="Forty" namespace="n">
${names.map((name, i) => `  <inputData id="i${i}" name="${name}"><variable name="${name}" typeRef="string"/></inputData>`).join("\n")}
  <decision id="d" name="All"><variable name="All" typeRef="string"/>
${names.map((_, i) => `    <informationRequirement><requiredInput href="#i${i}"/></informationRequirement>`).join("\n")}
    <literalExpression><text>${names.join(" + ")}</text></literalExpression></decision>
</definitions>`,
  );
  writeFileSync(
    resolve(out, "nav/forty.wizard.yaml"),
    yaml.stringify({
      schemaVersion: 1,
      mode: "form",
      title: "Forty steps",
      model: { file: "forty.dmn", decision: "All" },
      steps: names.map((input) => ({ input })),
    }),
  );
}
const fortyUrl = await build(
  { sidecarPath: resolve(out, "nav/forty.wizard.yaml") },
  "form-forty.html",
);
const fortyColumnsUrl = await build(
  {
    sidecarPath: resolve(out, "nav/forty.wizard.yaml"),
    sidecarOverrides: { navigation: { style: "columns" } },
  },
  "form-forty-columns.html",
);
// the same long form in the layouts focus and document
const longLayoutUrl = async (layout) => {
  const data = yaml.parse(
    readFileSync(resolve(out, "nav/loan-pre-approval.wizard.yaml"), "utf8"),
  );
  data.look = { layout };
  writeFileSync(
    resolve(out, `nav/loan-long-${layout}.wizard.yaml`),
    yaml.stringify(data),
  );
  return build(
    { sidecarPath: resolve(out, `nav/loan-long-${layout}.wizard.yaml`) },
    `form-long-${layout}.html`,
  );
};
const longFocusUrl = await longLayoutUrl("focus");
const longDocumentUrl = await longLayoutUrl("document");
// A short form with the outline by choice; the first field of a section has a showIf.
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  data.navigation = { style: "outline" };
  data.steps[1].fields["credit score"] = {
    ...data.steps[1].fields["credit score"],
    showIf: 'employment != "Student"',
  };
  data.steps[1].blocks = [
    { section: "Money", fields: ["credit score", "monthly income"] },
  ];
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const outlineChosenUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-outline-chosen.html",
);
// Help texts with paragraphs and lists keep them: the recovery advice and the guidance of a comparison lens.
{
  const data = yaml.parse(text("example-report-delivery.wizard.yaml"));
  data.recoveryGuidance.check =
    "Say what happens when a delivery fails.\n\n- Who starts the report again\n- Who tells the readers";
  data.questions["compare-designs"].comparisonGuidance["Open checks"] =
    "Fewer open points mean less work before review.\n\nCount the checks that are not met yet.";
  writeFileSync(
    resolve(out, "nav/example-report-delivery.wizard.yaml"),
    yaml.stringify(data),
  );
}
const richGuidanceUrl = await build(
  { sidecarPath: resolve(out, "nav/example-report-delivery.wizard.yaml") },
  "guided-rich-guidance.html",
);
// look.theme and look.density: dark with an own accent, square corners and an own font; auto; compact on a white surface.
const themeOf = (name, look, change) => {
  const data = yaml.parse(text(name));
  data.look = look;
  change?.(data);
  writeFileSync(resolve(out, `nav/${name}`), yaml.stringify(data));
  return resolve(out, `nav/${name}`);
};
const darkUrl = await build(
  {
    sidecarPath: themeOf("loan-pre-approval.wizard.yaml", {
      theme: { mode: "dark", accent: "#6B2C91", corners: 0, font: ["Georgia"] },
    }),
  },
  "form-dark.html",
);
const darkGuidedUrl = await build(
  {
    sidecarPath: themeOf("example-report-delivery.wizard.yaml", {
      theme: { mode: "dark" },
    }),
  },
  "guided-dark.html",
);
const autoUrl = await build(
  {
    sidecarPath: themeOf("example-report-delivery.wizard.yaml", {
      theme: { mode: "auto", accent: "#2E7D4F" },
    }),
  },
  "guided-auto.html",
);
// the first question as a list (the example has segments there): the test measures an option of a list
const compactUrl = await build(
  {
    sidecarPath: themeOf(
      "example-report-delivery.wizard.yaml",
      { density: "compact", theme: { surface: "white", corners: 16 } },
      (d) => delete d.questions["schedule-needed"].display,
    ),
  },
  "guided-compact.html",
);
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  data.look = { density: "compact" };
  data.steps[1].fields.employment.widget = "select";
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const compactFormUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-compact.html",
);
// display and icon: each display on a question of the guided example, and tiles with icons in a form.
{
  const data = yaml.parse(text("example-report-delivery.wizard.yaml"));
  const q = data.questions;
  q["schedule-needed"].display = "segments";
  q["report-audience"].display = "tiles";
  q["report-audience"].choices.internal.icon = "building";
  q["report-audience"].choices.external.icon = "globe";
  q["report-audience"].choices.unknown = {
    label: "Not sure yet",
    icon: "question-circle",
  };
  q["handover-owner"].display = "cards";
  q["handover-owner"].choices = {
    named: { label: "Yes, a team is named", icon: "team" },
    "not-named": { label: "No team yet", icon: "person" },
    unknown: { label: "Not sure yet", icon: "question-circle" },
  };
  q["personal-data"].display = "chips";
  q["failure-cover"].display = "dropdown";
  q["delivery-design"].display = "cards";
  q["report-checks"].display = "chips";
  writeFileSync(
    resolve(out, "nav/example-report-delivery.wizard.yaml"),
    yaml.stringify(data),
  );
}
const displayUrl = await build(
  { sidecarPath: resolve(out, "nav/example-report-delivery.wizard.yaml") },
  "guided-displays.html",
);
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  const employment = data.steps[1].fields.employment;
  delete employment.widget;
  employment.display = "tiles";
  employment.choices = {
    Employed: {
      label: "Employed",
      icon: "building",
      description: "With a contract",
    },
    "Self-employed": {
      label: "Self-employed",
      icon: "store",
      tip: "You work for yourself.",
    },
    Student: { label: "Student", icon: "document" },
    Retired: { label: "Retired", icon: "leaf" },
  };
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const formTilesUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-tiles.html",
);
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  delete data.steps[1].fields.employment.widget;
  data.steps[1].fields.employment.display = "chips";
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const formChipsUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-chips.html",
);
{
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  delete data.steps[1].fields.employment.widget;
  data.steps[1].fields.employment.display = "segments";
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const formSegmentsUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-segments.html",
);
// a list box on a page with the help panel: a new width draws the page again
{
  const data = yaml.parse(text("example-report-delivery.wizard.yaml"));
  data.look = { help: "panel" };
  data.questions["failure-cover"].display = "dropdown";
  writeFileSync(
    resolve(out, "nav/example-report-delivery.wizard.yaml"),
    yaml.stringify(data),
  );
}
const dropdownPanelUrl = await build(
  { sidecarPath: resolve(out, "nav/example-report-delivery.wizard.yaml") },
  "guided-dropdown-panel.html",
);
// pictures: a logo, a picture block and icons that are files, next to the sidecar
{
  mkdirSync(resolve(out, "nav/pictures"), { recursive: true });
  const box = (x, label) =>
    `<rect x="${x}" y="40" width="120" height="64" rx="8" fill="#E5F2F8" stroke="#0077A4" stroke-width="2"/><text x="${x + 60}" y="78" text-anchor="middle" font-family="Arial" font-size="15" fill="#002B45">${label}</text>`;
  writeFileSync(
    resolve(out, "nav/pictures/flow.svg"),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 144" width="600" height="144">${box(10, "Request")}${box(160, "Check")}${box(310, "Score")}${box(460, "Answer")}<path d="M130 72h30M280 72h30M430 72h30" stroke="#0077A4" stroke-width="2"/></svg>`,
  );
  writeFileSync(
    resolve(out, "nav/pictures/logo.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 32" width="120" height="32"><rect width="32" height="32" rx="6" fill="#002B45"/><path d="M8 22l8-12 8 12z" fill="#fff"/><text x="40" y="22" font-family="Arial" font-size="16" font-weight="bold" fill="#002B45">Example</text></svg>',
  );
  writeFileSync(
    resolve(out, "nav/pictures/student.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><path d="M1 6l7-3 7 3-7 3z" fill="none" stroke="#0077A4"/><path d="M4 8v3c2 2 6 2 8 0V8" fill="none" stroke="#0077A4"/></svg>',
  );
  writeFileSync(
    resolve(out, "nav/pictures/retired.png"),
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
      "base64",
    ),
  );
  const data = yaml.parse(text("loan-pre-approval.wizard.yaml"));
  data.look = { logo: { file: "pictures/logo.svg", alt: "Example Bank" } };
  data.steps[0].blocks = [
    {
      picture: "pictures/flow.svg",
      alt: "The loan process: request, check, score and answer",
      caption: "How we decide on a loan",
    },
  ];
  const employment = data.steps[1].fields.employment;
  delete employment.widget;
  employment.display = "tiles";
  employment.choices = {
    Employed: { label: "Employed", icon: "building" },
    "Self-employed": { label: "Self-employed", icon: "store" },
    Student: { label: "Student", icon: "pictures/student.svg" },
    Retired: { label: "Retired", icon: "pictures/retired.png" },
  };
  writeFileSync(
    resolve(out, "nav/loan-pre-approval.wizard.yaml"),
    yaml.stringify(data),
  );
}
const picturesUrl = await build(
  { sidecarPath: resolve(out, "nav/loan-pre-approval.wizard.yaml") },
  "form-pictures.html",
);
// look.layout: focus (the route behind a button) and document (all parts in the page), in both modes
const focusGuidedUrl = await build(
  {
    sidecarPath: themeOf("example-report-delivery.wizard.yaml", {
      layout: "focus",
    }),
  },
  "guided-focus.html",
);
const documentGuidedUrl = await build(
  {
    sidecarPath: themeOf("example-report-delivery.wizard.yaml", {
      layout: "document",
    }),
  },
  "guided-document.html",
);
const travelUrl = await build(
  { sidecarPath: resolve(root, "examples/travel-claim.wizard.yaml") },
  "travel-claim.html",
);
// the travel claim as a chat (the look of the example, with its logo, is replaced)
writeFileSync(resolve(out, "nav/travel-claim.dmn"), text("travel-claim.dmn"));
const conversationUrl = await build(
  {
    sidecarPath: themeOf("travel-claim.wizard.yaml", {
      layout: "conversation",
    }),
  },
  "guided-conversation.html",
);
// a check question whose title does not name the check: the turn of the log names it
const conversationChecksUrl = await build(
  {
    sidecarPath: themeOf(
      "example-report-delivery.wizard.yaml",
      { layout: "conversation" },
      (d) =>
        (d.questions["gate-feasibility"].title =
          "Can the {design} meet this check?"),
    ),
  },
  "guided-conversation-checks.html",
);
const focusFormUrl = await build(
  {
    sidecarPath: themeOf("loan-pre-approval.wizard.yaml", { layout: "focus" }),
  },
  "form-focus.html",
);
const documentFormUrl = await build(
  {
    sidecarPath: themeOf("loan-pre-approval.wizard.yaml", {
      layout: "document",
    }),
  },
  "form-document.html",
);
// the document layout with navigation.style none: no lines for the steps to come
const documentFormNoneUrl = await build(
  {
    sidecarPath: themeOf(
      "loan-pre-approval.wizard.yaml",
      { layout: "document" },
      (d) => (d.navigation = { style: "none" }),
    ),
  },
  "form-document-none.html",
);
// look.fields: single puts one field in each row, also the short fields of a wide card
const fieldsSingleUrl = await build(
  {
    sidecarPath: themeOf("loan-pre-approval.wizard.yaml", {
      layout: "document",
      fields: "single",
    }),
  },
  "form-fields-single.html",
);

const globalRoot = execSync("npm root -g").toString().trim();
const { chromium } = createRequire(resolve(globalRoot, "x.js"))("playwright");
// Microsoft Edge when it is there, else the Chromium of Playwright
const browser = await chromium
  .launch({ channel: "msedge" })
  .catch(() => chromium.launch());

// The checks read numbers and dates in the neutral format ("31 277.50", "1 Mar 2026") on every machine.
// A page of a context made with `systemFormats: true` follows the language of that context.
{
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async ({ systemFormats = false, ...options } = {}) => {
    const context = await newContext(options);
    if (!systemFormats)
      await context.addInitScript(() => {
        window.DMN_WORKBENCH_LOCALE = "neutral";
      });
    return context;
  };
}

const errors = [];
const watch = (page, name) => {
  page.on(
    "console",
    (m) =>
      m.type() === "error" &&
      errors.push(`${name}: console error: ${m.text()}`),
  );
  page.on("pageerror", (e) => errors.push(`${name}: page error: ${e.message}`));
  page.on(
    "request",
    (r) =>
      !/^(file|blob|data|about):/.test(r.url()) &&
      errors.push(`${name}: network request to ${r.url()}`),
  );
};
let shots = 0;
const shot = async (page, name, fullPage = true) => {
  const path = resolve(out, `${String(++shots).padStart(2, "0")}-${name}.png`);
  // A page with a bar that sticks to the bottom is shot in a window as high as the page, so the bar is at its end.
  const size = page.viewportSize();
  const tall =
    fullPage && size && (await page.locator(".wz-result-bar").count())
      ? await page.evaluate(() => document.documentElement.scrollHeight)
      : 0;
  if (tall > size.height)
    await page.setViewportSize({ width: size.width, height: tall });
  await page.screenshot({ path, fullPage });
  if (tall > size.height) await page.setViewportSize(size);
};
const nb = (t) => t.replace(/\u00A0/g, " ");
const steps = [];
const step = async (name, fn) => {
  await fn();
  steps.push(name);
  console.log(`  ok  ${name}`);
};
const questionOf = (scope) =>
  scope.locator(".wz-question").getAttribute("data-question");
const noOverflow = async (page, width) => {
  const w = await page.evaluate(() =>
    Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
  );
  assert.ok(w <= width, `the page is ${w}px wide at a ${width}px screen`);
};

/** Answers the current question with the keyboard only: Tab to the options, arrows to the option, Enter. A button outside the list of options (the main button of a hub) is reached with Tab. */
async function keyAnswer(page, optionId) {
  for (let i = 0; i < 40; i++) {
    const { at, sameList } = await page.evaluate((id) => {
      const option = document.activeElement?.closest("[data-option]");
      const list = option?.closest(".wz-options");
      return {
        at: option?.getAttribute("data-option") ?? null,
        sameList: !!list?.querySelector(`[data-option="${id}"]`),
      };
    }, optionId);
    if (at === optionId) return page.keyboard.press("Enter");
    await page.keyboard.press(at === null || !sameList ? "Tab" : "ArrowDown");
  }
  throw new Error(`The keyboard did not reach the option "${optionId}".`);
}
const SCOPE = ["yes", "external", "named", "no", "covered"];

try {
  // ------------------------------------------------------------------ guided, wide, keyboard
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
  });
  const page = await context.newPage();
  watch(page, "guided");
  await page.goto(guidedUrl);

  await step(
    "guided: the file opens from file:// with the first question of the model",
    async () => {
      assert.equal(await page.title(), "Report delivery guide");
      assert.equal(await questionOf(page), "schedule-needed");
      assert.match(
        await page.locator(".wz-intro").innerText(),
        /one report delivery design at a time/,
      );
      const csp = await page
        .locator('meta[http-equiv="Content-Security-Policy"]')
        .getAttribute("content");
      assert.match(csp, /default-src 'none'/);
      assert.doesNotMatch(csp, /unsafe/);
      // The route outline is at the left of the card, open on a wide screen. The first part is now.
      assert.equal(await page.locator(".wz-kicker").innerText(), "Scope");
      assert.ok(
        (await page.locator(".wz-route").boundingBox()).x <
          (await page.locator(".wz-main").boundingBox()).x,
      );
      assert.equal(
        await page
          .locator(".wz-route-disclosure > .wz-disclosure-button")
          .getAttribute("aria-expanded"),
        "true",
      );
      assert.match(
        await page
          .locator('.wz-route [data-part="Scope"]')
          .getAttribute("class"),
        /is-now/,
      );
      assert.equal(
        await page
          .locator('.wz-route [data-part="Comparison"]')
          .getAttribute("class"),
        "wz-route-part is-later",
      );
      await shot(page, "guided-first-question-1280");
    },
  );

  await step(
    "guided: the page order is rationale, reference, conditions, choices, details",
    async () => {
      const order = await page.evaluate(() =>
        [
          ".wz-why",
          ".wz-source",
          ".wz-before",
          ".wz-options",
          ".wz-details",
        ].map(
          (s) => document.querySelector(s)?.getBoundingClientRect().top ?? -1,
        ),
      );
      assert.deepEqual(
        [...order].sort((a, b) => a - b),
        order,
      );
      assert.ok(order.every((y) => y >= 0));
    },
  );

  await step(
    "guided: keyboard route through scope, a design, a multi-select and its checks",
    async () => {
      for (const a of SCOPE) await keyAnswer(page, a);
      assert.equal(await questionOf(page), "delivery-design");
      await keyAnswer(page, "file");
      assert.equal(await questionOf(page), "report-checks");
      assert.ok(
        await page.locator('[data-action="confirm"]').isDisabled(),
        "Confirm is off while nothing is selected",
      );
      // Tab to the check boxes, select the second one with Space, then Confirm with Enter.
      for (
        let i = 0;
        i < 20 &&
        !(await page.evaluate(() =>
          document.activeElement?.matches("input.wz-check"),
        ));
        i++
      )
        await page.keyboard.press("Tab");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Space");
      assert.equal(
        await page.evaluate(() => document.activeElement.value),
        "ARCHIVE-COPY",
      );
      await shot(page, "guided-multi-select-1280");
      await page.locator('[data-action="confirm"]').focus();
      await page.keyboard.press("Enter");
      assert.equal(await questionOf(page), "gate-feasibility");
      assert.equal(
        await page.locator(".wz-question").getAttribute("data-gate"),
        "REQUIRED-COLUMNS",
      );
      // The outline has a group for the design, with the check that is now and the selected check for later.
      assert.equal(
        await page.locator(".wz-kicker").innerText(),
        "Designs · File export (c1)",
      );
      const c1 = page.locator('.wz-route [data-group="c1"]');
      assert.equal(
        await c1.locator("> .wz-row").getAttribute("aria-expanded"),
        "true",
      );
      assert.equal(
        await c1.locator(".wz-route-line.is-now").getAttribute("data-gate"),
        "REQUIRED-COLUMNS",
      );
      assert.equal(
        await c1.locator(".wz-route-line.is-later").getAttribute("data-gate"),
        "ARCHIVE-COPY",
      );
      assert.match(
        await page.locator('.wz-route [data-part="Designs"]').innerText(),
        /More can follow/,
      );
      // The parts that are done close by themselves.
      assert.equal(
        await page
          .locator('.wz-route [data-part="Scope"] > .wz-row')
          .getAttribute("aria-expanded"),
        "false",
      );
      assert.match(
        await page
          .locator('.wz-route [data-part="Scope"] .wz-row-summary')
          .innerText(),
        /Schedule: Yes · Readers: External readers/,
      );
    },
  );

  await step(
    "guided: a check question shows the check guidance, conditions before help, and recovery",
    async () => {
      // The rationale comes from the check, not from the question.
      assert.match(
        await page.locator(".wz-why").innerText(),
        /Recipients need the specified columns/,
      );
      // The title names the design and the check, so the page does not show them again below it.
      assert.equal(
        await page.locator(".wz-question .wz-title").innerText(),
        "Can the File export (c1) meet the check “Required columns”?",
      );
      assert.equal(await page.locator(".wz-about").count(), 0);
      const before = await page.locator(".wz-before").innerText();
      assert.ok(
        before.indexOf("Compare the sample report") <
          before.indexOf("Use sample data"),
      );
      assert.ok(
        before.indexOf("Use sample data") <
          before.indexOf("Answer for this design"),
      );
      await keyAnswer(page, "met");
      assert.equal(
        await page.locator(".wz-question").getAttribute("data-gate"),
        "DELIVERY-WINDOW",
      );
      assert.match(
        await page.locator(".wz-recovery").innerText(),
        /what happens when a delivery fails/,
      );
      assert.match(
        await page.locator(".wz-help").innerText(),
        /busiest day of the month/,
      );
      // Evidence advice is in the disclosure, closed at first.
      assert.ok(
        await page.locator(".wz-details .wz-disclosure-body").isHidden(),
      );
      await page.locator(".wz-details .wz-disclosure-button").click();
      assert.match(
        await page.locator(".wz-details .wz-disclosure-body").innerText(),
        /run times of three sample runs[\s\S]*steps for a failed delivery/,
      );
      await shot(page, "guided-check-question-1280");
      for (const a of ["met", "met", "met"]) await keyAnswer(page, a);
      assert.equal(await questionOf(page), "delivery-design");
    },
  );

  await step(
    "guided hub: the designs so far as cards, the kinds to add one more, and a warning before a change removes answers",
    async () => {
      const hub = page.locator(".wz-hub");
      assert.equal(await hub.getAttribute("data-hub"), "Designs");
      assert.deepEqual(await hub.locator(".wz-h3").allInnerTexts(), [
        "Added so far",
        "Add one more",
      ]);
      const card = hub.locator('[data-hub-item="c1"]');
      assert.equal(
        await card.locator(".wz-hub-title").innerText(),
        "File export (c1)",
      );
      assert.match(
        await card.locator(".wz-hub-facts").innerText(),
        /^6 answers · \d of \d checks met$/,
      );
      // the kinds of the model are cards to add one more; "No further designs" is the main button
      assert.ok(
        (await hub.locator(".wz-display-cards [data-option]").count()) >= 2,
      );
      assert.equal(
        await hub
          .locator('.wz-actions [data-option="done"]')
          .getAttribute("class"),
        "wz-btn wz-btn-primary",
      );
      await shot(page, "guided-hub-1280");
      // Change goes to the answer that added the design
      await card.locator('[data-hub-change="c1"]').click();
      assert.equal(await questionOf(page), "delivery-design");
      assert.deepEqual(await page.locator(".wz-hub .wz-h3").allInnerTexts(), [
        "Add the first one",
      ]);
      assert.equal(
        await page
          .locator(".wz-hub .wz-option.is-before")
          .getAttribute("data-option"),
        "file",
      );
      // another kind would remove the later answers: the page asks first
      await page.locator('.wz-hub [data-option="dashboard"]').click();
      const warning = page.locator(".wz-removal");
      assert.equal(
        await warning.innerText().then((t) => t.split("\n")[0]),
        "This change removes the 5 later answers. It also removes File export (c1).",
      );
      assert.equal(
        await page.evaluate(() =>
          document.activeElement?.classList.contains("wz-removal"),
        ),
        true,
      );
      await shot(page, "guided-hub-warning-1280");
      await warning.locator('[data-action="keep-later"]').click();
      assert.equal(await page.locator(".wz-removal").count(), 0);
      assert.equal(await questionOf(page), "delivery-design");
      // the same answer keeps the later answers: no question
      await page.locator('.wz-hub [data-option="file"]').click();
      assert.equal(await questionOf(page), "report-checks");
      // a change of the answer while the warning shows takes the warning away: it was for the answer before
      const extra = await page
        .locator(".wz-option-check input:not(:checked)")
        .first()
        .getAttribute("value");
      assert.ok(extra, "a check that is not chosen yet");
      await page.locator(`.wz-option-check input[value="${extra}"]`).click();
      await page.locator('[data-action="confirm"]').click();
      assert.equal(await page.locator(".wz-removal").count(), 1);
      await page.locator(`.wz-option-check input[value="${extra}"]`).click();
      assert.equal(await page.locator(".wz-removal").count(), 0);
      await page.locator('[data-action="confirm"]').click();
      for (let i = 0; i < 4; i++)
        await page.locator('[data-option="met"]').click();
      assert.equal(await questionOf(page), "delivery-design");
      assert.equal(await page.locator(".wz-hub [data-hub-item]").count(), 1);
    },
  );

  await step(
    "guided: second design, comparison lenses, and the result",
    async () => {
      for (const a of ["email", "none", "met", "mitigated", "met", "done"])
        await keyAnswer(page, a);
      assert.equal(await questionOf(page), "compare-designs");
      assert.match(
        await page.locator(".wz-lenses").innerText(),
        /Open checks[\s\S]*Fewer open points[\s\S]*Control of access/,
      );
      assert.deepEqual(await page.locator(".wz-option-label").allInnerTexts(), [
        "File export (c1)",
        "Email with the report attached (c2)",
        "No preference yet",
      ]);
      await shot(page, "guided-comparison-1280");
      await keyAnswer(page, "c2");
      const result = page.locator(".wz-result");
      assert.equal(await result.getAttribute("data-result"), "CLARIFY_FIRST");
      assert.equal(
        await page.locator(".wz-result .wz-title").innerText(),
        "Close the open points first",
      );
      assert.match(await result.innerText(), /PROPOSED/i);
      assert.match(await result.innerText(), /not an approval/i);
      assert.equal(
        await page.locator("[data-preferred]").getAttribute("data-preferred"),
        "c2",
      );
      assert.equal(
        await page.locator("[data-basis]").getAttribute("data-basis"),
        "STATED_PREFERENCE",
      );
      assert.equal(
        await page
          .locator('.wz-open-items [data-open-item="MITIGATION_UNPROVEN"]')
          .count(),
        1,
      );
      assert.equal(
        await page
          .locator(
            '.wz-result [data-design="c2"] [data-gate="DELIVERY-WINDOW"] [data-state]',
          )
          .getAttribute("data-state"),
        "mitigated",
      );
      assert.equal(
        await page
          .locator(
            '.wz-result [data-design="c1"] [data-gate="ARCHIVE-COPY"] [data-state]',
          )
          .getAttribute("data-state"),
        "met",
      );
      // The outline shows the whole route: every part is done, and each design is a group.
      assert.equal(
        await page.locator(".wz-route-title").innerText(),
        "How the guide got here",
      );
      assert.equal(
        await page.locator(".wz-route-count").innerText(),
        "18 answers",
      );
      assert.deepEqual(
        await page
          .locator(".wz-route-part")
          .evaluateAll((els) => els.map((e) => e.className)),
        Array(5).fill("wz-route-part is-done"),
      );
      assert.deepEqual(
        await page
          .locator(".wz-route-group")
          .evaluateAll((els) => els.map((e) => e.dataset.group)),
        ["c1", "c2"],
      );
      assert.equal(
        await page
          .locator('.wz-route [data-group="c2"] [data-gate="DELIVERY-WINDOW"]')
          .getAttribute("data-state"),
        "mitigated",
      );
      await shot(page, "guided-result-1280");
      await page.locator('.wz-route [data-part="Designs"] > .wz-row').click();
      await page.locator('.wz-route [data-group="c2"] > .wz-row').click();
      await page
        .locator(".wz-route")
        .screenshot({ path: resolve(out, "route-outline.png") });
    },
  );

  let record = "";
  await step(
    "guided: the downloaded record is Proposed and keeps the trail and where it came from",
    async () => {
      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.locator('[data-action="download"]').click(),
      ]);
      assert.match(
        download.suggestedFilename(),
        /^report-delivery-guide-proposed-\d{4}-\d\d-\d\d\.md$/,
      );
      const path = resolve(out, "record-guided.md");
      await download.saveAs(path);
      record = readFileSync(path, "utf8");
      for (const text of [
        "**Status: Proposed.**",
        "example-report-delivery.dmn",
        "| Model version | 1.0 |",
        "| Guidance version | 1.2 |",
        "example-report-delivery.wizard.yaml",
        new Date().toISOString().slice(0, 4),
        "Close the open points first",
        "`CLARIFY_FIRST`",
        "Not an approval",
        "Planned change, not proven (a proposed change, with no evidence yet that it works): Delivery window",
        "Met as declared (declared, evidence still needed)",
        "1. Scope: Does the report need a schedule?",
        "Answer: **Yes** (`yes`)",
        "Can the File export (c1) meet the check “Archive copy”?",
        "Notes for the Architecture Decision Record",
        "Give each open point an owner and a date.",
      ]) {
        assert.ok(record.includes(text), `the record has no "${text}"`);
      }
      assert.equal(
        record,
        await page.evaluate(() => window.dmnWizard.record()),
      );
    },
  );

  await step(
    "guided: Copy puts the same record on the clipboard, or shows it selected",
    async () => {
      await context
        .grantPermissions(["clipboard-read", "clipboard-write"])
        .catch(() => {});
      await page.locator('[data-action="copy"]').click();
      await page.waitForFunction(
        () => document.querySelector(".wz-export-status")?.textContent,
      );
      const status = await page.locator(".wz-export-status").innerText();
      assert.match(status, /Copied|Copy is blocked/);
      const clip = await page
        .evaluate(() => navigator.clipboard.readText())
        .catch(() => null);
      if (clip !== null) assert.equal(clip.replace(/\r\n/g, "\n"), record);
      else
        assert.equal(
          await page.locator(".wz-record-text").inputValue(),
          record,
        );
    },
  );

  await step(
    "guided: Back keeps later answers, the same answer keeps them, a changed answer removes them",
    async () => {
      await page.locator('[data-action="back"]').click();
      assert.equal(await questionOf(page), "compare-designs");
      assert.equal(
        await page.locator(".wz-option.is-before").getAttribute("data-option"),
        "c2",
      );
      await page.locator('[data-action="back"]').click();
      assert.equal(await questionOf(page), "delivery-design");
      assert.equal(await page.locator(".wz-route [data-line]").count(), 18);
      assert.equal(
        await page
          .locator(".wz-route .wz-route-line.is-now")
          .getAttribute("data-line"),
        "16",
      );
      assert.equal(
        await page
          .locator(".wz-route .wz-route-line.is-kept")
          .getAttribute("data-line"),
        "17",
      );
      assert.match(
        await page.locator(".wz-route .wz-route-line.is-kept").innerText(),
        /Kept from before/,
      );
      await shot(page, "guided-after-back-1280");
      // The same answer again: the later answer is still there.
      await page.locator('[data-option="done"]').click();
      assert.equal(
        await page.locator(".wz-option.is-before").getAttribute("data-option"),
        "c2",
      );
      assert.equal(await page.locator(".wz-route [data-line]").count(), 18);
      // Open the first part of the outline, go to its first answer and change it.
      await page.locator('.wz-route [data-part="Scope"] > .wz-row').click();
      await page.locator('.wz-route [data-line="0"] > button').click();
      assert.equal(await questionOf(page), "schedule-needed");
      await page.locator('[data-option="no"]').click();
      // with the hub, the page asks before a changed answer removes the later answers
      assert.match(
        await page.locator(".wz-removal").innerText(),
        /^This change removes the 17 later answers\. It also removes File export \(c1\) and Email with the report attached \(c2\)\./,
      );
      await page.locator('[data-action="remove-later"]').click();
      assert.equal(await questionOf(page), "report-audience");
      assert.equal(await page.locator(".wz-route [data-line]").count(), 1);
      assert.equal(await page.locator(".wz-option.is-before").count(), 0);
    },
  );

  await step(
    "guided: mouse route to another result (REDESIGN) with a failed and a skipped check",
    async () => {
      for (const a of ["external", "named", "no"])
        await page.locator(`[data-option="${a}"]`).click();
      // Not scheduled now: the roster question is not asked.
      assert.equal(await questionOf(page), "delivery-design");
      await page.locator('[data-option="dashboard"]').click();
      await page.locator('label[data-option="MOBILE-VIEW"]').click();
      await page.locator('[data-action="confirm"]').click();
      await page.locator('[data-option="not-met"]').click();
      assert.equal(await questionOf(page), "delivery-design");
      assert.equal(
        await page
          .locator('.wz-route [data-group="c1"] [data-gate="REQUIRED-COLUMNS"]')
          .getAttribute("data-state"),
        "failed",
      );
      assert.equal(
        await page
          .locator('.wz-route [data-group="c1"] [data-gate="MOBILE-VIEW"]')
          .getAttribute("data-state"),
        "skipped",
      );
      assert.equal(
        await page
          .locator('.wz-route [data-group="c1"]')
          .getAttribute("data-state"),
        "failed",
      );
      // The state of a check is text, also for a screen reader: a skipped check says so.
      assert.equal(
        await page
          .locator(
            '.wz-route [data-group="c1"] [data-gate="MOBILE-VIEW"] .wz-row-sub',
          )
          .textContent(),
        "Skipped",
      );
      assert.match(
        await page
          .locator(
            '.wz-route [data-group="c1"] [data-gate="REQUIRED-COLUMNS"] .wz-row-sub',
          )
          .textContent(),
        /No, this design cannot meet it \(Cannot be met\)/,
      );
      await shot(page, "guided-blocked-design-1280");
      await page.locator('[data-option="done"]').click();
      assert.equal(
        await page.locator(".wz-result").getAttribute("data-result"),
        "REDESIGN",
      );
      // The route did not need a comparison.
      assert.equal(
        await page
          .locator('.wz-route [data-part="Comparison"]')
          .getAttribute("class"),
        "wz-route-part is-skipped",
      );
      const text = await page.evaluate(() => window.dmnWizard.record());
      assert.match(text, /Cannot be met \(failed\): Required columns/);
      assert.match(
        text,
        /Skipped \(skipped, not assessed\): .*Access control \(`ACCESS-CONTROL`\)/,
      );
      assert.match(text, /Skipped \(skipped, not assessed\): .*Mobile view/);
      await shot(page, "guided-result-redesign-1280");
    },
  );

  await step(
    "guided: Start again goes to the first question, and print style has no buttons",
    async () => {
      await page.emulateMedia({ media: "print" });
      assert.equal(await page.locator(".wz-export").isVisible(), false);
      assert.ok(
        await page
          .locator('.wz-route [data-group="c1"] [data-gate="REQUIRED-COLUMNS"]')
          .isVisible(),
      );
      await shot(page, "guided-result-print");
      await page.emulateMedia({ media: "screen" });
      await page.locator('[data-action="restart"]').click();
      assert.equal(await questionOf(page), "schedule-needed");
      assert.equal(await page.locator(".wz-route [data-line]").count(), 0);
    },
  );
  await context.close();

  // ------------------------------------------------------------------ guided, narrow
  for (const width of [360, 320]) {
    const narrow = await browser.newContext({
      viewport: { width, height: 740 },
      deviceScaleFactor: 2,
    });
    const p = await narrow.newPage();
    watch(p, `guided-${width}`);
    await p.goto(guidedUrl);
    await step(
      `guided: ${width}px wide has no sideways scroll on question, multi-select and result pages`,
      async () => {
        // A narrow wizard: one button above the card with the part and the number of answers. It opens the route from the bottom.
        assert.equal(await p.locator(".wz").getAttribute("data-w"), "xs");
        assert.equal(await p.locator(".wz-route").count(), 0);
        const nav = p.locator(".wz-narrow-nav");
        assert.ok(
          (await nav.boundingBox()).y <
            (await p.locator(".wz-question").boundingBox()).y,
        );
        assert.match(await nav.innerText(), /0 answers/);
        await noOverflow(p, width);
        await nav.click();
        const sheet = p.locator("dialog.wz-drawer");
        await sheet.waitFor();
        const box = await sheet.boundingBox();
        assert.ok(
          Math.abs(box.y + box.height - 740) <= 1 &&
            Math.abs(box.width - width) <= 1,
          `the route comes from the bottom: ${JSON.stringify(box)}`,
        );
        assert.ok(await sheet.locator(".wz-tree").isVisible());
        await shot(p, `guided-narrow-sheet-${width}`, false);
        await p.keyboard.press("Escape");
        await sheet.waitFor({ state: "detached" });
        assert.equal(
          await p.evaluate(() => document.activeElement?.className),
          "wz-narrow-nav",
        );
        await shot(p, `guided-first-question-${width}`);
        for (const a of [...SCOPE, "file"])
          await p.locator(`[data-option="${a}"]`).click();
        await noOverflow(p, width);
        await shot(p, `guided-multi-select-${width}`);
        await p.locator('label[data-option="LARGE-VOLUME"]').click();
        await p.locator('[data-action="confirm"]').click();
        for (const a of [
          "met",
          "mitigated",
          "unknown",
          "met",
          "email",
          "unknown",
          "met",
          "met",
          "met",
          "done",
        ])
          await p.locator(`[data-option="${a}"]`).click();
        await noOverflow(p, width);
        await p.locator('[data-option="undecided"]').click();
        assert.equal(
          await p.locator(".wz-result").getAttribute("data-result"),
          "CLARIFY_FIRST",
        );
        await noOverflow(p, width);
        await shot(p, `guided-result-${width}`);
        // a row of the route goes back to its answer, and the sheet closes
        await p.locator(".wz-narrow-nav").click();
        const closed = p.locator(
          'dialog.wz-drawer button.wz-row[aria-expanded="false"]',
        );
        while (await closed.count()) await closed.first().click();
        await p
          .locator('dialog.wz-drawer [data-line="0"] > button.wz-row')
          .click();
        await p.locator("dialog.wz-drawer").waitFor({ state: "detached" });
        assert.equal(await questionOf(p), "schedule-needed");
      },
    );
    await narrow.close();
  }

  // ------------------------------------------------------------------ guided, sandboxed iframe
  const boxed = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const host = await boxed.newPage();
  watch(host, "sandbox");
  await host.goto(hostUrl);
  const frame = host.frameLocator("#frame");
  await step(
    "sandboxed iframe (allow-scripts only): the wizard runs and reaches a result",
    async () => {
      await frame.locator(".wz-question").waitFor();
      assert.equal(await questionOf(frame), "schedule-needed");
      for (const a of ["no", "internal", "named", "no", "done"])
        await frame.locator(`[data-option="${a}"]`).click();
      assert.equal(
        await frame.locator(".wz-result").getAttribute("data-result"),
        "NO_DESIGN",
      );
    },
  );
  await step(
    "sandboxed iframe: Copy and Download fall back to selectable text, Print is off",
    async () => {
      assert.ok(await frame.locator('[data-action="print"]').isDisabled());
      await frame.locator('[data-action="download"]').click();
      await frame.locator(".wz-record-text").waitFor();
      assert.match(
        await frame.locator(".wz-record-text").inputValue(),
        /\*\*Status: Proposed\.\*\*[\s\S]*No design to assess/,
      );
      await frame
        .locator(".wz-export-status", { hasText: "copy the text below" })
        .waitFor();
      await frame.locator('[data-action="copy"]').click();
      await frame
        .locator(".wz-export-status", { hasText: /Copied|Copy is blocked/ })
        .waitFor();
      const selected = await frame
        .locator(".wz-record-text")
        .evaluate((el) => el.selectionEnd - el.selectionStart);
      assert.ok(selected > 100, "the record text is selected");
      await shot(host, "guided-sandboxed-iframe-result");
    },
  );
  await boxed.close();

  // ------------------------------------------------------------------ "?" tips in a guided wizard
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "guided-tips");
    await p.goto(guidedUrl);
    const bubble = p.locator(".wz-tip");
    const apart = async (zone) => {
      const a = await bubble.boundingBox();
      const b = await zone.boundingBox();
      assert.ok(
        a.y >= b.y + b.height - 1 || a.y + a.height <= b.y + 1,
        `the tip (${a.y}-${a.y + a.height}) covers what it explains (${b.y}-${b.y + b.height})`,
      );
      assert.ok(
        a.x >= 0 && a.x + a.width <= 1280,
        "the tip is inside the window",
      );
    };
    await step(
      'tips: the "?" of a question opens with Enter, floats under the title, and closes with Escape',
      async () => {
        for (const a of ["no", "internal", "named"])
          await p.locator(`[data-option="${a}"]`).click();
        assert.equal(await questionOf(p), "personal-data");
        assert.equal(
          await p.locator(".wz-tip-btn").count(),
          1,
          'only the question with a tip has a "?"',
        );
        const button = p.locator(".wz-title .wz-tip-btn");
        assert.equal(await button.getAttribute("aria-expanded"), "false");
        assert.equal(await button.getAttribute("aria-label"), "Help");
        assert.equal(
          await p.locator(".wz-title").innerText(),
          "Does the report contain personal data?",
        );
        await button.focus();
        await p.keyboard.press("Enter");
        await bubble.waitFor();
        assert.equal(await button.getAttribute("aria-expanded"), "true");
        assert.equal(
          await p.locator('[role="status"].wz-tip-slot .wz-tip').count(),
          1,
          "a screen reader reads the tip",
        );
        assert.equal(
          await bubble.locator("strong").innerText(),
          "Personal data",
        );
        assert.deepEqual(await bubble.locator("li").allInnerTexts(), [
          "a name or an email address",
          "a customer number or an account number",
          "an address, also when the name is not in the report",
        ]);
        await apart(p.locator(".wz-title"));
        await shot(p, "tips-guided-question-1280", false);
        await p.keyboard.press("Escape");
        assert.equal(await bubble.count(), 0);
        assert.equal(await button.getAttribute("aria-expanded"), "false");
        assert.equal(
          await p.evaluate(() =>
            document.activeElement?.classList.contains("wz-tip-btn"),
          ),
          true,
          'Escape gives the focus back to the "?"',
        );
      },
    );
    await step(
      "tips: a click outside, the × and focus that goes on close a tip; one tip is open at a time",
      async () => {
        const button = p.locator(".wz-title .wz-tip-btn");
        await button.click();
        await bubble.waitFor();
        await p.locator(".wz-app-title").click();
        assert.equal(await bubble.count(), 0, "a click outside closes the tip");
        await button.click();
        await button.click();
        assert.equal(
          await bubble.count(),
          0,
          'a second click on the "?" closes the tip',
        );
        await button.click();
        await p.keyboard.press("Tab");
        assert.equal(
          await p.evaluate(() =>
            document.activeElement?.classList.contains("wz-tip-close"),
          ),
          true,
          "Tab goes into the tip",
        );
        await p.keyboard.press("Tab");
        assert.equal(
          await bubble.count(),
          0,
          "focus that goes on closes the tip",
        );
        await button.click();
        await bubble.locator(".wz-tip-close").click();
        assert.equal(await bubble.count(), 0, "the × closes the tip");
        assert.equal(
          await questionOf(p),
          "personal-data",
          "a tip does not answer the question",
        );
      },
    );
    await step(
      'tips: a question tip has the design name, and a choice has its own "?"',
      async () => {
        for (const a of ["no", "dashboard"])
          await p.locator(`[data-option="${a}"]`).click();
        await p.locator('[data-option="none"]').click();
        assert.equal(await questionOf(p), "gate-feasibility");
        await p.locator(".wz-title .wz-tip-btn").click();
        assert.match(
          await bubble.innerText(),
          /^Answer for the Dashboard \(c1\) only\./,
        );
        const row = p.locator('.wz-option-row:has([data-option="mitigated"])');
        const choiceTip = row.locator(".wz-tip-btn");
        assert.equal(
          await choiceTip.getAttribute("aria-label"),
          "Help: Yes, if the planned change works",
        );
        await choiceTip.click();
        assert.equal(
          await p.locator(".wz-tip").count(),
          1,
          "one tip is open at a time",
        );
        assert.equal(
          await bubble.locator("em").innerText(),
          "A wish is not a plan.",
        );
        await apart(row);
        assert.equal(
          await questionOf(p),
          "gate-feasibility",
          'the "?" of a choice does not choose it',
        );
        await shot(p, "tips-guided-choice-1280", false);
        await p.keyboard.press("Escape");
      },
    );
    await step('tips: a result has its "?" next to the title', async () => {
      for (const a of ["not-met", "done"])
        await p.locator(`[data-option="${a}"]`).click();
      assert.equal(
        await p.locator(".wz-result").getAttribute("data-result"),
        "REDESIGN",
      );
      assert.equal(
        await p.locator(".wz-result .wz-title").innerText(),
        "No design can meet the checks as described",
      );
      await p.locator(".wz-result .wz-title .wz-tip-btn").click();
      assert.match(
        await bubble.innerText(),
        /Start again when a design changes\./,
      );
      await apart(p.locator(".wz-result .wz-title"));
    });
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 320, height: 640 },
      deviceScaleFactor: 2,
    });
    const p = await ctx.newPage();
    watch(p, "guided-tips-320");
    await p.goto(guidedUrl);
    await step(
      "tips: on a 320px screen the tip stays inside the window",
      async () => {
        for (const a of ["no", "internal", "named"])
          await p.locator(`[data-option="${a}"]`).click();
        await p.locator(".wz-title .wz-tip-btn").click();
        const box = await p.locator(".wz-tip").boundingBox();
        assert.ok(
          box.x >= 0 && box.x + box.width <= 320,
          `the tip is from ${box.x} to ${box.x + box.width}`,
        );
        assert.ok(
          box.y >= 0 && box.y + box.height <= 640,
          `the tip is from ${box.y} to ${box.y + box.height}`,
        );
        await noOverflow(p, 320);
        await shot(p, "tips-guided-320", false);
      },
    );
    await step(
      "tips: a long tip in a low window scrolls inside itself and stays where the user scrolled to",
      async () => {
        await p.keyboard.press("Escape");
        await p.setViewportSize({ width: 320, height: 220 });
        const bubble = p.locator(".wz-tip");
        await p.locator(".wz-title").scrollIntoViewIfNeeded();
        await p.locator(".wz-title .wz-tip-btn").click();
        await bubble.waitFor();
        const [client, full] = await bubble.evaluate((el) => [
          el.clientHeight,
          el.scrollHeight,
        ]);
        assert.ok(full > client, `the tip is not cut (${client} of ${full})`);
        const box = await bubble.boundingBox();
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await p.mouse.wheel(0, 80);
        await p.waitForTimeout(300);
        assert.ok(
          (await bubble.evaluate((el) => el.scrollTop)) > 0,
          "the tip keeps its scroll position",
        );
      },
    );
    await ctx.close();
  }

  // ------------------------------------------------------------------ guided, with the key navigation
  const navContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const nav = await navContext.newPage();
  watch(nav, "navigation");
  await nav.goto(navUrl);
  await step(
    "navigation: own parts, a design named by repeat.title, and the number of answers above the question",
    async () => {
      assert.equal(
        await nav.locator(".wz-kicker").innerText(),
        "First question",
      );
      assert.deepEqual(
        await nav
          .locator(".wz-route-part")
          .evaluateAll((els) => els.map((e) => e.dataset.part)),
        ["About the report", "Designs", "Your choice"],
      );
      await nav.locator('[data-option="yes"]').click();
      assert.equal(
        await nav.locator(".wz-kicker").innerText(),
        "1 answer so far",
      );
      for (const a of SCOPE.slice(1))
        await nav.locator(`[data-option="${a}"]`).click();
      await nav.locator('[data-option="file"]').click();
      await nav.locator('[data-option="none"]').click();
      assert.equal(
        await nav.locator(".wz-kicker").innerText(),
        "7 answers so far",
      );
      assert.equal(
        await nav.locator(".wz-question .wz-title").innerText(),
        "Can the File export meet the check “Required columns”?",
      );
      assert.equal(
        await nav
          .locator('.wz-route [data-group="c1"] .wz-row-label')
          .first()
          .innerText(),
        "File export",
      );
      assert.match(
        await nav
          .locator('.wz-route [data-part="About the report"]')
          .getAttribute("class"),
        /is-done/,
      );
      await shot(nav, "guided-navigation-1280");
    },
  );
  await nav.goto(noOutlineUrl);
  await step(
    "navigation: style none has no outline and no text above the question",
    async () => {
      await nav.locator(".wz-question").waitFor();
      assert.equal(await nav.locator(".wz-route").count(), 0);
      assert.equal(await nav.locator(".wz-kicker").count(), 0);
      assert.match(
        await nav.locator(".wz-body").getAttribute("class"),
        /wz-body-single/,
      );
      await shot(nav, "guided-no-outline-1280");
    },
  );
  await nav.goto(formNoStepsUrl);
  await step(
    'navigation: a form with style none and progress none has no tabs and no "Step 1 of 2"',
    async () => {
      await nav.locator('[data-action="start"]').click();
      await nav.locator(".wz-step").waitFor();
      assert.equal(await nav.locator(".wz-tabs").count(), 0);
      assert.equal(await nav.locator(".wz-step .wz-kicker").count(), 0);
      await shot(nav, "form-no-steps-1280");
    },
  );
  await nav.goto(onePageUrl);
  await step(
    "pages: two inputs on one page, each with its heading; Next waits for both",
    async () => {
      await nav.locator('[data-action="start"]').click();
      const card = nav.locator(".wz-step");
      assert.equal(
        await card.getAttribute("data-step"),
        "Loan request + Applicant",
      );
      assert.equal(
        await nav.locator(".wz-step .wz-title").innerText(),
        "The loan and you",
      );
      assert.deepEqual(await nav.locator(".wz-part-title").allInnerTexts(), [
        "Loan request",
        "Applicant",
      ]);
      assert.equal(
        await nav
          .locator('[data-field="Loan request.amount"] .wz-label')
          .innerText(),
        "Loan amount",
      );
      assert.equal(
        await nav
          .locator('[data-field="Applicant.monthly income"] .wz-label')
          .innerText(),
        "Income each month",
      );
      assert.equal(await nav.locator(".wz-tab").count(), 2);
      for (const [field, value] of [
        ["Loan request.amount", "180000"],
        ["Loan request.rate", "0.041"],
        ["Loan request.months", "240"],
        ["Applicant.age", "34"],
        ["Applicant.monthly income", "5200"],
        ["Applicant.credit score", "668"],
      ]) {
        await nav.locator(`[data-field="${field}"] input`).fill(value);
      }
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Employed",
        })
        .first()
        .click();
      await shot(nav, "form-one-page-1280");
      await nav.locator('[data-action="next"]').click();
      await nav.locator(".wz-result").waitFor();
      assert.match(
        await nav.locator(".wz-tabs").innerText(),
        /The loan and you/,
      );
    },
  );
  await nav.goto(splitUrl);
  await step("pages: one input on two pages with only", async () => {
    await nav.locator('[data-action="start"]').click();
    assert.equal(
      await nav.locator(".wz-step").getAttribute("data-step"),
      "Fleet: vehicles",
    );
    assert.equal(await nav.locator('[data-list="Fleet.vehicles"]').count(), 1);
    assert.equal(await nav.locator('[data-list="Fleet.drivers"]').count(), 0);
    assert.deepEqual(await nav.locator(".wz-tab-title").allInnerTexts(), [
      "Vehicles",
      "Drivers",
      "Policy",
      "Company",
      "Result",
    ]);
    await shot(nav, "form-only-vehicles-1280");
    await nav.locator('[data-action="next"]').click();
    assert.equal(
      await nav.locator(".wz-step").getAttribute("data-step"),
      "Fleet: drivers",
    );
    assert.equal(await nav.locator('[data-list="Fleet.vehicles"]').count(), 0);
    assert.equal(await nav.locator('[data-list="Fleet.drivers"]').count(), 1);
  });
  await nav.goto(formBlocksUrl);
  await step(
    "blocks: a note and a text come before the fields; sections and a quote put the fields in groups",
    async () => {
      await nav.locator('[data-action="start"]').click();
      const card = nav.locator(".wz-step");
      const order = (locator) =>
        locator
          .locator("[data-section], [data-block], [data-field]")
          .evaluateAll((els) =>
            els.map(
              (e) => e.dataset.section ?? e.dataset.block ?? e.dataset.field,
            ),
          );
      assert.deepEqual(await order(card), [
        "note",
        "text",
        "Loan request.amount",
        "Loan request.rate",
        "Loan request.months",
      ]);
      assert.equal(
        await card.locator(".wz-note.wz-note-caution").getAttribute("role"),
        "note",
      );
      assert.equal(await card.locator(".wz-note strong").innerText(), "signed");
      await shot(nav, "form-blocks-note-1280");
      for (const [field, value] of [
        ["Loan request.amount", "180000"],
        ["Loan request.rate", "0.041"],
        ["Loan request.months", "240"],
      ])
        await nav.locator(`[data-field="${field}"] input`).fill(value);
      await nav.locator('[data-action="next"]').click();
      // the fields that no section names come after the blocks
      assert.deepEqual(await order(card), [
        "Money",
        "Applicant.monthly income",
        "Applicant.credit score",
        "quote",
        "About you",
        "Applicant.age",
        "Applicant.employment",
      ]);
      assert.deepEqual(
        await card.locator(".wz-section > .wz-part-title").allInnerTexts(),
        ["Money", "About you"],
      );
      assert.equal(
        await card.locator(".wz-quote figcaption").innerText(),
        "Lending policy, section 4.2",
      );
      assert.equal(
        await card.locator('[data-field="Applicant.monthly income"]').count(),
        1,
      );
      for (const [field, value] of [
        ["Applicant.age", "34"],
        ["Applicant.monthly income", "5200"],
        ["Applicant.credit score", "668"],
      ])
        await nav.locator(`[data-field="${field}"] input`).fill(value);
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Employed",
        })
        .first()
        .click();
      await shot(nav, "form-blocks-sections-1280");
      await nav.locator('[data-action="next"]').click();
      await nav.locator(".wz-result").waitFor();
    },
  );
  await nav.goto(guidedBlocksUrl);
  await step(
    "blocks: a quote above the choices and a note below them on a question",
    async () => {
      for (const a of SCOPE.slice(0, 3))
        await nav.locator(`[data-option="${a}"]`).click();
      assert.equal(await questionOf(nav), "personal-data");
      const order = await nav
        .locator(".wz-question")
        .locator("[data-block], [data-option]")
        .evaluateAll((els) => els.map((e) => e.dataset.block ?? "option"));
      assert.equal(order[0], "quote");
      assert.equal(order.at(-1), "note");
      assert.ok(order.includes("option"));
      assert.equal(
        await nav.locator(".wz-quote figcaption").innerText(),
        "GDPR, Article 4(1)",
      );
      await shot(nav, "guided-blocks-1280");
    },
  );
  await nav.goto(showIfUrl);
  await step(
    "showIf: a field and a note show and hide while the user answers, without a new page",
    async () => {
      await nav.locator('[data-action="start"]').click();
      for (const [field, value] of [
        ["Loan request.amount", "180000"],
        ["Loan request.rate", "0.041"],
        ["Loan request.months", "240"],
      ])
        await nav.locator(`[data-field="${field}"] input`).fill(value);
      await nav.locator('[data-action="next"]').click();
      const score = nav.locator('[data-field="Applicant.credit score"]');
      const note = nav.locator('.wz-step [data-block="note"]');
      // no answer yet: null != "Student" is true, null = "Student" is not
      assert.equal(await score.isVisible(), true);
      // a new step starts without problems: "Fill in this field" shows only after Next on this step
      assert.equal(
        await nav.locator('.wz-step [aria-invalid="true"]').count(),
        0,
      );
      assert.doesNotMatch(await score.innerText(), /Fill in this field/);
      assert.equal(await note.isVisible(), false);
      const form = await nav.locator(".wz-step form").elementHandle();
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Student",
        })
        .click();
      assert.equal(await score.isVisible(), false);
      assert.equal(await note.isVisible(), true);
      // the page is the same page: the user does not lose the place
      assert.equal(await form.evaluate((el) => el.isConnected), true);
      await shot(nav, "form-show-if-student-1280");
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Retired",
        })
        .click();
      assert.equal(await score.isVisible(), true);
      assert.equal(await note.isVisible(), false);
      // "required" counts only while the field shows
      await nav.locator('[data-action="next"]').click();
      assert.equal(await nav.locator(".wz-step").count(), 1);
      assert.match(await score.innerText(), /Fill in this field/);
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Student",
        })
        .click();
      for (const [field, value] of [
        ["Applicant.age", "22"],
        ["Applicant.monthly income", "1200"],
      ])
        await nav.locator(`[data-field="${field}"] input`).fill(value);
      await nav.locator('[data-action="next"]').click();
      await nav.locator(".wz-result").waitFor();
      assert.doesNotMatch(
        await nav.locator(".wz-result").textContent(),
        /Credit score/,
      );
    },
  );
  await nav.goto(showIfFleetUrl);
  await step(
    "showIf: a cell of a row reads the fields of its own item, and keeps its place in the row",
    async () => {
      await nav.locator('[data-action="start"]').click();
      await nav
        .locator('[data-list="Fleet.vehicles"] [data-action="add"]')
        .first()
        .click();
      await nav
        .locator('[data-list="Fleet.vehicles"] [data-action="add"]')
        .last()
        .click();
      const cell = (n) =>
        nav.locator(`[data-field="Fleet.vehicles[${n}].garaged"]`);
      await nav
        .locator('[data-field="Fleet.vehicles[1].mileage"] input')
        .fill("20000");
      await nav
        .locator('[data-field="Fleet.vehicles[2].mileage"] input')
        .fill("500");
      assert.equal(await cell(1).getAttribute("data-off"), null);
      assert.equal(await cell(2).getAttribute("data-off"), "");
      assert.equal(
        await cell(2).evaluate((el) => getComputedStyle(el).visibility),
        "hidden",
      );
      // the cells of the second row stay under their column heads
      const left = async (n) => (await cell(n).boundingBox()).x;
      assert.equal(await left(2), await left(1));
      await shot(nav, "fleet-show-if-cell-1280");
      await nav
        .locator('[data-field="Fleet.vehicles[2].mileage"] input')
        .fill("15000");
      assert.equal(await cell(2).getAttribute("data-off"), null);
    },
  );
  await nav.goto(longFormUrl);
  await step(
    "long form with style outline: the outline at the left, with what was entered, a way back, and the sections of the page",
    async () => {
      await nav.locator('[data-action="start"]').click();
      const rail = nav.locator("nav.wz-form-route");
      assert.equal(await nav.locator(".wz-tabs").count(), 0);
      assert.equal(
        await rail
          .locator(".wz-route-disclosure > .wz-disclosure-button")
          .getAttribute("aria-expanded"),
        "true",
      );
      assert.equal(
        await rail.locator(".wz-route-count").innerText(),
        "Step 1 of 6",
      );
      // the rail is at the left of the card
      assert.ok(
        (await rail.boundingBox()).x + (await rail.boundingBox()).width <=
          (await nav.locator(".wz-main").boundingBox()).x,
      );
      const states = () =>
        rail
          .locator(".wz-tree > .wz-route-part")
          .evaluateAll((els) =>
            els.map(
              (e) =>
                `${e.dataset.page}:${e.className.replace("wz-route-part is-", "")}`,
            ),
          );
      assert.deepEqual(await states(), [
        "0:now",
        "1:later",
        "2:later",
        "3:later",
        "4:later",
        "5:later",
        "result:later",
      ]);
      const answers = [
        ["Loan request.amount", "180000"],
        ["Loan request.rate", "0.041"],
        ["Loan request.months", "240"],
        ["Applicant.age", "35"],
        ["Applicant.monthly income", "42000"],
      ];
      for (const [field, value] of answers) {
        await nav.locator(`[data-field="${field}"] input`).fill(value);
        await nav.locator('[data-action="next"]').click();
      }
      assert.equal(
        await nav.locator(".wz-step .wz-title").innerText(),
        "Work and credit",
      );
      assert.equal(
        await rail.locator(".wz-route-count").innerText(),
        "Step 6 of 6",
      );
      assert.equal(await nav.locator(".wz-sofar").count(), 0);
      // a step that is done shows what was entered
      assert.match(
        await rail.locator('[data-page="0"] .wz-row-sub').innerText(),
        /180/,
      );
      // the sections of the page, and a section with showIf follows the field it reads
      const sections = rail.locator('[data-page="5"] .wz-route-line');
      assert.deepEqual(await sections.allInnerTexts(), ["Work", "Credit"]);
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Student",
        })
        .click();
      assert.equal(await sections.nth(1).isVisible(), false);
      assert.equal(
        await nav.locator('.wz-step [data-section="Credit"]').isVisible(),
        false,
      );
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Retired",
        })
        .click();
      assert.equal(await sections.nth(1).isVisible(), true);
      await sections.nth(1).locator("button").click();
      assert.equal(
        await nav.evaluate(() =>
          document.activeElement
            ?.closest("[data-field]")
            ?.getAttribute("data-field"),
        ),
        "Applicant.credit score",
      );

      await shot(nav, "form-long-outline-1280");
      // a step that is done is a way back to it
      await rail.locator('[data-page="1"] button').click();
      assert.equal(await nav.locator(".wz-step .wz-title").innerText(), "Rate");
      assert.deepEqual((await states()).slice(0, 3), [
        "0:done",
        "1:now",
        "2:later",
      ]);
    },
  );
  {
    const narrow = await browser.newContext({
      viewport: { width: 360, height: 740 },
      deviceScaleFactor: 2,
    });
    const p = await narrow.newPage();
    watch(p, "form-long-360");
    await p.goto(longFormUrl);
    await step(
      "long form, 360px: one button above the card opens the outline from the bottom, with no sideways scroll",
      async () => {
        await p.locator('[data-action="start"]').click();
        assert.equal(await p.locator(".wz-form-route").count(), 0);
        const button = p.locator(".wz-narrow-nav");
        assert.ok(
          (await button.boundingBox()).y <
            (await p.locator(".wz-step").boundingBox()).y,
        );
        assert.match(
          await button.locator(".wz-narrow-where").innerText(),
          /^Step 1 of \d+$/,
        );
        assert.equal(
          await button.locator(".wz-narrow-bar > i").count(),
          await p.evaluate(
            () => document.querySelectorAll(".wz-narrow-bar > i").length,
          ),
        );
        assert.equal(
          await button.locator(".wz-narrow-bar > i.is-now").count(),
          1,
        );
        await noOverflow(p, 360);
        await button.click();
        const sheet = p.locator("dialog.wz-drawer");
        assert.equal(await sheet.locator('[data-page="0"]').isVisible(), true);
        const box = await sheet.boundingBox();
        assert.ok(
          Math.abs(box.y + box.height - 740) <= 1,
          "the outline comes from the bottom",
        );
        await shot(p, "form-long-outline-360", false);
        await p.keyboard.press("Escape");
        await sheet.waitFor({ state: "detached" });
        assert.equal(
          await p.evaluate(() => document.activeElement?.className),
          "wz-narrow-nav",
        );
        await noOverflow(p, 360);
      },
    );
    await step(
      "form, a new width class: the field with the focus keeps it, with its selected text, and the same radio button",
      async () => {
        await p.setViewportSize({ width: 1280, height: 900 });
        await p.goto(formUrl);
        await p.locator('[data-action="start"]').click();
        const boxes = p.locator(
          '.wz-step [data-field] input:not([type="radio"])',
        );
        for (const [i, v] of ["180000", "0.041", "240"].entries())
          await boxes.nth(i).fill(v);
        await boxes.nth(0).evaluate((el) => {
          el.focus();
          el.setSelectionRange(1, 4);
        });
        const here = () =>
          p.evaluate(() => {
            const el = document.activeElement;
            return [
              el?.closest("[data-field]")?.getAttribute("data-field"),
              el?.type,
              el?.value,
              el?.selectionStart ?? null,
              el?.selectionEnd ?? null,
            ];
          });
        const before = await here();
        await p.setViewportSize({ width: 900, height: 900 });
        await p.locator('.wz[data-w="m"]').waitFor();
        assert.deepEqual(await here(), before);
        assert.deepEqual(before.slice(3), [1, 4]);
        await p.locator('[data-action="next"]').click();
        const radios = p.locator('.wz-step input[type="radio"]');
        await radios.nth(1).focus();
        const radio = await here();
        await p.setViewportSize({ width: 1280, height: 900 });
        await p.locator('.wz[data-w="l"]').waitFor();
        assert.deepEqual(await here(), radio);
        await p.setViewportSize({ width: 360, height: 740 });
      },
    );
    await step(
      "form with 40 steps, 360px: the narrow button has one line that fills up, not 40 dots, and fits",
      async () => {
        await p.goto(fortyUrl);
        await p.locator('[data-action="start"]').click();
        const button = p.locator(".wz-narrow-nav");
        assert.equal(
          await button.locator(".wz-narrow-where").innerText(),
          "Step 1 of 40",
        );
        assert.equal(
          await button.locator(".wz-narrow-bar.is-line > i").count(),
          1,
        );
        const open = await button.locator(".wz-narrow-open").boundingBox();
        const edge = await button.boundingBox();
        assert.ok(
          open.x + open.width <= edge.x + edge.width,
          'the label "Steps" is in the button',
        );
        await noOverflow(p, 360);
        await shot(p, "form-forty-360", false);
      },
    );
    await step(
      "form with 40 steps and style columns, 1280px: the folded columns leave no room for the card, so the steps are rows",
      async () => {
        await p.setViewportSize({ width: 1280, height: 900 });
        await p.goto(fortyColumnsUrl);
        await p.locator('[data-action="start"]').click();
        await p.locator('.wz[data-w="l"]').waitFor();
        assert.equal(await p.locator(".wz-cols-row").count(), 0);
        assert.ok(
          (await p.locator(".wz-doc-step.is-later").count()) >= 39,
          "the steps to come are rows under the card",
        );
        const card = await p.locator(".wz-step").boundingBox();
        assert.ok(card && card.width >= 600, JSON.stringify(card));
        await noOverflow(p, 1280);
        await p.setViewportSize({ width: 360, height: 740 });
      },
    );
    await narrow.close();
  }
  // the six steps of the long form with the new styles
  const longAnswers = [
    ["Loan request.amount", "180000"],
    ["Loan request.rate", "0.041"],
    ["Loan request.months", "240"],
    ["Applicant.age", "35"],
    ["Applicant.monthly income", "42000"],
  ];
  await nav.goto(longTabsUrl);
  await step(
    "tabs (the default): a tab for each step and the result across the width; a done tab shows what was entered and goes back",
    async () => {
      await nav.locator('[data-action="start"]').click();
      const tabs = nav.locator("nav.wz-tabs");
      assert.equal(await tabs.locator(".wz-tab").count(), 7);
      assert.equal(
        await tabs.getAttribute("class"),
        "wz-tabs",
        "all tabs in one row: no scroll",
      );
      assert.equal(await nav.locator(".wz-sofar, .wz-form-route").count(), 0);
      for (const [field, value] of longAnswers.slice(0, 3)) {
        await nav.locator(`[data-field="${field}"] input`).fill(value);
        await nav.locator('[data-action="next"]').click();
      }
      assert.equal(await tabs.locator("button.wz-tab.is-done").count(), 3);
      assert.match(
        nb(await tabs.locator('[data-page="0"] .wz-tab-sub').innerText()),
        /180/,
      );
      assert.equal(
        await tabs.locator('[aria-current="step"] .wz-tab-title').innerText(),
        "Age",
      );
      // the tabs and the card have the same width, up to 1120 px
      const [t, c] = [
        await tabs.boundingBox(),
        await nav.locator(".wz-step").boundingBox(),
      ];
      assert.ok(
        Math.abs(t.width - c.width) < 2 && c.width > 1000 && c.width <= 1120,
        JSON.stringify({ t, c }),
      );
      await shot(nav, "form-long-tabs-1280");
      await tabs.locator('button[data-goto="1"]').click();
      assert.equal(await nav.locator(".wz-step .wz-title").innerText(), "Rate");
    },
  );
  await step(
    "tabs at 586 px scroll sideways, and the tab of the page is in view",
    async () => {
      await nav.setViewportSize({ width: 586, height: 900 });
      await nav.locator("nav.wz-tabs.is-strip").waitFor();
      await nav.locator('nav.wz-tabs button[data-goto="0"]').waitFor();
      await nav.evaluate(() => window.dmnWizard.wizard.goTo(5));
      const view = await nav.locator("nav.wz-tabs").evaluate((n) => {
        const here = n.querySelector("[aria-current]").getBoundingClientRect();
        const box = n.getBoundingClientRect();
        return {
          scrolled: n.scrollLeft > 0,
          inView: here.left >= box.left - 1 && here.right <= box.right + 1,
        };
      });
      assert.deepEqual(view, { scrolled: true, inView: true });
      await noOverflow(nav, 586);
      await shot(nav, "form-long-tabs-586", false);
      // a host puts the wizard 500 px from the left edge: the tab of the page (a middle one) is still in view
      await nav.setViewportSize({ width: 1100, height: 900 });
      await nav.evaluate(() =>
        document.body.style.setProperty("margin-left", "500px"),
      );
      await nav.locator("nav.wz-tabs.is-strip").waitFor();
      for (const at of [2, 3]) {
        await nav.evaluate((i) => window.dmnWizard.wizard.goTo(i), at);
        await nav
          .locator(
            `nav.wz-tabs [data-page="${at}"][aria-current], nav.wz-tabs [data-page="${at}"] [aria-current]`,
          )
          .first()
          .waitFor();
        const inView = await nav.locator("nav.wz-tabs").evaluate((n) => {
          const here = n
            .querySelector("[aria-current]")
            .getBoundingClientRect();
          const box = n.getBoundingClientRect();
          return here.left >= box.left - 1 && here.right <= box.right + 1;
        });
        assert.equal(inView, true, `tab ${at} is in view`);
      }
      await nav.evaluate(() =>
        document.body.style.removeProperty("margin-left"),
      );
      await nav.setViewportSize({ width: 1280, height: 900 });
    },
  );
  await nav.goto(longOverviewUrl);
  await step(
    'overview: all steps as tiles; a tile opens its step; Next goes to the next step that is not done; "All steps" goes back',
    async () => {
      await nav.locator('[data-action="start"]').click();
      const tiles = nav.locator(".wz-tiles");
      await tiles.waitFor();
      assert.equal(await tiles.locator(".wz-tile-step").count(), 6);
      assert.ok(await nav.locator('[data-action="show-result"]').isDisabled());
      assert.equal(
        await tiles.locator(".wz-tile-step.is-next").getAttribute("data-open"),
        "0",
      );
      await shot(nav, "form-long-overview-tiles-1280");
      // open the fourth step first
      await tiles.locator('[data-open="3"]').click();
      assert.equal(await nav.locator(".wz-step .wz-title").innerText(), "Age");
      assert.match(await nav.locator(".wz-overview-bar").innerText(), /Age/);
      await nav.locator('[data-field="Applicant.age"] input').fill("35");
      await nav.locator('[data-action="next"]').click();
      assert.equal(
        await nav.locator(".wz-step .wz-title").innerText(),
        "Income",
        "the next step that is not done",
      );
      await nav.locator('.wz-overview-bar [data-action="all-steps"]').click();
      await tiles.waitFor();
      assert.equal(await tiles.locator(".wz-tile-step.is-done").count(), 1);
      assert.match(
        await nav.locator(".wz-tiles-lead").innerText(),
        /1 of 6 done/,
      );
      // the others in order: after the last step that is not done, the result comes
      await tiles.locator('[data-open="0"]').click();
      for (const [field, value] of [
        longAnswers[0],
        longAnswers[1],
        longAnswers[2],
        longAnswers[4],
      ]) {
        await nav.locator(`[data-field="${field}"] input`).fill(value);
        await nav.locator('[data-action="next"]').click();
      }
      assert.equal(
        await nav.locator(".wz-step .wz-title").innerText(),
        "Work and credit",
      );
      assert.match(
        await nav.locator('.wz-step [data-action="next"]').innerText(),
        /Show/,
      );
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Retired",
        })
        .click();
      await nav
        .locator('[data-field="Applicant.credit score"] input')
        .fill("700");
      await nav.locator('[data-action="next"]').click();
      await nav.locator(".wz-result").waitFor();
      // from the result, "All steps" goes back to the tiles, where the result button is on
      await nav.locator('.wz-result-bar [data-action="all-steps"]').click();
      await tiles.waitFor();
      assert.equal(await tiles.locator(".wz-tile-step.is-done").count(), 6);
      assert.ok(await nav.locator('[data-action="show-result"]').isEnabled());
      await nav.locator('[data-action="show-result"]').click();
      await nav.locator(".wz-result").waitFor();
    },
  );
  await step(
    "overview: a step that was done and then lost a required value is open again, and the result waits for it",
    async () => {
      await nav.locator('.wz-result-bar [data-action="all-steps"]').click();
      const tiles = nav.locator(".wz-tiles");
      await tiles.locator('[data-open="3"]').click();
      await nav.locator('[data-field="Applicant.age"] input').fill("");
      await nav.locator('.wz-overview-bar [data-action="all-steps"]').click();
      await tiles.waitFor();
      assert.equal(await tiles.locator(".wz-tile-step.is-done").count(), 5);
      assert.ok(
        !(
          await tiles.locator('[data-open="3"]').getAttribute("class")
        ).includes("is-done"),
      );
      assert.ok(await nav.locator('[data-action="show-result"]').isDisabled());
      await tiles.locator('[data-open="3"]').click();
      await nav.locator('[data-field="Applicant.age"] input').fill("35");
      await nav.locator('[data-action="next"]').click();
      await nav.locator(".wz-result").waitFor();
    },
  );
  await nav.goto(outlineChosenUrl);
  await step(
    "outline by choice on a short form; a section goes to its first field that shows",
    async () => {
      await nav.locator('[data-action="start"]').click();
      assert.equal(await nav.locator("nav.wz-form-route").count(), 1);
      assert.equal(await nav.locator(".wz-tabs").count(), 0);
      for (const [field, value] of [
        ["Loan request.amount", "180000"],
        ["Loan request.rate", "0.041"],
        ["Loan request.months", "240"],
      ])
        await nav.locator(`[data-field="${field}"] input`).fill(value);
      await nav.locator('[data-action="next"]').click();
      await nav
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          hasText: "Student",
        })
        .click();
      assert.equal(
        await nav.locator('[data-field="Applicant.credit score"]').isVisible(),
        false,
      );
      await nav
        .locator(".wz-form-route .wz-route-line button", { hasText: "Money" })
        .click();
      assert.equal(
        await nav.evaluate(() =>
          document.activeElement
            ?.closest("[data-field]")
            ?.getAttribute("data-field"),
        ),
        "Applicant.monthly income",
      );
    },
  );
  await nav.goto(richGuidanceUrl);
  await step(
    "guided: the recovery advice and the guidance of a lens keep their paragraphs and lists",
    async () => {
      for (const a of [...SCOPE, "file", "none", "met"])
        await nav.locator(`[data-option="${a}"]`).click();
      assert.equal(
        await nav.locator(".wz-question").getAttribute("data-gate"),
        "DELIVERY-WINDOW",
      );
      const recovery = nav.locator(".wz-recovery");
      assert.match(
        await recovery.locator("> strong").innerText(),
        /^If it goes wrong:\s*$/,
      );
      assert.equal(
        await recovery.locator(".wz-rich > p").innerText(),
        "Say what happens when a delivery fails.",
      );
      assert.deepEqual(await recovery.locator(".wz-rich li").allInnerTexts(), [
        "Who starts the report again",
        "Who tells the readers",
      ]);
      // The comparison comes after two designs.
      const checksMet = async () => {
        for (
          let i = 0;
          i < 10 && (await questionOf(nav)) !== "delivery-design";
          i++
        )
          await nav.locator('[data-option="met"]').click();
      };
      await checksMet();
      for (const a of ["email", "none"])
        await nav.locator(`[data-option="${a}"]`).click();
      await checksMet();
      await nav.locator('[data-option="done"]').click();
      assert.equal(await questionOf(nav), "compare-designs");
      const lens = nav
        .locator(".wz-lens")
        .filter({ hasText: "Open checks" })
        .locator("dd");
      assert.deepEqual(await lens.locator(".wz-rich > p").allInnerTexts(), [
        "Fewer open points mean less work before review.",
        "Count the checks that are not met yet.",
      ]);
      await shot(nav, "guided-rich-guidance-1280");
    },
  );
  await navContext.close();

  // ------------------------------------------------------------------ guided, contract basic
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "travel claim");
    await p.goto(travelUrl);
    await step(
      "contract basic: a question for each loop item, with {item} in the title and the outline",
      async () => {
        assert.equal(await questionOf(p), "work-trip");
        // no why, source or help text: the page has no empty sections
        assert.equal(await p.locator(".wz-why").count(), 0);
        assert.equal(await p.locator(".wz-source").count(), 0);
        await p.locator('[data-option="yes"]').click();
        await p.locator('[data-option="international"]').click();
        assert.equal(
          await p.locator(".wz-question .wz-title").innerText(),
          "Do you have a receipt for Train, flight or car?",
        );
        assert.equal(
          await p.locator(".wz-kicker").innerText(),
          "About 7 questions left",
        );
        await p.locator('[data-option="yes"]').click();
        await p.locator('[data-option="no"]').click();
        assert.equal(
          await p.locator(".wz-question .wz-title").innerText(),
          "Do you have a receipt for Meals?",
        );
        const outline = await p
          .locator('.wz-route [data-part="Receipts"]')
          .innerText();
        assert.match(outline, /Train, flight or car[\s\S]*Yes/);
        assert.match(outline, /Hotel[\s\S]*No/);
        await shot(p, "travel-claim-receipt-1280");
      },
    );
    await step(
      "contract basic: the result shows the reason of the model, and no designs",
      async () => {
        await p.locator('[data-option="yes"]').click();
        await p.locator('[data-option="yes"]').click();
        const result = await p.locator(".wz-result").innerText();
        assert.match(result, /Some receipts are missing/);
        assert.match(result, /At least one cost of the trip has no receipt\./);
        assert.doesNotMatch(result, /Preferred design|Designs/);
        await shot(p, "travel-claim-result-1280");
      },
    );
    await step(
      "typed answers: a date, a number with its unit and a text, each with its check",
      async () => {
        // back to the answer No for the hotel, then Yes: the route goes on to the typed questions
        await p.locator('[data-action="back"]').click();
        await p.locator('[data-action="back"]').click();
        await p.locator('[data-action="back"]').click();
        assert.equal(
          await p.locator(".wz-question .wz-title").innerText(),
          "Do you have a receipt for Hotel?",
        );
        for (let i = 0; i < 3; i++)
          await p.locator('[data-option="yes"]').click();
        // date: a date box with its first day; a day before 2026 gives the result "old form"
        assert.equal(await questionOf(p), "trip-start");
        const date = p.locator('[data-answer-box="date"]');
        assert.equal(await date.getAttribute("type"), "date");
        assert.equal(await date.getAttribute("min"), "2025-01-01");
        assert.equal(
          await p.locator(".wz-answer-box .wz-field-help").innerText(),
          "1 Jan 2025 or later",
        );
        await p.locator('[data-action="confirm"]').click();
        assert.equal(
          await p.locator(".wz-answer-box .wz-field-error").innerText(),
          "Write your answer first.",
        );
        assert.equal(await date.getAttribute("aria-invalid"), "true");
        await date.fill("2025-06-30");
        await p.locator('[data-action="confirm"]').click();
        assert.match(
          await p.locator(".wz-result").innerText(),
          /Use the old claim form[\s\S]*The trip started before 1 January 2026\./,
        );
        await p.locator('[data-action="back"]').click();
        assert.equal(
          await p.locator('[data-answer-box="date"]').inputValue(),
          "2025-06-30",
        );
        await p.locator('[data-answer-box="date"]').fill("2026-03-02");
        await p.locator('[data-action="confirm"]').click();
        // number: a text box for a number, with the unit after it; Enter is Next
        assert.equal(await questionOf(p), "total");
        const total = p.locator('[data-answer-box="number"]');
        assert.equal(await total.getAttribute("inputmode"), "decimal");
        assert.equal(
          await p.locator(".wz-answer-number .wz-unit").innerText(),
          "EUR",
        );
        assert.equal(await total.getAttribute("placeholder"), "1250");
        await total.fill("a lot");
        await total.press("Enter");
        assert.equal(
          await p.locator(".wz-answer-box .wz-field-error").innerText(),
          "Write a number.",
        );
        await total.fill("-20");
        await total.press("Enter");
        assert.equal(
          await p.locator(".wz-answer-box .wz-field-error").innerText(),
          "The answer must be 0 or more.",
        );
        // 0 fits the page, but the model asks again, with its reason above the box
        await total.fill("0");
        await total.press("Enter");
        assert.equal(await questionOf(p), "total");
        assert.equal(
          await p.locator('[data-reason="TOTAL_ZERO"]').innerText(),
          "A claim needs a total of more than 0 EUR. Write the sum of the receipts.",
        );
        assert.equal(await total.inputValue(), "");
        // a new letter takes the problem away
        await total.fill("2,450.75");
        assert.equal(
          await p.locator(".wz-answer-box .wz-field-error").isHidden(),
          true,
        );
        await shot(p, "travel-claim-number-1280");
        await total.press("Enter");
        // text: a box with more lines; Enter makes a new line, Next goes on
        assert.equal(await questionOf(p), "purpose");
        const purpose = p.locator('[data-answer-box="text"]');
        assert.equal(await purpose.evaluate((el) => el.tagName), "TEXTAREA");
        await purpose.fill("Meeting with a customer\nin Paris");
        await purpose.press("Enter");
        assert.equal(await questionOf(p), "purpose");
        // a new width class draws the page again: the box keeps its text, the focus and the selected text
        await purpose.evaluate((el) => el.setSelectionRange(0, 7));
        for (const [width, cls] of [
          [900, "m"],
          [1280, "l"],
        ]) {
          await p.setViewportSize({ width, height: 900 });
          await p.locator(`.wz[data-w="${cls}"]`).waitFor();
          assert.deepEqual(
            await p.evaluate(() => {
              const el = document.activeElement;
              return [
                el?.getAttribute("data-answer-box"),
                el?.value,
                el?.selectionStart,
                el?.selectionEnd,
              ];
            }),
            ["text", "Meeting with a customer\nin Paris\n", 0, 7],
          );
        }
        await p.locator('[data-action="confirm"]').click();
        const result = await p.locator(".wz-result").innerText();
        assert.match(result, /Your claim needs the approval of your manager/);
        assert.match(result, /The total is more than 2000 EUR\./);
        // the outline has the answers as the user reads them: a closed part has the answers that the model uses, so the
        // total that the model asked again for (0 EUR) is not in it
        const about = p.locator('.wz-route [data-part="About the claim"]');
        const closed = await about.innerText();
        assert.match(
          closed,
          /First day: 2 Mar 2026 · Total: 2,?450\.75\sEUR · Purpose: Meeting with a customer\sin Paris/,
        );
        assert.doesNotMatch(closed, /Total: 0\sEUR/);
        await shot(p, "travel-claim-typed-result-1280");
      },
    );
    await step(
      "the model asked again: the open part keeps both answers, and Back and replay use both",
      async () => {
        const about = p.locator('.wz-route [data-part="About the claim"]');
        await about.locator(":scope > .wz-row").click();
        assert.equal(await about.locator(".wz-route-line").count(), 4);
        const replaced = about.locator(".wz-route-line.is-replaced");
        assert.equal(await replaced.count(), 1);
        assert.match(await replaced.innerText(), /Total[\s\S]*0\sEUR/);
        // a click on the first answer goes back to it; the same answers again give the same route and the same result
        await replaced.locator(".wz-row").click();
        assert.equal(await questionOf(p), "total");
        assert.equal(
          await p.locator('[data-answer-box="number"]').inputValue(),
          "0",
        );
        await p.locator('[data-answer-box="number"]').press("Enter");
        assert.equal(await p.locator('[data-reason="TOTAL_ZERO"]').count(), 1);
        await p.locator('[data-answer-box="number"]').press("Enter");
        assert.equal(await questionOf(p), "purpose");
        await p.locator('[data-action="confirm"]').click();
        assert.match(
          await p.locator(".wz-result").innerText(),
          /Your claim needs the approval of your manager/,
        );
        // the part stays open as the user left it, with the same two answers to the total
        assert.equal(
          await p
            .locator(
              '.wz-route [data-part="About the claim"] .wz-route-line.is-replaced',
            )
            .count(),
          1,
        );
        assert.match(
          await p
            .locator(
              '.wz-route [data-part="About the claim"] .wz-route-line:not(.is-replaced)',
            )
            .nth(1)
            .innerText(),
          /Total[\s\S]*2,?450\.75\sEUR/,
        );
      },
    );
    await ctx.close();
  }

  // ------------------------------------------------------------------ layout conversation
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "conversation");
    await p.goto(conversationUrl);
    const turns = p.locator(".wz-convo-turn");
    await step(
      "layout conversation: the answers so far are a chat log, and the question comes after them",
      async () => {
        assert.equal(await p.locator(".wz-route").count(), 0);
        assert.equal(await p.locator(".wz-convo-log").count(), 0);
        await p.locator('[data-option="yes"]').click();
        await p.locator('[data-option="domestic"]').click();
        assert.equal(await turns.count(), 2);
        assert.equal(
          await turns.nth(0).locator(".wz-convo-question").innerText(),
          "Was the trip for work?",
        );
        assert.equal(
          await turns.nth(0).locator(".wz-convo-said").innerText(),
          "Yes",
        );
        assert.equal(
          await turns.nth(1).locator(".wz-convo-said").innerText(),
          "In the country",
        );
        assert.equal(
          await p.locator(".wz-convo-now .wz-question .wz-title").innerText(),
          "Do you have a receipt for Train, flight or car?",
        );
        assert.equal(
          await p
            .locator(".wz-question .wz-title")
            .evaluate((el) => el === document.activeElement),
          true,
          "the focus is on the new question",
        );
        for (let i = 0; i < 3; i++)
          await p.locator('[data-option="yes"]').click();
        await p.locator('[data-answer-box="date"]').fill("2026-03-02");
        await p.locator('[data-action="confirm"]').click();
        await p.locator('[data-answer-box="number"]').fill("640");
        await p.locator('[data-answer-box="number"]').press("Enter");
        await p.locator('[data-answer-box="text"]').fill("Course in Aarhus");
        await p.locator('[data-action="confirm"]').click();
        assert.match(
          await p.locator(".wz-convo-now .wz-result").innerText(),
          /Your claim is ready to send/,
        );
        assert.equal(await turns.count(), 8);
        assert.match(
          await turns.nth(6).locator(".wz-convo-said").innerText(),
          /^640\sEUR$/,
        );
        assert.equal(
          await turns.nth(7).locator(".wz-convo-said").innerText(),
          "Course in Aarhus",
        );
        await shot(p, "layout-conversation-result-1280");
      },
    );
    await step(
      "layout conversation: Change goes back to that answer; the later answers wait until the same answer comes again",
      async () => {
        await turns.nth(1).locator('[data-goto="1"]').click();
        assert.equal(await questionOf(p), "trip-type");
        assert.equal(await turns.count(), 1);
        assert.equal(
          await p.locator(".wz-option.is-before").getAttribute("data-option"),
          "domestic",
        );
        await p.locator('[data-option="domestic"]').click();
        assert.equal(await turns.count(), 2);
        assert.equal(
          await p.locator(".wz-option.is-before").getAttribute("data-option"),
          "yes",
        );
      },
    );
    await step(
      "layout conversation: a turn names the design and the check when its title does not",
      async () => {
        await p.goto(conversationChecksUrl);
        for (const a of [...SCOPE, "file", "none"])
          await p.locator(`[data-option="${a}"]`).click();
        assert.equal(await questionOf(p), "gate-feasibility");
        await p.locator('[data-option="met"]').click();
        assert.equal(
          await turns.last().locator(".wz-convo-question").innerText(),
          "Can the File export (c1) meet this check?",
        );
        assert.equal(
          await turns.last().locator(".wz-convo-stage").innerText(),
          "Designs · Required columns",
        );
        await p.goto(conversationUrl);
        for (const a of ["yes", "domestic"])
          await p.locator(`[data-option="${a}"]`).click();
      },
    );
    await p.setViewportSize({ width: 360, height: 800 });
    await step("layout conversation at 360px: no sideways scroll", async () => {
      await noOverflow(p, 360);
      await shot(p, "layout-conversation-360");
    });
    await ctx.close();
  }

  // ------------------------------------------------------------------ form mode
  const formContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
  });
  const form = await formContext.newPage();
  watch(form, "form");
  await form.goto(formUrl);
  await step(
    "form: a first screen with the intro of the sidecar, then the steps",
    async () => {
      assert.equal(
        await form.locator(".wz-start .wz-title").innerText(),
        "Loan pre-approval",
      );
      assert.match(
        await form.locator(".wz-lead").innerText(),
        /Answer a few questions about the loan/,
      );
      assert.deepEqual(await form.locator(".wz-plan-title").allInnerTexts(), [
        "The loan",
        "The applicant",
        "Result",
      ]);
      assert.match(
        await form.locator(".wz-start .wz-disclaimer").innerText(),
        /not a credit decision/,
      );
      await shot(form, "form-start-1280");
      await form.locator('[data-action="start"]').focus();
      await form.keyboard.press("Enter");
    },
  );
  await step(
    "form: steps come from the model inputs, labels from the sidecar; keyboard entry",
    async () => {
      assert.equal(
        await form.locator(".wz-step").getAttribute("data-step"),
        "Loan request",
      );
      assert.equal(await form.locator(".wz-title").innerText(), "The loan");
      assert.deepEqual(await form.locator(".wz-label").allInnerTexts(), [
        "Loan amount",
        "Yearly interest rate",
        "Term",
      ]);
      await form.locator(".wz-input").first().focus();
      await form.keyboard.type("180000");
      // the "?" of the next field comes first, then its box
      await form.keyboard.press("Tab");
      assert.equal(
        await form.evaluate(() =>
          document.activeElement?.getAttribute("aria-label"),
        ),
        "Help: Yearly interest rate",
      );
      await form.keyboard.press("Tab");
      await form.keyboard.type("four percent");
      await form.keyboard.press("Tab");
      await form.keyboard.type("240");
      await shot(form, "form-step-1-1280");
      await form.keyboard.press("Enter");
    },
  );
  await step(
    "form: the engine message shows at the field and stops the step",
    async () => {
      assert.equal(
        await form.locator(".wz-step").getAttribute("data-step"),
        "Loan request",
      );
      const error = form.locator(
        '[data-field="Loan request.rate"] .wz-field-error',
      );
      assert.match(
        await error.innerText(),
        /^"Yearly interest rate" must be of type number/,
      );
      assert.equal(
        await form.evaluate(() =>
          document.activeElement?.getAttribute("aria-invalid"),
        ),
        "true",
      );
      await shot(form, "form-step-1-error-1280");
      await form.keyboard.press("Control+A");
      await form.keyboard.type("0.041");
      assert.ok(await error.isHidden());
      await form.keyboard.press("Enter");
      assert.equal(
        await form.locator(".wz-step").getAttribute("data-step"),
        "Applicant",
      );
    },
  );
  await step(
    "form: allowed values become choices; the result has tone, message and reasons from the table",
    async () => {
      const boxes = form.locator(".wz-input");
      await boxes.nth(0).fill("34");
      await boxes.nth(1).fill("5200");
      await boxes.nth(2).fill("668");
      assert.deepEqual(
        await form.locator(".wz-radio-row .wz-radio-label").allInnerTexts(),
        ["Employed", "Self-employed", "Student", "Retired"],
      );
      // a choice with a description has it under the label
      assert.deepEqual(
        await form.locator(".wz-radio-row .wz-option-desc").allInnerTexts(),
        ["You work for an employer.", "You get a pension."],
      );
      await form
        .locator(".wz-radio-row", { hasText: "Employed" })
        .first()
        .click();
      await shot(form, "form-step-2-1280");
      await form.locator('[data-action="next"]').click();
      assert.equal(
        await form.locator(".wz-result").getAttribute("data-result"),
        "Approved",
      );
      assert.equal(
        await form.locator(".wz-result .wz-title").innerText(),
        "The loan can be pre-approved",
      );
      assert.ok(await form.locator(".wz-outcome-positive").isVisible());
      assert.match(
        await form
          .locator('[data-decision="Credit risk category"]')
          .innerText(),
        /Credit risk[\s\S]*Medium[\s\S]*Rule 2[\s\S]*Credit score[\s\S]*\[620\.\.720\)/,
      );
      assert.match(
        await form.locator('[data-decision="Affordability"]').innerText(),
        /Can pay the monthly instalment[\s\S]*Yes/,
      );
      assert.ok(
        await form.locator(".wz-summary").isHidden(),
        "the inputs are closed at first",
      );
      await form
        .locator(".wz-inputs-disclosure > .wz-disclosure-button")
        .click();
      assert.match(
        nb(await form.locator(".wz-summary").innerText()),
        /Loan amount[\s\S]*180 000 DKK[\s\S]*Employment[\s\S]*Employed/,
      );
      await shot(form, "form-result-1280");
      const [download] = await Promise.all([
        form.waitForEvent("download"),
        form.locator('[data-action="download"]').click(),
      ]);
      const path = resolve(out, "record-form.md");
      await download.saveAs(path);
      const text = readFileSync(path, "utf8");
      for (const t of [
        "# Loan pre-approval record",
        "**Status: Proposed.**",
        "loan-pre-approval.dmn",
        "The loan can be pre-approved",
        "Rule 2",
        "Loan amount: 180000 DKK",
        "Not a credit decision",
      ])
        assert.ok(text.includes(t), `the form record has no "${t}"`);
    },
  );
  await step(
    "form: Back keeps the values, and a changed value changes the result",
    async () => {
      await form.locator('.wz-summary [data-edit="1"]').click();
      assert.equal(await form.locator(".wz-input").nth(2).inputValue(), "668");
      await form.locator(".wz-input").nth(2).fill("600");
      await form.locator('[data-action="next"]').click();
      assert.equal(
        await form.locator(".wz-result").getAttribute("data-result"),
        "Referred",
      );
      assert.ok(await form.locator(".wz-outcome-caution").isVisible());
      await shot(form, "form-result-referred-1280");
    },
  );
  await formContext.close();

  // ------------------------------------------------------------------ "?" tips in a form, and links
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "form-tips");
    await p.goto(formUrl);
    const bubble = p.locator(".wz-tip");
    await step(
      "tips: a step tip has a link that opens in a new tab",
      async () => {
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-step-head .wz-tip-btn").click();
        const link = bubble.locator("a.wz-md-link");
        assert.equal(await link.innerText(), "guide to loan requests");
        assert.equal(
          await link.getAttribute("href"),
          "https://example.org/loan-requests",
        );
        assert.equal(await link.getAttribute("target"), "_blank");
        assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
        await p.keyboard.press("Escape");
      },
    );
    await step(
      'tips: the "?" of a field is next to its label, and the tip floats above the field',
      async () => {
        const field = p.locator('[data-field="Loan request.rate"]');
        const button = field.locator(".wz-label-row .wz-tip-btn");
        await button.click();
        assert.equal(await bubble.locator("strong").innerText(), "0.041");
        const tipBox = await bubble.boundingBox();
        const input = await field.locator(".wz-input").boundingBox();
        assert.ok(
          tipBox.y + tipBox.height <= input.y,
          "the tip does not cover the box of the field",
        );
        assert.equal(
          await p.evaluate(() =>
            document.activeElement?.classList.contains("wz-input"),
          ),
          false,
          'the "?" does not put the focus in the field',
        );
        await shot(p, "tips-form-field-1280", false);
        await p.keyboard.press("Escape");
      },
    );
    await step(
      "tips: a field that fills a low window keeps its tip inside the window",
      async () => {
        const field = p.locator('[data-field="Loan request.rate"]');
        await p.setViewportSize({ width: 1280, height: 120 });
        await field.evaluate((el) =>
          window.scrollBy(0, el.getBoundingClientRect().top - 16),
        );
        const zone = await field.boundingBox();
        assert.ok(
          zone.y < 30 && zone.y + zone.height > 80,
          `the field fills most of the window (${zone.y}-${zone.y + zone.height})`,
        );
        await field.locator(".wz-label-row .wz-tip-btn").click();
        const tipBox = await bubble.boundingBox();
        assert.ok(
          tipBox.y >= 0 && tipBox.y + tipBox.height <= 120,
          `the tip (${tipBox.y}-${tipBox.y + tipBox.height}) is inside the window`,
        );
        const button = await field
          .locator(".wz-label-row .wz-tip-btn")
          .boundingBox();
        assert.ok(
          tipBox.y >= button.y + button.height ||
            tipBox.y + tipBox.height <= button.y,
          'the tip does not cover the "?"',
        );
        await p.keyboard.press("Escape");
        await p.setViewportSize({ width: 1280, height: 900 });
      },
    );
    await step(
      'tips: a choice with radio buttons has its own "?", and the result too',
      async () => {
        await p.locator(".wz-input").nth(0).fill("900000");
        await p.locator(".wz-input").nth(1).fill("0.05");
        await p.locator(".wz-input").nth(2).fill("120");
        await p.locator('[data-action="next"]').click();
        const row = p.locator(".wz-choice-row", {
          has: p.locator('[aria-label="Help: Self-employed"]'),
        });
        await row.locator(".wz-tip-btn").click();
        assert.equal(await bubble.locator("em").innerText(), "tax returns");
        assert.equal(
          await row.locator(".wz-radio").isChecked(),
          false,
          'the "?" does not choose the choice',
        );
        await p.keyboard.press("Escape");
        await p.locator(".wz-input").nth(0).fill("30");
        await p.locator(".wz-input").nth(1).fill("10000");
        await p.locator(".wz-input").nth(2).fill("500");
        await p.locator(".wz-radio-row", { hasText: "Student" }).click();
        await p.locator('[data-action="next"]').click();
        assert.equal(
          await p.locator(".wz-result").getAttribute("data-result"),
          "Referred",
        );
        await p.locator(".wz-outcome .wz-title .wz-tip-btn").click();
        assert.match(await bubble.innerText(), /one or two working days/);
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const page = await ctx.newPage();
    watch(page, "form-tips-sandbox");
    await page.goto(hostFormUrl);
    const f = page.frameLocator("#frame");
    await step(
      "tips in a sandboxed frame: a link shows its address and Copy, and does not open",
      async () => {
        await f.locator('[data-action="start"]').click();
        await f.locator(".wz-step-head .wz-tip-btn").click();
        const off = f.locator(".wz-tip .wz-link-off");
        assert.equal(await f.locator(".wz-tip a").count(), 0);
        assert.equal(
          await off.locator(".wz-link-address").innerText(),
          "https://example.org/loan-requests",
        );
        await off.locator('[data-action="copy-address"]').click();
        await off
          .locator(".wz-link-status", {
            hasText: /Copied|The address is selected/,
          })
          .waitFor();
        await shot(page, "tips-form-sandboxed-link", false);
      },
    );
    await ctx.close();
  }

  // ------------------------------------------------------------------ the glossary: marked terms
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "glossary-guided");
    await p.goto(guidedUrl);
    const bubble = p.locator(".wz-tip");
    await step(
      "glossary: a term in a title is marked, and opens its meaning with Enter",
      async () => {
        for (const a of ["no", "internal"])
          await p.locator(`[data-option="${a}"]`).click();
        assert.equal(await questionOf(p), "handover-owner");
        const term = p.locator(".wz-title .wz-term");
        assert.equal(await term.innerText(), "handover");
        assert.equal(
          await p.locator(".wz-title").innerText(),
          "Is there a named team that runs the report after handover?",
        );
        await term.focus();
        await p.keyboard.press("Enter");
        await bubble.waitFor();
        assert.equal(await term.getAttribute("aria-expanded"), "true");
        assert.equal(
          await bubble.locator(".wz-tip-title").innerText(),
          "handover",
        );
        assert.match(
          await bubble.innerText(),
          /The moment when the team that built the report gives it to the team that runs it\./,
        );
        assert.equal(
          await bubble.locator(".wz-tip-note").innerText(),
          "Glossary",
        );
        await shot(p, "glossary-guided-title-1280", false);
        await p.keyboard.press("Escape");
        assert.equal(await bubble.count(), 0);
      },
    );
    await step(
      "glossary: a term is marked only the first time on a page, in any case",
      async () => {
        for (const a of ["named", "no"])
          await p.locator(`[data-option="${a}"]`).click();
        // with no schedule there is no question about failure cover: start again with a schedule
        await p.locator('[data-action="restart"]').click();
        for (const a of ["yes", "internal", "named", "no"])
          await p.locator(`[data-option="${a}"]`).click();
        assert.equal(await questionOf(p), "failure-cover");
        assert.match(
          await p.locator(".wz-why").innerText(),
          /roster[\s\S]*roster/,
        );
        assert.deepEqual(await p.locator(".wz-term").allInnerTexts(), [
          "roster",
        ]);
        await p.locator(".wz-term").click();
        assert.equal(
          await bubble.locator(".wz-tip-note").innerText(),
          "Glossary · Example operations note",
        );
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "glossary-form");
    await p.goto(formUrl);
    await step(
      "glossary and Markdown in a form: the first screen, a step intro and a field help",
      async () => {
        assert.deepEqual(
          await p.locator(".wz-start .wz-term").allInnerTexts(),
          ["loan request"],
        );
        await p.locator('[data-action="start"]').click();
        assert.deepEqual(await p.locator(".wz-term").allInnerTexts(), [
          "loan request",
        ]);
        assert.equal(
          await p.locator(".wz-step-head .wz-help .wz-term").count(),
          1,
        );
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        assert.equal(
          await p
            .locator(
              '[data-field="Applicant.monthly income"] .wz-field-help strong',
            )
            .innerText(),
          "each month",
        );
        const term = p.locator(
          '[data-field="Applicant.credit score"] .wz-field-help .wz-term',
        );
        assert.equal(await term.innerText(), "credit report");
        await term.click();
        assert.equal(
          await p.locator(".wz-tip .wz-tip-note").innerText(),
          "Glossary · Example credit policy 4.2",
        );
        assert.equal(
          await p.evaluate(() =>
            document.activeElement?.classList.contains("wz-input"),
          ),
          false,
          "a term does not put the focus in the field",
        );
        await shot(p, "glossary-form-field-1280", false);
      },
    );
    await p.goto(glossaryOrderUrl);
    await step(
      "glossary in a form: the intro of a step is marked before the help of a field",
      async () => {
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        assert.deepEqual(
          await p.locator(".wz-step-head .wz-term").allInnerTexts(),
          ["credit report"],
        );
        assert.equal(
          await p
            .locator('[data-field="Applicant.credit score"] .wz-term')
            .count(),
          0,
        );
      },
    );
    await ctx.close();
  }

  // ------------------------------------------------------------------ look.help: panel and tips
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "help-panel");
    await p.goto(helpPanelUrl);
    const panel = p.locator(".wz-help-panel");
    await step(
      "look.help panel: on a wide screen the help is in a panel at the right of the card",
      async () => {
        for (const a of ["no", "internal", "named"])
          await p.locator(`[data-option="${a}"]`).click();
        assert.equal(await questionOf(p), "personal-data");
        assert.equal(await panel.getAttribute("aria-label"), "Help");
        assert.equal(
          await p
            .locator(".wz-question .wz-why, .wz-question .wz-before")
            .count(),
          0,
          "the card has only the question and the choices",
        );
        assert.match(
          await panel.locator(".wz-why").innerText(),
          /^Why we ask[\s\S]*Reference: Example data handling note, personal data$/,
        );
        assert.match(
          await panel.locator(".wz-before").innerText(),
          /Personal data is any information about a person/,
        );
        assert.match(
          await p.locator(".wz-body").getAttribute("class"),
          /wz-wide/,
        );
        const card = await p.locator(".wz-question").boundingBox();
        const side = await panel.boundingBox();
        assert.ok(
          side.x >= card.x + card.width,
          "the panel is at the right of the card",
        );
        assert.ok(card.width >= 520, `the card has room (${card.width}px)`);
        assert.equal(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
          true,
          "no sideways scroll",
        );
        await shot(p, "help-panel-1440", false);
      },
    );
    await step(
      "look.help panel: a new width keeps the boxes that the user ticked and did not confirm",
      async () => {
        for (const a of ["no", "dashboard"])
          await p.locator(`[data-option="${a}"]`).click();
        const box = p.locator("input.wz-check").first();
        const id = await box.getAttribute("value");
        await box.check();
        await p.setViewportSize({ width: 1000, height: 900 });
        await panel.waitFor({ state: "detached" });
        assert.equal(
          await p.locator(`input.wz-check[value="${id}"]`).isChecked(),
          true,
          "the box is still ticked",
        );
        assert.equal(
          await p.locator('[data-action="confirm"]').isEnabled(),
          true,
        );
        assert.equal(
          await p.evaluate(
            () =>
              document.activeElement?.closest("[data-option]")?.dataset.option,
          ),
          id,
          "the focus stays on the box",
        );
        await p.setViewportSize({ width: 1440, height: 900 });
        await panel.waitFor();
        assert.equal(
          await p.locator(`input.wz-check[value="${id}"]`).isChecked(),
          true,
        );
        await p.locator(`input.wz-check[value="${id}"]`).uncheck();
      },
    );
    await step(
      "look.help panel: the details are open in the panel; a narrow screen has the help in the card",
      async () => {
        await p.locator('[data-option="none"]').click();
        assert.equal(await questionOf(p), "gate-feasibility");
        assert.equal(await p.locator(".wz-question .wz-details").count(), 0);
        assert.equal(
          await panel.locator(".wz-panel-more .wz-h3").innerText(),
          "Details and evidence",
        );
        assert.ok(await panel.locator(".wz-panel-more").isVisible());
        await p.locator('[data-option="met"]').focus();
        await p.setViewportSize({ width: 1000, height: 900 });
        await p.locator(".wz-question .wz-why").waitFor();
        assert.equal(await panel.count(), 0);
        assert.equal(await p.locator(".wz-question .wz-details").count(), 1);
        assert.doesNotMatch(
          await p.locator(".wz-body").getAttribute("class"),
          /wz-wide/,
        );
        assert.equal(
          await p.evaluate(() => document.activeElement?.dataset.option),
          "met",
          "a new width keeps the focus on the same answer",
        );
        await p.setViewportSize({ width: 1280, height: 900 });
        await panel.waitFor();
        assert.equal(
          await questionOf(p),
          "gate-feasibility",
          "the answers stay",
        );
        assert.equal(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
          true,
          "no sideways scroll at 1280px",
        );
        await shot(p, "help-panel-1280", false);
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "help-tips");
    await p.goto(helpTipsUrl);
    const bubble = p.locator(".wz-tip");
    await step(
      'look.help tips: "Why we ask" and its source are in the "?" tip of the title',
      async () => {
        assert.equal(await p.locator(".wz-why").count(), 0);
        assert.equal(
          await p.locator(".wz-before").count(),
          1,
          '"Before you answer" stays in the card',
        );
        await p.locator(".wz-title .wz-tip-btn").click();
        assert.equal(
          await bubble.locator("strong").first().innerText(),
          "Why we ask",
        );
        assert.equal(
          await bubble.locator(".wz-tip-note").innerText(),
          "Reference: Example report brief, timing",
        );
        await p.keyboard.press("Escape");
        for (const a of ["no", "internal", "named"])
          await p.locator(`[data-option="${a}"]`).click();
        assert.equal(await questionOf(p), "personal-data");
        await p.locator(".wz-title .wz-tip-btn").click();
        assert.deepEqual(
          await bubble.locator("strong").allInnerTexts(),
          ["Personal data", "Why we ask"],
          "the tip of the question comes first",
        );
        assert.match(
          await bubble.innerText(),
          /The guide adds the access control check/,
        );
        await shot(p, "help-tips-guided-1280", false);
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "help-tips-form");
    await p.goto(formHelpTipsUrl);
    await step(
      'look.help tips in a form: the help of a field is in its "?" tip',
      async () => {
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        const field = p.locator('[data-field="Applicant.monthly income"]');
        await field.waitFor();
        assert.equal(await field.locator(".wz-field-help").count(), 0);
        await field.locator(".wz-tip-btn").click();
        assert.equal(
          await p.locator(".wz-tip strong").innerText(),
          "each month",
        );
        assert.equal(
          await p
            .locator('[data-field="Applicant.credit score"] .wz-term')
            .count(),
          0,
          "a tip does not mark the terms of the glossary",
        );
        await shot(p, "help-tips-form-1280", false);
      },
    );
    await ctx.close();
  }

  // ------------------------------------------------------------------ look.theme and look.density
  {
    const css = (p, sel, prop) =>
      p
        .locator(sel)
        .first()
        .evaluate(
          (el, prop) => getComputedStyle(el).getPropertyValue(prop).trim(),
          prop,
        );
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "theme-dark");
    await p.goto(darkUrl);
    await step(
      "look.theme dark: the built file is dark, with the accent, the corners and the font of the sidecar (no style error)",
      async () => {
        assert.equal(
          await css(p, "body", "background-color"),
          "rgb(14, 26, 34)",
          "the page behind the wizard is dark too",
        );
        assert.equal(
          await css(p, ".wz", "background-color"),
          "rgb(14, 26, 34)",
        );
        assert.equal(
          await css(p, ".wz-card", "background-color"),
          "rgb(22, 37, 47)",
        );
        assert.equal(await css(p, ".wz-card", "border-radius"), "0px");
        assert.equal(
          await css(p, '[data-action="start"]', "background-color"),
          "rgb(107, 44, 145)",
          "the main button has the accent",
        );
        assert.equal(
          await css(p, '[data-action="start"]', "color"),
          "rgb(255, 255, 255)",
        );
        assert.match(await css(p, ".wz", "font-family"), /^Georgia, Inter, /);
        assert.equal(
          await css(p, ".wz-title", "color"),
          "rgb(220, 231, 238)",
          "light text",
        );
        await shot(p, "theme-dark-form-1280", false);
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-input").first().waitFor();
        assert.equal(
          await css(p, ".wz-input-unit", "background-color"),
          "rgb(22, 37, 47)",
          "a field is dark",
        );
        assert.equal(await css(p, ".wz-input", "color"), "rgb(230, 237, 241)");
        await shot(p, "theme-dark-form-step-1280", false);
      },
    );
    await p.emulateMedia({ media: "print" });
    await step(
      "look.theme dark: the printed record is light, also the page around the wizard",
      async () => {
        assert.equal(
          await css(p, ".wz", "background-color"),
          "rgb(255, 255, 255)",
        );
        assert.equal(
          await css(p, "body", "background-color"),
          "rgb(246, 244, 242)",
        );
      },
    );
    await p.emulateMedia({ media: "screen" });
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "theme-dark-guided");
    await p.goto(darkGuidedUrl);
    await step(
      "look.theme dark in guided mode: options, the outline and a check question are dark and readable",
      async () => {
        assert.equal(
          await p
            .locator(".wz-option")
            .first()
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          "rgb(22, 37, 47)",
        );
        for (const a of ["yes", "external", "named"])
          await p.locator(`[data-option="${a}"]`).click();
        await shot(p, "theme-dark-guided-1280", false);
      },
    );
    await ctx.close();
  }
  for (const scheme of ["dark", "light"]) {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: scheme,
    });
    const p = await ctx.newPage();
    watch(p, `theme-auto-${scheme}`);
    await p.goto(autoUrl);
    await step(
      `look.theme auto: the wizard is ${scheme} when the system is ${scheme}`,
      async () => {
        const bg = await p
          .locator(".wz")
          .evaluate((el) => getComputedStyle(el).backgroundColor);
        const page = await p.evaluate(
          () => getComputedStyle(document.body).backgroundColor,
        );
        assert.equal(
          bg,
          scheme === "dark" ? "rgb(14, 26, 34)" : "rgb(246, 244, 242)",
        );
        assert.equal(page, bg);
        if (scheme === "dark") await shot(p, "theme-auto-dark-1280", false);
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 800 },
    });
    const p = await ctx.newPage();
    watch(p, "theme-compact");
    await p.goto(compactUrl);
    await step(
      "look.density compact on a white surface: lower options, round corners, and no sideways scroll at 360px",
      async () => {
        assert.equal(
          await p.evaluate(
            () => getComputedStyle(document.body).backgroundColor,
          ),
          "rgb(255, 255, 255)",
        );
        assert.equal(
          await p
            .locator(".wz")
            .evaluate((el) => getComputedStyle(el).backgroundColor),
          "rgb(255, 255, 255)",
        );
        assert.equal(
          await p
            .locator(".wz-card")
            .evaluate((el) => getComputedStyle(el).borderRadius),
          "16px",
        );
        assert.equal(
          await p
            .locator(".wz-option")
            .first()
            .evaluate((el) => getComputedStyle(el).borderRadius),
          "12px",
        );
        assert.equal(
          await p
            .locator(".wz-option")
            .first()
            .evaluate((el) => getComputedStyle(el).minHeight),
          "44px",
        );
        await noOverflow(p, 360);
        await shot(p, "theme-compact-360");
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "theme-compact-form");
    await p.goto(compactFormUrl);
    await step(
      "look.density compact in a form: lower fields, and a list box keeps the room for its arrow",
      async () => {
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        const select = p.locator("select.wz-select").first();
        await select.waitFor();
        const box = await select.evaluate((el) => {
          const c = getComputedStyle(el);
          return [c.minHeight, c.paddingTop, c.paddingRight];
        });
        assert.deepEqual(box, ["36px", "6px", "36px"]);
      },
    );
    await ctx.close();
  }

  // ------------------------------------------------------------------ display and icon
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "display");
    await p.goto(displayUrl);
    const tops = (sel) =>
      p
        .locator(sel)
        .evaluateAll((els) =>
          els.map((e) => Math.round(e.getBoundingClientRect().top)),
        );
    await step(
      "display segments: the choices are one bar, side by side, and a click answers",
      async () => {
        assert.equal(
          await p.locator(".wz-display-segments .wz-option").count(),
          3,
        );
        assert.equal(
          new Set(await tops(".wz-display-segments .wz-option")).size,
          1,
          "one row",
        );
        assert.equal(
          await p.locator(".wz-display-segments .wz-icon-chevron").count(),
          0,
        );
        await shot(p, "display-segments-1280", false);
        await p.locator('[data-option="yes"]').click();
        assert.equal(await questionOf(p), "report-audience");
      },
    );
    await step(
      "display tiles: icons, side by side, arrow keys move between the tiles",
      async () => {
        assert.equal(
          await p.locator(".wz-display-tiles .wz-option").count(),
          3,
        );
        assert.equal(
          await p.locator(".wz-display-tiles .wz-option-icon svg").count(),
          3,
        );
        assert.equal(
          await p
            .locator('[data-option="external"] .wz-icon-globe')
            .getAttribute("width"),
          "32",
        );
        assert.equal(
          new Set(await tops(".wz-display-tiles .wz-option")).size,
          1,
          "one row on a wide screen",
        );
        await p.locator('[data-option="internal"]').focus();
        await p.keyboard.press("ArrowRight");
        assert.equal(
          await p.evaluate(() => document.activeElement.dataset.option),
          "external",
        );
        await shot(p, "display-tiles-1280", false);
        await p.keyboard.press("Enter");
        assert.equal(await questionOf(p), "handover-owner");
      },
    );
    await step("display cards: a grid of cards with icons", async () => {
      assert.equal(await p.locator(".wz-display-cards .wz-option").count(), 3);
      assert.equal(
        await p.locator(".wz-display-cards .wz-option-icon svg").count(),
        3,
      );
      await shot(p, "display-cards-1280", false);
      await p.locator('[data-option="named"]').click();
      assert.equal(await questionOf(p), "personal-data");
    });
    await step("display chips: small pills in one line", async () => {
      assert.equal(new Set(await tops(".wz-display-chips .wz-option")).size, 1);
      assert.equal(
        await p
          .locator(".wz-display-chips .wz-option")
          .first()
          .evaluate((el) => getComputedStyle(el).borderRadius),
        "999px",
      );
      await p.locator('[data-option="no"]').click();
      assert.equal(await questionOf(p), "failure-cover");
    });
    await step("display dropdown: Next waits for a choice", async () => {
      const select = p.locator('select[data-choice-select="failure-cover"]');
      assert.equal(
        await select.getAttribute("aria-label"),
        "Does someone act when a scheduled delivery fails?",
      );
      assert.ok(await p.locator('[data-action="confirm"]').isDisabled());
      await select.selectOption("covered");
      await shot(p, "display-dropdown-1280", false);
      await p.locator('[data-action="confirm"]').click();
      assert.equal(await questionOf(p), "delivery-design");
    });
    await step(
      "display with more answers: the options of the model are chips; the check mark shows on a chosen chip",
      async () => {
        await p.locator('[data-option="file"]').click();
        assert.equal(await questionOf(p), "report-checks");
        const chip = p.locator('label[data-option="ARCHIVE-COPY"]');
        assert.equal(await chip.locator(".wz-choice-mark").isVisible(), false);
        await chip.click();
        assert.equal(await chip.locator(".wz-choice-mark").isVisible(), true);
        assert.equal(await chip.locator("input").isChecked(), true);
        // a chosen chip is filled with the accent, also under the mouse (after the short colour change)
        await p.waitForFunction(
          () =>
            getComputedStyle(
              document.querySelector('label[data-option="ARCHIVE-COPY"]'),
            ).backgroundColor === "rgb(0, 119, 164)",
          null,
          { timeout: 2000 },
        );
        assert.equal(
          await chip.evaluate((el) => getComputedStyle(el).color),
          "rgb(255, 255, 255)",
        );
        assert.ok(!(await p.locator('[data-action="confirm"]').isDisabled()));
        await shot(p, "display-chips-multiple-1280", false);
        await p.locator('[data-action="confirm"]').click();
        assert.equal(await questionOf(p), "gate-feasibility");
      },
    );
    await step(
      "display: Back to a question shows the earlier answer in the dropdown and in the segments",
      async () => {
        for (let i = 0; i < 3; i++)
          await p.locator('[data-action="back"]').click();
        assert.equal(await questionOf(p), "failure-cover");
        assert.equal(
          await p
            .locator('select[data-choice-select="failure-cover"]')
            .inputValue(),
          "covered",
        );
        assert.ok(!(await p.locator('[data-action="confirm"]').isDisabled()));
        for (let i = 0; i < 4; i++)
          await p.locator('[data-action="back"]').click();
        assert.equal(await questionOf(p), "schedule-needed");
        assert.equal(
          await p
            .locator('.wz-display-segments [data-option="yes"]')
            .getAttribute("aria-current"),
          "true",
        );
      },
    );
    await p.setViewportSize({ width: 360, height: 800 });
    await step(
      "display at 360px: segments and tiles have no sideways scroll",
      async () => {
        await noOverflow(p, 360);
        await p.locator('[data-option="yes"]').click();
        await noOverflow(p, 360);
        await shot(p, "display-tiles-360");
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "display-form");
    await p.goto(formTilesUrl);
    await step(
      "display tiles in a form: radio buttons as tiles with icons and a tip; the keyboard chooses",
      async () => {
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        const group = p.locator(
          '[data-field="Applicant.employment"] .wz-display-tiles',
        );
        await group.waitFor();
        assert.equal(await group.locator(".wz-radio-row").count(), 4);
        assert.equal(await group.locator(".wz-option-icon svg").count(), 4);
        assert.equal(await group.locator(".wz-tip-btn").count(), 1);
        // a description is a second line under the label
        assert.equal(
          await group
            .locator(".wz-radio-row", { hasText: "Employed" })
            .first()
            .locator(".wz-option-desc")
            .innerText(),
          "With a contract",
        );
        assert.equal(await group.locator(".wz-option-desc").count(), 1);
        await group.locator(".wz-radio-row", { hasText: "Student" }).click();
        assert.equal(await group.locator("input:checked").count(), 1);
        assert.equal(
          await group
            .locator(".wz-radio-row", { hasText: "Student" })
            .locator(".wz-choice-mark")
            .isVisible(),
          true,
        );
        await p.keyboard.press("ArrowRight");
        assert.equal(
          await group
            .locator(".wz-radio-row", { hasText: "Retired" })
            .locator("input")
            .isChecked(),
          true,
          "the arrow key chooses the next tile",
        );
        await shot(p, "display-tiles-form-1280", false);
        // a tile with a tip: the "?" is at the bottom corner, so it does not cover the check mark at the top
        const self = group.locator(".wz-choice-row", {
          hasText: "Self-employed",
        });
        await self
          .locator(".wz-radio-row")
          .click({ position: { x: 20, y: 20 } });
        assert.equal(await self.locator("input").isChecked(), true);
        const mark = await self.locator(".wz-choice-mark").boundingBox();
        const tip = await self.locator(".wz-tip-btn").boundingBox();
        assert.ok(mark && tip, "the mark and the tip show");
        const apart =
          mark.x + mark.width <= tip.x ||
          tip.x + tip.width <= mark.x ||
          mark.y + mark.height <= tip.y ||
          tip.y + tip.height <= mark.y;
        assert.ok(
          apart,
          `the tip does not cover the check mark (${JSON.stringify(mark)} ${JSON.stringify(tip)})`,
        );
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "display-form-chips");
    await p.goto(formChipsUrl);
    await step(
      "display chips in a form: a chosen chip is filled with the accent and has white text",
      async () => {
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        const chip = p.locator(
          '[data-field="Applicant.employment"] .wz-display-chips .wz-radio-row',
          { hasText: "Student" },
        );
        await chip.click();
        await p.mouse.move(0, 0);
        await p.waitForFunction(
          () => {
            const row = [
              ...document.querySelectorAll(".wz-display-chips .wz-radio-row"),
            ].find((el) => el.textContent.includes("Student"));
            return (
              row &&
              getComputedStyle(row).backgroundColor === "rgb(0, 119, 164)"
            );
          },
          null,
          { timeout: 2000 },
        );
        assert.equal(
          await chip.evaluate((el) => getComputedStyle(el).color),
          "rgb(255, 255, 255)",
        );
        await shot(p, "display-chips-form-1280", false);
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 360, height: 800 },
    });
    const p = await ctx.newPage();
    watch(p, "display-form-segments");
    await p.goto(formSegmentsUrl);
    await step(
      "display segments in a form at 360px: four choices fit in the card, and a click chooses",
      async () => {
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        const bar = p.locator(
          '[data-field="Applicant.employment"] .wz-seg-group.wz-display-segments',
        );
        await bar.waitFor();
        const card = await p.locator(".wz-card").first().boundingBox();
        const parts = await bar.locator(".wz-seg-option").evaluateAll((els) =>
          els.map((e) => {
            const r = e.getBoundingClientRect();
            return [r.left, r.right, r.top];
          }),
        );
        assert.equal(parts.length, 4);
        assert.equal(
          new Set(parts.map((x) => Math.round(x[2]))).size,
          1,
          "one row",
        );
        for (const [left, right] of parts)
          assert.ok(
            left >= card.x && right <= card.x + card.width,
            `each part is in the card (${left}-${right}, card ${card.x}-${card.x + card.width})`,
          );
        await bar
          .locator(".wz-seg-option", { hasText: "Self-employed" })
          .click();
        assert.equal(await bar.locator("input:checked").count(), 1);
        await noOverflow(p, 360);
        await shot(p, "display-segments-form-360");
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "pictures");
    await p.goto(picturesUrl);
    const loaded = (sel) =>
      p.locator(sel).evaluate((img) => img.complete && img.naturalWidth > 0);
    await step(
      "pictures: the logo is above the title, 32 pixels high, with its alt text, on the start page and on the steps",
      async () => {
        const logo = p.locator(".wz-start-head .wz-logo img.wz-logo-img");
        assert.equal(await logo.getAttribute("alt"), "Example Bank");
        assert.match(
          await logo.getAttribute("src"),
          /^data:image\/svg\+xml;base64,/,
        );
        assert.ok(await loaded(".wz-logo img"), "the logo loads");
        const box = await logo.boundingBox();
        assert.equal(Math.round(box.height), 32);
        assert.ok(
          box.y + box.height <=
            (await p.locator(".wz-start-head .wz-title").boundingBox()).y,
          "above the title",
        );
        await shot(p, "pictures-start-1280", false);
      },
    );
    await step(
      "pictures: a picture block shows the picture with its alt text and its caption, no wider than the page",
      async () => {
        await p.locator('[data-action="start"]').click();
        const figure = p.locator("figure.wz-picture");
        await figure.waitFor();
        const top = await p.locator(".wz-top .wz-logo img").boundingBox();
        assert.ok(
          top.y + top.height <=
            (await p.locator(".wz-top .wz-app-title").boundingBox()).y,
          "the logo is above the title of the header",
        );
        assert.equal(
          await figure.locator("img").getAttribute("alt"),
          "The loan process: request, check, score and answer",
        );
        assert.equal(
          await figure.locator("figcaption").innerText(),
          "How we decide on a loan",
        );
        assert.ok(await loaded("figure.wz-picture img"), "the picture loads");
        await shot(p, "pictures-form-1280", false);
      },
    );
    await step(
      "pictures: icons that are files show in the tiles at the size of a built-in icon",
      async () => {
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        const group = p.locator(
          '[data-field="Applicant.employment"] .wz-display-tiles',
        );
        await group.waitFor();
        assert.equal(await group.locator("img.wz-icon-img").count(), 2);
        assert.equal(
          await group.locator(".wz-option-icon svg.wz-icon").count(),
          2,
          "the two built-in icons",
        );
        const student = group
          .locator(".wz-radio-row", { hasText: "Student" })
          .locator("img.wz-icon-img");
        assert.equal(
          await student.getAttribute("alt"),
          "",
          "the icon is decoration: the label says it",
        );
        assert.deepEqual(
          await student.evaluate((img) => [
            img.getBoundingClientRect().width,
            img.getBoundingClientRect().height,
          ]),
          [32, 32],
        );
        assert.ok(
          await student.evaluate((img) => img.complete && img.naturalWidth > 0),
        );
        await shot(p, "pictures-tiles-1280", false);
      },
    );
    await p.setViewportSize({ width: 360, height: 800 });
    await step("pictures at 360px: no sideways scroll", async () => {
      await p.locator('[data-action="back"]').click();
      await p.locator("figure.wz-picture").waitFor();
      await noOverflow(p, 360);
      const img = await p.locator("figure.wz-picture img").boundingBox();
      assert.ok(img.width <= 360, `the picture fits (${img.width}px)`);
      await shot(p, "pictures-form-360");
    });
    await ctx.close();
  }
  // ------------------------------------------------------------------ look.layout
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "layout-focus");
    await p.goto(focusGuidedUrl);
    const first = await questionOf(p);
    const drawer = p.locator("dialog.wz-drawer");
    await step(
      "layout focus: one question, large, and the route is behind a button in the header",
      async () => {
        assert.equal(
          await p.locator(".wz-route").count(),
          0,
          "no outline at the side",
        );
        for (const a of ["yes", "external", "named"])
          await p.locator(`[data-option="${a}"]`).click();
        const button = p.locator('.wz-top [data-action="route"]');
        assert.match(await button.innerText(), /3 answers/);
        assert.equal(
          await p
            .locator(".wz-title")
            .evaluate((el) => getComputedStyle(el).fontSize),
          "34px",
        );
        assert.equal(
          await p.locator(".wz-question .wz-why").isVisible(),
          false,
          '"Why we ask" is with the details, under the answers',
        );
        await p
          .locator(".wz-question .wz-details .wz-disclosure-button")
          .click();
        assert.equal(
          await p.locator(".wz-question .wz-details .wz-why").isVisible(),
          true,
        );
        await shot(p, "layout-focus-guided-1280", false);
      },
    );
    await step(
      "layout focus: the route opens in a dialog; Escape closes it, and the focus goes back to the button",
      async () => {
        await p.locator('[data-action="route"]').click();
        await drawer.waitFor();
        assert.equal(
          await drawer.evaluate((d) => d.open && d.matches(":modal")),
          true,
        );
        assert.ok((await drawer.locator(".wz-route-part").count()) >= 3);
        assert.equal(await drawer.locator(".wz-route-line.is-now").count(), 1);
        await shot(p, "layout-focus-route-1280", false);
        await p.keyboard.press("Escape");
        await drawer.waitFor({ state: "detached" });
        assert.equal(
          await p.evaluate(() =>
            document.activeElement?.getAttribute("data-action"),
          ),
          "route",
        );
      },
    );
    await step(
      "layout focus: an answer in the route goes back to its question, and the dialog closes",
      async () => {
        await p.locator('[data-action="route"]').click();
        await drawer.waitFor();
        await drawer
          .locator(".wz-route-part.is-done > button.wz-row")
          .first()
          .click();
        await drawer
          .locator(".wz-route-line.is-done > button.wz-row")
          .first()
          .click();
        await drawer.waitFor({ state: "detached" });
        assert.equal(await questionOf(p), first);
      },
    );
    await p.setViewportSize({ width: 360, height: 800 });
    await step(
      "layout focus at 360px: no sideways scroll, and the route button and Start again fit in one line",
      async () => {
        await p.locator('[data-option="yes"]').click();
        await noOverflow(p, 360);
        const [route, restart] = await Promise.all(
          ['[data-action="route"]', '[data-action="restart"]'].map((sel) =>
            p.locator(sel).boundingBox(),
          ),
        );
        assert.equal(
          Math.round(route.y + route.height / 2),
          Math.round(restart.y + restart.height / 2),
          "in one line",
        );
        await shot(p, "layout-focus-guided-360");
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "layout-document");
    await p.goto(documentGuidedUrl);
    const first = await questionOf(p);
    const parts = p.locator(".wz-doc-tree > .wz-route-part");
    await step(
      "layout document: the parts are the page; a part that is done is one line, and the question is in its part",
      async () => {
        assert.equal(
          await p.locator('.wz-route, [data-action="route"]').count(),
          0,
          "no outline at the side and no route button",
        );
        for (const a of ["yes", "external", "named"])
          await p.locator(`[data-option="${a}"]`).click();
        const done = p.locator(".wz-doc-tree > .wz-route-part.is-done");
        assert.ok((await done.count()) >= 1);
        assert.equal(
          await done.first().locator(":scope > ol").isVisible(),
          false,
          "folded to one line",
        );
        assert.match(
          await done
            .first()
            .locator(":scope > .wz-row .wz-row-summary")
            .innerText(),
          /Yes/,
        );
        assert.equal(
          await p
            .locator(
              ".wz-doc-tree > .wz-route-part.is-now .wz-doc-here > .wz-question",
            )
            .count(),
          1,
        );
        assert.equal(
          await p
            .locator(".wz-question .wz-title")
            .evaluate((el) => el === document.activeElement),
          true,
          "the focus is on the new question",
        );
        await shot(p, "layout-document-guided-1280");
      },
    );
    await step(
      "layout document: a part that is done opens, and an answer in it goes back to its question",
      async () => {
        const done = p.locator(".wz-doc-tree > .wz-route-part.is-done").first();
        await done.locator(":scope > button.wz-row").click();
        assert.equal(await done.locator(":scope > ol").isVisible(), true);
        await done
          .locator(".wz-route-line.is-done > button.wz-row")
          .first()
          .click();
        assert.equal(await questionOf(p), first);
        assert.equal(
          await p
            .locator(".wz-doc-tree > .wz-route-part.is-now .wz-question")
            .count(),
          1,
        );
      },
    );
    await step(
      "layout document: the result comes after the parts, and all parts are one line",
      async () => {
        for (
          let i = 0;
          i < 60 && !(await p.locator(".wz-result").count());
          i++
        ) {
          // a changed answer asks first; the hub with a design goes on with its main button
          if (await p.locator(".wz-removal").count()) {
            await p.locator('[data-action="remove-later"]').click();
            continue;
          }
          if (await p.locator(".wz-hub [data-hub-item]").count()) {
            await p
              .locator(".wz-hub .wz-actions [data-option]")
              .first()
              .click();
            continue;
          }
          const option = p.locator(".wz-question button.wz-option").first();
          if (await option.count()) await option.click();
          else {
            await p.locator(".wz-question input.wz-check").first().check();
            await p.locator('[data-action="confirm"]').click();
          }
        }
        await p.locator(".wz-doc > .wz-result").waitFor();
        assert.equal(
          await p.locator(".wz-doc-tree > .wz-route-part.is-now").count(),
          0,
        );
        assert.equal(await p.locator(".wz-doc-tree .wz-doc-here").count(), 0);
        assert.ok((await parts.count()) >= 3);
        await shot(p, "layout-document-guided-result-1280");
      },
    );
    await p.setViewportSize({ width: 360, height: 800 });
    await step(
      "layout document at 360px: no sideways scroll on the result and on a question in a design",
      async () => {
        await noOverflow(p, 360);
        await p.locator('[data-action="back"]').first().click();
        await p.locator(".wz-doc-here .wz-question").waitFor();
        await noOverflow(p, 360);
        const card = await p
          .locator(".wz-doc-here > .wz-question")
          .boundingBox();
        assert.ok(
          card.width >= 290,
          `the card keeps its width (${card.width}px)`,
        );
        await shot(p, "layout-document-guided-360");
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "layout-form");
    await p.goto(focusFormUrl);
    const drawer = p.locator("dialog.wz-drawer");
    await step(
      "layout focus in a form: no step bar and no answers so far; the steps are behind a button",
      async () => {
        await p.locator('[data-action="start"]').click();
        await p.locator(".wz-step").waitFor();
        assert.equal(
          await p.locator(".wz-tabs, .wz-route, .wz-sofar").count(),
          0,
        );
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        await p
          .locator(".wz-step .wz-kicker", { hasText: "Step 2 of 2" })
          .waitFor();
        assert.equal(await p.locator(".wz-sofar").count(), 0);
        assert.match(
          await p.locator('[data-action="route"]').innerText(),
          /Step 2 of 2/,
        );
        await p.locator('[data-action="route"]').click();
        await drawer.waitFor();
        assert.deepEqual(
          await drawer
            .locator(".wz-tree > .wz-route-part")
            .evaluateAll((els) =>
              els.map((el) => el.className.replace("wz-route-part ", "")),
            ),
          ["is-done", "is-now", "is-later"],
        );
        await shot(p, "layout-focus-form-route-1280", false);
        await drawer.locator('button[data-goto="0"]').click();
        await drawer.waitFor({ state: "detached" });
        assert.equal(
          await p.locator(".wz-input").nth(0).inputValue(),
          "180000",
        );
      },
    );
    const longSteps = [
      ["Loan request.amount", "180000"],
      ["Loan request.rate", "0.041"],
      ["Loan request.months", "240"],
      ["Applicant.age", "40"],
      ["Applicant.monthly income", "30000"],
    ];
    // the label alone: a choice can have a description under it
    const employment = (label) =>
      p
        .locator('[data-field="Applicant.employment"] .wz-radio-row', {
          has: p.locator(".wz-radio-label", {
            hasText: new RegExp(`^${label}$`),
          }),
        })
        .click();
    await p.goto(longFocusUrl);
    await step(
      "layout focus in a long form: the outline in the dialog hides a section that a showIf hides on the page",
      async () => {
        await p.locator('[data-action="start"]').click();
        for (const [field, value] of longSteps) {
          await p.locator(`[data-field="${field}"] input`).fill(value);
          await p.locator('[data-action="next"]').click();
        }
        await employment("Student");
        await p.locator('[data-action="route"]').click();
        await drawer.waitFor();
        assert.equal(
          await drawer
            .locator(".wz-route-line", { hasText: "Work" })
            .isVisible(),
          true,
        );
        assert.equal(
          await drawer
            .locator(".wz-route-line", { hasText: "Credit" })
            .isVisible(),
          false,
        );
        await p.keyboard.press("Escape");
        await drawer.waitFor({ state: "detached" });
        await employment("Employed");
        await p.locator('[data-action="route"]').click();
        await drawer
          .locator(".wz-route-line button", { hasText: "Credit" })
          .click();
        await drawer.waitFor({ state: "detached" });
        assert.equal(
          await p.evaluate(() =>
            document.activeElement
              ?.closest("[data-field]")
              ?.getAttribute("data-field"),
          ),
          "Applicant.credit score",
        );
      },
    );
    await p.setViewportSize({ width: 1280, height: 600 });
    await p.goto(longDocumentUrl);
    await step(
      "layout document in a long form: Next brings the card of the new step into view",
      async () => {
        await p.locator('[data-action="start"]').click();
        for (const [field, value] of longSteps) {
          await p.locator(`[data-field="${field}"] input`).fill(value);
          await p.locator('[data-action="next"]').click();
        }
        assert.equal(await p.locator(".wz-doc-step.is-done").count(), 5);
        const view = await p
          .locator(".wz-doc-here")
          .evaluate((el) => ({
            top: el.getBoundingClientRect().top,
            y: scrollY,
            end:
              Math.ceil(scrollY + innerHeight) >=
              document.documentElement.scrollHeight - 1,
          }));
        assert.ok(
          view.y > 0 && view.top >= -2 && (view.top <= 2 || view.end),
          JSON.stringify(view),
        );
        assert.equal(
          await p
            .locator(".wz-doc-here .wz-title")
            .evaluate((el) => el === document.activeElement),
          true,
        );
      },
    );
    await p.setViewportSize({ width: 1280, height: 900 });
    await p.goto(documentFormUrl);
    await step(
      "layout document in a form: a step that is done is one line with what was entered; Change goes back",
      async () => {
        await p.locator('[data-action="start"]').click();
        assert.equal(
          await p.locator(".wz-doc-steps > .wz-doc-here .wz-step").count(),
          1,
        );
        assert.equal(
          await p.locator(".wz-doc-steps > .wz-doc-step.is-later").count(),
          2,
          "the next step and the result",
        );
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        const done = p.locator(
          '.wz-doc-step.is-done[data-page="0"] > button.wz-doc-row',
        );
        await done.waitFor();
        assert.match(await done.innerText(), /180[\s,.]?000/);
        assert.equal(
          await p
            .locator('.wz-doc-step[data-page="1"].wz-doc-here .wz-step')
            .count(),
          1,
        );
        assert.equal(
          await p.locator(".wz-tabs, .wz-route, .wz-sofar").count(),
          0,
        );
        await shot(p, "layout-document-form-1280");
        await p.emulateMedia({ media: "print" });
        assert.equal(
          await p.locator(".wz-doc-change").first().isVisible(),
          false,
          'a printed page has no "Change"',
        );
        await p.emulateMedia({ media: "screen" });
        await done.click();
        assert.equal(
          await p
            .locator('.wz-doc-step[data-page="0"].wz-doc-here .wz-step')
            .count(),
          1,
        );
        assert.equal(await p.locator(".wz-doc-step.is-done").count(), 0);
      },
    );
    await p.goto(documentFormNoneUrl);
    await step(
      "layout document with navigation.style none: the page has no lines for the steps to come",
      async () => {
        await p.locator('[data-action="start"]').click();
        assert.equal(
          await p.locator(".wz-doc-steps > .wz-doc-here .wz-step").count(),
          1,
        );
        assert.equal(
          await p.locator(".wz-doc-step.is-later").count(),
          0,
          "no next step and no result line",
        );
        await p.locator(".wz-input").nth(0).fill("180000");
        await p.locator(".wz-input").nth(1).fill("0.041");
        await p.locator(".wz-input").nth(2).fill("240");
        await p.locator('[data-action="next"]').click();
        await p.locator('.wz-doc-step.is-done[data-page="0"]').waitFor();
        assert.equal(
          await p
            .locator('.wz-doc-step[data-page="1"].wz-doc-here .wz-step')
            .count(),
          1,
        );
        assert.equal(await p.locator(".wz-doc-step.is-later").count(), 0);
        assert.equal(
          await p.locator(".wz-tabs, .wz-route, .wz-sofar").count(),
          0,
        );
      },
    );
    await p.goto(fieldsSingleUrl);
    await step(
      "look.fields single: the short fields of a wide card are one in each row, at most 560 px wide",
      async () => {
        await p.locator('[data-action="start"]').click();
        const boxes = await p
          .locator(".wz-doc-here .wz-fields > .wz-field-half")
          .evaluateAll((els) =>
            els
              .map((el) => el.getBoundingClientRect())
              .map((r) => ({ y: r.y, w: r.width })),
          );
        assert.ok(boxes.length >= 2);
        assert.equal(
          new Set(boxes.map((b) => Math.round(b.y))).size,
          boxes.length,
          JSON.stringify(boxes),
        );
        assert.ok(
          boxes.every((b) => b.w <= 560.5),
          JSON.stringify(boxes),
        );
        await p.goto(documentFormUrl);
        await p.locator('[data-action="start"]').click();
        const two = await p
          .locator(".wz-doc-here .wz-fields > .wz-field-half")
          .evaluateAll((els) =>
            els.map((el) => Math.round(el.getBoundingClientRect().y)),
          );
        assert.ok(
          new Set(two).size < two.length,
          "columns (the default) puts two short fields in a row",
        );
      },
    );
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "dropdown-panel");
    await p.goto(dropdownPanelUrl);
    const select = p.locator('select[data-choice-select="failure-cover"]');
    const panel = p.locator(".wz-help-panel");
    await step(
      "display dropdown with the help panel: a new width keeps the choice that the user did not confirm",
      async () => {
        for (const a of ["yes", "external", "named", "no"])
          await p.locator(`[data-option="${a}"]`).click();
        assert.equal(await questionOf(p), "failure-cover");
        await panel.waitFor();
        await select.selectOption("covered");
        await p.setViewportSize({ width: 1000, height: 900 });
        await panel.waitFor({ state: "detached" });
        assert.equal(await select.inputValue(), "covered");
        assert.equal(
          await p.locator('[data-action="confirm"]').isEnabled(),
          true,
        );
        await p.locator('[data-action="confirm"]').click();
        assert.notEqual(await questionOf(p), "failure-cover");
      },
    );
    await step(
      "display dropdown with the help panel: a new choice on Back stays after a new width, and Next takes it",
      async () => {
        await p.locator('[data-action="back"]').click();
        assert.equal(await questionOf(p), "failure-cover");
        assert.equal(await select.inputValue(), "covered");
        const other = await select
          .locator("option")
          .evaluateAll((os) =>
            os.map((o) => o.value).find((v) => v && v !== "covered"),
          );
        await select.selectOption(other);
        await p.setViewportSize({ width: 1440, height: 900 });
        await panel.waitFor();
        assert.equal(
          await select.inputValue(),
          other,
          "not the earlier answer",
        );
        await select.selectOption("");
        await p.setViewportSize({ width: 1000, height: 900 });
        await panel.waitFor({ state: "detached" });
        assert.equal(await select.inputValue(), "");
        assert.equal(
          await p.locator('[data-action="confirm"]').isDisabled(),
          true,
          "no choice: Next waits",
        );
      },
    );
    await ctx.close();
  }

  // ------------------------------------------------------------------ form, sandboxed iframe without allow-forms
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const page = await ctx.newPage();
    watch(page, "form-sandbox");
    await page.goto(hostFormUrl);
    const f = page.frameLocator("#frame");
    await step(
      "form in a sandboxed iframe without allow-forms: Next works with a click and with Enter",
      async () => {
        await f.locator('[data-action="start"]').click();
        assert.equal(
          await f.locator(".wz-step").getAttribute("data-step"),
          "Loan request",
        );
        await f.locator(".wz-input").nth(0).fill("180000");
        await f.locator(".wz-input").nth(0).press("Enter");
        await f.locator('.wz-step[data-step="Applicant"]').waitFor();
        await f.locator('[data-action="back"]').click();
        await f.locator('.wz-step[data-step="Loan request"]').waitFor();
        assert.equal(
          await f.locator(".wz-input").nth(0).inputValue(),
          "180000",
        );
        await f.locator('[data-action="next"]').click();
        await f.locator('.wz-step[data-step="Applicant"]').waitFor();
        await f.locator('[data-action="next"]').click();
        await f.locator(".wz-result").waitFor();
        assert.equal(
          await f.locator('[data-action="submit"]').count(),
          0,
          "no Submit button without the setting",
        );
      },
    );
    await ctx.close();
  }

  // ------------------------------------------------------------------ Submit: the result goes to the page that embeds the wizard
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const page = await ctx.newPage();
    watch(page, "submit");
    await page.goto(hostSubmitUrl);
    const f = page.frameLocator("#frame");
    const submit = f.locator('[data-action="submit"]');
    const fill = async (score) => {
      const boxes = f.locator(".wz-input");
      await boxes.nth(0).fill("34");
      await boxes.nth(1).fill("5200");
      await boxes.nth(2).fill(score);
      await f.locator(".wz-radio-row", { hasText: "Employed" }).first().click();
      await f.locator('[data-action="next"]').click();
      await f.locator(".wz-result").waitFor();
    };
    const got = () => page.evaluate(() => window.got);
    await step(
      "submit: nothing is sent before the user clicks; the button has the label of the sidecar",
      async () => {
        await f.locator('[data-action="start"]').click();
        for (const [i, v] of ["180000", "0.041", "240"].entries())
          await f.locator(".wz-input").nth(i).fill(v);
        await f.locator('[data-action="next"]').click();
        await fill("668");
        assert.equal(
          await f.locator(".wz-result").getAttribute("data-result"),
          "Approved",
        );
        assert.equal((await submit.innerText()).trim(), "Submit assessment");
        assert.ok(await submit.isEnabled());
        assert.match(await submit.getAttribute("class"), /wz-btn-primary/);
        assert.doesNotMatch(
          await f.locator('[data-action="copy"]').getAttribute("class"),
          /wz-btn-primary/,
        );
        assert.deepEqual(await got(), []);
        await shot(page, "submit-ready", false);
      },
    );
    let firstId = "";
    await step(
      "submit: the parent page says no: the wizard shows the message, and the user can try again",
      async () => {
        await submit.click();
        await f
          .locator(".wz-export-status.is-error", {
            hasText: "The result was not saved. The list is not there.",
          })
          .waitFor();
        assert.equal(await submit.getAttribute("data-state"), "failed");
        assert.ok(await submit.isEnabled());
        const sent = await got();
        assert.equal(sent.length, 1);
        assert.equal(sent[0].origin, "null", "a sandboxed frame has no origin");
        // since 1.6: the types and labels, and the versions, come over the frame border as they are
        assert.deepEqual(
          sent[0].data.fields.decisions["Credit risk category"],
          {
            label: "Credit risk",
            type: "choice",
            typeRef: "tRisk",
            allowedValues: ["Low", "Medium", "High"],
          },
        );
        assert.equal(
          sent[0].data.fields.inputs.Applicant.fields["monthly income"].unit,
          "DKK",
        );
        assert.match(sent[0].data.about.workbenchVersion, /^\d+\.\d+\.\d+/);
        assert.equal(
          sent[0].data.about.engineVersion,
          sent[0].data.about.workbenchVersion,
        );
        assert.equal(
          sent[0].data.about.modelNamespace,
          "https://example.org/dmn/loan-pre-approval",
        );
        assert.match(sent[0].data.about.builtAt, /^\d{4}-\d\d-\d\dT/);
        const m = sent[0].data;
        firstId = m.id;
        assert.deepEqual(Object.keys(m).sort(), [
          "about",
          "completedAt",
          "contentVersion",
          "decision",
          "decisions",
          "fields",
          "id",
          "inputs",
          "model",
          "record",
          "result",
          "type",
          "version",
        ]);
        assert.deepEqual(
          {
            type: m.type,
            version: m.version,
            model: m.model,
            contentVersion: m.contentVersion,
            decision: m.decision,
            result: m.result,
          },
          {
            type: "dmn-wizard:submit",
            version: 1,
            model: "loan-pre-approval.dmn",
            contentVersion: "1.0",
            decision: "Pre-approval",
            result: "Approved",
          },
        );
        assert.deepEqual(m.decisions, {
          "Pre-approval": "Approved",
          "Credit risk category": "Medium",
          Affordability: true,
        });
        assert.equal(m.inputs.Applicant.employment, "Employed");
        assert.equal(Number(m.inputs["Loan request"].amount), 180000);
        assert.match(
          m.record,
          /# Loan pre-approval record[\s\S]*The loan can be pre-approved/,
        );
        assert.ok(
          m.id.length >= 16 &&
            Math.abs(Date.now() - Date.parse(m.completedAt)) < 60_000,
        );
        await shot(page, "submit-failed", false);
      },
    );
    await step(
      'submit: the parent page says yes: "Submitted", and the same answers are not sent twice',
      async () => {
        await page.evaluate(() => (window.mode = "ok"));
        await submit.click();
        await f
          .locator(".wz-export-status", {
            hasText: "Submitted. The page has saved the result.",
          })
          .waitFor();
        assert.equal(await submit.getAttribute("data-state"), "done");
        assert.ok(await submit.isDisabled());
        assert.equal((await submit.innerText()).trim(), "Submitted");
        let sent = await got();
        assert.equal(sent.length, 2);
        assert.equal(
          sent[1].data.id,
          firstId,
          "a second try of the same answers has the same id",
        );
        await shot(page, "submit-done", false);
        // go to a step and come back with the same answers: still submitted
        await f
          .locator(".wz-inputs-disclosure > .wz-disclosure-button")
          .click();
        await f.locator('.wz-summary [data-edit="1"]').click();
        await f.locator('[data-action="next"]').click();
        await f.locator(".wz-result").waitFor();
        assert.ok(await submit.isDisabled());
        assert.equal(await submit.getAttribute("data-state"), "done");
        assert.equal((await got()).length, 2);
      },
    );
    await step("submit: other answers can be sent, with a new id", async () => {
      await f.locator(".wz-inputs-disclosure > .wz-disclosure-button").click();
      await f.locator('.wz-summary [data-edit="1"]').click();
      await fill("600");
      assert.equal(
        await f.locator(".wz-result").getAttribute("data-result"),
        "Referred",
      );
      assert.ok(await submit.isEnabled());
      await submit.click();
      await f.locator(".wz-export-status", { hasText: "Submitted." }).waitFor();
      const sent = await got();
      assert.equal(sent.length, 3);
      assert.notEqual(sent[2].data.id, firstId);
      assert.equal(sent[2].data.result, "Referred");
    });
    await step(
      'submit: the page is drawn again before the answer comes: it still says "Sending", and it gets the answer',
      async () => {
        await page.evaluate(() => (window.mode = "silent"));
        await f
          .locator(".wz-inputs-disclosure > .wz-disclosure-button")
          .click();
        await f.locator('.wz-summary [data-edit="1"]').click();
        await fill("610");
        await submit.click();
        assert.equal(await submit.getAttribute("data-state"), "sending");
        // to a step and back, with the same answers, while the parent page has not answered
        await f
          .locator(".wz-inputs-disclosure > .wz-disclosure-button")
          .click();
        await f.locator('.wz-summary [data-edit="1"]').click();
        await f.locator('[data-action="next"]').click();
        await f.locator(".wz-result").waitFor();
        assert.equal(await submit.getAttribute("data-state"), "sending");
        assert.ok(
          await submit.isDisabled(),
          "the new page does not send the same answers a second time",
        );
        assert.equal((await submit.innerText()).trim(), "Sending…");
        const sent = await got();
        assert.equal(sent.length, 4);
        // now the parent page answers: the page on screen shows it
        await page.evaluate(
          (id) =>
            document
              .getElementById("frame")
              .contentWindow.postMessage(
                { type: "dmn-wizard:submitted", id, ok: true },
                "*",
              ),
          sent[3].data.id,
        );
        await f
          .locator(".wz-export-status", {
            hasText: "Submitted. The page has saved the result.",
          })
          .waitFor();
        assert.equal(await submit.getAttribute("data-state"), "done");
        assert.ok(await submit.isDisabled());
        assert.equal((await got()).length, 4);
      },
    );
    await ctx.close();

    // the same file in its own tab: there is no page to send to
    const alone = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const tab = await alone.newPage();
    watch(tab, "submit-alone");
    await tab.goto(submitUrl);
    await step(
      "submit: in its own tab the button is off and a note says why",
      async () => {
        await tab.locator('[data-action="start"]').click();
        await tab.locator('[data-action="next"]').click();
        await tab.locator('[data-action="next"]').click();
        await tab.locator(".wz-result").waitFor();
        assert.ok(await tab.locator('[data-action="submit"]').isDisabled());
        assert.match(
          await tab.locator(".wz-export .wz-note").innerText(),
          /Submit works only when this guide runs inside another page/,
        );
      },
    );
    await alone.close();
  }

  const bareContext = await browser.newContext({
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 2,
  });
  const bare = await bareContext.newPage();
  watch(bare, "form-no-sidecar");
  await bare.goto(bareUrl);
  await step(
    "form without a sidecar: works with the names of the model, also at 360px",
    async () => {
      assert.equal(
        await bare.locator(".wz-start .wz-title").innerText(),
        "Loan pre-approval",
      );
      assert.match(
        await bare.locator(".wz-lead").innerText(),
        /^Can the loan be approved at once\? Answer 2 steps and get a proposed answer, with the reasons behind it\.$/,
      );
      await noOverflow(bare, 360);
      await shot(bare, "form-no-sidecar-start-360");
      await bare.locator('[data-action="start"]').click();
      assert.equal(
        await bare.locator(".wz-app-title").innerText(),
        "Loan pre-approval",
      );
      assert.equal(await bare.locator(".wz-title").innerText(), "Loan request");
      assert.deepEqual(await bare.locator(".wz-label").allInnerTexts(), [
        "Amount",
        "Rate",
        "Months",
      ]);
      await noOverflow(bare, 360);
      for (const [i, v] of ["120000", "0.038", "180"].entries())
        await bare.locator(".wz-input").nth(i).fill(v);
      await shot(bare, "form-no-sidecar-step-360");
      await bare.locator('[data-action="next"]').click();
      for (const [i, v] of ["51", "6800", "760"].entries())
        await bare.locator(".wz-input").nth(i).fill(v);
      await bare.locator(".wz-radio-row", { hasText: "Retired" }).click();
      await bare.locator('[data-action="next"]').click();
      assert.equal(
        await bare.locator(".wz-result").getAttribute("data-result"),
        "Approved",
      );
      await noOverflow(bare, 360);
      await shot(bare, "form-no-sidecar-result-360");
    },
  );
  await bareContext.close();

  // ------------------------------------------------------------------ a large model: fleet insurance, no sidecar
  const fleetContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    acceptDownloads: true,
  });
  const fleet = await fleetContext.newPage();
  watch(fleet, "fleet");
  await fleet.goto(fleetUrl);
  const list = (name) => fleet.locator(`[data-list="Fleet.${name}"]`);
  const field = (path) =>
    fleet
      .locator(`[data-field="${path}"]`)
      .locator("input, select, textarea")
      .first();
  const pick = (path, yes) =>
    fleet
      .locator(`[data-field="${path}"] .wz-seg-option`)
      .nth(yes ? 0 : 1)
      .click();

  await step(
    "fleet, no sidecar: the first screen has the model name, an intro from the model and one clear action",
    async () => {
      assert.equal(
        await fleet.locator(".wz-start .wz-title").innerText(),
        "Fleet insurance quote",
      );
      assert.equal(
        await fleet.locator(".wz-lead").innerText(),
        'Answer 3 steps and get a proposed answer for "Quote summary", with the reasons behind it.',
      );
      assert.deepEqual(
        await fleet
          .locator(".wz-plan-item")
          .allInnerTexts()
          .then((l) => l.map((t) => t.replace(/\s*\n\s*/g, " | "))),
        [
          "1 | Fleet | Vehicles and drivers",
          "2 | Policy | Start date, months, cover, excess and region",
          "3 | Company | Name, founded and sector",
          "Result | Quote summary",
        ],
      );
      assert.equal(await fleet.locator(".wz-start .wz-btn-primary").count(), 1);
      assert.equal(
        await fleet.locator('[data-action="example"]').count(),
        0,
        "no example button without example values",
      );
      await shot(fleet, "fleet-start-1280");
      // keyboard: the first Tab stop is Start
      await fleet.keyboard.press("Tab");
      assert.equal(
        await fleet.evaluate(() =>
          document.activeElement?.getAttribute("data-action"),
        ),
        "start",
      );
      await fleet.keyboard.press("Enter");
      assert.equal(
        await fleet.locator(".wz-step").getAttribute("data-step"),
        "Fleet",
      );
    },
  );

  await step(
    "fleet: lists start with a friendly empty state; progress shows the step names",
    async () => {
      assert.deepEqual(await fleet.locator(".wz-tab-title").allInnerTexts(), [
        "Fleet",
        "Policy",
        "Company",
        "Result",
      ]);
      assert.equal(
        await fleet
          .locator(".wz-tab.is-now")
          .innerText()
          .then((t) => t.replace(/\s+/g, " ")),
        "Step 1 Fleet Now",
      );
      assert.deepEqual(await fleet.locator(".wz-empty-text").allInnerTexts(), [
        "No vehicles yet",
        "No drivers yet",
      ]);
      assert.deepEqual(
        await fleet.locator('.wz-empty [data-action="add"]').allInnerTexts(),
        ["Add a vehicle", "Add a driver"],
      );
      await shot(fleet, "fleet-step-empty-1280");
    },
  );

  await step(
    "fleet: two vehicles in the row editor, the first with the keyboard only",
    async () => {
      await list("vehicles").locator('[data-action="add"]').focus();
      await fleet.keyboard.press("Enter");
      assert.equal(await list("vehicles").getAttribute("data-mode"), "rows");
      // the focus is in the first field of the new row
      assert.equal(
        await fleet.evaluate(() =>
          document.activeElement
            ?.closest("[data-field]")
            ?.getAttribute("data-field"),
        ),
        "Fleet.vehicles[1].id",
      );
      await fleet.keyboard.type("c1");
      await fleet.keyboard.press("Tab");
      await fleet.keyboard.press("ArrowDown");
      assert.equal(
        await field("Fleet.vehicles[1].kind").evaluate(
          (el) => el.selectedOptions[0].textContent,
        ),
        "car",
      );
      for (const v of ["18000", "2021", "30000"]) {
        await fleet.keyboard.press("Tab");
        await fleet.keyboard.type(v);
      }
      await fleet.keyboard.press("Tab");
      await fleet.keyboard.press("Space");
      assert.equal(
        await fleet.evaluate(
          () => window.dmnWizard.wizard.values.Fleet.vehicles[0].garaged,
        ),
        true,
      );
      // the second one with the mouse: copy the first row and change it
      await list("vehicles").locator('[data-action="duplicate"]').click();
      assert.equal(
        await list("vehicles").locator(".wz-row[data-item]").count(),
        2,
      );
      assert.equal(
        await fleet.evaluate(() =>
          document.activeElement
            ?.closest("[data-field]")
            ?.getAttribute("data-field"),
        ),
        "Fleet.vehicles[2].id",
      );
      await field("Fleet.vehicles[2].id").fill("c2");
      await field("Fleet.vehicles[2].value").fill("52000");
      await field("Fleet.vehicles[2].year").fill("2024");
      await field("Fleet.vehicles[2].mileage").fill("5000");
      assert.equal(
        await list("vehicles").locator(".wz-count").innerText(),
        "2",
      );
      // a third row is added and removed again
      await list("vehicles").locator('> [data-action="add"]').click();
      await list("vehicles")
        .locator(".wz-row[data-item]")
        .nth(2)
        .locator('[data-action="remove"]')
        .click();
      assert.equal(
        await list("vehicles").locator(".wz-row[data-item]").count(),
        2,
      );
      assert.deepEqual(
        await fleet.evaluate(
          () => window.dmnWizard.wizard.values.Fleet.vehicles,
        ),
        [
          {
            id: "c1",
            kind: "car",
            value: "18000",
            year: "2021",
            mileage: "30000",
            garaged: true,
          },
          {
            id: "c2",
            kind: "car",
            value: "52000",
            year: "2024",
            mileage: "5000",
            garaged: true,
          },
        ],
      );
    },
  );

  await step(
    "fleet: two drivers as cards, one claim in a list inside a driver, reorder with button and keyboard",
    async () => {
      await list("drivers").locator('[data-action="add"]').click();
      assert.equal(await list("drivers").getAttribute("data-mode"), "cards");
      await fleet.keyboard.type("Ben");
      assert.equal(
        await list("drivers").locator(".wz-item-title").first().innerText(),
        "Ben",
        "the title of the card follows the name",
      );
      await field("Fleet.drivers[1].birth date").fill("2003-11-02");
      await field("Fleet.drivers[1].licence date").fill("2022-06-01");
      assert.equal(
        await field("Fleet.drivers[1].birth date").getAttribute("type"),
        "date",
      );
      await field("Fleet.drivers[1].points").fill("99");
      assert.match(
        await fleet
          .locator('[data-field="Fleet.drivers[1].points"] .wz-field-help')
          .innerText(),
        /From 0 to 12/,
      );
      // the claim: a list inside the driver, as rows on a wide screen
      const claims = fleet.locator('[data-list="Fleet.drivers[1].claims"]');
      assert.equal(
        await claims.locator(".wz-empty-text").innerText(),
        "No claims yet",
      );
      await claims.locator('[data-action="add"]').click();
      assert.equal(await claims.getAttribute("data-mode"), "rows");
      await field("Fleet.drivers[1].claims[1].date").fill("2025-08-10");
      await field("Fleet.drivers[1].claims[1].amount").fill("4000");
      await pick("Fleet.drivers[1].claims[1].at fault", true);
      await shot(fleet, "fleet-step-driver-open-1280");
      await list("drivers").locator('[data-action="done"]').click();
      assert.equal(await list("drivers").locator(".wz-item-body").count(), 0);
      assert.match(
        nb(await list("drivers").locator(".wz-item").first().innerText()),
        /Ben[\s\S]*birth date 2 Nov 2003 · licence date 1 Jun 2022 · points 99 · 1 claim/,
      );
      // second driver
      await list("drivers").locator('> [data-action="add"]').click();
      await fleet.keyboard.type("Anna");
      await field("Fleet.drivers[2].birth date").fill("1980-05-20");
      await field("Fleet.drivers[2].licence date").fill("1999-01-10");
      await field("Fleet.drivers[2].points").fill("0");
      // move Anna up with the button, then down and up again with Alt+Arrow
      await list("drivers").locator('[data-action="up"]').click();
      assert.deepEqual(
        await fleet.evaluate(() =>
          window.dmnWizard.wizard.values.Fleet.drivers.map((d) => d.name),
        ),
        ["Anna", "Ben"],
      );
      assert.ok(
        await list("drivers").locator('[data-action="up"]').isDisabled(),
      );
      await field("Fleet.drivers[1].name").focus();
      await fleet.keyboard.press("Alt+ArrowDown");
      assert.deepEqual(
        await fleet.evaluate(() =>
          window.dmnWizard.wizard.values.Fleet.drivers.map((d) => d.name),
        ),
        ["Ben", "Anna"],
      );
      assert.equal(
        await fleet.evaluate(() =>
          document.activeElement
            ?.closest("[data-field]")
            ?.getAttribute("data-field"),
        ),
        "Fleet.drivers[2].name",
      );
      await fleet.keyboard.press("Alt+ArrowUp");
      assert.deepEqual(
        await fleet.evaluate(() =>
          window.dmnWizard.wizard.values.Fleet.drivers.map((d) => d.name),
        ),
        ["Anna", "Ben"],
      );
      await list("drivers").locator('[data-action="done"]').click();
      assert.deepEqual(
        await list("drivers").locator(".wz-item-title").allInnerTexts(),
        ["Anna", "Ben"],
      );
    },
  );

  await step(
    "fleet: an engine message opens the item and shows at the field, found by its path",
    async () => {
      await fleet.locator('[data-action="next"]').click();
      assert.equal(
        await fleet.locator(".wz-step").getAttribute("data-step"),
        "Fleet",
      );
      const error = fleet.locator(
        '[data-field="Fleet.drivers[2].points"] .wz-field-error',
      );
      assert.equal(
        await error.innerText(),
        'The value 99 is not allowed for "Points". Allowed values: [0..12].',
      );
      assert.equal(
        await fleet.evaluate(() =>
          document.activeElement
            ?.closest("[data-field]")
            ?.getAttribute("data-field"),
        ),
        "Fleet.drivers[2].points",
      );
      assert.equal(
        await fleet.evaluate(() =>
          document.activeElement?.getAttribute("aria-invalid"),
        ),
        "true",
      );
      await shot(fleet, "fleet-step-error-1280");
      // closed again: the card says that something inside needs a look
      await list("drivers").locator('[data-action="done"]').click();
      assert.ok(
        await list("drivers")
          .locator(".wz-item")
          .nth(1)
          .locator(".wz-item-flag")
          .isVisible(),
      );
      assert.match(
        await fleet.locator(".wz-alert").innerText(),
        /Check the marked fields first/,
      );
      await list("drivers").locator(".wz-item-toggle").nth(1).click();
      await field("Fleet.drivers[2].points").fill("3");
      assert.ok(await error.isHidden());
      await list("drivers").locator('[data-action="done"]').click();
      await shot(fleet, "fleet-step-filled-1280");
      await fleet.locator('[data-action="next"]').click();
      assert.equal(
        await fleet.locator(".wz-step").getAttribute("data-step"),
        "Policy",
      );
    },
  );

  await step(
    "fleet: fields by type, the answers of the earlier step in its tab, Back and tabs that are links",
    async () => {
      // the tab of a step that is done shows what was entered
      assert.equal(
        nb(
          await fleet.locator(".wz-tabs button.wz-tab.is-done").innerText(),
        ).replace(/\s*\n\s*/g, " | "),
        "Step 1 | Fleet | 2 vehicles · 2 drivers",
      );
      assert.equal(
        await field("Policy.start date").getAttribute("type"),
        "date",
      );
      assert.equal(
        await field("Policy.months").getAttribute("inputmode"),
        "decimal",
      );
      assert.deepEqual(
        await fleet
          .locator('[data-field="Policy.cover"] .wz-radio-row')
          .allInnerTexts(),
        ["third party", "comprehensive"],
      );
      await field("Policy.start date").fill("2026-03-01");
      await field("Policy.months").fill("18");
      await fleet
        .locator('[data-field="Policy.cover"] .wz-radio-row')
        .nth(1)
        .click();
      await field("Policy.excess").fill("500");
      await field("Policy.region").fill("city");
      await shot(fleet, "fleet-step-policy-1280");
      // back to the first step by its name in the progress, and forward again: nothing is lost
      await fleet.locator('.wz-tabs [data-goto="0"]').click();
      assert.equal(
        await fleet.locator(".wz-step").getAttribute("data-step"),
        "Fleet",
      );
      assert.equal(
        await list("vehicles").locator(".wz-row[data-item]").count(),
        2,
      );
      await fleet.locator('[data-action="next"]').click();
      assert.equal(await field("Policy.months").inputValue(), "18");
      await fleet.locator('[data-action="next"]').click();
      await field("Company.name").fill("Nordic Haulage & Sons");
      await field("Company.founded").fill("1998-06-15");
      await field("Company.sector").fill("logistics");
      assert.equal(
        await fleet.locator(".wz-tabs button.wz-tab.is-done").count(),
        2,
      );
      assert.match(
        nb(
          await fleet
            .locator(".wz-tabs button.wz-tab.is-done .wz-tab-sub")
            .nth(1)
            .innerText(),
        ),
        /1 Mar 2026 · 18 · comprehensive · 500 · city/,
      );
      await fleet.locator('[data-action="next"]').click();
      assert.equal(await fleet.locator(".wz-result").count(), 1);
    },
  );

  let fleetDecision = "";
  await step(
    "fleet: the result has the answer first and the same values as the engine",
    async () => {
      // The engine with typed values (numbers as numbers), not through the form: the page must say the same.
      const typed = {
        Fleet: {
          vehicles: fleetCases[1].inputs.Fleet.vehicles,
          drivers: [
            fleetCases[0].inputs.Fleet.drivers[0],
            {
              name: "Ben",
              "birth date": "2003-11-02",
              "licence date": "2022-06-01",
              points: 3,
              claims: [{ date: "2025-08-10", amount: 4000, "at fault": true }],
            },
          ],
        },
        Policy: fleetCases[0].inputs.Policy,
        Company: fleetCases[0].inputs.Company,
      };
      const engine = await fleet.evaluate((inputs) => {
        const model = DmnEngine.parseDmn(
          document.getElementById("wizard-data").textContent
            ? JSON.parse(document.getElementById("wizard-data").textContent)
                .dmnXml
            : "",
        ).model;
        const r = DmnEngine.createEngine(model).evaluate(
          inputs,
          "Quote summary",
        );
        return Object.fromEntries(
          Object.values(r.decisions).map((d) => [d.name, d.json]),
        );
      }, typed);
      assert.deepEqual(
        await fleet.evaluate(() =>
          Object.fromEntries(
            window.dmnWizard.wizard
              .result()
              .reasons.map((r) => [r.name, r.json]),
          ),
        ),
        engine,
      );
      fleetDecision = engine["Quote decision"];
      assert.ok(["Accept", "Refer", "Decline"].includes(fleetDecision));
      assert.equal(
        await fleet.locator(".wz-result").getAttribute("data-result"),
        fleetDecision,
      );
      assert.equal(
        await fleet.locator(".wz-result .wz-title").innerText(),
        "Nordic Haulage & Sons fleet quote",
      );
      assert.equal(
        await fleet
          .locator(".wz-stat-main")
          .innerText()
          .then((t) => t.replace(/\s*\n\s*/g, ": ")),
        `Decision: ${fleetDecision}`,
      );
      assert.match(await fleet.locator(".wz-result").innerText(), /PROPOSED/);
      const summary = engine["Quote summary"];
      const more = nb(await fleet.locator(".wz-outcome-more").innerText());
      assert.ok(
        more.includes(summary.line) &&
          more.includes(summary.reasons) &&
          more.includes(summary["start day"]),
      );
      assert.match(more, /First due\s+1 Mar 2026\s+Last due\s+1 Aug 2027/);
      // one line for each decision behind the answer, with its value
      const lines = Object.fromEntries(
        await fleet
          .locator(".wz-reason")
          .evaluateAll((els) =>
            els.map((e) => [
              e.getAttribute("data-decision"),
              e.querySelector(".wz-pill").textContent.replace(/ /g, " "),
            ]),
          ),
      );
      const money = (n) =>
        n
          .toFixed(2)
          .replace(/^\d{5,}/, (whole) =>
            whole.replace(/\B(?=(\d{3})+(?!\d))/g, " "),
          );
      assert.equal(lines["Gross premium"], money(engine["Gross premium"]));
      assert.equal(
        lines["Worst driver score"],
        String(engine["Worst driver score"]),
      );
      assert.equal(lines["Quote decision"], fleetDecision);
      assert.equal(lines["Payment schedule"], "18 rows");
      assert.equal(lines["Vehicle premiums"], "2 rows");
      assert.equal(
        lines["Referral reasons"],
        `${engine["Referral reasons"].length} value${engine["Referral reasons"].length === 1 ? "" : "s"}`,
      );
      assert.ok(
        !("Quote summary" in lines),
        "the answer is not repeated under Why",
      );
    },
  );

  await step(
    'fleet: the result page is short; details open on click; long tables have "Show all"',
    async () => {
      const height = await fleet.evaluate(
        () => document.documentElement.scrollHeight,
      );
      assert.ok(height < 1700, `the result page is ${height}px high`);
      assert.equal(
        await fleet
          .locator('.wz-reason .wz-disclosure-button[aria-expanded="true"]')
          .count(),
        0,
        "the decisions are closed at first",
      );
      assert.ok(
        await fleet.locator(".wz-summary").isHidden(),
        "the inputs are closed at first",
      );
      // the record actions are on the screen without scrolling
      assert.ok(
        await fleet.locator('.wz-result-bar [data-action="copy"]').isVisible(),
      );
      const bar = await fleet.locator(".wz-result-bar").boundingBox();
      assert.ok(
        bar.y + bar.height <= 900 + 1,
        "the bar with the record actions is inside the window",
      );
      await shot(fleet, "fleet-result-1280");
      await shot(fleet, "fleet-result-first-view-1280", false);
      const schedule = fleet.locator('[data-decision="Payment schedule"]');
      await schedule.locator(".wz-disclosure-button").focus();
      await fleet.keyboard.press("Enter");
      assert.equal(await schedule.locator("tbody tr").count(), 8);
      assert.match(
        nb(await schedule.locator("tbody tr").first().innerText()),
        /1\s+1 Mar 2026\s+\d[\d ]*\.\d\d$/,
      );
      await schedule.locator(".wz-v-more").click();
      assert.equal(await schedule.locator("tbody tr").count(), 18);
      await schedule.locator(".wz-v-more").click();
      assert.equal(await schedule.locator("tbody tr").count(), 8);
      await fleet
        .locator('[data-decision="Quote decision"] .wz-disclosure-button')
        .click();
      assert.match(
        await fleet.locator('[data-decision="Quote decision"]').innerText(),
        /Rule \d/,
      );
      await fleet
        .locator('[data-decision="Vehicle premiums"] .wz-disclosure-button')
        .click();
      assert.match(
        nb(
          await fleet.locator('[data-decision="Vehicle premiums"]').innerText(),
        ),
        /c1\s+car\s+0\.027/,
      );
      await fleet
        .locator(".wz-inputs-disclosure > .wz-disclosure-button")
        .click();
      assert.deepEqual(
        await fleet
          .locator(".wz-summary-head")
          .allInnerTexts()
          .then((l) => l.map((t) => t.replace(/\s*\n\s*/g, " | "))),
        ["Fleet | Change", "Policy | Change", "Company | Change"],
      );
      assert.match(
        nb(await fleet.locator(".wz-summary").innerText()),
        /c1\s+car\s+18 000\s+2021\s+30 000\s+Yes[\s\S]*Ben\s+2 Nov 2003[\s\S]*10 Aug 2025\s+4000\s+Yes/,
      );
      await shot(fleet, "fleet-result-open-1280");
    },
  );

  await step(
    "fleet: the record has Markdown tables for lists and no FEEL text",
    async () => {
      const [download] = await Promise.all([
        fleet.waitForEvent("download"),
        fleet.locator('[data-action="download"]').click(),
      ]);
      const path = resolve(out, "record-fleet.md");
      await download.saveAs(path);
      const record = readFileSync(path, "utf8");
      for (const t of [
        "**Status: Proposed.**",
        "**Nordic Haulage & Sons fleet quote** (Quote summary)",
        `- Decision: ${fleetDecision}`,
        `- Quote decision: **${fleetDecision}**`,
        "### Payment schedule",
        "| # | Month | Due | Amount |",
        "| 18 | 18 | 2027-08-01 |",
        "**Vehicles**",
        "| 1 | c1 | car | 18000 | 2021 | 30000 | Yes |",
        "| 2 | Ben | 2003-11-02 | 2022-06-01 | 3 | 1 row |",
        "**Drivers, Claims of row 2**",
      ])
        assert.ok(record.includes(t), `the fleet record has no "${t}"`);
      assert.doesNotMatch(record, /\{\s*\w[\w ]*:|\[\{/);
    },
  );

  await step(
    "fleet: Change goes to the step and back to the result; example values from the host fill the form",
    async () => {
      await fleet.locator('.wz-summary [data-edit="1"]').click();
      assert.equal(
        await fleet.locator(".wz-step").getAttribute("data-step"),
        "Policy",
      );
      await fleet.locator('[data-action="next"]').click();
      await fleet.locator('[data-action="next"]').click();
      assert.equal(
        await fleet.locator(".wz-result").getAttribute("data-result"),
        fleetDecision,
      );
      await fleet.locator('[data-action="restart"]').click();
      assert.equal(await fleet.locator(".wz-start").count(), 1);
      // the host (the workbench) hands in the selected test case
      await fleet.evaluate(
        (c) => window.dmnWizard.setExample({ name: c.name, values: c.inputs }),
        fleetCases[0],
      );
      assert.equal(
        await fleet.locator('.wz-start [data-action="example"]').innerText(),
        "Use example values",
      );
      await shot(fleet, "fleet-start-with-example-1280");
      await fleet.locator('.wz-start [data-action="example"]').click();
      assert.equal(
        await fleet.locator(".wz-step").getAttribute("data-step"),
        "Fleet",
      );
      assert.match(
        await fleet.locator(".wz-notice").innerText(),
        /Example values are filled in/,
      );
      assert.equal(
        await list("vehicles").locator(".wz-row[data-item]").count(),
        6,
      );
      assert.equal(await list("drivers").locator(".wz-item").count(), 3);
      await shot(fleet, "fleet-step-example-1280");
      for (let i = 0; i < 3; i++)
        await fleet.locator('[data-action="next"]').click();
      assert.equal(
        await fleet.locator(".wz-result").getAttribute("data-result"),
        fleetCases[0].expect["Quote decision"],
      );
      assert.equal(
        await fleet.evaluate(
          () =>
            window.dmnWizard.wizard
              .result()
              .reasons.find((r) => r.name === "Gross premium").json,
        ),
        fleetCases[0].expect["Gross premium"],
      );
    },
  );

  await step(
    "fleet: 30 vehicles stay usable, as rows on a wide screen",
    async () => {
      await fleet.evaluate(() => {
        const w = window.dmnWizard.wizard;
        w.setValue(
          "Fleet",
          ["vehicles"],
          Array.from({ length: 30 }, (_, i) => ({
            id: `v${i + 1}`,
            kind: ["car", "van", "truck"][i % 3],
            value: 20000 + i * 1000,
            year: 2010 + (i % 15),
            mileage: i * 4000,
            garaged: i % 2 === 0,
          })),
        );
        w.goTo(0);
      });
      assert.equal(
        await list("vehicles").locator(".wz-row[data-item]").count(),
        30,
      );
      assert.equal(
        await list("vehicles").locator(".wz-count").innerText(),
        "30",
      );
      assert.equal(
        await list("vehicles").locator('[data-action="add"]').count(),
        2,
        "Add is at the top and at the end of a long list",
      );
      await noOverflow(fleet, 1280);
      await shot(fleet, "fleet-30-vehicles-1280");
    },
  );

  await step(
    "fleet: a long list has a search box, and a row moves with the mouse",
    async () => {
      const vehicles = list("vehicles");
      const ids = () =>
        fleet.evaluate(() =>
          window.dmnWizard.wizard
            .getValue("Fleet", ["vehicles"])
            .map((v) => v.id),
        );
      const search = vehicles.locator("[data-list-search]");
      assert.equal(
        await search.count(),
        1,
        "a list with 30 rows has a search box",
      );
      assert.equal(
        await list("drivers").locator("[data-list-search]").count(),
        0,
        "a list with 3 items has no search box",
      );
      await search.fill("truck");
      assert.equal(
        await vehicles.locator(".wz-row[data-item]:visible").count(),
        10,
      );
      assert.equal(
        await vehicles.locator(".wz-search-status").innerText(),
        "10 of 30",
      );
      await shot(fleet, "fleet-search-1280");
      await search.fill("no such vehicle");
      assert.equal(
        await vehicles.locator(".wz-row[data-item]:visible").count(),
        0,
      );
      assert.equal(
        await vehicles.locator(".wz-search-status").innerText(),
        "Nothing matches.",
      );
      await search.fill("");
      assert.equal(
        await vehicles.locator(".wz-row[data-item]:visible").count(),
        30,
      );
      assert.equal(
        await vehicles.locator(".wz-search-status").isVisible(),
        false,
      );

      // drag the number of row 1 to under row 3
      const drag = async (handle, target, where) => {
        await target.scrollIntoViewIfNeeded();
        await handle.scrollIntoViewIfNeeded();
        const a = await handle.boundingBox();
        const b = await target.boundingBox();
        await fleet.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
        await fleet.mouse.down();
        await fleet.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + 8, {
          steps: 2,
        });
        await fleet.mouse.move(b.x + 20, b.y + b.height * where, { steps: 6 });
      };
      const rows = vehicles.locator(".wz-row[data-item]");
      assert.equal(
        await rows.nth(0).locator("[data-drag]").getAttribute("title"),
        "Drag to move",
      );
      await drag(rows.nth(0).locator("[data-drag]"), rows.nth(2), 0.8);
      assert.equal(await vehicles.locator(".wz-dragging").count(), 1);
      assert.equal(
        await rows
          .nth(2)
          .evaluate((el) => el.classList.contains("wz-drop-after")),
        true,
        "a line shows where the row lands",
      );
      await shot(fleet, "fleet-drag-row-1280", false);
      await fleet.mouse.up();
      assert.deepEqual((await ids()).slice(0, 4), ["v2", "v3", "v1", "v4"]);
      // and back up, to the first place
      await drag(rows.nth(2).locator("[data-drag]"), rows.nth(0), 0.2);
      await fleet.mouse.up();
      assert.deepEqual((await ids()).slice(0, 4), ["v1", "v2", "v3", "v4"]);
      // a click on the number moves nothing
      await rows.nth(1).locator("[data-drag]").click();
      assert.deepEqual((await ids()).slice(0, 3), ["v1", "v2", "v3"]);
      // Escape of the drag: a cancelled pointer moves nothing; the search turns the drag off
      await search.fill("v1");
      await drag(rows.nth(0).locator("[data-drag]"), rows.nth(9), 0.8);
      await fleet.mouse.up();
      assert.deepEqual(
        (await ids()).slice(0, 3),
        ["v1", "v2", "v3"],
        "no drag while the search hides rows",
      );
      await search.fill("");

      // items as cards: the number is the handle too, and the drag does not open the item
      const drivers = list("drivers");
      const names = () =>
        fleet.evaluate(() =>
          window.dmnWizard.wizard
            .getValue("Fleet", ["drivers"])
            .map((d) => d.name),
        );
      const before = await names();
      const cards = drivers.locator(":scope > .wz-items > .wz-item");
      await drag(cards.nth(0).locator(".wz-item-no"), cards.nth(2), 0.8);
      await fleet.mouse.up();
      assert.deepEqual(await names(), [before[1], before[2], before[0]]);
      assert.equal(
        await drivers.locator(".wz-item.is-open").count(),
        0,
        "the drag did not open the item",
      );
      await cards.nth(0).locator(".wz-item-toggle").click();
      assert.equal(
        await drivers.locator(".wz-item.is-open").count(),
        1,
        "a click opens the item as before",
      );
    },
  );
  await fleetContext.close();

  // ------------------------------------------------------------------ the built-in words in another language
  for (const [language, words] of Object.entries({
    da: {
      start: "Brug eksempelværdier",
      next: "Næste",
      add: /^Tilføj /,
      result: "Vis resultat",
      proposed: "Foreslået",
      search: "Søg…",
    },
    sv: {
      start: "Använd exempelvärden",
      next: "Nästa",
      add: /^Lägg till /,
      result: "Visa resultat",
      proposed: "Föreslaget",
      search: "Sök…",
    },
    nb: {
      start: "Bruk eksempelverdier",
      next: "Neste",
      add: /^Legg til /,
      result: "Vis resultat",
      proposed: "Foreslått",
      search: "Søk…",
    },
    de: {
      start: "Beispielwerte verwenden",
      next: "Weiter",
      add: / hinzufügen$/,
      result: "Ergebnis anzeigen",
      proposed: "Vorschlag",
      search: "Suchen…",
    },
  })) {
    await step(
      `language ${language}: the built-in words of the wizard`,
      async () => {
        mkdirSync(resolve(out, language), { recursive: true });
        writeFileSync(
          resolve(out, language, "fleet-insurance.dmn"),
          text("fleet-insurance.dmn"),
        );
        writeFileSync(
          resolve(out, language, "fleet-insurance.wizard.yaml"),
          `${text("fleet-insurance.wizard.yaml").replace(/^  (start|showResult): .*\n/gm, "")}\nlanguage: ${language}\n`,
        );
        const url = await build(
          {
            sidecarPath: resolve(out, language, "fleet-insurance.wizard.yaml"),
          },
          `fleet-${language}.html`,
        );
        const ctx = await browser.newContext({
          viewport: { width: 1280, height: 900 },
        });
        const p = await ctx.newPage();
        watch(p, `fleet-${language}`);
        await p.goto(url);
        assert.equal(await p.locator(".wz").getAttribute("lang"), language);
        await p.evaluate(
          (c) =>
            window.dmnWizard.setExample({ name: c.name, values: c.inputs }),
          fleetCases[0],
        );
        assert.equal(
          (
            await p.locator('.wz-start [data-action="example"]').innerText()
          ).trim(),
          words.start,
        );
        await p.locator('.wz-start [data-action="example"]').click();
        assert.equal(
          (await p.locator('[data-action="next"]').innerText()).trim(),
          words.next,
        );
        await p.evaluate(() => {
          const w = window.dmnWizard.wizard;
          w.setValue(
            "Fleet",
            ["vehicles"],
            Array.from({ length: 12 }, (_, i) => ({
              id: `v${i + 1}`,
              kind: ["car", "van", "truck"][i % 3],
              value: 20000 + i * 1000,
              year: 2010 + i,
              mileage: i * 4000,
              garaged: i % 2 === 0,
            })),
          );
          w.goTo(2);
        });
        const vehicles = p.locator('[data-list="Fleet.vehicles"]');
        assert.match(
          (
            await vehicles.locator('[data-action="add"]').first().innerText()
          ).trim(),
          words.add,
        );
        assert.equal(
          await vehicles
            .locator("[data-list-search]")
            .getAttribute("placeholder"),
          words.search,
        );
        await shot(p, `fleet-${language}-step-1280`);
        assert.equal(
          (await p.locator('[data-action="next"]').innerText()).trim(),
          words.result,
        );
        await p.locator('[data-action="next"]').click();
        assert.equal(
          (await p.locator(".wz-proposed").textContent()).trim(),
          words.proposed,
        );
        await shot(p, `fleet-${language}-result-1280`);
        await ctx.close();
      },
    );
  }

  // ------------------------------------------------------------------ fleet with a sidecar, three widths
  for (const width of [1280, 768, 360]) {
    const ctx = await browser.newContext({
      viewport: { width, height: width === 360 ? 740 : 900 },
      deviceScaleFactor: width === 360 ? 2 : 1,
    });
    const p = await ctx.newPage();
    watch(p, `fleet-sidecar-${width}`);
    await p.goto(fleetSidecarUrl);
    const data = (path) => p.locator(`[data-field="${path}"]`);
    await step(
      `fleet with a sidecar, ${width}px: first screen, required fields, labels and units`,
      async () => {
        assert.match(
          await p.locator(".wz-lead").innerText(),
          /^Enter the fleet, the policy and the company/,
        );
        assert.equal(
          await p.locator('[data-action="start"]').innerText(),
          "Start the quote",
        );
        assert.deepEqual(await p.locator(".wz-plan-title").allInnerTexts(), [
          "The company",
          "The policy",
          "The fleet",
          "Result",
        ]);
        await noOverflow(p, width);
        await shot(p, `fleet-sidecar-start-${width}`);
        await p.locator('[data-action="start"]').click();
        // a required field that is empty stops the step, with a plain message
        await p.locator('[data-action="next"]').click();
        assert.equal(
          await data("Company.name").locator(".wz-field-error").innerText(),
          "Fill in this field.",
        );
        assert.equal(
          await p.evaluate(() =>
            document.activeElement
              ?.closest("[data-field]")
              ?.getAttribute("data-field"),
          ),
          "Company.name",
        );
        await p.keyboard.type("Nordic");
        assert.ok(
          await data("Company.name").locator(".wz-field-error").isHidden(),
        );
        await noOverflow(p, width);
        await p.evaluate(
          (c) =>
            window.dmnWizard.setExample({ name: c.name, values: c.inputs }),
          fleetCases[0],
        );
        await p.locator('[data-action="example"]').click();
        assert.equal(
          await data("Company.name").locator("input").inputValue(),
          "Nordic Haulage & Sons",
        );
        await p.locator('[data-action="next"]').click();
        await p.locator('[data-action="example"]').click();
        assert.equal(
          await data("Policy.months").locator(".wz-unit").innerText(),
          "months",
        );
        // the example shows the cover as segments, in the section "Cover"
        assert.deepEqual(
          await data("Policy.cover").locator(".wz-seg-option").allInnerTexts(),
          ["Third party only", "Comprehensive"],
        );
        assert.deepEqual(
          await p
            .locator(".wz-step [data-section]")
            .evaluateAll((els) => els.map((el) => el.dataset.section)),
          ["Dates", "Cover"],
        );
        await noOverflow(p, width);
        await shot(p, `fleet-sidecar-policy-${width}`);
        await p.locator('[data-action="next"]').click();
      },
    );
    await step(
      `fleet with a sidecar, ${width}px: lists with item labels; a list inside an item stays readable`,
      async () => {
        await p.locator('[data-action="example"]').click();
        const vehicles = p.locator('[data-list="Fleet.vehicles"]');
        const drivers = p.locator('[data-list="Fleet.drivers"]');
        assert.equal(
          await vehicles.getAttribute("data-mode"),
          width >= 1280 ? "rows" : "cards",
        );
        if (width < 1280) {
          assert.deepEqual(
            (await vehicles.locator(".wz-item-title").allInnerTexts()).slice(
              0,
              2,
            ),
            ["t1 · truck", "t2 · truck"],
          );
          assert.match(
            nb(await vehicles.locator(".wz-item-summary").first().innerText()),
            /value 95 000 EUR · year 2015 · mileage 180 000 km · garaged/,
          );
          // open one vehicle: its fields, and the tools to move, copy and remove it
          await vehicles.locator(".wz-item-toggle").first().click();
          assert.equal(
            await vehicles.locator(".wz-item-body .wz-field").count(),
            6,
          );
          assert.equal(
            await vehicles.locator(".wz-item-tools .wz-icon-btn").count(),
            4,
          );
          await noOverflow(p, width);
          await vehicles.locator('[data-action="done"]').click();
        }
        await drivers.locator(".wz-item-toggle").nth(1).click();
        const claims = p.locator('[data-list="Fleet.drivers[2].claims"]');
        assert.equal(
          await claims.getAttribute("data-mode"),
          width >= 768 ? "rows" : "cards",
        );
        if (width < 768) {
          assert.match(
            nb(await claims.locator(".wz-item").first().innerText()),
            /10 Aug 2025 · 4000 EUR\s+at fault/,
          );
          await claims.locator(".wz-item-toggle").first().click();
          assert.equal(
            await claims.locator(".wz-item-body .wz-field").count(),
            3,
          );
        }
        await noOverflow(p, width);
        // nothing inside the open driver is cut off
        const cut = await p.evaluate(
          () =>
            [
              ...document.querySelectorAll(
                ".wz-item.is-open :is(input, select, button, label)",
              ),
            ].filter(
              (el) =>
                el.getBoundingClientRect().right >
                  document.documentElement.clientWidth ||
                el.getBoundingClientRect().left < 0,
            ).length,
        );
        assert.equal(cut, 0);
        await shot(p, `fleet-sidecar-fleet-${width}`);
        await p.locator('[data-action="next"]').click();
      },
    );
    await step(
      `fleet with a sidecar, ${width}px: headline fields, tone, the chosen decisions in order, number formats`,
      async () => {
        const result = p.locator(".wz-result");
        assert.equal(await result.getAttribute("data-result"), "Decline");
        assert.ok(await p.locator(".wz-outcome-negative").isVisible());
        assert.match(
          await p.locator(".wz-next").innerText(),
          /cannot be insured/,
        );
        assert.deepEqual(
          await p
            .locator(".wz-stat")
            .allInnerTexts()
            .then((l) => l.map((t) => nb(t).replace(/\s*\n\s*/g, ": "))),
          [
            "Decision: Decline",
            "First due: 1 Mar 2026",
            "Last due: 1 Aug 2027",
          ],
        );
        assert.match(
          nb(await p.locator(".wz-outcome-more").innerText()),
          /Company age\s+27 years/,
        );
        assert.deepEqual(await p.locator(".wz-reason-label").allInnerTexts(), [
          "Decision",
          "Reasons to refer or decline",
          "Premium for the whole policy",
          "Premium for each vehicle",
          "Monthly payments",
          "Risk of each driver",
        ]);
        assert.equal(
          nb(
            await p
              .locator('[data-decision="Gross premium"] .wz-pill')
              .innerText(),
          ),
          "31 277.44 EUR",
        );
        await noOverflow(p, width);
        assert.ok(
          await p.locator('.wz-result-bar [data-action="copy"]').isVisible(),
        );
        const bar = await p.locator(".wz-result-bar").boundingBox();
        // One row of buttons with the fonts of Windows. With the wider system font of Linux (CI has no Inter),
        // the buttons need two rows at 768px. More than two rows is a fault.
        assert.ok(
          bar.y + bar.height <= p.viewportSize().height + 1 &&
            bar.height <= 132,
          `the bar is ${bar.height}px high`,
        );
        await shot(p, `fleet-sidecar-result-first-view-${width}`, false);
        await shot(p, `fleet-sidecar-result-${width}`);
        for (const b of await p
          .locator(".wz-reason > .wz-disclosure-button")
          .all())
          await b.click();
        assert.match(
          nb(await p.locator('[data-decision="Payment schedule"]').innerText()),
          /1 Mar 2026\s+(Amount\s+)?1737\.64 EUR/,
        );
        await p
          .locator(".wz-inputs-disclosure > .wz-disclosure-button")
          .click();
        await noOverflow(p, width);
        await shot(p, `fleet-sidecar-result-open-${width}`);
        await p.locator('[data-action="record-text"]').click();
        assert.match(
          await p.locator(".wz-record-text").inputValue(),
          /\| 1 \| 1 \| 2026-03-01 \| 1737\.64 EUR \|/,
        );
        await noOverflow(p, width);
      },
    );
    if (width === 360) {
      await step("fleet, 360px: 30 vehicles are 30 short lines", async () => {
        await p.evaluate(() => {
          const w = window.dmnWizard.wizard;
          w.setValue(
            "Fleet",
            ["vehicles"],
            Array.from({ length: 30 }, (_, i) => ({
              id: `v${i + 1}`,
              kind: ["car", "van", "truck"][i % 3],
              value: 20000 + i * 1000,
              year: 2010 + (i % 15),
              mileage: i * 4000,
              garaged: i % 2 === 0,
            })),
          );
          w.goTo(2);
        });
        const vehicles = p.locator('[data-list="Fleet.vehicles"]');
        assert.equal(await vehicles.locator(".wz-item").count(), 30);
        const heights = await vehicles
          .locator(".wz-item")
          .evaluateAll((els) =>
            els.map((e) => e.getBoundingClientRect().height),
          );
        assert.ok(
          Math.max(...heights) <= 84,
          `a closed item is ${Math.max(...heights)}px high`,
        );
        await noOverflow(p, 360);
        await shot(p, "fleet-sidecar-30-vehicles-360");
      });
    }
    await ctx.close();
  }

  // ------------------------------------------------------------------ a model with imports: EU bank workload placement
  {
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "eu-bank-placement");
    await p.goto(placementUrl);
    const flagship = placementCases.find((c) => c.name.startsWith("F01"));
    const expected = flagship.expect["Placement recommendation"];
    const toResult = async () => {
      for (let i = 0; i < 8 && !(await p.locator(".wz-result").count()); i++)
        await p.locator('[data-action="next"]').click();
      return p.locator(".wz-result").getAttribute("data-result");
    };
    const value = () =>
      p.evaluate(() => window.dmnWizard.wizard.result().value);
    await step(
      "eu bank placement: the model and its five imported models run offline from one file",
      async () => {
        await p.evaluate(
          (c) =>
            window.dmnWizard.setExample({ name: c.name, values: c.inputs }),
          flagship,
        );
        await p.locator('.wz-start [data-action="example"]').click();
        assert.equal(
          await p.locator(".wz-step").getAttribute("data-step"),
          "Workload",
        );
        assert.equal(await toResult(), "RECOMMENDED");
        const v = await value();
        assert.equal(v.topology, "HYBRID");
        assert.deepEqual(
          v.recommendedPlan.placements.map(
            (x) => `${x.componentId}:${x.patternId}`,
          ),
          expected.recommendedPlan.placements.map(
            (x) => `${x.componentId}:${x.patternId}`,
          ),
        );
        assert.deepEqual(
          v.recommendedPlan.serviceRecovery.map((x) => [
            x.achievedRtoMinutes,
            x.achievedRpoMinutes,
          ]),
          [
            [24, 0],
            [258, 60],
          ],
        );
        assert.equal(v.recommendedPlan.totalCostUnits, 27);
        assert.match(
          await p.locator(".wz-result").innerText(),
          /A placement is recommended/,
        );
        await shot(p, "eu-bank-placement-recommended-1280", false);
      },
    );
    await step(
      "eu bank placement: one platform only gives no feasible placement, and a finding says why",
      async () => {
        await p.evaluate(() => window.dmnWizard.wizard.goTo(0));
        await p
          .locator(".wz-radio-label", { hasText: /^One platform$/ })
          .click();
        assert.equal(
          await p.evaluate(() =>
            window.dmnWizard.wizard.getValue("Workload", ["placementMode"]),
          ),
          "SINGLE_PLATFORM",
        );
        assert.equal(await toResult(), "NO_FEASIBLE_PLACEMENT");
        const v = await value();
        assert.equal(v.recommendedPlan, null);
        assert.equal(v.provisionalPlan, null);
        assert.ok(
          v.findings.some((f) => f.code === "SINGLE_PLATFORM_CONSTRAINT"),
          JSON.stringify(v.findings.map((f) => f.code)),
        );
        assert.match(
          await p.locator(".wz-result").innerText(),
          /No placement meets the policy/,
        );
        await shot(p, "eu-bank-placement-one-platform-1280", false);
      },
    );
    await step(
      "eu bank placement, style columns: the step on the page is the wide column; a done step is a column with its answers and goes back",
      async () => {
        await p.evaluate(() => window.dmnWizard.wizard.goTo(2));
        const row = p.locator(".wz-cols-row");
        await row.waitFor();
        assert.equal(await row.locator(".wz-col-here .wz-step").count(), 1);
        assert.equal(await row.locator("button.wz-col.is-done").count(), 2);
        assert.ok(
          (await row
            .locator('button.wz-col.is-done[data-page="0"] .wz-col-answer')
            .count()) >= 2,
        );
        assert.equal(
          await row.locator(".wz-col.is-later").count(),
          3,
          "two steps to come and the result",
        );
        const card = await row.locator(".wz-col-here").boundingBox();
        assert.ok(card.width >= 600, `card ${card.width}`);
        assert.equal(await p.locator(".wz-tabs, .wz-sofar").count(), 0);
        await shot(p, "eu-bank-placement-columns-1280", false);
        // a narrower wizard folds the steps to come to thin bars first
        await p.setViewportSize({ width: 1000, height: 900 });
        await p.locator(".wz-col.is-later.is-thin").first().waitFor();
        await p.waitForTimeout(200);
        const narrowCard = await p.locator(".wz-col-here").boundingBox();
        assert.ok(
          narrowCard && narrowCard.width >= 600,
          JSON.stringify(narrowCard),
        );
        await noOverflow(p, 1000);
        await shot(p, "eu-bank-placement-columns-1000", false);
        await p.setViewportSize({ width: 1280, height: 900 });
        await p.locator('button.wz-col.is-done[data-page="0"]').click();
        assert.equal(
          await p.locator(".wz-step").getAttribute("data-step"),
          "Workload",
        );
      },
    );
    await step(
      "eu bank placement, document layout: rows and card up to 1120 px; a row has title, answers and Change in one line; a one-line text is next to a short field",
      async () => {
        await p.goto(placementDocUrl);
        await p.evaluate(
          (c) =>
            window.dmnWizard.setExample({ name: c.name, values: c.inputs }),
          flagship,
        );
        await p.locator('.wz-start [data-action="example"]').click();
        await p.evaluate(() => window.dmnWizard.wizard.goTo(1));
        const card = await p.locator(".wz-doc-here .wz-step").boundingBox();
        assert.ok(
          card.width > 1000 && card.width <= 1120,
          `card ${card.width}`,
        );
        const row = p.locator(
          '.wz-doc-step.is-done[data-page="0"] > .wz-doc-row',
        );
        const [label, sub, change] = await Promise.all(
          [".wz-row-label", ".wz-row-sub", ".wz-doc-change"].map((x) =>
            row.locator(x).boundingBox(),
          ),
        );
        assert.ok(
          Math.abs(label.y - sub.y) < 4 &&
            Math.abs(label.y - change.y) < 12 &&
            label.x < sub.x &&
            sub.x < change.x,
          JSON.stringify({ label, sub, change }),
        );
        // a step to come shows what it needs
        const later = p.locator(".wz-doc-step.is-later .wz-row-sub");
        assert.ok((await later.count()) >= 1);
        assert.ok((await later.first().innerText()).length > 10);
        await p.evaluate(() => window.dmnWizard.wizard.goTo(0));
        assert.equal(
          await p
            .locator(".wz")
            .evaluate((el) => el.classList.contains("wz-cols")),
          true,
        );
        const short = p.locator(".wz-doc-here .wz-fields > .wz-field-short");
        assert.ok(
          (await short.count()) >= 1,
          "the first step has a one-line text",
        );
        const half = await short
          .first()
          .evaluate(
            (el) =>
              el.getBoundingClientRect().width <
              el.parentElement.getBoundingClientRect().width * 0.6,
          );
        assert.ok(half, "a one-line text takes one of two columns");
        await shot(p, "eu-bank-placement-document-1280", false);
      },
    );
    for (const width of [586, 360]) {
      await step(
        `eu bank placement, document layout at ${width}px: the answers go under the title, no sideways scroll, and no narrow button`,
        async () => {
          await p.setViewportSize({ width, height: 800 });
          await p
            .locator(`.wz[data-w="${width < 480 ? "xs" : "s"}"]`)
            .waitFor();
          await p.evaluate(() => window.dmnWizard.wizard.goTo(2));
          await p.locator('.wz-doc-step.is-done[data-page="1"]').waitFor();
          const row = p.locator(
            '.wz-doc-step.is-done[data-page="0"] > .wz-doc-row',
          );
          const [label, sub] = await Promise.all(
            [".wz-row-label", ".wz-row-sub"].map((x) =>
              row.locator(x).boundingBox(),
            ),
          );
          assert.ok(
            sub.y >= label.y + label.height - 1,
            JSON.stringify({ label, sub }),
          );
          assert.equal(
            await p
              .locator(".wz")
              .evaluate((el) => el.classList.contains("wz-cols")),
            false,
            "one field in each row in a narrow card",
          );
          assert.equal(await p.locator(".wz-narrow-nav").count(), 0);
          await noOverflow(p, width);
          await shot(p, `eu-bank-placement-document-${width}`, false);
        },
      );
    }
    await ctx.close();
  }

  // ------------------------------------------------------------------ the worked examples at the widths of real places
  {
    // a phone, a SharePoint two-column section, a two-thirds column, a laptop, a large screen
    const widths = [360, 586, 792, 1170, 1440];
    const ctx = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const p = await ctx.newPage();
    watch(p, "widths");
    for (const [name, url] of [
      ["psd2", psd2Url],
      ["aws-recovery", recoveryUrl],
      ["eu-bank-placement", placementUrl],
    ]) {
      await step(
        `${name}: no sideways scroll at ${widths.join(", ")} px, and the width class follows the width of the wizard`,
        async () => {
          for (const width of widths) {
            await p.setViewportSize({ width, height: 900 });
            await p.goto(url);
            await p.locator(".wz-title").first().waitFor();
            const start = p.locator('.wz-start [data-action="start"]');
            if (await start.count()) await start.click();
            await p
              .locator(".wz-question, .wz-step, .wz-tiles-page")
              .first()
              .waitFor();
            assert.equal(
              await p.locator(".wz").getAttribute("data-w"),
              width >= 1080
                ? "l"
                : width >= 720
                  ? "m"
                  : width >= 480
                    ? "s"
                    : "xs",
            );
            await noOverflow(p, width);
            if (width === 360) await shot(p, `${name}-360`, false);
          }
        },
      );
    }
    await ctx.close();
  }

  // ------------------------------------------------------------------ scripts: external, in a host page that forbids inline scripts
  {
    // A web server that stands in for a SharePoint site: its pages forbid every inline script, and a frame from srcdoc takes that rule over.
    const { createServer } = await import("node:http");
    const site = resolve(out, "site");
    mkdirSync(site, { recursive: true });
    const types = {
      ".html": "text/html; charset=utf-8",
      ".js": "text/javascript; charset=utf-8",
    };
    const server = createServer((req, res) => {
      const name = decodeURIComponent(
        new URL(req.url, "http://x").pathname.slice(1),
      );
      try {
        if (!/^[\w.-]+$/.test(name)) throw new Error("bad name");
        const body = readFileSync(resolve(site, name));
        res.writeHead(200, {
          "Content-Type":
            types[name.slice(name.lastIndexOf("."))] ??
            "application/octet-stream",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": `default-src 'none'; script-src http://127.0.0.1:${server.address().port}; style-src 'unsafe-inline'; frame-src 'self'; connect-src 'self'`,
        });
        res.end(body);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    const origin = `http://127.0.0.1:${server.address().port}`;
    const external = await compileWizard({
      sidecarPath: resolve(out, "submit/loan-pre-approval.wizard.yaml"),
      outPath: resolve(site, "external.html"),
      scripts: "external",
      scriptBaseUrl: `${origin}/`,
    });
    assert.ok(external.ok, JSON.stringify(external.problems));
    const inline = await compileWizard({
      sidecarPath: resolve(out, "submit/loan-pre-approval.wizard.yaml"),
      outPath: resolve(site, "inline.html"),
    });
    assert.ok(inline.ok);
    const relative = await compileWizard({
      sidecarPath: resolve(out, "submit/loan-pre-approval.wizard.yaml"),
      outPath: resolve(site, "relative.html"),
      scripts: "external",
    });
    assert.ok(relative.ok);
    // The host page has no inline script either: its script is a file of the site.
    writeFileSync(
      resolve(site, "host.js"),
      `const frame = document.getElementById('frame');
window.got = [];
window.addEventListener('message', (e) => {
  if (e.source !== frame.contentWindow) return;
  window.got.push(e.data);
  e.source.postMessage({ type: 'dmn-wizard:submitted', id: e.data.id, ok: true }, '*');
});
fetch(new URLSearchParams(location.search).get('file')).then((r) => r.text()).then((html) => { frame.srcdoc = html; });`,
    );
    writeFileSync(
      resolve(site, "host.html"),
      '<!doctype html><meta charset="utf-8"><title>Host</title><style>html,body{margin:0;height:100%}iframe{border:0;width:100%;height:100%}</style><iframe id="frame" sandbox="allow-scripts" title="Wizard"></iframe><script src="host.js"></script>',
    );
    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 900 },
    });
    const siteErrors = [];
    const open = async (address) => {
      const page = await ctx.newPage();
      page.on(
        "console",
        (m) => m.type() === "error" && siteErrors.push(m.text()),
      );
      page.on("pageerror", (e) => siteErrors.push(e.message));
      await page.goto(address);
      return page;
    };
    try {
      await step(
        "scripts external: the wizard runs in a sandboxed srcdoc frame of a page that forbids inline scripts, and Submit works",
        async () => {
          const page = await open(`${origin}/host.html?file=external.html`);
          const f = page.frameLocator("#frame");
          await f.locator('[data-action="start"]').click();
          await f.locator(".wz-input").nth(0).fill("180000");
          await f.locator('[data-action="next"]').click();
          await f.locator('.wz-step[data-step="Applicant"]').waitFor();
          await f.locator('[data-action="next"]').click();
          await f.locator(".wz-result").waitFor();
          await f.locator('[data-action="submit"]').click();
          await f
            .locator('[data-action="submit"][data-state="done"]')
            .waitFor();
          assert.equal((await page.evaluate(() => window.got)).length, 1);
          assert.deepEqual(siteErrors, []);
          await shot(page, "external-scripts-in-strict-host-1280", false);
          await page.close();
        },
      );
      await step(
        "scripts inline: the same host page blocks the wizard (this is why the option is there)",
        async () => {
          const page = await open(`${origin}/host.html?file=inline.html`);
          await page.waitForFunction(
            () => document.getElementById("frame").srcdoc.length > 0,
          );
          await page.waitForTimeout(500);
          assert.equal(
            await page
              .frameLocator("#frame")
              .locator('[data-action="start"]')
              .count(),
            0,
          );
          assert.ok(
            siteErrors.some((e) => /Content Security Policy/i.test(e)),
            siteErrors.join("\n"),
          );
          siteErrors.length = 0;
          await page.close();
        },
      );
      await step(
        "scripts external without an address: the file runs from a web server, next to its scripts",
        async () => {
          const page = await open(`${origin}/relative.html`);
          await page.locator('[data-action="start"]').click();
          await page.locator(".wz-step").waitFor();
          assert.deepEqual(siteErrors, []);
          await page.close();
        },
      );
    } finally {
      await ctx.close();
      server.close();
    }
  }

  assert.deepEqual(
    errors,
    [],
    "console errors, page errors or network requests",
  );
  console.log(
    `\nBrowser test passed: ${steps.length} steps, ${shots} screenshots in ${out}`,
  );
} catch (e) {
  console.error(`\nBrowser test FAILED after ${steps.length} steps.`);
  console.error(e);
  if (errors.length) console.error("Console:", errors);
  process.exitCode = 1;
} finally {
  await browser.close();
}
