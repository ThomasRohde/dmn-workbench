# Run a wizard in a Confluence page

This guide is for a Confluence Cloud site that has the Marketplace app **HTML Just Add+** (Modus Create).
With it, a built wizard runs in a normal Confluence page. A user answers the questions in the page, and
keeps the result as a table in a record page. You need no new app and no admin.

Confluence Cloud has no HTML macro of its own, and an embed card shows a link only. So the macro of
Just Add+ is the way to run a wizard in a page.

## What works and what does not

| Part | In the HTML macro |
|---|---|
| Questions, answers, the result | Works. The frame of the macro grows with the wizard. |
| Copy record (Markdown) | Works. |
| Copy for Confluence (a table) | Works. See [keep the result](#keep-the-result). |
| Download Markdown | The frame blocks downloads. The wizard shows the record as text to copy. |
| Print | Not in the file. The frame blocks print. |
| Submit | Not in the file. No page listens to it in the macro. |

## 1. Build the wizard for Confluence

```
npx @trohde/dmn build model.dmn --target confluence --out model.confluence.html
```

In the workbench, ask the assistant to build the wizard with `"target": "confluence"`. The function
`compileWizard` takes `target: 'confluence'`. See [wizard-compiler.md](wizard-compiler.md).

A build for Confluence is different from a standard build in four points:

- It has no `Content-Security-Policy` tag. The macro adds a script of its own that tells the page the height
  of the wizard, and the tag of a standard build blocks it. Then the frame stays 150 pixels high. The frame
  of the macro has its own origin, so the wizard is still kept apart from the Confluence page.
- It has no Submit and no Print. When the sidecar asks for Submit, the build gives a warning.
- It has the button **Copy for Confluence** (export action `copy-confluence`).
- The page has no minimum height, so the frame gets smaller again when the wizard goes back to a short step.

The scripts are always inline: the macro takes one file. A file of every build has no raw control
characters (since version 1.16), because Confluence keeps a page as XML and refuses them.

## 2. Put the wizard into a page

1. Open the built file in a text editor. Select all and copy.
2. Edit the Confluence page. Type `/HTML` and choose **HTML Just Add+**.
3. On the tab **Type your own**, paste the text. The limit is 2,000,000 characters. A wizard is often
   0.5 to 1 MB.
4. Select **Insert**, then publish the page.

Use **Type your own**. With the tabs **Confluence attachment** and **Remote URL** the wizard also runs, but
in a fixed box of 150 pixels: the macro cannot set the height of a file that it loads from somewhere else.

For a new version of the wizard, edit the macro and paste the new file. The page history keeps each version
of the file.

## Keep the result

The wizard keeps nothing. A user keeps the result with **Copy for Confluence**. It copies the record as a
table of two columns: a name and a value on each row.

| Row | Value |
|---|---|
| Record | The title of the wizard |
| Status | Proposed |
| Result | The result. A form wizard adds the value in brackets. |
| Why this result | A guided wizard: the reason of the result |
| Decision | A form wizard: the name of the decision |
| Date | The day of the copy |
| Model file, Model version, Guidance version | Where the result comes from |
| One row for each answer | A guided wizard: the question and the answer. A form wizard: each step and its values. |

The names of the rows come from the labels of the wizard (`record`, `result`, `reasons`), so a wizard in
another language has its own names. The same wizard always gives the same names.

### A record page for each result

Make this once for each space:

1. **A page template "Decision record".** In the space settings, make a template. Give it the page label
   `decision-record`. Put a **Content properties** macro in it (the old name is **Page Properties**; type
   `/content properties` in the editor). Leave its table as it is: the paste fills it.
2. **A report page.** Make a page "Decision records" with the macro **Content properties report** (the old
   name is **Page Properties Report**). Set the label `decision-record` and the space. Under "Columns to show",
   give the names of the rows that you want as columns, for example `Record, Result, Date, Model version`.

Then for each result:

1. In the wizard, select **Copy for Confluence**.
2. Make a page from the template "Decision record".
3. Click in the first cell of the table in the Content properties macro and paste. The rows of the record fill
   the table.
4. Publish.

The report page then shows the new record as a row, with a link to its page.

The table is also good in a normal page, in an email, or in a spreadsheet: the clipboard has it as HTML and
as text with a tab between name and value.

## What the bank must allow

- The app HTML Just Add+ must be installed on the site, and the admin must allow it in the space.
- The macro shows the HTML in a frame that comes from the server of the vendor
  (`sandbox.mmcc.atlasauthority.com`). Read the data policy of the vendor before you use real data in a
  wizard. The answers of a user stay in the browser until the user copies them.

## Tested

Tested on 8 December 2026 on a Confluence Cloud site with HTML Just Add+, with the PSD2 example wizard built
with `--target confluence` and pasted into the macro with no change: the questions and the result in the page,
the height of the frame (it grows and gets smaller with the wizard), Copy record, and Copy for Confluence. The
copied table, pasted into the first cell of a Content properties macro, filled the macro with 11 rows.
