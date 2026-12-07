# Security

## Report a problem

Do not open a public issue for a security problem.

Report it privately to the owner of the repository through GitHub: <https://github.com/ThomasRohde>.
If the repository shows "Report a vulnerability" on its Security tab, use that.

Write these things in the report:

- What the problem is, and what a person can do with it.
- The steps to see the problem.
- The commit or the version that you used.

There is no fixed time for an answer. The project is in development.
Only the newest state of the `main` branch gets corrections.

## The safety model of the extension and of the desktop app

This part describes what the code does. The code is in
`packages/host-core/src` (built into `plugin/extensions/dmn-workbench/extension.mjs`) and
`packages/wizard/src/compile.ts`.

### A local HTTP server

- The extension runs in its own Node.js process. It starts an HTTP server for each open canvas.
- The server listens on `127.0.0.1` only. Other computers cannot connect to it.
- The server refuses a request when the `Host` header is not `127.0.0.1` or `localhost`.
- The server refuses a request when it has an `Origin` header that is not a local address.
- In the Copilot app, the server uses a free port, and all its addresses start with a random path
  of 48 hexadecimal characters. A request without this path gets "Not found".
- The server has no login. A program on the same computer that knows the address can use the
  server.
- The size of a request is limited to 8 MB. An "Ask Copilot" request is limited to 60 000
  characters.
- The server serves the user interface only from the `ui` folder of the extension, and only files
  of known types.

### Files

- The workspace is the working folder of the Copilot session.
- The page can read and write three kinds of files: `.dmn`, `.tests.yaml` (or `.yml`) and
  `.wizard.yaml` (or `.yml`). The server refuses all other kinds.
- The path must be inside the workspace. The server also resolves links, and refuses a path that
  leads outside the workspace.
- The server does not use files in the folders `node_modules`, `.git`, `dist`, `probe-output` and
  `.claude`.
- The server does not write through links. When the target of a write is a symbolic link, the
  server refuses the write. It writes a temporary file and then renames it, so the write replaces
  the file and does not follow a link.
- The server can delete one kind of file only: a wizard sidecar (`.wizard.yaml`).
- The list of models does not follow symbolic links.

### The built wizard file

- `Build HTML file` writes `<name>.wizard.html` next to the model. The extension process writes
  the file, with the same rules as for other writes.
- The file contains the model, the sidecar and the imported models. An imported model must be a
  `.dmn` file inside the workspace. A sidecar that is a link to a place outside the workspace is
  refused.
- The file is self-contained. The style, the engine, the wizard program and the data are inline.
- The file has a Content Security Policy: `default-src 'none'`, with the two scripts and the style
  permitted by their SHA-256 hashes. Images can only be `data:` addresses. `base-uri` and
  `form-action` are `'none'`. So the file cannot load anything from a network, and it cannot send a
  form.
- A build with external scripts (`scripts: "external"`) writes two more files next to the HTML file:
  `dmn-wizard-engine.<hash>.js` and `dmn-wizard-runtime.<hash>.js`. The server writes only these
  names, with the same rules as for other writes. The HTML file then has no inline script, and its
  policy allows the two script files only (by their full address), or the scripts of its own origin
  when no full address was given. The build refuses an address with a character that could change
  the HTML or the policy.
- The server serves a wizard file to the page only when this process built it and the file did not
  change after that. The server compares a SHA-256 hash of the content.
- A built wizard file contains the full text of the model. Share it only with people who can see
  the model.
- The preview of a built wizard (`Preview`) shows the file in a frame with a sandbox and without an
  origin. The wizard in the frame cannot read the preview page or call the local server. The two
  talk through `postMessage` only. The copy for the frame differs from the built file in one
  setting: the origin that may get the result is `*`, so that the preview page gets it. The server
  sends the copy with a `Content-Security-Policy: sandbox` header. The preview page has a strict
  policy of its own: scripts and styles from the local server only, and no connection to another
  address.

### Export files

- Export writes the diagram as a picture next to the model: `<name>.diagram.svg` or
  `<name>.diagram.png`. The page makes the content, and the local server writes the file. The name
  of the file comes from the name of the model and the kind, so the page cannot write a file of
  another kind or at another place. A write never follows a link.
