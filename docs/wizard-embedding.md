# Embed a built wizard in another page

This document is for the person who puts a built wizard into a page of another system, for example a
SharePoint Online web part or a Microsoft Teams tab. It says what the wizard needs from that page,
and how to build the files for it.

The format of the sidecar is in [wizard-sidecar.md](wizard-sidecar.md).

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
