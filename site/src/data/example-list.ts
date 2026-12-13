// The worked examples of the folder examples/: the three full models, and the small model of the course
// (`starter`). The numbers and the files come from scripts/pack-examples.mjs.
import examplesData from './examples.json';
import courseCover from '../assets/course/cover.png';
import examplePsd2 from '../assets/shots/example-psd2.png';
import examplePsd2Wizard from '../assets/shots/example-psd2-wizard.png';
import exampleDr from '../assets/shots/example-dr.png';
import exampleDrWizard from '../assets/shots/example-dr-wizard.png';
import examplePlacement from '../assets/shots/example-placement.png';
import examplePlacementWizard from '../assets/shots/example-placement-wizard.png';

export { examplesData };

/** The small example of the course "A room for seven". The page Examples shows it first, with a link to the course. */
export const starter = {
  id: 'workshop-booking',
  name: 'Workshop booking',
  data: examplesData.examples['workshop-booking'],
  field: 'Start here · a small model to learn with',
  title: 'Which room fits seven people?',
  text: 'Book a room for a workshop, and find how early the host must arrive. Three small models show the map, all seven hit policies, boxed expressions, an imported function, a decision service and the two kinds of wizard. A video course of 8 minutes follows this example step by step.',
  shot: courseCover,
  shotAlt: 'The start of the course A room for seven: the title next to the plan of a room with a table, seven chairs and a video camera.',
};

/** The three full models. */
export const examples = [
  {
    id: 'psd2-sca-exemptions',
    name: 'PSD2 authentication check',
    data: examplesData.examples['psd2-sca-exemptions'],
    field: 'Banking · from a legal text',
    title: 'PSD2: is strong customer authentication necessary?',
    short: 'Must a payment provider ask for strong customer authentication, or does an exemption apply? A guided wizard asks only the questions that can still change the result.',
    text: 'Must a payment service provider apply strong customer authentication for an action of a user, or does an exemption apply? The model follows Articles 10 to 18 of Commission Delegated Regulation (EU) 2018/389, as amended in 2022.',
    points: [
      'Each exemption is one decision table. The result gives the reason and the article',
      'The wizard is a guide. It asks only the questions that can still change the result. A board above the question shows each part of the route and its answers',
      'Notes on the Map say what the model decides, what it leaves out and which assumptions it makes',
    ],
    note: 'The example is not legal advice.',
    shot: examplePsd2,
    shotAlt: 'The PSD2 example in the workbench, as three tiles. The Map shows the decisions and the notes. Focus shows the note “What this model decides”. The tile Tests says: 139 passed.',
    wizardShot: examplePsd2Wizard,
    wizardAlt: 'The wizard of the PSD2 example in the middle of a check. The board above the question shows the parts of the route and their answers: the action, the provider and the payment. The question asks: Is the payee on a list of trusted beneficiaries of the payer? Under it is the text of Article 13(2). The panel at the right says why the wizard asks.',
  },
  {
    id: 'aws-disaster-recovery',
    name: 'Disaster recovery plan',
    data: examplesData.examples['aws-disaster-recovery'],
    field: 'IT · from a framework',
    title: 'A disaster recovery and backup plan',
    short: 'Which recovery strategy, locations and backups does a cloud workload need? A form with six steps gives a plan with findings.',
    text: 'Which recovery strategy, which locations and which backups does one workload in the cloud need, and where is the plan of today below the practices? The model follows the Reliability pillar of the AWS Well-Architected Framework.',
    points: [
      'The inputs are structures and a list: the workload, its data stores and the plan of today',
      'The wizard is a form with six steps on a page of tiles. You can do the steps in any order. It gives a plan with findings, and a record to copy',
      'Each limit that the framework does not give is marked as an assumption that you can change',
    ],
    note: 'The example is not from AWS and is not approved by AWS.',
    shot: exampleDr,
    shotAlt: 'The disaster recovery example in the workbench, as three tiles. The Map shows the decisions and the notes. Focus shows the note “Disaster recovery and backup plan”. The tile Tests says: 79 passed.',
    wizardShot: exampleDrWizard,
    wizardAlt: 'The wizard of the disaster recovery example after Start: a page of tiles with the six steps, from The workload to Recovery tests and automation, and the result. Each tile shows its state and has the link Fill in.',
  },
  {
    id: 'eu-bank-workload-placement',
    name: 'Bank workload placement',
    data: examplesData.examples['eu-bank-workload-placement'],
    field: 'Banking IT · from a fictional policy',
    title: 'Where does each part of a workload run?',
    short: 'Where must each component of a bank workload run, and with which recovery pattern? One model imports five others and ranks the plans.',
    text: 'Where must each component of a bank workload run: AWS, Azure, the private cloud of the bank or the mainframe? With which recovery pattern? The model checks each complete plan against the recovery objectives of each business service, and gives the best plan. The policy of the bank is fictional. Real texts (BRRD, DORA and recovery guides of AWS, Azure and IBM) give only the terms.',
    points: [
      'One model imports five models of its folder: the types, the recovery policy, the platform catalogue, the eligibility and the planning',
      'The model searches each complete plan (at most 20 000) and ranks the plans by fixed rules',
      'The wizard is a form with five steps. The steps that are done stay at the left as columns. It gives the plan, the recovery time of each business service, and a record to copy',
    ],
    note: 'The bank and its policy are fictional. The example is not advice, and it is not from AWS, Microsoft or IBM.',
    shot: examplePlacement,
    shotAlt: 'The workload placement example in the workbench, as three tiles. The Map shows the decisions of the root model and their sources. Focus shows the note “EU bank workload placement”. The tile Tests says: 53 passed.',
    wizardShot: examplePlacementWizard,
    wizardAlt: 'The result of the workload placement wizard. The five steps are done. The first three are narrow columns at the left, and the columns of the dependencies and the evidence show their answers. The result at the right says: A placement is recommended.',
  },
];
