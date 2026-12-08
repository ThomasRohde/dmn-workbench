# Embed a built wizard in another page

This document is for the person who puts a built wizard into a page of another system, for example a
SharePoint Online web part or a Microsoft Teams tab. It says what the wizard needs from that page,
and how to build the files for it.

The format of the sidecar is in [wizard-sidecar.md](wizard-sidecar.md). The compiler and the command
`dmn-wizard` are in [wizard-compiler.md](wizard-compiler.md).

For a Confluence Cloud page with the HTML macro "HTML Just Add+", read
[wizard-confluence.md](wizard-confluence.md): it needs a build with `--target confluence`.

## In short

1. Show the wizard in an `<iframe sandbox="allow-scripts">`. Give the frame its content with `srcdoc` or
   with `src`.
2. When the host page forbids inline scripts (SharePoint Online), build with external scripts and give
   the full address of the script files.
3. For Submit, listen for the message in the parent page, check `event.source`, and answer with the
   target `'*'`.

## What the frame must allow

```html
<iframe sandbox="allow-scripts" srcdoc="…" title="Loan pre-approval"></iframe>
```

| Sandbox flag | Is it needed? |
|---|---|
| `allow-scripts` | Yes. The wizard is a program. Without it the frame shows "This guide needs JavaScript". |
| `allow-forms` | No. The wizard moves between its steps with button clicks, not with a form submit. A wizard that was built before version 0.6.0 needed it: without it, that wizard stayed on step 1, and the browser console said that a form submission was blocked. If you see that, build the wizard again with a current version. The flag does no harm. |
| `allow-popups` | No. The wizard shows no links and opens no window. |
| `allow-same-origin` | No, and do not give it together with `allow-scripts` for content from your own origin: the content could then take its own sandbox away. The wizard is made to run without an origin. |
| `allow-downloads`, `allow-modals` | No. See the next part. |

The wizard needs nothing else from the frame: no `allow` attribute, no network, no storage, no cookies.

## What is off in a sandboxed frame

A sandboxed frame without `allow-same-origin` has no origin. The wizard sees that and turns off what the
browser would block, so that the user gets no button that fails.

| Function | In its own tab | In a sandboxed frame |
|---|---|---|
| Copy | Copies the record to the clipboard. | Shows the record in a text field, selected, for Ctrl C. |
| Download | Saves the record as a Markdown file. | Shows the same text field, with a note. |
| Print (with `print` in `export.explicitActions`) | Opens the print dialog. | The button is off, with a note. |
| Submit (with `export.submit`, and `submit` in `export.explicitActions`) | The button is off, with a note: there is no page to send to. | Works. |
| The answers | Kept only while the page is open. | The same. The wizard saves nothing. |

So in a sandboxed frame, Submit is the way to keep the result: the parent page saves it.

## The size of the frame

The wizard fills its frame and scrolls inside it. It does not tell the parent page how high it is. Give
the frame a fixed height (for example 700 pixels), or the height of the window. At a width below 600
pixels the wizard uses its layout for a narrow screen.

## Get the result: Submit

Submit needs two keys in the sidecar (or in `sidecarOverrides` at build time): the map `export.submit`, and
the word `submit` in the list `export.explicitActions`. With only one of them there is no Submit button.
Keep the other words that you want in the list (for example `[print, submit]`). With the two keys, the
result page has a Submit button. The wizard then posts a message to the parent page, and waits for the answer. The message, the
answer and their JSON Schemas are in [wizard-sidecar.md](wizard-sidecar.md), part "Submit".

Three rules for the parent page:

- **Check `event.source`, not `event.origin`.** The origin of a sandboxed frame is the text `"null"`, which
  every sandboxed frame has. So the origin says nothing. Compare `event.source` with the window of your
  frame (`frame.contentWindow`).
- **Answer with the target `'*'`.** A frame without an origin cannot be named as a target.
- **Do not save the same `id` twice.** When the user tries again after an error or a late answer, the
  message has the same `id`.

