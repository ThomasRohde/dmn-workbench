/**
 * The files next to a model: `<name>.tests.yaml` (the test cases) and `<name>.wizard.yaml` (the wizard sidecar).
 * A workspace can have them with the ending `.yml`. The file list of the server says so, and the page then reads
 * and writes that file. A new file always gets the ending `.yaml`.
 */
const other = new Map<string, { tests?: string; sidecar?: string }>();

/** Take the names from the file list of the server. */
export function setCompanions(files: { path: string; testsFile?: string; sidecarFile?: string }[]) {
  other.clear();
  for (const f of files) if (f.testsFile || f.sidecarFile) other.set(f.path, { tests: f.testsFile, sidecar: f.sidecarFile });
}
const base = (dmnPath: string) => dmnPath.replace(/\.dmn$/i, '');
export const testsPathFor = (dmnPath: string) => other.get(dmnPath)?.tests ?? base(dmnPath) + '.tests.yaml';
export const sidecarPathFor = (dmnPath: string) => other.get(dmnPath)?.sidecar ?? base(dmnPath) + '.wizard.yaml';
