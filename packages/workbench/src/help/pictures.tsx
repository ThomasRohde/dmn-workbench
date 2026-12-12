/**
 * The small drawings of the Help view: the screen, the node shapes, the line kinds, key caps and
 * small tables. They are drawn with SVG and HTML, with the shapes and colours of the workbench itself.
 */
import { hasChat } from '../assistant';
import type { ComponentChildren } from 'preact';
import { HIT_DEMO } from './feel-data';

export type NodeKindName = 'decision' | 'inputData' | 'bkm' | 'knowledgeSource' | 'decisionService' | 'textAnnotation';
export type LineKindName = 'information' | 'knowledge' | 'authority' | 'association';

/** The outline of a node, the same paths as on the Map. */
function outline(kind: NodeKindName, w: number, h: number) {
  if (kind === 'decision') return <rect class="hp-shape" width={w} height={h} rx="4" />;
  if (kind === 'inputData') return <rect class="hp-shape" width={w} height={h} rx={h / 2} />;
  if (kind === 'bkm') return <path class="hp-shape" d={`M12 0H${w}V${h - 12}L${w - 12} ${h}H0V12Z`} />;
  if (kind === 'knowledgeSource') return <path class="hp-shape" d={`M0 0H${w}V${h - 6}C${w * 0.8} ${h - 16} ${w * 0.7} ${h + 5} ${w / 2} ${h - 5}C${w * 0.3} ${h - 15} ${w * 0.2} ${h + 4} 0 ${h - 4}Z`} />;
  if (kind === 'decisionService') return <><rect class="hp-shape hp-service" width={w} height={h} rx="12" /><path class="hp-divider" d={`M0 ${h / 2}H${w}`} /></>;
  return <path class="hp-bracket" d={`M12 0H0V${h}H12`} />;
}

export function NodePicture({ kind, label }: { kind: NodeKindName; label: string }) {
  const w = 132, h = kind === 'decisionService' ? 64 : 46;
  return (
    <svg class="hp-node" viewBox={`-3 -3 ${w + 6} ${h + 9}`} width={w + 6} height={h + 9} role="img" aria-label={`The shape of ${label}`}>
      {outline(kind, w, h)}
      <text class={`hp-node-text${kind === 'decision' ? ' strong' : ''}${kind === 'textAnnotation' ? ' note' : ''}`} x={kind === 'textAnnotation' ? 18 : w / 2} y={kind === 'decisionService' ? 20 : h / 2 + (kind === 'knowledgeSource' ? 1 : 5)} text-anchor={kind === 'textAnnotation' ? 'start' : 'middle'}>{label}</text>
    </svg>
  );
}

function Markers() {
  return (
    <defs>
      <marker id="hp-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.5L10 5L0 9.5z" class="hp-mk-fill" /></marker>
      <marker id="hp-open" viewBox="0 0 12 12" refX="10.5" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto"><path d="M1.5 1.5L10.5 6L1.5 10.5" class="hp-mk-line" /></marker>
      <marker id="hp-dot" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><circle cx="5" cy="5" r="4" class="hp-mk-fill" /></marker>
    </defs>
  );
}
const markerOf = (kind: LineKindName) => (kind === 'information' ? 'url(#hp-arrow)' : kind === 'knowledge' ? 'url(#hp-open)' : kind === 'authority' ? 'url(#hp-dot)' : undefined);

export function LinePicture({ kind, label }: { kind: LineKindName; label: string }) {
  return (
    <svg class="hp-line" viewBox="0 0 132 24" width="132" height="24" role="img" aria-label={`The line of ${label}`}>
      <Markers />
      <path class={`hp-edge ${kind}`} d="M6 12H122" marker-end={markerOf(kind)} />
    </svg>
  );
}

/** One key, or a few keys that are pressed together: <Keys k="Ctrl|K" />. "or" and "," stay as words. */
export function Keys({ k }: { k: string }) {
  if (/click|drag| at the /i.test(k)) return <span class="hp-key-text">{k}</span>;
  return <span class="hp-keys">{k.split(/(\|| or |, )/).map(part => (part === '|' ? ' ' : / or |, /.test(part) || !part ? part : <kbd>{part}</kbd>))}</span>;
}