```js
const frame = document.querySelector('iframe');
window.addEventListener('message', async (event) => {
  if (event.source !== frame.contentWindow) return;          // not from our frame
  const m = event.data;
  if (m?.type !== 'dmn-wizard:submit' || m.version !== 1) return;
  try {
    await save(m);                                           // your code; m.fields has the types and the labels
    event.source.postMessage({ type: 'dmn-wizard:submitted', id: m.id, ok: true }, '*');
  } catch (e) {
    event.source.postMessage({ type: 'dmn-wizard:submitted', id: m.id, ok: false, message: String(e?.message ?? e) }, '*');
  }
});
```

- `export.submit.targetOrigin` is the origin of the parent page, for example
  `https://example.sharepoint.com`. The browser gives the message only to a parent page of that origin.
  Use `'*'` only when the result may go to any page that embeds the wizard.
- The wizard waits 15 seconds for the answer. When your save is slower, set `export.submit.timeoutMs`.
- To see the message without the real page, use Preview in the workbench.

## The Content-Security-Policy

A built wizard has a policy of its own, in a `<meta>` element: nothing may load from anywhere
(`default-src 'none'`), and only its own two scripts and its own style may run or apply. This policy is
strict by design. The wizard cannot load a script, an image or a font from a network, and it cannot send
a form or make a request.

The policy of the host page counts too. A frame with `srcdoc` takes over the policy of the page around
it, and both policies must allow a thing. This is why a host that forbids inline scripts needs the build
of the next part.

| The host page | Build |
|---|---|
| Allows inline scripts in frames, or loads the wizard with `src` from a place with no such rule | The normal build: one file. |
| Forbids inline scripts (SharePoint Online) | External scripts, with the full address of the script files. |
| Puts the file into a frame of its own and adds a script that sets the height (the HTML macro "HTML Just Add+" of Confluence) | `--target confluence`: one file with no policy tag. See [wizard-confluence.md](wizard-confluence.md). |

The style of the wizard is inline, in one `<style>` element. A host that also forbids inline styles would
block it. SharePoint Online does not do that today.

## A build without inline scripts

A normal build is one HTML file with everything in it. The engine and the wizard program are two
inline scripts.

Some hosts forbid inline scripts. SharePoint Online has a Content-Security-Policy that blocks all inline
scripts, and an administrator cannot allow them. A frame that gets its content from `srcdoc` takes over
the policy of the page around it, so the two inline scripts of the wizard do not run there.

For such a host, build with external scripts. The build then writes three files:

| File | What it is |
|---|---|
| `<name>.wizard.html` | The page: the style and the data of the wizard (the model and the sidecar, as JSON). It has no inline script. The JSON block is data, not a script, so the policy of the host does not block it. |
| `dmn-wizard-engine.<hash>.js` | The decision engine. |
| `dmn-wizard-runtime.<hash>.js` | The wizard program. |

`<hash>` is the first 16 hex digits of the SHA-256 of the content of the file. A script with other
content has another name, so a browser or a server can keep the files for a long time. The two script
files are the same for every wizard that is built with the same version of DMN Workbench.

### How to build

| Where | How |
|---|---|
| The assistant (Copilot, the MCP server of the desktop app, the ChatGPT and Claude plugins) | `build_wizard` with `scripts: "external"`, and `scriptBaseUrl` when you know the address. |
| The command line | `dmn-wizard build <model.dmn> --scripts external --script-base <address>` |
| `compileWizard` | `{ scripts: 'external', scriptBaseUrl }`. The result has `scripts`: the two files with `role`, `name`, `url`, `text` and `bytes`. With `outPath`, they are written next to the HTML file. |

The command `dmn-wizard` and the function `compileWizard` are in [wizard-compiler.md](wizard-compiler.md).

The button "Build HTML file" of the Wizard view always builds one file with inline scripts.

### The address of the scripts

`scriptBaseUrl` is the address of the folder that will hold the two script files. It decides what the
HTML file loads and what its own Content-Security-Policy allows.

