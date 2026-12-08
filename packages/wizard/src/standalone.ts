/**
 * The script of the compiled HTML file. It reads the embedded data, takes the engine from the
 * `DmnEngine` global (the engine script comes first in the file) and starts the wizard.
 * No network, no storage.
 */
import { mountWizardCore } from './mount';
import type { EngineApi, WizardBundle } from './types';

declare const DmnEngine: EngineApi | undefined;

function start() {
  const root = document.getElementById('wizard-root');
  if (!root) return;
  try {
    const data = document.getElementById('wizard-data');
    const bundle = JSON.parse(data?.textContent ?? 'null') as WizardBundle | null;
    if (!bundle) throw new Error('The file has no wizard data.');
    if (typeof DmnEngine === 'undefined') throw new Error('The decision engine is missing from the file.');
    root.replaceChildren();
    const handle = mountWizardCore(root, { sidecar: bundle.sidecar, dmnXml: bundle.dmnXml, engine: DmnEngine, meta: bundle.meta, ...(bundle.imports?.length ? { imports: bundle.imports } : {}), ...(bundle.images ? { images: bundle.images } : {}) });
    // For tests and for a host page that embeds the file.
    (window as unknown as { dmnWizard?: unknown }).dmnWizard = handle;
  } catch (e) {
    const p = document.createElement('p');
    p.setAttribute('role', 'alert');
    p.className = 'wz-boot-error';
    p.textContent = `This guide cannot start. ${e instanceof Error ? e.message : String(e)}`;
    root.replaceChildren(p);
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
