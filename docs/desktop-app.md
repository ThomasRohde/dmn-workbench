# The desktop app

DMN Workbench also runs as a program of its own, for Windows and for Linux. It is the same workbench as in the
Copilot canvas: the same page, the same engine, the same files. The package is
`packages/host-desktop`. It uses Electron.

The desktop app has no assistant of its own. An AI assistant that the user already has connects to
it with MCP (see [mcp-server.md](mcp-server.md)). The app does not name Copilot anywhere.

## Install it

1. Get `DMN-Workbench-Setup-<version>.exe` from the newest
   [release](https://github.com/ThomasRohde/dmn-workbench/releases/latest).
2. Run it. It installs for your user only and asks for no administrator. The program goes to
   `%LOCALAPPDATA%\Programs\DMN Workbench`, with an entry in the Start menu.
3. The installer is not signed. So Windows shows "Windows protected your PC" at the first start.
   Choose "More info" and then "Run anyway".

To remove the app, use "Installed apps" in the Windows settings. Your settings stay in
`%APPDATA%\DMN Workbench`.

### On Linux

The release has two files for Linux, for x64:

- `DMN-Workbench-<version>-x86_64.AppImage`: one file that runs as it is. Make it a program
  (`chmod +x DMN-Workbench-*.AppImage`) and start it. This form updates itself.
- `DMN-Workbench-<version>-amd64.deb`: a package for Debian, Ubuntu and systems like them. Install
  it with `sudo apt install ./DMN-Workbench-<version>-amd64.deb`. This form does not update itself:
  for a new version, install the new file.

Your settings are in `~/.config/DMN Workbench`. CI starts the app on Linux and runs the same test
as on Windows, on a screen that no person sees. No person has looked at the app on a Linux
computer yet. Tell us what you see.

## New versions

The app looks for a new version when it starts, at most one time each day. It asks GitHub for the
newest release of the repository. When there is one, it gets the file in the background, and then
it says "Version <number> is ready", with two buttons:

- **Restart now** closes the app, installs the new version and starts it again.
- **Later** lets you go on. The app installs the new version when you close it.

The app never installs while you work. Your settings and your models stay as they are.

- **Help > Check for updates...** looks now, and tells you the result.
- **Help > Check for updates at the start** turns the check at the start off, or on again. The app
  keeps the choice in `settings.json` (`updateCheck`).
- When the app cannot reach GitHub (no network, or a proxy of the company stops it), the check at
  the start says nothing, and the app works as before. Then get the new installer from the
  [release](https://github.com/ThomasRohde/dmn-workbench/releases/latest) and run it: it replaces
  the old version and keeps your settings.
- The installed app for Windows and the AppImage for Linux update themselves. The deb package and
  the app from the repository do not.

How the app knows that the file is the right one:

1. Each release has an update list (`latest.yml` for Windows, `latest-linux.yml` for Linux). It
   names the file of the release and its hash (SHA-512). The program that updates
   (electron-updater) gets the list and the file from `github.com` over HTTPS, and it installs the
   file only when its hash is the hash of the list.
2. The release workflow signs the update list with a key of the repository (Ed25519). The private
   key is a secret of the repository (`UPDATE_SIGNING_KEY`), and only the workflow can read it. The
   app has the public key built in (`update-keys.json`). When it has a key, it reads the list and
   its signature (`latest.yml.sig`) from the release itself, and it goes on only when the signature
   is right and the hash that will be checked is in that list. So a file that another person adds
   to a release is not installed.
3. `node scripts/update-key.mjs` makes the key pair: the maintainer runs it one time. An app that
   was built before the key was made has no key, and it uses step 1 only.

Version 1.0.0 and older versions do not update themselves: install version 1.1.0 or newer by hand
one time.

## Run it from the repository

```
npm install
npm run desktop
```

`npm run desktop` builds all packages and starts the app. The first start gets the Electron
program (about 130 MB).

## What the user sees

- **The start page.** A button "Open folder", and the folders that were open before.
- **The workbench.** After "Open folder", the window shows the workbench for that folder. It has no
  request buttons. A proposal of an assistant shows with "The assistant proposes", Accept and
  Reject.
- **The menu.** File (Open folder, Open recent, Close folder, Exit), Edit, View, Assistant
  (Connect an assistant) and Help (the web page, the check for updates, About).
- **The bar at the top.** The window has no title bar of the system. The top of the window is a bar in
  the colour of the page below it, as in an editor for code: the menus on the left, then the name of the open folder, and the three
  window buttons of Windows on the right. Move the window with the free part of the bar. A menu
  opens as a panel with square corners. Alt with the letter of a menu (Alt+F), or F10, opens a
  menu with the keys; the arrow keys move, Escape closes. In full screen (F11) the bar is not shown.
- **The theme.** The menu View has "Theme": as the system (the default), light or dark. The app
  keeps the choice in `settings.json` (`theme`). The bar, the menus, the window buttons, the
  workbench, the start page and the dialog follow. How: the app sets `nativeTheme.themeSource`, so
  that "the system" is what the user chose, and tells the workbench page that the host has the
  setting (`hostTheme` in `api/info`). The page then shows no theme button of its own.
- **The dialog "Connect an assistant".** It shows the settings text for the assistant, with a Copy
  button, and the address and the token of the MCP server. "Make a new token" makes the old token
  invalid. The switch "Ask for the token" is on at first. The user can switch it off for a program
  that cannot send a token: then each program on this computer can connect to the address without
  the token, and the settings text "By address" has the address only. A web page and another
  computer still cannot connect. The app asks before it switches the token off, and keeps the choice.
- **Changes that are not saved.** When the user closes the folder, opens another one or closes the
  window, the app asks: "Stay" or "Go on without saving".

The app has one main window. A second start brings that window to the front. With the tiles, a view can
have a window of its own, for a second screen (the button at the right of the tabs of a group). That
window has the title bar of the system and no menus. It closes with the main window, and when the folder
closes.

## Connect an assistant

Open **Assistant > Connect an assistant** in the app. The dialog has the settings text in three
forms. Copy one and give it to your assistant.

| Form | For | What it has |
|---|---|---|
| VS Code | GitHub Copilot in VS Code, and other assistants in VS Code | A command that starts the bridge. Top key `servers`. |
| Other programs | GitHub Copilot CLI and most other MCP clients | The same command. Top key `mcpServers`. |
| By address | A program that connects to an address | The address and the token of the MCP server (the address only, when the token is switched off). |

The first two forms start **the bridge**: a small program that comes with the app. The assistant
starts it, and the bridge passes each action on to the running app. These forms have no address
and no token in them, so they stay right when the app takes another port or a new token. When the
app does not run, the assistant gets the answer "DMN Workbench does not run".

**GitHub Copilot in VS Code.** Put the text of the form "VS Code" in the file `.vscode/mcp.json`
of your project. Or run the command "MCP: Open User Configuration" and put it there, for all
projects. Then start the server `dmn-workbench` in the file (VS Code shows "Start" above it), and
use the agent mode of the chat.

**GitHub Copilot CLI.** Put the text of the form "Other programs" in the file
`~/.copilot/mcp-config.json`. When the file has other servers, add only the entry `dmn-workbench`
to its `mcpServers`. Start `copilot` again. `/mcp` shows the server.

The settings look like this (the paths are those of your computer):

```json
{
  "servers": {
    "dmn-workbench": {
      "type": "stdio",
      "command": "C:\\Users\\you\\AppData\\Local\\Programs\\DMN Workbench\\DMN Workbench.exe",
      "args": ["C:\\Users\\you\\AppData\\Local\\Programs\\DMN Workbench\\resources\\app.asar\\dist\\bridge.cjs"],
      "env": { "ELECTRON_RUN_AS_NODE": "1" }
    }
  }
}
```

`ELECTRON_RUN_AS_NODE` makes the program of the app run the bridge file as Node.js, with no
window. So the user needs no Node.js of their own.

## How it is built

| File | What it does |
|---|---|
| `src/main.ts` | The main program of Electron: the window, the menu, the folders, the MCP server, the dialog. |
| `pages/bar.html`, `pages/bar.js` | The bar at the top of the main window, with the menus. It is a page of its own in a small view (`WebContentsView`) at the top left. While a menu is open, the view is larger. The workbench page gets no bridge: the app adds a small style to it, which keeps the height of the bar free. |
| `src/settings.ts` | The settings file: recent folders, the token, the port, the place of the window, the check for updates. |
| `src/update.ts` | The automatic update: when to look, which copies can update, and the check of the signature of the update list. `main.ts` uses it with electron-updater. |
| `src/source.ts` | The actions for the MCP server. A call goes to the folder that is open at that moment. |
| `src/connect.ts` | The settings text for a client. |
| `src/bridge.ts` | The bridge program for an assistant that starts a command. It is built to `dist/bridge.cjs`. |
| `src/preload.ts` | The bridge between the two pages of the app itself and the main program. |
| `pages/` | The start page and the dialog. Plain HTML, CSS and JavaScript. |
| `build.mjs` | Bundles `main.ts` and `preload.ts` to `dist/`. Electron is not in the bundle. |

For a folder, the main program calls `startWorkbench` of the host core with `assistantKind: 'mcp'`
and loads its address in the window. The address has a random first part, as in the canvas.

The MCP server starts once, when the app starts, and runs until the app closes. It does not stop
when the user closes a folder: an action then answers "No folder is open in DMN Workbench". So an
assistant keeps its connection when the user changes the folder.

## The installer

`npm run dist -w @dmn-workbench/host-desktop` (after `npm run build`) makes
`packages/host-desktop/release/DMN-Workbench-Setup-<version>.exe` with electron-builder. The
settings are in `electron-builder.yml`.

- `stage.mjs` first copies what the app needs next to its program to `staged/workbench`: the built
  page, the wizard compiler, the skills and the icon. In the installed app they are in
  `resources\workbench`.
- The program itself (`dist/` and `pages/`) is in `resources\app.asar`. All code is bundled, so the
  app has no `node_modules`.
- The installer is an NSIS installer for one user, for x64. It is about 110 MB.
- `npm run pack` makes only the unpacked app (`release/win-unpacked`), and `npm run test:installed`
  runs the app test on it. CI does both on Windows.
- A release tag builds the installer on Windows, tests the packed app, and adds the installer, its
  block map and the update list `latest.yml` (with its signature) to the release
  (`.github/workflows/release.yml`).
- For Linux: `npm run dist:linux -w @dmn-workbench/host-desktop` makes the AppImage and the deb
  package (on a Linux computer). `npm run pack:linux` makes the unpacked app
  (`release/linux-unpacked`). A release tag builds the two on Ubuntu, tests the packed app, and adds
  them with `latest-linux.yml` to the release.
- The settings name the repository as the place of new versions (`publish`). The build writes that
  into the app (`resources/app-update.yml`). The build itself publishes nothing (`--publish never`).
- An AppImage has its files in a folder that is new at each start. So the app copies the bridge
  file to the data folder of the user, and the settings text for an assistant names the AppImage
  file and that copy.
- The icon is `build/icon.svg`. `build/icon.png` is that drawing at 512 pixels.

## The files of the user

The app keeps three files in the data folder of the user (on Windows `%APPDATA%\DMN Workbench`, that is
`~\AppData\Roaming\DMN Workbench`; on Linux `~/.config/DMN Workbench`):

| File | Content |
|---|---|
| `settings.json` | The recent folders, the token and the port of the MCP server, if the token is asked for (`tokenRequired`), the place of the window, if the app looks for a new version at the start (`updateCheck`), and when it last looked (`lastUpdateCheck`). |
| `view.json` | The view of the user: tiles or one view at a time, the layout of the tiles, the sizes of the panes, and the last model of each folder. The workbench page has a new address at each start, so the app gives these entries to the page when it loads, and the page sends back what changes (`view.js`, see `packages/host-core/src/view-store.ts`). The Copilot canvas keeps the same in `~/.dmn-workbench/view.json`. |
| `connection.json` | Only while the app runs: the address, the token, the version, the process and the open folder. A program of the same user reads it to find the running app. The app removes it when it closes. |

The token and the port stay the same between runs. So the settings that the user gave to an
assistant stay valid. When another program has taken the port, the app takes a free port, and the
user must copy the settings again.

## Security

- The window runs each page in a sandbox, with no Node.js and with context isolation.
- The workbench page comes from the local server and gets no bridge to the main program. Only the
  two pages of the app itself (files of the app) get the bridge, and the main program checks the
  sender of each call.
- A page cannot open another window or go to another site. A link to the web opens in the browser
  of the user. One exception: the workbench page of the main window can open the page `popout.html` of
  its own local server, for a view in a window of its own. That window runs in the same sandbox, gets no
  bridge, and can open no window itself.
- A page gets no permission but to write to the clipboard.
- The app installs a new version only after it has asked, and only a file whose hash is in the
  update list of the release (see "New versions").
- The two pages of the app have a content security policy: only their own files, no inline script.
- The MCP server: see "Security" in [mcp-server.md](mcp-server.md).

## Tests

- `npm test -w @dmn-workbench/host-desktop`: the parts without a window (settings, settings text,
  actions), and the bridge, started as a command with a real MCP client over stdio.
- `npm run check:desktop`: the app, started for real. Playwright drives Electron. The test opens a
  folder, connects a real MCP client, makes and accepts a proposal, uses the dialog, answers the
  question about changes that are not saved, and starts the app a second time. It also takes the
  settings text from the dialog and starts the bridge with it, as an assistant does. It fails when the
  word "Copilot" shows in a page or in the menu. It opens a view in a window of its own, and checks that
  no other address gets a window. CI runs it on Windows and on Linux.
- The update: the test of the parts without a window checks when the app looks, which copies can
  update, and the signature of the update list. The app test checks the setting in the menu. No test
  installs a new version: that needs two releases.

Arguments for tests and for a shortcut: `--folder <path>` opens that folder at the start, and
`--data <path>` keeps the settings in that folder. With `--data` the app does not look for a new
version.