| `scriptBaseUrl` | The HTML file loads | Its policy allows | Use it when |
|---|---|---|---|
| A full address, for example `https://example.sharepoint.com/sites/team/SiteAssets/wizard/` | `<address><name>` | Exactly the two files, by their full address | The wizard runs in a sandboxed frame. This is the normal case for SharePoint. |
| A placeholder, for example `__SCRIPT_BASE__` | `__SCRIPT_BASE__/<name>` | The same two names, with the placeholder | You do not know the address at build time. Replace the placeholder with a full address when you publish. It is in the file four times: two times in the policy and one time in each `<script src>`. |
| A path, for example `assets/` or `/sites/team/SiteAssets/` | `<path><name>` | Scripts of the origin of the HTML file (`'self'`) | A web server gives the HTML file and the scripts from the same origin, and the frame is not sandboxed. |
| Left out | `<name>` | The same (`'self'`) | The three files are in one folder of a web server. |

- A placeholder is two underscores, then capital letters, digits or underscores, then two underscores.
- A sandboxed frame has no origin, so `'self'` allows nothing there. Give a full address for a sandboxed frame.
- The address must not have a space, a quote, a backtick, a comma, a semicolon, a backslash, `<` or `>`. The build refuses such
  an address, because it would change the HTML or the policy.
- The policy of the host page must allow the two addresses too. For SharePoint Online, put the files on
  the site itself (for example in Site Assets). The public CDN of SharePoint refuses a request without a
  SharePoint `Referer`, and a sandboxed frame never sends one.
- The server must send the script files as JavaScript (`text/javascript`).

## The same input gives the same output

A build of the same files gives the same bytes each time. So a release script can compare the new file
with the old one, and publish only when something changed.

The one value in the file that depends on time is `meta.builtAt` in the data of the wizard. Since version
1.6 it is, by default, the newest change time of the model file and the sidecar file (in whole seconds),
and not the time of the build.

| `builtAt` of `compileWizard`, `--built-at` on the command line | The file has |
|---|---|
| `inputs` (default) | The newest change time of the files that the compiler read: the model and the sidecar. No time when the compiler read no file (you gave only texts). |
| `now` | The time of the build. This is what versions before 1.6 did. Each build gives another file. |
| `none` | No build time. Use it when the change time of a file is not the same on each computer, for example after `git clone`. |
| Another text | That text, as it is. |

- "Build HTML file" and `build_wizard` use `inputs`.
- The script files of a build with external scripts depend only on the version of DMN Workbench.
- Another version of DMN Workbench can write other bytes from the same files.

## Change sidecar values at build time

A sidecar is written for the wording of its model. Some values depend on the place where the wizard is
published, for example the page that gets the result of Submit. Give such values at build time. The
sidecar file stays as it is.

```js
const result = await compileWizard({
  sidecarPath: 'loan-pre-approval.wizard.yaml',
  sidecarOverrides: {
    export: { explicitActions: ['print', 'submit'], submit: { targetOrigin: 'https://example.sharepoint.com' } },
  },
});
```

| Where | How |
|---|---|
| `compileWizard` | `sidecarOverrides`: a map. |
| The command line | `--overrides <file>` with a JSON or YAML file, or `--overrides '{"export":{...}}'` with JSON text. |
| The assistant | `build_wizard` with `sidecarOverrides`. |

The rules are those of a JSON Merge Patch (RFC 7396):

- A map is merged key by key. The keys that you do not name stay.
- A list replaces the list of the sidecar. It is not added to it. So give the full list of `explicitActions`.
- `null` removes a key.
- Every other value replaces the value of the sidecar.

The build checks the sidecar after the merge, as a whole. A wrong value gives a problem with its path
(for example `export.submit.targetOrigin`) and no file. A problem at a value from the overrides has no
line number. The DMN file is found from the sidecar file as it is written: an override of `model.file`
does not change which file is read. Without a sidecar, the overrides are the sidecar.

### In the workbench

The preview of the workbench (`preview_wizard`, the Preview button) and the Wizard view show a build with
external scripts as the same wizard with inline scripts. The script files are not at their real address
on your computer, so the files on disk are not opened there. The data of the wizard is the same in both,
also with overrides.
