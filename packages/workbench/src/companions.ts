/**
 * The files next to a model: `<name>.tests.yaml` (the test cases), `<name>.wizard.yaml` (the wizard sidecar) and
 * `<name>.service.yaml` (what a build exports, since 1.19).
 * A workspace can have them with the ending `.yml`. The file list of the server says so, and the page then reads
 * and writes that file. A new file always gets the ending `.yaml`.
 */
const other = new Map<string, { tests?: string; sidecar?: string; service?: string }>();

/** Take the names from the file list of the server. */
export function setCompanions(files: { path: string; testsFile?: string; sidecarFile?: string; serviceFile?: string }[]) {
  other.clear();
  for (const f of files) if (f.testsFile || f.sidecarFile || f.serviceFile) other.set(f.path, { tests: f.testsFile, sidecar: f.sidecarFile, service: f.serviceFile });
}
const base = (dmnPath: string) => dmnPath.replace(/\.dmn$/i, '');
export const testsPathFor = (dmnPath: string) => other.get(dmnPath)?.tests ?? base(dmnPath) + '.tests.yaml';
export const sidecarPathFor = (dmnPath: string) => other.get(dmnPath)?.sidecar ?? base(dmnPath) + '.wizard.yaml';
export const servicePathFor = (dmnPath: string) => other.get(dmnPath)?.service ?? base(dmnPath) + '.service.yaml';
