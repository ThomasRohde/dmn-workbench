# Code signing policy

This page says how the files of a DMN Workbench release are made, who can change them, and how
they are signed. It is the policy that the SignPath Foundation asks an open source project to
publish.

## The state today

The installer for Windows is **not signed yet**. The project has applied, or will apply, for free
code signing by the SignPath Foundation. Until the SignPath Foundation has said yes, Windows shows
"Windows protected your PC" at the first start of the installer.

When the installer is signed, this is true:

> Free code signing provided by [SignPath.io](https://signpath.io), certificate by
> [SignPath Foundation](https://signpath.org).

Windows then shows "SignPath Foundation" as the publisher.

## What is signed

- `DMN-Workbench-Setup-<version>.exe`: the installer of the desktop app for Windows, and the
  program files in it.

Nothing else is signed with the certificate. The packages for Linux (`.AppImage`, `.deb`) and the
zip file of the extension are not signed with it.

## Where the files come from

- All source code is in the public repository
  [ThomasRohde/dmn-workbench](https://github.com/ThomasRohde/dmn-workbench), under the MIT licence.
- Each release file is built by GitHub Actions from a tag of that repository, with the workflow
  [`.github/workflows/release.yml`](../.github/workflows/release.yml). No release file is built on
  the computer of a person.
- The build takes its packages from the npm registry, with the versions that `package-lock.json`
  fixes. The project signs its own program only. Programs of other projects that the installer
  holds (Electron and the packages of the build) are signed only as parts of this program.
- The workflow tests the built app before it adds a file to the release.

## The people and their roles

| Role | Who | What the role can do |
|---|---|---|
| Author and committer | [Thomas Klok Rohde](https://github.com/ThomasRohde) | Writes and changes the source code. |
| Reviewer | [Thomas Klok Rohde](https://github.com/ThomasRohde) | Reads and merges each pull request. Only this role merges to the branch `main`. |
| Approver | [Thomas Klok Rohde](https://github.com/ThomasRohde) | Approves each signing request, after a look at the release that asks for it. |

The project has one maintainer. The account of the maintainer on GitHub uses two-factor sign-in.
An AI assistant writes a large part of the code as pull requests. The maintainer is responsible
for each change that is merged.

A change from another person comes as a pull request. The maintainer reads it before the merge.

## Privacy

The desktop app sends data to another computer in these cases only:

- **The check for a new version.** At the start, and at most one time each day, the app asks
  GitHub (`github.com`) for the newest release of this repository. GitHub sees the request as it
  sees each download: the IP address and the time. The app sends no data about the user, the
  computer or the models. The menu Help has "Check for updates at the start" to turn the check off.
- **A link that the user opens.** A link to the web opens in the browser of the user.

The app has no telemetry and no accounts. The models stay in the folder of the user. An AI
assistant that the user connects to the app is a program of the user: what it sends, and to whom,
is a matter of that program.

The extension for the GitHub Copilot app sends nothing by itself. A request to Copilot goes
through the GitHub Copilot app, under the terms of that app.

## The update list

Apart from the signature for Windows, each release signs its update list (`latest.yml`,
`latest-linux.yml`) with a key of the repository. The desktop app has the public key built in, and
it installs a new version by itself only when the signature of the list is right and the hash of
the file is the hash in the list. [desktop-app.md](desktop-app.md) has the details.

## How to report a problem

See [SECURITY.md](../SECURITY.md). To report a file that has the signature of this project but
does not come from it, write to the maintainer in the same way, and to the SignPath Foundation
(`support@signpath.io`).
