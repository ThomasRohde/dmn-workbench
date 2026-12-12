# Changelog of @trohde/dmn

This file lists the changes of the npm package `@trohde/dmn` (the command `dmn`) that a user can notice.

The form follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

Since 1.26.2 the package has its own version and its own release (the Git tag `dmn-v<version>`). Before, it had the
version of DMN Workbench, and each release of DMN Workbench published it: its changes up to 1.26.1 are in the
[change log of DMN Workbench](https://github.com/ThomasRohde/dmn-workbench/blob/main/CHANGELOG.md).

## [Unreleased]

## [1.26.2] - 2026-12-12

### Changed

- The package has its own version and its own release, so a change of the command can come out without a release
  of DMN Workbench. `dmn --version`, `WIZARD_VERSION`, the `version` of `--json`, and the files that `dmn` writes
  (for example `builtWith` and "written by @trohde/dmn") name the version of this package. The engine in the
  files has the same version. Each release on GitHub (tag `dmn-v<version>`) has the file
  `trohde-dmn-<version>.tgz`.
