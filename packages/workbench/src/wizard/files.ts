/** The files of a wizard, next to the model: `<name>.wizard.yaml` (the sidecar) and `<name>.wizard.html` (the built file). */
export const sidecarPathFor = (dmnPath: string) => dmnPath.replace(/\.dmn$/i, '') + '.wizard.yaml';
export const wizardHtmlPathFor = (dmnPath: string) => dmnPath.replace(/\.dmn$/i, '') + '.wizard.html';
export const baseName = (path: string) => path.replace(/^.*[\\/]/, '');
/** The editor and the checks work with "\n" line ends only. */
export const normalizeText = (text: string) => text.replace(/\r\n?/g, '\n');