/** A small table in the look of the decision table of Focus. `hit` marks the rule that gives the result. */
export function TinyTable({ inputs, outputs, rules, hit, also, caption, policy }: { inputs: string[]; outputs: string[]; rules: string[][]; hit?: number; also?: number[]; caption?: string; policy?: string }) {
  return (
    <figure class="hp-fig">
      <div class="hp-table-scroll">
        <table class="hp-dt">
          <thead>
            <tr class="hp-dt-groups"><th class="hp-dt-idx">{policy && <span class="hp-policy" title="The hit policy, in the corner cell">{policy}</span>}</th><th colSpan={inputs.length}>{inputs.length === 1 ? 'Input' : 'Inputs'}</th><th colSpan={outputs.length} class="out">{outputs.length === 1 ? 'Output' : 'Outputs'}</th></tr>
            <tr><th class="hp-dt-idx" />{inputs.map(i => <th class="in">{i}</th>)}{outputs.map(o => <th class="out">{o}</th>)}</tr>
          </thead>
          <tbody>
            {rules.map((r, i) => (
              <tr class={hit === i ? 'hit' : also?.includes(i) ? 'also' : ''}>
                <td class="hp-dt-idx">{hit === i ? '✓' : i + 1}</td>
                {r.map((c, k) => <td class={k >= inputs.length ? 'out' : ''}>{c}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

/** The rules that match, in words: "rule 3 matches", "rule 1 and rule 2 match", "no rule matches". */
const matchWords = (matches: number[]) =>
  !matches.length ? 'no rule matches' : matches.length === 1 ? `rule ${matches[0] + 1} matches` : `${matches.slice(0, -1).map(m => `rule ${m + 1}`).join(', ')} and rule ${matches[matches.length - 1] + 1} match`;

/** The demo table that shows the hit policies, with the rules that match the score of the examples below. */
export function HitDemoTable({ score, matches }: { score: number | null; matches: number[] }) {
  return (
    <TinyTable policy="?" inputs={[HIT_DEMO.input]} outputs={[HIT_DEMO.outputName]} rules={HIT_DEMO.rules.map(r => [r.when, r.then])} also={matches}
      caption={`The table of the examples below. ${score === null ? 'Type a score to see which rules match' : `For the score ${score}, ${matchWords(matches)}`}. The list of output values is ${HIT_DEMO.outputValues}.`} />
  );
}

/** A small Map: two inputs, a function, three decisions. The names are those of the loan sample. */
export function MapPicture() {
  const node = (kind: NodeKindName, x: number, y: number, label: string, w = 124, h = 40) => (
    <g transform={`translate(${x} ${y})`}>{outline(kind, w, h)}<text class={`hp-node-text${kind === 'decision' ? ' strong' : ''}`} x={w / 2} y={h / 2 + 4.5} text-anchor="middle">{label}</text></g>
  );
  return (
    <figure class="hp-fig">
      <svg class="hp-map" viewBox="0 0 560 250" role="img" aria-label="The Map of the loan sample: the inputs Loan request and Applicant at the bottom, the decisions Affordability and Credit risk category above them, and the decision Pre-approval at the top. The function Monthly instalment stands beside Affordability.">
        <Markers />
        <path class="hp-edge information" d="M150 190V150" marker-end="url(#hp-arrow)" />
        <path class="hp-edge information" d="M390 190L190 150" marker-end="url(#hp-arrow)" />
        <path class="hp-edge information" d="M400 190V150" marker-end="url(#hp-arrow)" />
        <path class="hp-edge information" d="M160 110L260 62" marker-end="url(#hp-arrow)" />
        <path class="hp-edge information" d="M400 110L300 62" marker-end="url(#hp-arrow)" />
        <path class="hp-edge knowledge" d="M40 80L110 110" marker-end="url(#hp-open)" />
        {node('decision', 218, 20, 'Pre-approval')}
        {node('decision', 88, 110, 'Affordability')}
        {node('decision', 330, 110, 'Credit risk category', 150)}
        {node('bkm', 4, 40, 'Monthly instalment', 132)}
        {node('inputData', 88, 190, 'Loan request')}
        {node('inputData', 338, 190, 'Applicant')}
        <g class="hp-chip" transform="translate(290 9)"><rect width="84" height="20" rx="10" /><text x="42" y="14" text-anchor="middle">"Approved"</text></g>
        <g class="hp-chip" transform="translate(432 99)"><rect width="74" height="20" rx="10" /><text x="37" y="14" text-anchor="middle">"Medium"</text></g>
      </svg>
      <figcaption>The loan sample on the Map. Inputs are at the bottom. Each line goes from what is read to the decision that reads it. The small labels show the results for the selected test case.</figcaption>
    </figure>
  );
}

/** The screen with numbers on its parts. The legend under it says what each number is. */
export function ScreenPicture({ legend }: { legend: ComponentChildren }) {
  const dot = (n: number, x: number, y: number) => <g class="hp-callout" transform={`translate(${x} ${y})`}><circle r="10" /><text y="4" text-anchor="middle">{n}</text></g>;
  return (
    <figure class="hp-fig hp-screen-fig">
      <svg class="hp-screen" viewBox="0 0 640 372" role="img" aria-label="A drawing of the workbench screen with tiles. The top bar is at the top, with icon buttons at the right. The view Map is on the left and the view Focus is on the right. The view Tests is at the bottom.">
        <rect class="hp-s-frame" x="1" y="1" width="638" height="370" rx="8" />
        {/* top bar */}
        <path class="hp-s-rule" d="M1 44H639" />
        <text class="hp-s-brand" x="16" y="28">DMN Workbench</text>
        <text class="hp-s-file" x="126" y="28">loan-pre-approval.dmn</text>
        <path class="hp-s-ico" d="M520 14h14v12h-14zM527 14v7M520 21h14" />
        <circle class="hp-s-ico" cx="551" cy="19" r="4.5" /><path class="hp-s-ico" d="M554.5 22.5l3.5 3.5" />
        {hasChat() && <><rect class="hp-s-btn" x="568" y="10" width="24" height="20" rx="3" /><rect class="hp-s-ico" x="574" y="17" width="12" height="7.5" rx="3.2" /><path class="hp-s-ico" d="M576 17v-1.500a2 2 0 0 1 4 0v1.500a2 2 0 0 1 4-1.500v1.500" /></>}
        <rect class="hp-s-btn primary" x="600" y="10" width="24" height="20" rx="3" /><path class="hp-s-play" d="M609 15l8 5l-8 5z" />
        {/* the tabs of the tiles */}
        <path class="hp-s-rule soft" d="M1 59H639" />
        <text class="hp-s-tab on" x="16" y="55">Map</text><path class="hp-s-tabline" d="M14 58H36" />
        <text class="hp-s-tab on" x="318" y="55">Focus</text><path class="hp-s-tabline" d="M316 58H344" />
        {/* map */}
        <path class="hp-s-rule" d="M300 44V262" />
        <text class="hp-s-cap" x="16" y="72">ADD  Decision  Input data  …</text>
        <g transform="translate(108 78)"><rect class="hp-shape" width="84" height="26" rx="3" /><text class="hp-s-node" x="42" y="17" text-anchor="middle">Pre-approval</text></g>
        <g transform="translate(34 138)"><rect class="hp-shape" width="84" height="26" rx="3" /><text class="hp-s-node" x="42" y="17" text-anchor="middle">Affordability</text></g>
        <g transform="translate(176 138)"><rect class="hp-shape sel" width="100" height="26" rx="3" /><text class="hp-s-node" x="50" y="17" text-anchor="middle">Credit risk category</text></g>
        <g transform="translate(34 204)"><rect class="hp-shape" width="84" height="26" rx="13" /><text class="hp-s-node" x="42" y="17" text-anchor="middle">Loan request</text></g>
        <g transform="translate(184 204)"><rect class="hp-shape" width="84" height="26" rx="13" /><text class="hp-s-node" x="42" y="17" text-anchor="middle">Applicant</text></g>
        <path class="hp-s-edge" d="M76 204V166M226 204V166M214 204L96 166M80 138L140 106M222 138L162 106" />
        {/* focus */}
        <text class="hp-s-title" x="318" y="76">Credit risk category</text>
        <rect class="hp-s-pill" x="318" y="82" width="74" height="16" rx="8" /><text class="hp-s-small" x="355" y="94" text-anchor="middle">Decision table</text>
        <rect class="hp-s-pill ok" x="398" y="82" width="110" height="16" rx="8" /><text class="hp-s-small ok" x="453" y="94" text-anchor="middle">No gaps or overlaps</text>
        <g class="hp-s-grid">
          <rect x="318" y="110" width="304" height="20" class="head" />
          <rect x="522" y="110" width="100" height="126" class="out" />
          <rect x="318" y="152" width="304" height="21" class="hit" />
          <path d="M318 130H622M318 152H622M318 173H622M318 194H622M318 215H622M318 236H622M340 110V236M432 110V236M522 110V236" />
        </g>
        <text class="hp-s-small strong" x="346" y="124">credit score</text><text class="hp-s-small strong" x="438" y="124">age</text><text class="hp-s-small strong" x="528" y="124">Credit risk category</text>
        {[['>= 720', '-', '"Low"'], ['[620..720)', '>= 25', '"Medium"'], ['[620..720)', '< 25', '"High"'], ['< 620', '-', '"High"']].map((r, i) => (
          <>
            <text class="hp-s-mono muted" x="329" y={145 + i * 21} text-anchor="middle">{i === 1 ? '✓' : i + 1}</text>
            <text class="hp-s-mono" x="346" y={145 + i * 21}>{r[0]}</text><text class="hp-s-mono" x="438" y={145 + i * 21}>{r[1]}</text><text class="hp-s-mono" x="528" y={145 + i * 21}>{r[2]}</text>
          </>
        ))}
        <text class="hp-s-small" x="318" y="254">Why "Medium"? Rule 2 matched. Credit score 668 is in [620..720) …</text>
        {/* rail */}
        <path class="hp-s-rule" d="M1 262H639" />
        <text class="hp-s-tab on" x="16" y="273">Tests</text><path class="hp-s-tabline" d="M14 276H40" />
        <text class="hp-s-title small" x="16" y="288">Test cases</text>
        {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <rect class={`hp-s-seg${i === 3 ? ' bad' : ''}`} x={92 + i * 16} y="280" width="13" height="8" rx="2" />)}
        <text class="hp-s-small ok" x="232" y="288">7 passed</text><text class="hp-s-small bad" x="278" y="288">1 failed</text>
        <path class="hp-s-rule soft" d="M16 300H624M16 322H624M16 344H624" />
        <rect class="hp-s-rowsel" x="16" y="301" width="608" height="21" />
        <text class="hp-s-small muted" x="20" y="297">Case</text><text class="hp-s-small muted" x="210" y="297">Affordability</text><text class="hp-s-small muted" x="320" y="297">Credit risk category</text><text class="hp-s-small muted" x="460" y="297">Pre-approval</text><text class="hp-s-small muted" x="580" y="297">Result</text>
        {[['Medium risk, can pay', 'true', '"Medium"', '"Approved"', 'Pass'], ['Low risk', 'true', '"Low"', '"Approved"', 'Pass'], ['Score at limit 620', 'true', '"Medium"', '"Approved"', 'Fail']].map((r, i) => (
          <>
            <text class="hp-s-small strong" x="20" y={316 + i * 22}>{r[0]}</text><text class="hp-s-mono" x="210" y={316 + i * 22}>{r[1]}</text><text class="hp-s-mono" x="320" y={316 + i * 22}>{r[2]}</text><text class="hp-s-mono" x="460" y={316 + i * 22}>{r[3]}</text>
            <text class={`hp-s-small ${r[4] === 'Pass' ? 'ok' : 'bad'}`} x="580" y={316 + i * 22}>{r[4]}</text>
          </>
        ))}
        {dot(1, 506, 12)}{dot(2, 20, 100)}{dot(3, 612, 74)}{dot(4, 120, 262)}{dot(5, 250, 44)}
      </svg>
      <figcaption>{legend}</figcaption>
    </figure>
  );
}