- The server checks the content. A PNG file must be a PNG picture. An SVG picture and an HTML
  document are read tag by tag. Each tag must have the plain form `<name attribute="value">`, and
  the element must be on a short list: text, tables and shapes. There is no script, no link, no
  picture, no frame and no form on the list. No attribute may hold an address (`href`, `src`) or
  run on an event (`on...`), and a style may point only to a part of the same picture
  (`url(#name)`). Markup that is not in this plain form is refused, so the check does not depend on
  how a browser repairs odd markup.
- The server opens an export file (`Open`) only when this process wrote it and the file did not
  change after that.
- The SVG picture stands alone: it loads no font, no style sheet and no other file.
- Export also writes the documentation of the model: `<name>.docs.html` and `<name>.docs.md`, under
  the same rules and with the same check of the content. Every text of the model is escaped. The page loads no font, no
  picture and no other file, and it has no link.
- "Copy formatted" puts HTML and Markdown on the clipboard. The HTML has only elements with styles
  on them: no script, no style sheet, no picture and no link.

### Copilot

- The extension gives Copilot actions in four groups: Build, Check, Test and Explain.
- The actions that read give Copilot the model as it is on the screen, with unsaved changes.
- No action of the extension changes the model, the tests or the sidecar directly. `propose_change`
  and `propose_test_cases` make a proposal. The workbench shows the proposal. The model changes
  only when the user presses `Accept`.
- `open_file` opens only a `.dmn` file inside the workspace. It is refused when the open model has
  unsaved changes.
- `build_wizard` writes `<name>.wizard.html` without a proposal. It builds from the saved files,
  and it is refused when the workbench has unsaved changes.
- `preview_wizard` opens the preview page of a wizard that was built in this session, in the
  browser of the user. It opens an address of the local server only, and it changes no file.
- "Ask Copilot" sends the text of the request to the Copilot session. The text contains parts of
  the model and of the test cases.

### The desktop app and its MCP server

The desktop app (`packages/host-desktop`) uses the same local server and the same file rules. The
workspace is the folder that the user opens. These points are added:

- Each page of the app runs in a sandbox, with no Node.js. The workbench page has no way to call
  the main program. Only the start page and the dialog "Connect an assistant" have one, and the
  main program checks the sender of each call.
- A page cannot open a window or go to another site. A link to the web opens in the browser of
  the user.
- An assistant reaches the app through the MCP server (`packages/host-mcp`). It listens on
  `127.0.0.1` only, on a port of its own. Each request needs a secret token. A request with an
  `Origin` or a `Host` that is not local is refused, so a web page cannot use the server.
- The MCP server gives the same actions as the Copilot canvas, with the same rule: no action
  changes the model directly, and a proposal waits for the user in the workbench.
- The token is in `settings.json` in the data folder of the user (`%APPDATA%\DMN Workbench`).
  While the app runs, `connection.json` in that folder has the address and the token, so that the
  bridge can find the app. Every program that runs as the same user can read these files. The app
  does not protect against such a program.
- The settings text "By address" has the token in it. The texts for "VS Code" and "Other programs"
  start the bridge and have no token. "Make a new token" in the dialog makes the old token
  invalid.
- The installer is not signed. Get it only from the Releases page of the repository.
- The app looks for a new version on `github.com`, at most one time each day, and the user can turn
  that off. It installs a new version only after it has asked, and only a file whose hash is in the
  update list of the release. When the app has a public key built in, the list must have the
  signature of the release workflow too. See "New versions" in
  [docs/desktop-app.md](docs/desktop-app.md).

### What the extension does not control

- The extension controls its own actions only. The Copilot agent can have other tools, for example
  tools that change files in the workspace. The description of `propose_change` tells the agent not
  to change the model files itself while the workbench is open. This is an instruction, not a
  barrier.
- When a file changes on disk and the workbench has no unsaved changes, the workbench loads the new
  file.
- Development mode (`--dev`) is for work on the workbench. It has no random path, and it has more
  addresses under `/dev/` that run agent actions. Do not use it with models that must stay private
  on a computer that other people use.
