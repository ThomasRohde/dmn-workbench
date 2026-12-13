/**
 * The part "Decision service" of the Export dialog (since 1.19): choose the decision service that a build exports,
 * see what it takes and gives, keep the choice in <name>.service.yaml, and copy the command that builds a target.
 * A model with no service gets a proposal of one, made from its top decisions.
 */
import { useEffect, useState } from 'preact/hooks';
import { listTargets } from '@dmn-workbench/wizard/targets';
import { SEMVER } from '@dmn-workbench/wizard/decision/service-file';
import * as engine from '../engine';
import { isDirty, propose, saveServiceChoice, serviceChoice, toast, type State } from '../store';
import { servicePathFor } from '../companions';
import { clipboard } from '../windows';
import { IconCopy, IconSave } from '../components/icons';
import { buildCommand, serviceFacts, servicesOf, withNewService } from './service';

/** The targets built from the decisions of a model, from the list of targets of the compiler. */
const TARGETS = listTargets().filter(t => t.from === 'decisions');
const baseName = (path: string) => path.split('/').pop() ?? path;
const names = (list: string[]) => (list.length ? list.join(', ') : 'none');

export interface PreviewChoice { service: string; version?: string }

export function ServiceSection({ s, busy, run, preview }: { s: State; busy: string; run: (name: string, work: () => Promise<void>) => () => void; preview: (choice: PreviewChoice) => void }) {
  const model = s.model!;
  const file = s.filePath;
  const services = servicesOf(model);
  const read = serviceChoice(s);
  const saved = { service: read.file?.service, version: read.file?.version };
  const [service, setService] = useState(saved.service ?? '');
  const [version, setVersion] = useState(saved.version ?? '');
  const [target, setTarget] = useState(TARGETS[0]?.name ?? 'apm');
  // the file changed on disk (or was written): the form follows it
  useEffect(() => { setService(saved.service ?? ''); setVersion(saved.version ?? ''); }, [s.serviceText]);
  const chosen = services.find(x => x.name === service);
  const facts = chosen ? serviceFacts(model, chosen) : null;
  const versionWrong = version.trim() !== '' && !SEMVER.test(version.trim());
  const changed = service !== (saved.service ?? '') || version.trim() !== (saved.version ?? '');
  const missing = saved.service !== undefined && !services.some(x => x.name === saved.service);
  const runOf = s.serviceRun;
  const counts = runOf?.cases ? { pass: runOf.cases.filter(c => c.pass === true).length, fail: runOf.cases.filter(c => c.pass === false).length } : null;
  const targetInfo = TARGETS.find(t => t.name === target);
  // a cleared service or version has no option on the command line: the saved file would win
  const choice = { service, version: version.trim() || undefined };
  const command = file ? buildCommand(baseName(file), target, choice, saved) : undefined;
  const stale = isDirty(s) || s.diskChanged;

  const save = run('save-service', async () => {
    if (versionWrong) throw new Error(`The version "${version}" is not a semantic version such as 1.0.0.`);
    const path = await saveServiceChoice({ service: service || undefined, version: version.trim() || undefined });
    toast(`Saved ${baseName(path)} next to the model. A build on the command line now makes the same.`);
  });
  const copy = run('copy-command', async () => {
    if (!command) return;
    try { await clipboard()!.writeText(command); } catch { throw new Error(`The clipboard cannot be used here. The command is: ${command}`); }
    toast('The command is on the clipboard. Run it in the folder of the model.');
  });
  const make = run('make-service', async () => {
    const made = withNewService(model);
    if (!made) throw new Error('The model has no decision yet.');
    propose({
      title: 'Make a decision service',
      description: `A decision service "${made.name}" with the top decisions as its results (${made.outputs.join(', ')}), and the decisions that they need inside it. Accept it, then choose it here.`,
      dmn: engine.serializeDmn(made.model),
    });
    toast('The new decision service shows as a proposal on the Map. Accept it or reject it.');
  });

  return (
    <section class="ex-part" aria-labelledby="ex-service" data-export-service>
      <div class="ex-head">
        <h3 id="ex-service">Decision service</h3>
        <p class="muted small">For a program or an agent: a build makes the decisions of one decision service with the engine, and runs the test cases as the service runs them. The choice is kept in {file ? baseName(servicePathFor(file)) : 'the service file'} next to the model, so that a build on the command line makes the same.</p>
      </div>
      {read.problems.filter(p => p.severity === 'error').map(p => <p class="ex-empty" role="alert">{p.message}</p>)}
      {!services.length ? (
        <div class="ex-actions">
          <p class="ex-empty">The model has no decision service. A build then offers its top decisions.</p>
          <button class="btn" data-export="make-service" disabled={!!busy || !!s.proposal} title="Propose a decision service with the top decisions as its results. You accept it or reject it." onClick={make}>Make a decision service</button>
        </div>
      ) : (
        <>
          <div class="ex-options">
            <label class="ex-select">Service
              <select class="input" value={service} data-service-pick onChange={e => setService((e.target as HTMLSelectElement).value)}>
                <option value="">None: the default of the target</option>
                {services.map(x => <option value={x.name}>{x.name}</option>)}
              </select>
            </label>
            <label class="ex-select">Version of the model
              <input class={`input${versionWrong ? ' bad' : ''}`} value={version} placeholder="1.0.0" size={10} data-service-version aria-invalid={versionWrong} onInput={e => setVersion((e.target as HTMLInputElement).value)} />
            </label>
            <label class="ex-select">Target
              <select class="input" value={target} data-service-target onChange={e => setTarget((e.target as HTMLSelectElement).value)}>
                {TARGETS.map(t => <option value={t.name}>{t.name}</option>)}
              </select>
            </label>
          </div>
          {missing && <p class="ex-empty" role="alert">The service file chooses "{saved.service}", but the model has no decision service with this name. A build stops. Choose a service and save.</p>}
          {facts && (
            <dl class="ex-facts" data-service-facts>
              <dt>Inputs</dt><dd>{names(facts.inputs)}</dd>
              {facts.given.length > 0 && <><dt>Given by the caller</dt><dd>{names(facts.given)}</dd></>}
              <dt>Results</dt><dd>{names(facts.outputs)}</dd>
              <dt>Steps inside</dt><dd>{facts.inside}</dd>
            </dl>
          )}
          {targetInfo && <p class="muted small">{targetInfo.summary}</p>}
          <div class="ex-actions">
            <button class="btn primary" data-export="save-service" disabled={!!busy || !file || !changed || versionWrong} title="Write the choice into the service file next to the model" onClick={save}><IconSave />Save the choice</button>
            {chosen && <button class="btn" data-export="preview-case" disabled={!!busy} onClick={() => preview(choice)}>Preview one case</button>}
            <button class="btn" data-export="copy-command" disabled={!!busy || !command || versionWrong || stale} title="Put the command that builds the target on the clipboard" onClick={copy}><IconCopy />Copy command</button>
            {!s.proposal && <button class="btn ghost" data-export="make-service" disabled={!!busy} title="Propose one more decision service, with the top decisions as its results" onClick={make}>Make a decision service</button>}
          </div>
          {stale && <p class="muted small">Save or reload before you copy a command. A build reads the files on disk.</p>}
          {file && !command && <p class="muted small" data-service-unsaved>{saved.service && !service ? `Save the choice first. The service file keeps the service "${saved.service}", and the command line cannot clear it.` : version.trim() !== (saved.version ?? '') ? 'Save the choice first. A build takes the version of the model from the service file only.' : 'The command cannot quote this file or service name. Save the choice or use a simpler file name.'}</p>}
          {runOf?.error && <p class="ex-empty" role="alert" data-service-run>The test cases did not run as the service "{runOf.service}": {runOf.error}</p>}
          {counts && <p class={`small ${counts.fail ? 'bad-text' : 'muted'}`} data-service-run>As the service "{runOf!.service}" runs them (as a build does): {counts.pass} of {counts.pass + counts.fail} test cases pass.{counts.fail ? ' A build stops at a failing case: see the test rail.' : ''}</p>}
        </>
      )}
    </section>
  );
}
