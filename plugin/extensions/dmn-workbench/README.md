# DMN Workbench

DMN Workbench is a canvas extension for the GitHub Copilot app. With it you build, test and manage
decision models in DMN (Decision Model and Notation), with FEEL expressions and BKMs (business
knowledge models).

You change the model on the screen. The decision engine runs all test cases again after every
change. Copilot can read the model, check it and propose changes. Copilot does not change the model:
it makes a proposal, and you accept or reject it.

This folder is the complete extension. You do not have to build it.

## Install

There are two ways. Use only one of them. When the extension is installed for your computer and is
also in the folder of a project, the app has two canvases with the same id (`dmn-workbench`) in that
project, and the canvas does not open. Then remove one of the two copies, or switch one of them off in the app.

### From the GitHub address

In the GitHub Copilot app, open the dialog "Install canvas extension" and paste this address:

```
https://github.com/ThomasRohde/dmn-workbench/tree/main/plugin/extensions/dmn-workbench
```

The app installs the extension on your computer, for all your projects. Start a new session after
the install.

### By hand, from the zip file

1. Open the folder of your project (the folder that the Copilot session works in).
2. Put this folder in your project at this path:

   ```
   <your project>/.github/extensions/dmn-workbench
   ```

   Make the folders `.github` and `extensions` if they are not there. After this step, the file
   `<your project>/.github/extensions/dmn-workbench/extension.mjs` must exist.
3. Start a new session in the GitHub Copilot app, in that project. The app loads extensions when a
   session starts.

To use the workbench in all your projects, put the folder in `.copilot/extensions/dmn-workbench` in
your home folder instead.

## First steps

1. Ask Copilot to open the canvas, for example: `Open the DMN Workbench canvas`. To open one model
   directly, give its path: `Open loan.dmn in the DMN Workbench`.
2. The workbench shows the `.dmn` files of your project. Select a model, or make a new one.
3. Use the five views:
   - **Map** shows the decisions, the inputs, the BKMs and the lines between them.
   - **Focus** is the editor for the selected node: its decision table or its FEEL expression.
   - **Split** shows Map and Focus side by side.
   - **Wizard** shows a questionnaire that is made from the model.
   - **Help** is the manual, with FEEL examples that you can change and run.
4. Add test cases in the test rail at the bottom of the screen. Each case shows pass or fail.
5. Use a Copilot menu on the screen to send a ready-made request, for example "Explain this
   decision".

## The files of a model

A model is up to four files with the same name, next to each other:

| File | Content |
|---|---|
| `name.dmn` | The model. The workbench reads DMN 1.1 to 1.6 and writes DMN 1.6. |
| `name.tests.yaml` | The test cases. |
| `name.wizard.yaml` | The wording of the wizard. |
| `name.wizard.html` | The built wizard: one HTML file that runs alone. |

## What is in this folder

| Item | Content |
|---|---|
| `extension.mjs` | The extension program. The Copilot app starts it. |
| `extension.json` | The name, the description and the actions of the canvas. With it the app starts the program only when you use the canvas. |
| `ui/` | The user interface of the workbench. |
| `wizard/` | The program that builds a wizard to one HTML file. |
| `icon.png` | The icon of the canvas. |

The extension starts a small web server on your computer only (address `127.0.0.1`). It reads and
writes only `.dmn` files and their test and wizard files in your project.

## After an update

Replace the folder with the new one. Then start a new Copilot session.

## More information

- Source code, full documentation and known limits: https://github.com/ThomasRohde/dmn-workbench
- Problems and ideas: https://github.com/ThomasRohde/dmn-workbench/issues
- Licence: MIT. Copyright (c) 2026 Thomas Klok Rohde.
