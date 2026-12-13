/**
 * The text of the Help view, section by section. Plain English: short sentences, one idea in each,
 * the same word for the same thing. Describe only what the workbench does.
 */
import { chatName, inChatApp } from '../chat-name';
import { setState } from '../store';
import { hasThemeSelector } from '../theme';
import type { ComponentChildren } from 'preact';
import { BUILTIN_NAMES } from '../engine';
import { shortcuts } from '../components/Dialogs';
import { assistantKind, hasChat, Who } from '../assistant';
import { BUILTIN_GROUPS, EXAMPLE_CONTEXT_TEXT, FEEL_GROUPS, HIT_POLICY_DEMOS, PROBLEM_EXAMPLES, type BuiltinGroup } from './feel-data';
import { FeelTry, HitPolicyList, ProblemTry } from './FeelTry';
import { Keys, LinePicture, MapPicture, NodePicture, ScreenPicture, TinyTable, type LineKindName, type NodeKindName } from './pictures';
import { NODE_ICON_PATHS, type NodeIconName } from '../node-icons';

export interface HelpSection {
  id: string;
  title: string;
  /** One line for the contents list and for Go to. */
  about: string;
  subs: { id: string; title: string }[];
  body: () => ComponentChildren;
}

const Sub = ({ id, children }: { id: string; children: ComponentChildren }) => <h3 id={`help-${id}`} data-help-anchor={id} tabIndex={-1}>{children}</h3>;
const Note = ({ children, tone }: { children: ComponentChildren; tone?: 'tip' | 'warn' }) => <p class={`hp-note ${tone ?? 'tip'}`}>{children}</p>;
const Ui = ({ children }: { children: ComponentChildren }) => <b class="hp-ui">{children}</b>;
const Code = ({ children }: { children: ComponentChildren }) => <code>{children}</code>;
const File = ({ children }: { children: ComponentChildren }) => <code class="hp-file">{children}</code>;

const NODE_KINDS: { kind: NodeKindName; name: string; label: string; text: string }[] = [
  { kind: 'decision', name: 'Decision', label: 'Pre-approval', text: 'A question with an answer. It has logic: a decision table, a FEEL expression or a boxed expression. A rectangle.' },
  { kind: 'inputData', name: 'Input data', label: 'Applicant', text: 'Facts that come from outside. It has a data type and no logic. A rounded shape.' },
  { kind: 'bkm', name: 'Business knowledge', label: 'Monthly instalment', text: 'A function that decisions can call. It has parameters and logic. Short name: BKM. A rectangle with two cut corners.' },
  { kind: 'knowledgeSource', name: 'Knowledge source', label: 'Credit policy 4.2', text: 'Where a rule comes from: a policy, a law, a person. It has no logic. A shape with a wavy bottom.' },
  { kind: 'decisionService', name: 'Decision service', label: 'Pricing', text: 'A group of decisions that can be called as one function. A frame with round corners around its decisions.' },
  { kind: 'textAnnotation', name: 'Note', label: 'A note for the reader', text: 'Free text for people. It changes no result. Text with a bracket on its left.' },
];
/** The icons in the nodes (node-icons.ts), in three groups. */
const NODE_ICONS: { title: string; items: [NodeIconName, string][] }[] = [
  { title: 'The logic of a decision or a business knowledge model', items: [
    ['table', 'Decision table'], ['feel', 'FEEL expression'], ['context', 'Boxed context'], ['list', 'Boxed list'], ['relation', 'Boxed relation'],
    ['invocation', 'Invocation: a call of a function'], ['function', 'Function'], ['conditional', 'If'], ['filter', 'Filter'], ['loop', 'For'],
    ['some', 'Some'], ['every', 'Every'], ['other', 'A boxed expression that the workbench keeps as it is'], ['empty', 'No logic yet'],
  ] },
  { title: 'The data type of an input', items: [
    ['number', 'Number'], ['text', 'Text (string)'], ['boolean', 'Yes or no (boolean)'], ['date', 'Date, or date and time'], ['time', 'Time'],
    ['duration', 'Duration'], ['structure', 'Structure: a type with fields'], ['list', 'List'], ['any', 'No data type, or a type that is not known'],
  ] },
  { title: 'A knowledge source', items: [['document', 'A document: a policy, a law or a rule book']] },
];
function NodeIconList() {
  return (
    <div class="hp-icon-groups">
      {NODE_ICONS.map(g => (
        <div class="hp-icon-group">
          <p class="hp-icon-title">{g.title}</p>
          <ul class="hp-icons">
            {g.items.map(([name, text]) => (
              <li data-node-icon={name}>
                <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true">{NODE_ICON_PATHS[name].map(d => <path d={d} />)}</svg>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
const LINE_KINDS: { kind: LineKindName; name: string; text: string }[] = [
  { kind: 'information', name: 'Information', text: 'A decision reads an input or another decision. A solid line with a filled arrow.' },
  { kind: 'knowledge', name: 'Knowledge', text: 'A decision or a function calls a function (a BKM or a decision service). A dashed line with an open arrow.' },
  { kind: 'authority', name: 'Authority', text: 'A knowledge source stands behind a decision or a function. A dashed line that ends in a dot.' },
  { kind: 'association', name: 'Association', text: 'A note belongs to a node. A dotted line.' },
];

function KeyList({ titles }: { titles?: string[] }) {
  const groups = titles ? shortcuts().filter(g => titles.includes(g.title)) : shortcuts();
  return (
    <div class="hp-keygroups">
      {groups.map(group => (
        <section class="hp-keygroup" data-key-group={group.title}>
          <h4>{group.title}</h4>
          <dl class="hp-keylist">{group.keys.map(([k, what]) => <><dt><Keys k={k} /></dt><dd>{what}</dd></>)}</dl>
        </section>
      ))}
    </div>
  );
}

/** Every built-in function of the engine, by group. A name that no group has goes to "Other". */
function BuiltinList() {
  const known = new Set(BUILTIN_GROUPS.flatMap(g => g.functions.map(f => f.name)));
  const other = BUILTIN_NAMES.filter(n => !known.has(n));
  const groups: BuiltinGroup[] = other.length ? [...BUILTIN_GROUPS, { id: 'fn-other', title: 'Other', functions: other.map(name => ({ name })) }] : BUILTIN_GROUPS;
  return (
    <>
      {groups.map(g => {
        const withUse = g.functions.filter(f => f.use), bare = g.functions.filter(f => !f.use);
        return (
          <section class="hp-fn-group" data-fn-group={g.id}>
            <h4 id={`help-${g.id}`} data-help-anchor={g.id} tabIndex={-1}>{g.title}</h4>
            <dl class="hp-fn-list">
              {withUse.map(f => (
                <div class="hp-fn" data-fn={f.name}>
                  <dt><code class="hp-fn-name">{f.name}</code></dt>
                  <dd>
                    <span>{f.use}</span>
                    {f.example && <FeelTry feel={f.example} label={`Example of the function ${f.name}: ${f.example}. You can change it.`} />}
                  </dd>
                </div>
              ))}
            </dl>
            {bare.length > 0 && <p class="hp-fn-more">Also: {bare.map((f, i) => <>{i > 0 && ', '}<code class="hp-fn-name" data-fn={f.name}>{f.name}</code></>)}.{g.id === 'fn-range' && ' They compare two ranges in the same way: where one starts and ends against the other.'}</p>}
          </section>
        );
      })}
    </>
  );
}

/** The last step of a request, and where the answer comes. It is not the same in each app. */
function AskLastStep() {
  if (chatName === 'Claude') return <p data-ask-host="claude">The request goes into the chat input of Claude. It is not sent yet: read it there and press <Keys k="Enter" />. Claude answers in the chat. When it gives the answer to the workbench too, the answer shows in a panel at the side. A proposal shows at the top of the workbench.</p>;
  if (inChatApp) return <p data-ask-host="chat">The request goes to the chat that opened the workbench. {chatName} answers in the chat. When it gives the answer to the workbench too, the answer shows in a panel at the side. If the window says that it has no chat, open DMN Workbench from a chat: ask {chatName} to open it.</p>;
  return <p data-ask-host="copilot">The answer comes in a panel at the side. The chat button in the top bar shows the panel again.</p>;
}

const SECTIONS: HelpSection[] = [
  // ------------------------------------------------------------------ 1
  {
    id: 'introduction', title: 'Introduction', about: 'What DMN is, what the workbench is, and the parts of the screen.',
    subs: [{ id: 'intro-dmn', title: 'DMN in five sentences' }, { id: 'intro-workbench', title: 'The workbench' }, { id: 'intro-screen', title: 'The screen' }],
    body: () => (
      <>
        <p class="hp-lead">DMN Workbench is a place to write business decisions, to test them, and to see why each result came out.</p>
        <p data-help-examples><b>Examples.</b> Three full models, from banking and from IT, show what the workbench is for. Each has its test cases, its sources and a wizard. They are on the web page: <a href="https://thomasrohde.github.io/dmn-workbench/#examples" target="_blank" rel="noreferrer">thomasrohde.github.io/dmn-workbench</a>.</p>
        <Sub id="intro-dmn">DMN in five sentences</Sub>
        <ol class="hp-five">
          <li><b>DMN</b> (Decision Model and Notation) is a standard way to write down how a business decision is made. A <b>decision</b> is a question with an answer, such as “Is this loan pre-approved?”.</li>
          <li><b>Input data</b> are the facts that a decision needs, such as the applicant and the loan request.</li>
          <li>A <b>BKM</b> (business knowledge model) is a function that a decision can call, such as “Monthly instalment”.</li>
          <li>A <b>decision table</b> gives the answer with rules in rows: when the inputs are like this, then the result is that.</li>
          <li><b>FEEL</b> is the small formula language of DMN. You use it in the cells of a table and for calculations.</li>
        </ol>
        <div class="hp-kinds three">
          <div class="hp-kind"><NodePicture kind="inputData" label="Applicant" /><span>Input data</span></div>
          <div class="hp-kind"><NodePicture kind="decision" label="Pre-approval" /><span>Decision</span></div>
          <div class="hp-kind"><NodePicture kind="bkm" label="Monthly instalment" /><span>BKM</span></div>
        </div>

        <Sub id="intro-workbench">The workbench</Sub>
        <p>The workbench opens a DMN file (<File>.dmn</File>) of your workspace. You change the model on the screen. The decision engine runs all test cases again after every change. So you see at once what a change does.</p>
        <p>Next to the model there can be three more files. The tests file has the test cases. The wizard sidecar has the wording of a questionnaire that is made from the model. The service file keeps the decision service and the version that a build exports. <a href="#help-files" data-help-go="files">Files and saving</a> says more.</p>
        {hasChat()
          ? <p>{chatName} can read the model, check it and propose changes. You accept or reject each proposal. <a href="#help-copilot" data-help-go="copilot">{chatName}</a> says more.</p>
          : <p>An assistant that you connect can read the model, check it and propose changes. You accept or reject each proposal. <a href="#help-assistant" data-help-go="assistant">Assistants</a> says more.</p>}

        <Sub id="intro-screen">The screen</Sub>
        <ScreenPicture legend={
          <ol class="hp-legend">
            <li><b>The layout button.</b> It opens a menu: the views that are open (also the Wizard and the Help), “Reset layout”, and “One view at a time”.</li>
            <li><b>The Map.</b> The decisions, the inputs and the lines between them. Here you build the structure.</li>
            <li><b>Focus.</b> The editor for the node that is selected: its table or its formula, and why the result came out.</li>
            <li><b>The test rail.</b> The test cases, in the view Tests. The selected case gives the values that you see on the Map and in Focus.</li>
            <li><b>The top bar.</b> The file name, and then buttons with an icon: Undo, Redo, Save, Export, the layout, the keyboard shortcuts, Go to{hasChat() ? `, Ask ${chatName}` : ''} and Run tests. Hold the mouse over a button to read its name.</li>
          </ol>
        } />
        <dl class="hp-defs">
          <div><dt>Tiles</dt><dd>The workbench starts with tiles: the Map, Focus and the tests are views with a tab, and you place them yourself. Drag a tab to a side of a view to split it. Drag a tab onto another tab to put two views in one place. The button at the right of the tabs, or a double click on a tab, gives one view all the room, and gives the room back.</dd></div>
          <div><dt>A window of its own</dt><dd>For a second screen: the button with the arrow, at the right of the tabs, opens the view in front in a window of its own. The view leaves the tiles while it has its window. Both windows show the same model: a change in one shows in the other, and the keys (<Keys k="Ctrl|S" />, <Keys k="Ctrl|K" />, <Keys k="Ctrl|Z" />) work in both. A menu, a dialog or a message shows in the window where you work. <Ui>Back to the workbench</Ui>, or closing the window, makes the view a tile again. A window is not opened again at the next start. Some apps give no second window: then the workbench says so one time, and the button is not shown.</dd></div>
          <div><dt>One view at a time</dt><dd>Choose it in the menu of the layout button. Then the top bar has the names Map, Focus, Split, Wizard and Help, and the test rail is at the bottom. Split shows the Map and Focus side by side, and the Map has the larger part. A narrow panel always has one view at a time, and no Split.</dd></div>
          <div><dt>The dividers</dt><dd>Drag the line between two views to give one of them more room. With one view at a time: between the Map and Focus in Split, beside the panel of the selected node in the Map, between the preview and the sidecar in the Wizard, and above the test cases. There, a double click takes the normal size back.</dd></div>
          <div><dt>What is remembered</dt><dd>The layout, the sizes and the theme are kept, also after a new start.</dd></div>
          <div><dt>Saved layouts</dt><dd>In the layout menu, choose <Ui>Saved layouts</Ui>. Give the arrangement a name. You can use it with any model in this browser. It keeps the views and pane sizes in this window. It leaves out the model, test values and other windows.</dd></div>
          <div><dt>The theme</dt><dd>{hasThemeSelector() ? <>The workbench has a light and a dark theme. At first it follows your system. The button with the sun or the moon in the top bar changes it: as the system, light, dark.</> : <>The workbench has a light and a dark theme. At first it follows your system. Choose another in the menu <Ui>View</Ui> of the app, under <Ui>Theme</Ui>.</>}</dd></div>
        </dl>
        <dl class="hp-views">
          <div><dt>Map</dt><dd>The structure: what reads what.</dd></div>
          <div><dt>Focus</dt><dd>The logic of one node.</dd></div>
          <div><dt>Tests</dt><dd>The test cases and their results.</dd></div>
          <div><dt>Split</dt><dd>Map and Focus together, with one view at a time.</dd></div>
          <div><dt>Wizard</dt><dd>A questionnaire made from the model.</dd></div>
          <div><dt>Help</dt><dd>This page.</dd></div>
        </dl>
        <Note>Press <Keys k="Ctrl|K" /> for <Ui>Go to</Ui>. It finds a decision, a data type, a test case, a model, a command or a part of this help. The buttons under the search box show one kind only, for example <Ui>Models</Ui> or <Ui>Commands</Ui>, and each button shows how many items match. Press <Keys k="Tab" /> for the next button. A click on the name of the model opens Go to with the models. Press <Keys k="?" /> for the keyboard shortcuts.</Note>
      </>
    ),
  },
  // ------------------------------------------------------------------ 2
  {
    id: 'quick-start', title: 'Quick start', about: 'From an empty model to a tested decision in eight steps.',
    subs: [],
    body: () => (
      <>
        <p>New to decisions? <button class="link" data-lesson onClick={() => setState({ walk: 'lesson' })}>Try the five-minute lesson</button> with a practice copy of Basket check. You can try different shipping charges without a file.</p>
        <p>These eight steps build the first part of the loan sample: the decision “Credit risk category”. The full sample is the file <File>loan-pre-approval.dmn</File>.</p>
        {inChatApp && <Note>In {chatName}, the workbench works in the folder of the open model. So first open a model, or the practice copy of the loan sample (<Ui>Loan pre-approval</Ui> on the start page). The new model goes in the same folder. Type the file name without a folder.</Note>}
        <ol class="hp-steps">
          <li><b>Make a model.</b> Press <Keys k="Ctrl|K" /> and choose <Ui>New model…</Ui>. Type a file name, for example <File>loan.dmn</File>. The Map is empty.</li>
          <li><b>Add the input.</b> On the Map, press <Ui>Input data</Ui> in the <Ui>Add</Ui> row. Type the name <Code>Applicant</Code> and press <Keys k="Enter" />.</li>
          <li><b>Give the input a type.</b> Press <Keys k="Ctrl|K" /> and choose <Ui>Data types</Ui>. Press <Ui>Structure</Ui> to add a type with fields. Name it <Code>tApplicant</Code> and give it two number fields: <Code>age</Code> and <Code>credit score</Code>. Then open Applicant and set its <Ui>Type</Ui> to <Code>tApplicant</Code>.</li>
          <li><b>Make the decision.</b> On the Map, drag from the small circle at the top of Applicant to empty space. Choose <Ui>Decision</Ui>. Name it <Code>Credit risk category</Code>. The line is drawn for you.</li>
          <li><b>Choose a decision table.</b> Double-click the decision. Focus asks how to write the logic. Choose <Ui>Decision table</Ui>.</li>
          <li><b>Fill the table.</b> Type <Code>Applicant.credit score</Code> in the first column head. Add an input column for <Code>Applicant.age</Code>. Then type the four rules of the picture below. <Keys k="Ctrl|Enter" /> adds a rule. <Keys k="Tab" /> goes to the next cell.</li>
          <li><b>Check the table.</b> The letter U in the corner of the table is the hit policy Unique: only one rule may match. The pill above the table says <Ui>No gaps or overlaps</Ui> when every input value has exactly one rule. If it does not, press the pill to see what is missing.</li>
          <li><b>Add a test case.</b> In the test rail, press <Ui>Add case</Ui> (<Ui>+ Case</Ui> on a narrow panel). Give the age 34 and the credit score 668. Type <Code>Medium</Code> as the expected result of the decision. The case shows <Ui>Pass</Ui>. Press <Keys k="Ctrl|S" /> to save.</li>
        </ol>
        <TinyTable policy="U" inputs={['Applicant.credit score', 'Applicant.age']} outputs={['Credit risk category']} hit={1}
          rules={[['>= 720', '-', '"Low"'], ['[620..720)', '>= 25', '"Medium"'], ['[620..720)', '< 25', '"High"'], ['< 620', '-', '"High"']]}
          caption="The table of “Credit risk category” in the loan sample. For the credit score 668 and the age 34, rule 2 gives the result. A dash means: any value." />
        {hasChat() && <Note>You can also start from a text. Press <Ui>Ask {chatName}</Ui> and choose <Ui>Build a model from a policy text</Ui>. {chatName} proposes the inputs, the decisions, the tables and the test cases.</Note>}
      </>
    ),
  },
  // ------------------------------------------------------------------ 3
  {
    id: 'map', title: 'The Map', about: 'Nodes, lines, adding, connecting, moving, selecting, bends, layout and decision services.',
    subs: [
      { id: 'map-nodes', title: 'The kinds of nodes' }, { id: 'map-icons', title: 'The icons in the nodes' }, { id: 'map-lines', title: 'The kinds of lines' }, { id: 'map-add', title: 'Add and connect' }, { id: 'map-notes', title: 'Notes' },
      { id: 'map-select', title: 'Select and move' }, { id: 'map-bends', title: 'Bend a line' }, { id: 'map-layout', title: 'Layout and zoom' },
      { id: 'map-values', title: 'Values on the Map' }, { id: 'map-services', title: 'Decision services' }, { id: 'map-keys', title: 'Shortcuts on the Map' },
    ],
    body: () => (
      <>
        <p>The Map is the decision requirements diagram. It shows every node of the model and what each node reads. Positions and bends are saved in the file.</p>
        <MapPicture />
        <Sub id="map-nodes">The kinds of nodes</Sub>
        <div class="hp-kinds">
          {NODE_KINDS.map(k => <div class="hp-kind wide" data-node-kind={k.kind}><NodePicture kind={k.kind} label={k.label} /><div><b>{k.name}</b><span>{k.text}</span></div></div>)}
        </div>
        <Sub id="map-icons">The icons in the nodes</Sub>
        <p>The shape of a node tells its kind. A small icon at its left tells what is in it: the logic of a decision or a function, the data type of an input, or a document for a knowledge source. Point at the icon to read it, for example “Decision table, 4 rules”. The exported picture of the diagram has the same icons.</p>
        <NodeIconList />
        <Sub id="map-lines">The kinds of lines</Sub>
        <p>A line goes from the node that is used to the node that uses it. You do not choose the kind of a line. The workbench takes the kind that fits the two nodes. If you drag the wrong way, it turns the line around.</p>
        <div class="hp-kinds">
          {LINE_KINDS.map(k => <div class="hp-kind wide" data-line-kind={k.kind}><LinePicture kind={k.kind} label={k.name} /><div><b>{k.name}</b><span>{k.text}</span></div></div>)}
        </div>
        <Note tone="warn">Some pairs cannot be connected. Then a message says so, for example “Input data cannot connect to input data.” A line that would make a loop is refused too.</Note>

        <Sub id="map-add">Add and connect</Sub>
        <ul>
          <li><b>Add a node.</b> Press a kind in the <Ui>Add</Ui> row of the toolbar. The node comes in the middle of the Map. Type its name and press <Keys k="Enter" />.</li>
          <li><b>Make the next node.</b> Point at a node. A small circle with a plus shows at its top. Drag from the circle to empty space. A menu asks which node to make. The new node is connected at once.</li>
          <li><b>Connect two nodes.</b> Drag from the small circle of one node to the other node. Release when the other node lights up.</li>
          <li><b>Rename.</b> Select the node and press <Keys k="F2" />. A rename also changes the name in every expression and test case that uses it.</li>
          <li><b>Open.</b> Double-click a node, or press <Keys k="Enter" />, to open it in Focus. A note opens in its editor.</li>
          <li><b>Delete.</b> Select a node or a line and press <Keys k="Del" />.</li>
        </ul>

        <Sub id="map-notes">Notes</Sub>
        <p>A note is free text for people. It changes no result. Attach it to a node with a line, so that a reader sees what it is about.</p>
        <ul>
          <li><b>Write.</b> Double-click the note, or select it and press <Keys k="Enter" />. Focus opens an editor. A new note opens there at once.</li>
          <li><b>Markdown.</b> The text is Markdown. <Code># Heading</Code> is a heading. <Code>**bold**</Code> is bold and <Code>*italic*</Code> is italic. A line that starts with <Code>-</Code> or <Code>1.</Code> is a list. <Code>&gt;</Code> starts a quote. <Code>[words](address)</Code> is a link. A table has a row of cells between <Code>|</Code>, and under the first row a line such as <Code>|---|---|</Code>. Text between two <Code>`</Code> is code. The small toolbar above the editor writes these marks for you, and so do <Keys k="Ctrl|B" />, <Keys k="Ctrl|I" /> and <Keys k="Ctrl|K" />.</li>
          <li><b>See the result.</b> <Ui>Side by side</Ui> shows the editor and the formatted text. <Ui>Write</Ui> shows the editor only, and <Ui>Read</Ui> the formatted text only.</li>
          <li><b>On the Map.</b> The note shows the formatted text. When the text is longer than the note, the end fades out. Select the note and drag its lower right corner to change its size.</li>
          <li><b>Links.</b> A link opens from Focus and from the side panel of the Map. On the Map itself a link is only shown, because a click there selects the note.</li>
        </ul>
        <Note>A note has no pictures and no HTML. Such text is shown as it is written. A note that came as plain text stays plain text until you change it in the editor. The file stays standard DMN: the note has the format <Code>text/markdown</Code>, and another tool shows the text with its marks.</Note>

        <Sub id="map-select">Select and move</Sub>
        <ul>
          <li>Click a node to select it. Drag it to move it. The arrow keys move it in small steps. With <Keys k="Shift" /> the steps are larger.</li>
          <li><b>Select several nodes.</b> Hold <Keys k="Shift" /> and click each node. Or hold <Keys k="Shift" /> and drag a box around them. Or press the box button in the toolbar and drag a box. <Keys k="Ctrl|A" /> selects all nodes.</li>
          <li>Drag one of the selected nodes to move them all. The arrow keys move them all too. <Keys k="Del" /> deletes them all.</li>
          <li><Keys k="Esc" /> goes back to one selected node. A click on empty space selects nothing.</li>
          <li>Drag empty space to move the whole diagram.</li>
        </ul>
        <p>On a wide panel, the Map view has a side panel for the selected node. It lists what the node reads, where it is used, its type, and its result for the selected test case.</p>

        <Sub id="map-bends">Bend a line</Sub>
        <ul>
          <li>Click a line to select it. Small circles show on the line.</li>
          <li>Drag a small circle to bend the line there. Or press <Ui>Add bend</Ui>. Or double-click the line where you want the bend.</li>
          <li>Drag a bend to move it. When a bend has the keyboard focus, the arrow keys move it.</li>
          <li>Double-click a bend to remove it. <Ui>Straight</Ui> removes all bends of the line.</li>
        </ul>

        <Sub id="map-layout">Layout and zoom</Sub>
        <ul>
          <li><Ui>Auto layout</Ui> arranges all nodes in layers: the inputs at the bottom, the final decision at the top. It removes all bends. Undo brings your layout back.</li>
          <li><Ui>Fit</Ui> shows the whole diagram.</li>
          <li>The <Ui>−</Ui> and <Ui>+</Ui> buttons zoom. The mouse wheel zooms too.</li>
        </ul>

        <Sub id="map-values">Values on the Map</Sub>
        <p>The Map shows the values of the selected test case in small labels.</p>
        <ul>
          <li>A decision shows its result. The label is red when the test case expects another result.</li>
          <li>A function (BKM) shows the result of its first call. “×2” means that it was called twice.</li>
          <li>An input shows its value when you select it, or when the selected node reads it.</li>
        </ul>

        <Sub id="map-services">Decision services</Sub>
        <p>A decision service is a group of decisions that can be called as one function. Its <b>output decisions</b> give the result. The other decisions inside it are hidden steps.</p>
        <div class="hp-kinds"><div class="hp-kind wide"><NodePicture kind="decisionService" label="Pricing" /><div><b>The frame</b><span>The service is a frame around its decisions. A line divides the frame into the output decisions and the hidden steps.</span></div></div></div>
        <ul>
          <li><b>Make one.</b> Select the decisions that give the result. Then press <Ui>Decision service</Ui> in the <Ui>Add</Ui> row. The selected decisions become its output decisions.</li>
          <li><b>Change what is inside.</b> Open the service in Focus. For each decision of the model, choose <Ui>Not in the service</Ui>, <Ui>Output decision</Ui> or <Ui>Inside (hidden step)</Ui>. <Ui>Needs</Ui> lists what the service reads from outside.</li>
          <li><b>Move it.</b> When you move the service, its decisions move along. <Ui>Fit</Ui> makes the frame fit around its decisions.</li>
        </ul>

        <Sub id="map-keys">Shortcuts on the Map</Sub>
        <KeyList titles={['Map']} />
      </>
    ),
  },
  // ------------------------------------------------------------------ 4
  {
    id: 'focus', title: 'Focus', about: 'Decision tables, FEEL expressions, boxed expressions, BKMs and data types.',
    subs: [
      { id: 'focus-overview', title: 'What Focus shows' }, { id: 'focus-tables', title: 'Decision tables' }, { id: 'focus-hit-policies', title: 'Hit policies' },
      { id: 'focus-check', title: 'The gap and overlap check' }, { id: 'focus-why', title: 'Why this result' }, { id: 'focus-feel', title: 'FEEL expressions' },
      { id: 'focus-boxed', title: 'Boxed expressions' }, { id: 'focus-bkm', title: 'BKMs and “Try it”' }, { id: 'focus-types', title: 'Data types' },
    ],
    body: () => (
      <>
        <Sub id="focus-overview">What Focus shows</Sub>
        <p>Focus is the editor for one node. From top to bottom it shows:</p>
        <ul>
          <li><b>The position in the model.</b> What the node reads, what it calls, and where it is used. Click a name to go there.</li>
          <li><b>The name.</b> Click it, or press <Keys k="F2" />, to rename the node.</li>
          <li><b>The pills.</b> The kind of logic, the type of the result, and the gap and overlap check. You change the kind of logic and the type here.</li>
          <li><b>The logic.</b> A decision table, a FEEL expression or a boxed expression.</li>
          <li><b>The result for the selected test case</b>, and the problems that the engine found.</li>
        </ul>
        <p>A new decision has no logic. Focus then asks how to write it: as a <Ui>Decision table</Ui>, as a <Ui>FEEL expression</Ui> or as a <Ui>Context</Ui>. Under <Ui>Description and question</Ui> you can write what the decision is for.</p>

        <Sub id="focus-tables">Decision tables</Sub>
        <p>As you scroll, the column headings and rule numbers stay in view. Beside the number you can see the rule description, or the text in an annotation column called <Ui>Name</Ui> or <Ui>Rule name</Ui>.</p>
        <p>Click a rule cell. Hold Shift and click the opposite corner or use Shift with the arrow keys to select a range. Copy or paste with Ctrl C or Ctrl V. To paste from a spreadsheet, select the first cell or a range of the same size. The range must fit and can have up to 10 000 cells. Check the changes and select <Ui>Paste changes</Ui>. An empty input means any value. One Undo reverses the paste.</p>
        <p>The table is drawn in the standard DMN notation, with the rules as rows. It has input columns (<Ui>Inputs</Ui>), output columns (<Ui>Outputs</Ui>) and note columns (<Ui>Notes</Ui>). A double line stands between the inputs and the outputs. Each row is a rule. A rule matches when all its input cells fit.</p>
        <TinyTable policy="U" inputs={['Applicant.credit score', 'Applicant.age']} outputs={['Credit risk category']} hit={1}
          rules={[['>= 720', '-', '"Low"'], ['[620..720)', '>= 25', '"Medium"'], ['[620..720)', '< 25', '"High"'], ['< 620', '-', '"High"']]}
          caption="The letter in the corner cell is the hit policy. The green rule gives the result for the selected test case." />
        <ul>
          <li><b>The title cell</b> above the table has the name of the table: the name of the decision or the function.</li>
          <li><b>The corner cell</b> has the letter of the hit policy, for example U for Unique. Click it to choose another one. <a href="#help-focus-hit-policies" data-help-go="focus-hit-policies">Hit policies</a> says more.</li>
          <li><b>The column head</b> of an input is a FEEL expression, such as <Code>Applicant.credit score</Code>. The head of an output is its name.</li>
          <li><b>The line under the head</b> is the type of the column. For an input it also shows the value in the selected test case.</li>
          <li><b>An input cell</b> is a test of the input value: <Code>&gt;= 720</Code>, <Code>[620..720)</Code>, <Code>"Student", "Retired"</Code> or <Code>not("Student")</Code>. A dash (<Code>-</Code>) means any value. <a href="#help-feel-ranges" data-help-go="feel-ranges">Ranges and tests</a> shows more.</li>
          <li><b>An output cell</b> is a FEEL expression. Text needs double quotes: <Code>"High"</Code>.</li>
          <li><b>A note cell</b> is free text, for example the policy that the rule comes from.</li>
        </ul>
        <h4>Edit with the keyboard</h4>
        <p>The table is built for the keyboard. The arrow keys move from cell to cell. Typing starts an edit.</p>
        <KeyList titles={['Decision table']} />
        <p>The toolbar above the table does the same with the mouse: add a rule, an input, an output or a note column, and move, copy or delete the rule or the column of the active cell.</p>
        <h4>Merged cells</h4>
        <p>When rules that follow each other have the same input cell, the table shows that cell once, as one tall cell. This is only a way to show the table. Every rule keeps its own value.</p>
        <ul>
          <li>An edit of a merged cell changes all its rules.</li>
          <li>To change one rule alone, select the cell and press <Ui>Split cell</Ui> or <Keys k="Alt|M" />. <Ui>Merge again</Ui> puts the cells back together.</li>
          <li>Untick <Ui>Merge equal cells</Ui> in the toolbar to see every cell on its own.</li>
        </ul>
        <h4>Allowed values</h4>
        <p>A column can have a list of allowed values: the values that the input can have, or that the output can give. Press <Ui>Allowed values</Ui> in the toolbar. A row opens under the column heads. Type the list as FEEL, for example <Code>"Low", "Medium", "High"</Code> or <Code>[0..100]</Code>. A table that has such a list shows the row always.</p>
        <p>A column without its own list takes the permitted values of its data type. You set them under <a href="#help-focus-types" data-help-go="focus-types">Data types</a>. The cell editor offers the values: press <Keys k="Ctrl|Space" /> in a cell to see them. The gap check uses them too: with the values <Code>"Low", "Medium", "High"</Code> it knows that a table without a rule for <Code>"High"</Code> has a gap.</p>
        <h4>Default output</h4>
        <p>The default output is the result when no rule matches. Press <Ui>Allowed values</Ui>. The row <Ui>Default</Ui> opens under the output columns. Type the value there, for example <Code>"High"</Code>. In the list of allowed values, the default output is underlined, as in the DMN notation.</p>
        <p>When no rule matches, the result depends on the hit policy:</p>
        <dl class="hp-defs" data-no-match>
          <div><dt>Unique, Any, First, Priority</dt><dd>The default output. Without a default output, the result is null, and the problems list says that no rule matched.</dd></div>
          <div><dt>Collect with sum, minimum or maximum</dt><dd>The default output. Without a default output, the result is null.</dd></div>
          <div><dt>Collect with count</dt><dd>Always 0. The default output is not used.</dd></div>
          <div><dt>Collect, Rule order, Output order</dt><dd>A list. It is empty, or it has the default output as its one item.</dd></div>
        </dl>
        <p>So a test case can tell 0, an empty list and null apart. Write the expected result that the hit policy gives.</p>

        <Sub id="focus-hit-policies">Hit policies</Sub>
        <p>The hit policy says what happens when more than one rule matches. Its letter stands in the corner cell of the table. Click the corner cell, or go to it with the arrow keys and press <Keys k="Enter" />. A menu lists every hit policy with its letter, its name and what it means. The examples below use one small table. The engine computes each result here.</p>
        <HitPolicyList demos={HIT_POLICY_DEMOS} />
        <Note>Priority and Output order need a list of allowed values on the output column. The order of the list is the priority. Collect has five lines in the menu: a list (C), the sum (C+), the minimum (C&lt;), the maximum (C&gt;) and the count (C#).</Note>

        <Sub id="focus-check">The gap and overlap check</Sub>
        <p>The workbench checks every decision table after every change.</p>
        <ul>
          <li>A <b>gap</b> is a set of input values that no rule covers.</li>
          <li>An <b>overlap</b> is a set of input values that more than one rule covers. With the hit policy Unique, an overlap is a mistake.</li>
        </ul>
        <p>The pill above the table gives the result: <span class="pill ok">No gaps or overlaps</span> or, for example, <span class="pill warn">1 gap, 1 overlap</span>. Press the pill to open the list. A table with a hit policy that lets more than one rule match, such as First or Priority, can say <span class="pill ok">No gaps. Overlaps are allowed</span>: rules match together, and the hit policy decides the result. A table that collects (Collect, Rule order, Output order) can say <span class="pill ok">No gaps that matter</span>: for some input values no rule matches, and the table gives an empty list there (or 0 with count). Press the pill to see those values.</p>
        <ul>
          <li>Each gap is said in plain English. <Ui>Add a rule for this gap</Ui> makes a rule with the input cells filled in. You give it a result.</li>
          <li>Each overlap names its rules. <Ui>Show rules …</Ui> marks them in the table.</li>
          {hasChat() && <li><Ui>Ask {chatName} to fix the table</Ui> sends the list to {chatName}.</li>}
        </ul>
        <Note tone="warn">The check works when the input cells compare with fixed values, such as <Code>&gt;= 620</Code>, <Code>"High"</Code> or <Code>&gt;= date("2026-01-01")</Code>. Some tables cannot be checked: a cell that uses another name, text compared with &lt; or &gt; or a range (such as <Code>&gt; "A"</Code>), a column with values of different types, a very large number, or too many combinations of values. Then the pill says <Ui>Cannot be checked</Ui>. Press it to read the reason. A table that cannot be checked can still have gaps.</Note>

        <Sub id="focus-why">Why this result</Sub>
        <p>Select a test case in the test rail. Focus then explains the result of the open decision for that case.</p>
        <ul>
          <li>The rule that gives the result is green and has a check mark in place of its number. Other rules that match are light green.</li>
          <li>The line under the table says it in words: “Why "Medium"? Rule 2 matched. …” with the input values that made the rule match.</li>
          <li>When the test case expects another result, a red line says what it expects and what came out.{hasChat() && <> <Ui>Ask {chatName} why</Ui> starts a request about it.</>}</li>
        </ul>

        <Sub id="focus-feel">FEEL expressions</Sub>
        <p>A decision can be one FEEL expression, for example:</p>
        <pre class="hp-code">if Affordability and Credit risk category != "High" then "Approved" else "Referred"</pre>
        <ul>
          <li><b>The editor</b> colours the text: names, numbers, text and words such as <Code>if</Code>. A line that starts with <Code>//</Code> is a comment.</li>
          <li><b>Completion.</b> Press <Keys k="Ctrl|Space" /> to see the names that you can use here: the inputs and decisions that this node reads, their fields, and the built-in functions. <Keys k="Tab" /> or <Keys k="Enter" /> takes the suggestion.</li>
          <li><b>Errors.</b> The engine checks the text while you type. A wrong place gets a red line. Point at the line to read the message. The problems are also listed under the editor.</li>
          <li><b>Types.</b> The engine reads the type of each part of the text from the types of the model. Point at a name or a part to see its type, for example <Code>number</Code> or <Code>list of tApplicant</Code>. After a dot, the completion shows the fields that the value has, also for the result of a function: <Code>today().</Code> shows <Code>year</Code>, <Code>month</Code>, <Code>day</Code> and <Code>weekday</Code>. A place where the types surely do not fit gets a yellow line: see <a href="#help-problems-types" data-help-go="problems-types">Type warnings</a>.</li>
          <li><b>Live values.</b> Beside the editor, Focus lists the values that the expression reads in the selected test case, and the result. A list or a group shows as a summary such as “6 rows”; click it to see the full value. The result of the open decision shows in full.</li>
        </ul>
        <Note>An expression can only use the nodes that have a line to this node on the Map. If a name is “not known here”, draw the line first.</Note>
        <p><a href="#help-feel" data-help-go="feel">FEEL in short</a> is a reference with examples that you can change.</p>

        <Sub id="focus-boxed">Boxed expressions</Sub>
        <p>A boxed expression is logic in the form of a small table. You choose the kind in the first pill of Focus. Each part can hold another boxed expression, to any depth. A part that is nested can be closed to one line.</p>
        <dl class="hp-defs">
          <div><dt>Context</dt><dd>Named steps, one after the other, and a result at the end. A later step can use an earlier one. Good for a long calculation. Each entry shows its value for the selected test case.</dd></div>
          <div><dt>List</dt><dd>A list of values. Each item is an expression.</dd></div>
          <div><dt>Relation</dt><dd>A small table of values: rows and named columns. The result is a list of contexts, one for each row.</dd></div>
          <div><dt>Invocation</dt><dd>A call of a function with named parameters. You give the function and one expression for each parameter.</dd></div>
          <div><dt>Function</dt><dd>Parameters and a body. The result is a function that other logic can call.</dd></div>
          <div><dt>If</dt><dd>Three boxes: <Ui>If</Ui> is a test, <Ui>Then</Ui> is the result when the test is true, and <Ui>Else</Ui> is the result when it is not. Good when a branch is long, or is a table.</dd></div>
          <div><dt>Filter</dt><dd>Two boxes: <Ui>In</Ui> is a list, and <Ui>Match</Ui> is a test for one item. The result is the list of the items that pass. In <Ui>Match</Ui>, <Code>item</Code> is one item. When the items have fields, the name of a field works too: <Code>price &gt; 100</Code>.</dd></div>
          <div><dt>For</dt><dd>You give one item a name. <Ui>In</Ui> is a list, and <Ui>Return</Ui> is the value for one item. The result is the list of these values.</dd></div>
          <div><dt>Some, Every</dt><dd>You give one item a name. <Ui>In</Ui> is a list, and <Ui>Satisfies</Ui> is a test for one item. <Ui>Some</Ui> is true when at least one item passes. <Ui>Every</Ui> is true when each item passes.</dd></div>
        </dl>
        <TinyContext />
        <p>When you change the kind, the old logic moves into the new one where that makes sense. For example, a FEEL expression becomes the result of a new context.</p>
        <ul>
          <li><b>Each box holds any expression</b>, as an entry of a context does: FEEL text, a table, or another boxed expression. Choose the kind at the right of the box.</li>
          <li><b>The name of one item.</b> When you change the name of the item of a For, a Some or an Every, the name changes in the box below too.</li>
          <li><b>Values.</b> For the selected test case, a box shows its value: the test of an If and the branch that ran, and the list of a Filter, a For, a Some or an Every.</li>
          <li><b>From one kind to another.</b> A For, a Some and an Every keep the name of the item, the list and the other box when you change one to another. A Filter keeps its list.</li>
        </ul>
        <p>The sample <File>basket-check.dmn</File> has one decision of each of these kinds.</p>
        <Note>In a file from another tool, a boxed if, filter or loop can have a shape that the workbench does not know (two expressions in one box, for example). The workbench then keeps that part as it is in the file, evaluates it, and shows a notice in its place.</Note>

        <Sub id="focus-bkm">BKMs and “Try it”</Sub>
        <p>A BKM (business knowledge) is a function. It has <b>parameters</b> and logic. In the loan sample, “Monthly instalment” has the parameters amount, rate and months.</p>
        <ul>
          <li><b>Parameters.</b> Above the logic, type the name of each parameter and choose its type. <Ui>Parameter</Ui> adds one.</li>
          <li><b>Call it.</b> Draw a line from the BKM to the decision that needs it. Then call it by name in FEEL: <Code>Monthly instalment(Loan request.amount, Loan request.rate, Loan request.months)</Code>.</li>
          <li><b>Calls in this case.</b> Focus lists every call of the function in the selected test case: who called it, with which values, and the result.</li>
          <li><b>Try it.</b> Type your own values for the parameters. The result shows at once. It starts with the values of the first call in the selected test case. Nothing in the model changes.</li>
        </ul>

        <Sub id="focus-types">Data types</Sub>
        <p>A data type says what an input or a result can be. Open the types with <Keys k="Ctrl|K" /> and <Ui>Data types</Ui>, or choose <Ui>Edit data types…</Ui> in any type list.</p>
        <ul>
          <li><b>Built-in types:</b> number, string, boolean, date, time, date and time, days and time duration, years and months duration, and Any.</li>
          <li><b>A simple type</b> (<Ui>Simple type</Ui>) has a base type and can have <b>permitted values</b>, such as <Code>"Low", "Medium", "High"</Code> or <Code>[18..120]</Code>.</li>
          <li><b>A structure</b> (<Ui>Structure</Ui>) has fields. Each field has a name, a type and maybe permitted values. A field name can have spaces: <Code>monthly income</Code>.</li>
          <li><b>A list.</b> Tick <Ui>List</Ui> on a type or a field when it holds many values.</li>
        </ul>
        <p>Types do real work. The fields and the permitted values become form fields in the test cases and in the wizard. The engine reports an input that does not fit its type. And the gap check knows which values are possible.</p>
      </>
    ),
  },
  // ------------------------------------------------------------------ 5
  {
    id: 'tests', title: 'Tests', about: 'The tests file, test cases, expected values and the test rail.',
    subs: [{ id: 'tests-cases', title: 'Test cases' }, { id: 'tests-rail', title: 'The test rail' }, { id: 'tests-sources', title: 'Sources of the rules' }, { id: 'tests-policy', title: 'Policy tools' }, { id: 'tests-edit', title: 'Edit a case' }, { id: 'tests-file', title: 'The tests file' }, { id: 'tests-wizard', title: 'A wizard run as a case' }],
    body: () => (
      <>
        <Sub id="tests-cases">Test cases</Sub>
        <p>When a test fails, select <Ui>Show the first difference</Ui>. The two values open at the field or list item that differs. Check the path and the two values before you change the test or the decision.</p>
        <p>In the layout menu or <Ui>Go to</Ui>, select <Ui>Present a case</Ui>. Choose a case and a decision or service. You can also present a pinned comparison from <Ui>Explore</Ui>. Check who can see your data. Use the arrow keys to show the inputs, the steps and the answer.</p>
        <p><b>Explore</b> runs a temporary copy. Select a decision service or decision. Compare with another case or edit the copy. Start with <b>New case</b> to enter the inputs yourself. The two runs use one clock. Save first to copy the terminal command for the saved case.</p>
        <p>In Basket check, select <b>Many pieces of one product</b> and <b>Shipping</b>. Split the quantity into 6 and 6. Read the steps, select a decision for Focus or <b>Pin on Map</b>. For a range, use <b>Find the first difference</b>. The search holds all other fields fixed. With a split, it tries each ordered pair. Give a wanted result to find the first case that gives it.</p>
        <p>Try a second split of the quantity you found. For 11 cups, set <b>First part</b> to 2 and select <b>Split into 2 + 9</b>. <b>Reset the copy</b> brings back the saved 12 cups.</p>
        <p>Enter your own expected values under <b>Make two tests</b>. Review and accept the proposal to add the cases. Save to write them to the file. Close Explore or unpin to leave the comparison.</p>
        <p><b>Challenge my tests</b> tries one change at each number limit in a copy: a comparison such as <Code>{'<= 10'}</Code> or an end of a range such as <Code>{'(1..20]'}</Code>. When all the tests still pass, it looks for an example that gives a different answer. Give your answer first. A search that finds no example does not prove that the two rules are the same. Only the logic that the selected decision or service uses changes.</p>
        <p><b>Replay</b> checks a decision record or a wizard Submit message. Select the original file if you have it. Check the clock, engine, model and imports before you use the comparison. A record can contain personal data.</p>
        <p>A test case gives values to the inputs and says which results you expect. The engine runs all cases again after every change of the model. So a change that breaks something shows at once.</p>
        <ul>
          <li><b>Inputs:</b> one value for each input data node, by its name.</li>
          <li><b>Expected results:</b> by decision name. Only the decisions that you list are checked. A case without expected results runs, but it cannot pass or fail.</li>
        </ul>
        <p data-help-compare>How a result is compared with the expected value:</p>
        <ul>
          <li><b>A group of values</b> (a structure) is checked only for the fields that the case gives. A field that the case leaves out is not checked.</li>
          <li><b>A number</b> is compared at the precision that you wrote. The expected value 1100.3 accepts the result 1100.27, and 1100.27 accepts 1100.2727. Write more digits for a stricter check.</li>
          <li><b>Today and now.</b> A model that uses <Code>today()</Code> or <Code>now()</Code> can give another result tomorrow. Give the tests file a fixed time: see <a href="#help-tests-file" data-help-go="tests-file">The tests file</a>.</li>
        </ul>
        <p>The <b>selected case</b> is special. Its values show on the Map, in the table and in the live values of Focus.</p>

        <Sub id="tests-rail">The test rail</Sub>
        <p>The test rail is the list of the test cases. With tiles it is the view <Ui>Tests</Ui>. With one view at a time it is at the bottom of the Map, Focus and Split. Each row is a case. Each column is a decision, in the order of the flow.</p>
        <RailPicture />
        <ul>
          <li>A cell shows the result of that decision. A check mark means: as expected. A red cell shows what the case expected.</li>
          <li><b>Lists and groups.</b> A result that is a list or a group of values shows as a summary, for example “6 rows”. Click it to see the full value as a table. In that window, <Ui>FEEL</Ui> shows the exact FEEL text. The workbench remembers your choice.</li>
          <li><b>Numbers and dates.</b> A value for people follows the language settings of your system. A Danish system shows 362.000 and 1. mar. 2026. An American system shows 362,000 and Mar 1, 2026. FEEL text and the fields that you type in keep the plain form: 362000 and 2026-03-01.</li>
          <li><b>What differs.</b> When a case expects a list or a group and the result is not the same, the red cell says “what differs?”. Click it to see the result beside the expected value, with a mark on each value that differs.</li>
          <li>The small blocks at the top show all cases at a glance: blue passed, red failed, orange passed with a warning, and light blue has no expected result. Click a block to select that case.</li>
          <li><b>Coverage.</b> The button <Ui>Coverage</Ui> (or <Keys k="Ctrl|K" /> and “Coverage”, when a narrow panel has no room for the button) opens a list of each rule and each decision, with its source and the count of the test cases that reach it. It marks a rule with no test case, a rule with no note, a rule whose note starts with “Assumption:”, and a decision with no expected result. Click a rule to open its table. In a decision table, a small orange dot beside the number of a rule says the same: no test case reaches this rule.</li>
          <li><b>Warnings.</b> A case can pass for a wrong reason. When an input value does not fit the model, the model reads “no value”, and a rule for “no value” can still give the expected result. So the workbench checks the input of each case: a wrong kind of value, a list in a wrong form, a field or an input that the model does not have, a value that is not allowed, and an input with no value. Such a case has a small <Ui>!</Ui> beside its result and an orange block, and the top says for example “39 passed · 20 with warnings”. Open the case to read the warning. A warning does not make a case fail.</li>
          <li><b>BKM columns.</b> A function has a column too, just before the first decision that calls it. It shows the result of its first call in each case. “×2” means two calls.</li>
          <li>Click a column head to open that decision or function in Focus.</li>
          <li>With one view at a time, <Ui>Hide</Ui> makes the rail one line. When a case fails, that line says which one and why.</li>
          <li><Ui>Run tests</Ui>, the button with the triangle in the top bar, runs all cases again and says how many passed.</li>
        </ul>
        <KeyList titles={['Test cases']} />

        <Sub id="tests-sources">Sources of the rules</Sub>
        <p data-help-sources>A source says where a rule or a decision comes from: a clause of a policy or a law. It can say more than its clause: the document, a web address and a quote. The document is a knowledge source on the Map. Open the knowledge source in Focus to give the address and the version of its document.</p>
        <ul>
          <li>Right-click a rule and choose <Ui>Sources of this rule</Ui>, or use <Ui>Add a source</Ui> under the logic of a decision.</li>
          <li>The clause then shows as a small label: point at it to read the quote, and click it to open the text.</li>
          <li>In <Ui>Coverage</Ui>, <Ui>Group by document</Ui> lists the clauses under their document. The documentation export has a table of the sources with the links.</li>
        </ul>

        <Sub id="tests-policy">Policy tools</Sub>
        <p>Open <b>Coverage</b> and select <b>Policy tools</b>. You can also find each tool in <b>Go to</b>. Keep the window open while you work. Closing it clears your drafts.</p>
        <p><b>Send questions.</b> Choose a service or decision and a result. The examples start from the input types. Edit them and check that all the facts are invented and safe to share. Download the HTML page. Send it to the person who knows the policy. They can work offline, answer each question or select <b>Unclear</b>, then send you the JSON file. The page marks an incomplete list or group so the owner can correct it before saving.</p>
        <p><b>Read answers.</b> Check the question number against the page you sent. A number cannot tell you who answered. Read several files to see where people disagree. A change of the model logic or of the test clock makes an answer stale. A new layout or a new Workbench version does not. Select a new answer. To use a stale answer, first confirm that its question still fits the model. A decision service can take the value of an input decision from each answer. Then choose that service in Export and select Save the choice first, so that the tests run as the service runs them. Review the proposed tests before you accept them.</p>
        <p><b>Teach a table.</b> Give the result and inputs different names. List each possible input value. Give two examples with different answers. Compare the highlighted inputs. If the same facts give two answers, check for a missing fact. Open the list of gaps to give more examples. Review the table and tests together. One undo removes them together.</p>
        <p><b>Follow a clause.</b> Choose the document and clause, then paste the revised paragraph. Check the rules, assumptions, decisions and services. A case that reached a rule is marked. Select a case to compare the current answer with your reading of the new wording. You can propose a test for that reading. The model stays as it is.</p>

        <Sub id="tests-edit">Edit a case</Sub>
        <p>Double-click a case, or press <Keys k="Enter" />, to open it. Each row also has buttons to edit, copy and delete the case.</p>
        <ul>
          <li><b>Inputs</b> are form fields that follow the data types: numbers, text, choices for permitted values, and a group for a structure.</li>
          <li><b>A list</b> is a table with a row for each group of values, or a row of fields for a list of single values. Press <Ui>Add row</Ui> or <Ui>Add value</Ui>. The cross at the end removes a row. <Ui>Edit as FEEL</Ui> shows the same list as FEEL text, for the user who wants to type or paste it.</li>
          <li><b>An input without a type</b> is one text field. A number is read as a number, <Code>true</Code> or <Code>false</Code> as yes or no, and all other text as text. Give the input a data type to get a better field.</li>
          <li><b>Expected results:</b> type the value, or press <Ui>Use …</Ui> to take the result that the model gives now. Leave a field empty when the case does not check that decision.</li>
          <li><b>An expected list or group</b> shows as people read it. <Ui>Use the result</Ui> takes the result of the model. <Ui>Edit</Ui> opens the value as a table or as fields. <Ui>Do not check</Ui> removes the expected value. When the check fails, <Ui>What differs?</Ui> opens the result beside the expected value.</li>
          <li>Changes apply at once. <Keys k="Ctrl|Z" /> takes them back.</li>
        </ul>
        {hasChat() && <p>A failed case has a button with the {chatName} icon: <Ui>Ask {chatName} why this case fails</Ui>. {chatName} finds out if the model or the case is wrong.</p>}

        <Sub id="tests-file">The tests file</Sub>
        <p>The cases are saved in a YAML file next to the model. For <File>loan-pre-approval.dmn</File> it is <File>loan-pre-approval.tests.yaml</File>.</p>
        <pre class="hp-code">{`model: loan-pre-approval.dmn
cases:
  - name: Medium risk, can pay
    inputs:
      Loan request:
        amount: 180000
        rate: 0.041
        months: 240
      Applicant:
        age: 34
        monthly income: 5200
        credit score: 668
        employment: Employed
    expect:
      Credit risk category: Medium
      Pre-approval: Approved`}</pre>
        <p>You can write this file by hand. When the workbench saves, it keeps your comments, blank lines and the order of the keys. Only the values that changed are written again.</p>
        <p>A model that uses <Code>today()</Code> or <Code>now()</Code> needs a fixed time for its tests. Put the key <Code>now</Code> above <Code>cases</Code>, as ISO text with a time zone:</p>
        <pre class="hp-code">{`model: expense-check.dmn
now: "2026-12-01T10:00:00Z"
cases:
  - ...`}</pre>
        <p>The workbench, the command <Code>npx @trohde/dmn test</Code> and each build use that time for every case. The command also checks the form of the file, and warns about a key that the model does not use: <Code>npx @trohde/dmn help tests</Code> tells more.</p>

        <Sub id="tests-wizard">A wizard run as a case</Sub>
        <p>In the Wizard view, fill in a form wizard to its result page. Then press <Ui>Save as test case</Ui>. The values that you typed become the inputs of a new case. The results become its expected values. <Ui>Use example values</Ui> in the wizard goes the other way: it fills the wizard with the values of the selected test case.</p>
      </>
    ),
  },
  // ------------------------------------------------------------------ 6
  {
    id: 'wizards', title: 'Wizards', about: 'Form mode, guided mode, the sidecar, the preview and the HTML file.',
    subs: [{ id: 'wizards-what', title: 'What a wizard is' }, { id: 'wizards-form', title: 'Form mode' }, { id: 'wizards-guided', title: 'Guided mode' }, { id: 'wizards-sidecar', title: 'The sidecar' }, { id: 'wizards-preview', title: 'The preview' }, { id: 'wizards-look', title: 'The look' }, { id: 'wizards-build', title: 'Build HTML file' }, { id: 'wizards-record', title: 'The decision record' }],
    body: () => (
      <>
        <Sub id="wizards-what">What a wizard is</Sub>
        <p>A wizard is a questionnaire that is made from the model. A person answers questions step by step and gets the result of the decision, with the reasons. The model has all the logic. A YAML file next to the model, the <b>sidecar</b>, adds the wording.</p>
        <p>The result of a wizard is always marked <b>Proposed</b>. It comes from the answers that a person gave. It is not an approval.</p>
        <WizardPicture />
        <p>There are two modes. The pill beside the title of the Wizard view says which one is in use.</p>

        <Sub id="wizards-form">Form mode</Sub>
        <p>Form mode works for any model. It also works without a sidecar.</p>
        <ul>
          <li><b>The first screen</b> has the name of the model, one sentence that says what is answered and in how many steps, what each step needs, and the button <Ui>Start</Ui>.</li>
          <li><b>The steps</b> are the input data nodes that the decision needs. By default there is one step for each input. The sidecar can put several inputs on one step, or the fields of one input on several steps (see <a href="#help-wizards-sidecar" data-help-go="wizards-sidecar">The sidecar</a>). The names of the steps stand in a line at the top. A step that you visited is a link. Under the step, one line for each earlier step says what was entered, with <Ui>Change</Ui>.</li>
          <li><b>The fields</b> come from the data types: number, text, date, time, and Yes or No for true and false. Permitted values become choices: cards for up to five values, a list for more. A structure is a group.</li>
          <li><b>Lists.</b> A list type starts empty, with a button such as <Ui>Add a vehicle</Ui>. Each item is one line that opens for editing, with <Ui>Done</Ui>, <Ui>Move up</Ui>, <Ui>Move down</Ui>, <Ui>Duplicate</Ui> and <Ui>Remove</Ui>. <Keys k="Alt|↑" /> and <Keys k="Alt|↓" /> move the item. So does a drag of its number, with the mouse or a finger. A list with 10 items or more has a search box, and so has a choice list with 10 choices or more. A small item is edited as a row of a table when the screen is wide enough.</li>
          <li><b>Use example values.</b> In the workbench, the wizard has this button on the first screen and on each step. It fills in the values of the selected test case.</li>
          <li><b>The checks</b> are those of the engine. Each message shows at its field. A step with an input problem does not go on.</li>
          <li><b>The result page</b> shows the answer first. Under <Ui>Why</Ui> there is one line for each decision behind the answer, with its value. Click a line to see the rules that matched. <Ui>Your inputs</Ui> lists what was entered, with <Ui>Change</Ui> for each step.</li>
        </ul>

        <Sub id="wizards-guided">Guided mode</Sub>
        <p>Guided mode is for a model with an <b>intake decision</b>. That is a decision that looks at the answers so far and says what to ask next, or what the result is. So the model decides the route through the questions.</p>
        <ul>
          <li>The sidecar is needed. It has the wording of each question, the controls, where each answer is stored, and the texts for the result.</li>
          <li><Ui>Back</Ui> keeps the later answers. The same answer again keeps them too. A changed answer removes them.</li>
          <li>Above the question (or beside it), the wizard shows the route: the parts, with the answers so far. A click on an answer goes back to it.</li>
          <li><Ui>Copy answer log</Ui> copies the answers of one route as JSON. <Ui>Load answer log</Ui> plays a route again.</li>
        </ul>
        <p>When a model has a decision that looks like an intake decision and no sidecar yet, the Wizard view offers <Ui>Create guided sidecar</Ui>.</p>
        <p>The check of a guided wizard asks the first question. A fault there is an error. Then it follows the routes: it gives each answer of a question, for up to 100 evaluations, and it follows only the first way to each question. A fault that it finds later is a warning, with the answers that lead to it. So a clean check does not cover every route. Walk the important routes yourself, also with the smallest and the largest values that a question allows.</p>

        <Sub id="wizards-sidecar">The sidecar</Sub>
        <p>The sidecar of <File>loan-pre-approval.dmn</File> is <File>loan-pre-approval.wizard.yaml</File>. The Wizard view has an editor for it. <Ui>Create sidecar</Ui> makes a starter from the model, with a step for each input and a label for each field. In form mode every key is optional.</p>
        <pre class="hp-code">{`schemaVersion: 1
mode: form
model: {file: loan-pre-approval.dmn, decision: Pre-approval}
presentation:
  title: Loan pre-approval
  intro: Answer a few questions about the loan and the applicant.
steps:
  - input: Applicant
    title: The applicant
    fields:
      age: {label: Age, unit: years}
      employment: {widget: radio}
results:
  title: Pre-approval
  values:
    Approved: {tone: positive, message: The loan can go on.}`}</pre>
        <dl class="hp-defs keys">
          <div><dt><Code>schemaVersion</Code></dt><dd>The version of the sidecar format. Now 1.</dd></div>
          <div><dt><Code>mode</Code></dt><dd><Code>form</Code> or <Code>guided</Code>. Not needed: a sidecar with <Code>model.intakeDecision</Code> is guided, any other is form.</dd></div>
          <div><dt><Code>model</Code></dt><dd><Code>file</Code> is the DMN file. <Code>decision</Code> is the decision that the wizard answers. Without it, the wizard takes the top decision of the model: the decision that no other decision reads. When there are more, it takes the first one, and the check warns. In guided mode: <Code>intakeDecision</Code> and <Code>intakeInput</Code>.</dd></div>
          <div><dt><Code>presentation</Code></dt><dd>The words around the questions: <Code>title</Code>, <Code>intro</Code> (the text on the first screen), <Code>disclaimer</Code>, and the button texts <Code>start</Code>, <Code>back</Code>, <Code>restart</Code>, <Code>next</Code> and <Code>showResult</Code>.</dd></div>
          <div><dt><Code>steps</Code></dt><dd>The order and the wording of the steps. Each step names an <Code>input</Code> and can have a <Code>title</Code>, an <Code>intro</Code> and <Code>fields</Code>. Inputs that are not listed follow in the order of the model. <Code>inputs: [Loan request, Applicant]</Code> shows two inputs on one step. <Code>only: [vehicles]</Code> with <Code>input</Code> shows some fields of an input: the other fields go on other steps. <Code>blocks</Code> adds headings, notes and texts to a step. <Code>showIf</Code> on a field or a block shows it only while a FEEL condition is true, for example <Code>showIf: employment = "Self-employed"</Code>. It only hides a question: the rules stay in the model.</dd></div>
          <div><dt><Code>fields</Code></dt><dd>By field name, with dots for a field inside a field (<Code>address.city</Code>). Each field can have a <Code>label</Code>, a <Code>unit</Code>, a <Code>help</Code> text, a <Code>placeholder</Code>, a <Code>widget</Code> and <Code>choices</Code> (a label for each permitted value). <Code>required: true</Code> makes the step wait while the field is empty. For a list: <Code>itemName</Code> is the word for one item (vehicle), and <Code>item</Code> is the label of one item, with field names in braces.</dd></div>
          <div><dt><Code>results</Code></dt><dd><Code>title</Code>, <Code>reasonsTitle</Code>, and <Code>values</Code>: for each result value a <Code>tone</Code> (positive, caution, negative or neutral), a <Code>title</Code> and a <Code>message</Code>. <Code>default</Code> is for the other values. <Code>decisions</Code> gives a decision another <Code>label</Code> or hides it. <Code>why</Code> lists the decisions to show under “Why”, in order. <Code>headline</Code> names the fields to show large when the result is a group of values. <Code>format</Code> sets the decimals and the unit of a number. <Code>fields</Code> gives a field of a group result, or a column of a list of groups, another label.</dd></div>
          <div><dt><Code>record</Code></dt><dd>The decision record: its <Code>title</Code>, its <Code>sections</Code> (result, reasons, inputs, problems) and a <Code>note</Code>.</dd></div>
          <div><dt><Code>export</Code></dt><dd><Code>explicitActions</Code>: the extra buttons of the result page, such as print. With <Code>submit</Code>, a wizard inside another page (an <Code>iframe</Code>) gets a Submit button that sends its result to that page. Then <Code>submit.targetOrigin</Code> is necessary: the address of the page that gets the result, with the scheme and the port when it has one, and no path. The build stops without it. See the example below.</dd></div>
          <div><dt><Code>language</Code></dt><dd>The language of the built-in words: <Code>en</Code> (the default), <Code>da</Code>, <Code>sv</Code>, <Code>nb</Code> or <Code>de</Code>. Dates and numbers follow the system of the user.</dd></div>
          <div><dt><Code>labels</Code></dt><dd>Other words for the built-in texts of the wizard, such as Confirm and Copy record. They win over the words of the language. In a guided wizard a heading or a note can be an empty text: then the page leaves it out.</dd></div>
          <div><dt><Code>look</Code></dt><dd>How the page looks: the <Code>layout</Code> (card, focus, document, or conversation for guided wizards), where the <Code>help</Code> goes, the <Code>density</Code>, the <Code>fields</Code> of a form (short fields two in a row, or one in each row), the <Code>theme</Code> (mode, accent colour, surface, corners, font names) and a <Code>logo</Code>. The <Ui>Look</Ui> tab sets them with buttons. It also sets <Code>navigation</Code> (where the steps or the route show, and the text above the title), the <Code>language</Code> and the Print button of the result page. A wizard less than 480 pixels wide has one button above the card that opens the steps or the route from the bottom.</dd></div>
        </dl>
        <p>A wizard in a SharePoint page that sends its result to that page:</p>
        <pre class="hp-code" data-help-submit>{`export:
  explicitActions: [submit]
  submit:
    targetOrigin: https://example.sharepoint.com
    label: Submit assessment`}</pre>
        <p>The Submit button shows on the result page of the built wizard. To try it, build the HTML file and press <Ui>Preview</Ui>: a stand-in page receives the result (see <a href="#help-wizards-build" data-help-go="wizards-build">Build HTML file</a>).</p>
        <p>The editor helps you write the file.</p>
        <KeyList titles={['Wizard sidecar']} />
        <ul>
          <li><Ui>Help</Ui> explains the key at the cursor. <Ui>Problems</Ui> lists what is wrong, with the line. Click a problem to go to its line.</li>
          <li>Every name in the sidecar is checked against the model. The pill says <Ui>All names match the model</Ui> when all is well.</li>
          <li>When you rename something in the model, the names in the sidecar change in the same step.</li>
        </ul>
        <Note tone="warn">Put no business rule in the sidecar. It has only wording, order and look. Rules belong in the model, where they are tested.</Note>

        <Sub id="wizards-preview">The preview</Sub>
        <p>The preview runs the real wizard on the model and the sidecar as they are now, also when they are not saved. It is what the user will see in the HTML file.</p>
        <ul>
          <li>When you change the model or the sidecar, the preview starts again and keeps your answers, as far as they still fit.</li>
          <li>With an error in the sidecar, the preview shows the last version that worked, and says so.</li>
          <li><Ui>Where each part comes from</Ui> lists the parts of the page in the preview. For each part it says if the words come from the model or from the sidecar. Click a source to go there.</li>
          <li>On a narrow panel, a switch shows the preview or the sidecar.</li>
        </ul>
        <p><b>From the preview to the sidecar.</b> Click a text in the preview: the sidecar marks the lines of its key, and a small tool bar opens above the text. A plain click on an answer, a button or a field still works as in the HTML file. To pick one of those, hold Alt and click. Shift and a click adds a part to the selection, or takes it away.</p>
        <ul>
          <li>The first button of the tool bar shows the line and the key (<Code>Line 75 · title</Code>). Click it to put the cursor there.</li>
          {hasChat() && <li><Ui>Improve</Ui>, <Ui>Shorter</Ui> and <Ui>Ask…</Ui> send a request about the picked parts to {chatName}. The request has the text on the screen, the key and the lines of each part, and the answers that lead to the page.</li>}
          <li><Ui>⋯</Ui> has more: <Ui>Copy reference</Ui> (file, line, key and text, to paste into a chat), and <Ui>Add to the sidecar</Ui> for a text that has no key yet (a built-in word, for example). It writes the key with the text on the screen.</li>
          <li>A right click on a text opens the same tools. Escape or <Ui>×</Ui> clears the selection.</li>
        </ul>
        <p><b>From the sidecar to the preview.</b> With <Ui>Follow the cursor</Ui> on, the preview marks the part of the key at the cursor with a dashed line. The cursor never changes your answers or the page, so you can test the wizard while you edit. When the page does not show the key, a note says so: <Ui>Show it</Ui> goes to a page that shows it, on your route or on an example route. Your answers are kept, and <Ui>Back to my answers</Ui> brings them back. A right click in the sidecar text opens <Ui>Show in the preview</Ui>{hasChat() ? ' and the requests for that key' : ''} (Shift and a right click gives the menu of the browser).</p>

        <Sub id="wizards-look">The look</Sub>
        <p>Above the sidecar, <Ui>Text</Ui> shows the sidecar as text, and <Ui>Look</Ui> shows the keys of <Code>look</Code> as buttons and fields. A change goes into the sidecar text at once, and the preview shows it with your answers.</p>
        <ul>
          <li><Ui>Layout</Ui>: <Ui>Card</Ui> (the default), <Ui>Focus</Ui> (one question, large, with the route behind a button; for phones and kiosks), <Ui>Document</Ui> (all parts on one page; a part that is done is one line; for forms that people print) or <Ui>Chat</Ui> (the answers so far as a chat, and the question after them; for short guided routes, so a form cannot use it). In the sidecar, Chat is <Code>conversation</Code>.</li>
          <li><Ui>Language</Ui>: the built-in words in English, Danish, Swedish, Norwegian or German. <Code>labels</Code> in the sidecar wins over them. Your own words are not translated.</li>
          <li><Ui>Help texts</Ui>, <Ui>Density</Ui>, <Ui>Mode</Ui>, <Ui>Page behind the card</Ui>, <Ui>Corners</Ui> and <Ui>Font names</Ui> set the rest of the look. <Ui>Logo</Ui> names a picture file next to the model.</li>
          <li><Ui>Accent colour</Ui> must have white text that is easy to read on it (4.5 to 1). A lighter colour stays in the field with the reason, and the sidecar keeps the last good colour.</li>
          <li>A value that is the default is not written: the sidecar stays short. Undo works as for a typed change.</li>
        </ul>

        <Sub id="wizards-build">Build HTML file</Sub>
        <p><Ui>Build HTML file</Ui> writes one file next to the model: <File>loan-pre-approval.wizard.html</File>. The file holds everything: the wizard, the engine and the model. It needs no network. You can open it from a folder, send it, or put it on a web page.</p>
        <ul>
          <li>The build uses the saved files. With changes that are not saved, the workbench asks to save first.</li>
          <li>After the build, a line shows the file name and its size. <Ui>Preview</Ui> opens the built wizard in your browser, inside a page that stands in for the page that will hold it. <Ui>Open the file</Ui> opens the file alone. <Ui>Copy path</Ui> copies where it is.</li>
          <li>The preview page shows the wizard on the left. On the right it shows the message that the wizard sends when the user presses Submit: the result, the answers and the record, as text or as JSON. Below that, you choose what the host answers: Saved, Error with a text, or no answer. So you see what the user of the wizard sees in each case. Nothing leaves your computer, and the built file is not changed.</li>
          <li>When you change the model after a build, the line says that you must build again.</li>
        </ul>

        <Sub id="wizards-record">The decision record</Sub>
        <p>At the end of a wizard, the user can copy or download a decision record. It is a text (Markdown) with the result, the reasons, the inputs and the problems. It is marked <b>Proposed</b>. In guided mode it also has the answer log, so that the route can be played again. The log is the last part of the record, under the heading <b>Technical details</b>: a reader can skip it.</p>
      </>
    ),
  },
  // ------------------------------------------------------------------ 7
  {
    id: 'feel', title: 'FEEL in short', about: 'A reference with examples that you can change and run.',
    subs: [{ id: 'feel-try', title: 'Try FEEL' }, ...FEEL_GROUPS.map(g => ({ id: g.id, title: g.title })), { id: 'feel-functions', title: 'Built-in functions' }, ...BUILTIN_GROUPS.map(g => ({ id: g.id, title: `Functions: ${g.title}` }))],
    body: () => (
      <>
        <p>FEEL is the formula language of DMN. Every example here is a small editor. Change the text, and the engine gives the new result at once.</p>
        <p>This part is a reference: read the part that you need. To find one function, go to the <a href="#help-feel-functions" data-help-go="feel-functions">Built-in functions</a>.</p>
        <div class="hp-context" aria-label="The values that the examples can use">
          <span class="cap">The examples can use these values from the loan sample</span>
          {EXAMPLE_CONTEXT_TEXT.map(line => <code>{line}</code>)}
        </div>
        <Sub id="feel-try">Try FEEL</Sub>
        <p>Type any expression. The result and the problems show under it.</p>
        <FeelTry big feel={'if Applicant.credit score >= 720 then "Low"\nelse if Applicant.credit score >= 620 then "Medium"\nelse "High"'} label="FEEL scratch pad. Type any expression." />
        {FEEL_GROUPS.map(g => (
          <>
            <Sub id={g.id}>{g.title}</Sub>
            <p>{g.intro}</p>
            <div class="hp-examples">{g.examples.map(e => <FeelTry key={e.feel} feel={e.feel} note={e.note} />)}</div>
          </>
        ))}
        <Sub id="feel-functions">Built-in functions</Sub>
        <p>The engine has {BUILTIN_NAMES.length} built-in functions. A function name can have spaces: <Code>string length("abc")</Code>. The common ones have one line and an example.</p>
        <BuiltinList />
      </>
    ),
  },
  // ------------------------------------------------------------------ 8
  {
    id: 'copilot', title: chatName, about: `Ask ${chatName}, the ready-made requests, proposals, and what the agent can do.`,
    subs: [{ id: 'copilot-ask', title: `Ask ${chatName}` }, { id: 'copilot-menus', title: `${chatName} where you work` }, { id: 'copilot-requests', title: 'The ready-made requests' }, { id: 'copilot-proposals', title: 'Proposals' }, { id: 'copilot-actions', title: `What ${chatName} can do` }],
    body: () => (
      <>
        <Sub id="copilot-ask">Ask {chatName}</Sub>
        <p>Press <Ui>Ask {chatName}</Ui>, the button with the {chatName} icon in the top bar, or <Keys k="Ctrl|I" />. A window opens with requests that fit what is selected. Choose one, change the text if you want, and send it. <Keys k="Ctrl|Enter" /> sends.</p>
        <p>The request goes to {chatName} with the context that it needs: the file, the selected node as text, the gap and overlap check, the selected test case with its results, and the problems. You do not have to explain where you are.</p>
        <AskLastStep />
        <p>There are more doors to the same window: <Ui>Ask {chatName}</Ui> in the head of Focus, <Ui>Ask {chatName} to fix this</Ui> beside a problem, and <Ui>Ask {chatName} why</Ui> on a failed test case.</p>

        <Sub id="copilot-menus">{chatName} where you work</Sub>
        <p>You do not have to open the window first. Most things on the screen have their own {chatName} menu, with the requests that fit that thing. A button with the {chatName} icon opens it. A right-click opens it too, and so does <Keys k="Shift|F10" /> with the keyboard.</p>
        <dl class="hp-defs">
          <div><dt>A node on the Map</dt><dd><Ui>{chatName}</Ui> in the small bar under the selected node. Explain it, say why it has this result, write its logic from a description, add test cases for the limits, find gaps and overlaps, simplify the table, split it into smaller decisions, convert a table to FEEL or back, write the description. For an input: suggest a type and allowed values. For a function: write examples.</dd></div>
          <div><dt>Several nodes</dt><dd>Explain how they work together. Tidy the names.</dd></div>
          <div><dt>A line between nodes</dt><dd>Why is this requirement needed?</dd></div>
          <div><dt>The empty Map</dt><dd>Build a model from a policy text. Check the whole model.</dd></div>
          <div><dt>An imported node</dt><dd>Explain it, and say why it has this result. {chatName} cannot change an imported model from here.</dd></div>
          <div><dt>A rule of a table</dt><dd>Explain this rule. Add a rule like this for another case. Find a rule that conflicts.</dd></div>
          <div><dt>A cell</dt><dd><Ui>Fix this cell</Ui> when the cell has an error. Turn a description in your own words into FEEL.</dd></div>
          <div><dt>A column, or the whole table</dt><dd>Suggest allowed values. Rename columns for clarity. Reorder the rules for readability. Check that the hit policy fits.</dd></div>
          <div><dt>A gap or an overlap in the check</dt><dd>Propose rules for this gap. Resolve this overlap: {chatName} gives two or three ways, and you choose one.</dd></div>
          <div><dt>A FEEL expression</dt><dd>Explain it, or only the part that you selected. Rewrite it more simply. Fix an error. Turn a description into FEEL.</dd></div>
          <div><dt>A test case</dt><dd>Why did it fail? Why this result? Fix the model so that the case passes, or fix the expectation instead. Add cases near this one.</dd></div>
          <div><dt>The test rail</dt><dd><Ui>{chatName}</Ui> in the head of the rail: find missing cases, write a test plan. A right-click on a result column adds edge cases for that decision.</dd></div>
          <div><dt>Data types</dt><dd>Suggest types from the inputs and tests. Add allowed values.</dd></div>
          <div><dt>The Wizard view</dt><dd>Write a first sidecar. Improve the wording of one text or of the whole wizard. Fix or explain a problem of the sidecar.</dd></div>
        </dl>
        <p>Each request says what comes back: an explanation in the panel, a proposal that you accept or reject, or two or three choices. A request that needs more from you, such as a policy text, opens the window so that you can write it. Paste the text there, or press <Ui>Choose a file…</Ui> to take the text of a text file or a Markdown file (<File>.txt</File>, <File>.md</File>). A PDF or a Word file is not read: copy its text and paste it.</p>
        <Note>A request from a menu asks for a change of that one thing only. <Ui>Fix this cell</Ui> asks {chatName} to change that cell, not the rest of the table. A proposal can still have more than one change: look at all of them before you accept.</Note>

        <Sub id="copilot-requests">The ready-made requests</Sub>
        <p>The window offers the requests that fit the selection.</p>
        <dl class="hp-defs">
          <div><dt>Explain this decision</dt><dd>What it decides, what it reads, and how its rules work.</dd></div>
          <div><dt>Why this result?</dt><dd>The result of the decision for the selected test case, step by step.</dd></div>
          <div><dt>Find gaps and overlaps</dt><dd>For a decision table. {chatName} proposes rules that close the gaps.</dd></div>
          <div><dt>Write test cases for the limits</dt><dd>One case at each limit, one just below and one just above.</dd></div>
          <div><dt>Why did this case fail?</dt><dd>For a failed test case. {chatName} finds out if the model or the case is wrong.</dd></div>
          <div><dt>Fix this problem</dt><dd>For a problem that the engine found.</dd></div>
          <div><dt>Check the whole model</dt><dd>Problems, gaps, overlaps, inputs that nothing reads, and missing tests.</dd></div>
          <div><dt>Build a model from a policy text</dt><dd>Paste a policy text. {chatName} proposes the inputs, the decisions, the tables and the test cases.</dd></div>
          <div><dt>In the Wizard view</dt><dd>Write a first sidecar from the model and a policy text. Improve the wording. Explain a validation problem.</dd></div>
        </dl>

        <Sub id="copilot-proposals">Proposals</Sub>
        <p>{chatName} does not change your model. It makes a <b>proposal</b>. A bar at the top says what it proposes.</p>
        <ProposalPicture />
        <ul>
          <li><b>See it first.</b> The bar lists the changes and says how the tests go with the change. New nodes show on the Map with a dashed outline. In a table, a new rule has a plus, and a removed rule is struck through. A change of the sidecar shows as a list of changed lines.</li>
          <ReviewItem />
          <li><b>Accept</b> makes the proposal part of the model. It is one undo step. The files do not change until you save: a bar says <q>Accepted, not saved yet</q> and has a <Ui>Save</Ui> button.</li>
          <li><b>Accept and save</b> does the two steps in one: the proposal goes into the model, and the model, the tests and the wizard sidecar are saved.</li>
          <li><b>Reject</b> drops it. Nothing changes.</li>
          <li><b>Undo</b> (<Keys k="Ctrl|Z" />) takes an accepted proposal out again.</li>
          <li>A new proposal replaces one that is waiting. If you changed the model after the proposal was made, it cannot be accepted. Ask for the change again.</li>
          <li>A proposal that waits stays when you close the workbench. It is there again when you open the model, if the files of the model are the same. It is not kept when the model had unsaved changes, or when the proposal is very large.</li>
        </ul>

        <Sub id="copilot-actions">What {chatName} can do</Sub>
        <p>{chatName} works on the model through actions of the workbench. It sees the model as it is on your screen, with the changes that are not saved.</p>
        <dl class="hp-defs">
          <div><dt>Explain</dt><dd>Read the model: a summary, one element in full (also an imported one), what you selected, the imports, the DMN text, and the wizard sidecar. It can also select a node or a test case, so that you see what it talks about.</dd></div>
          <div><dt>Check</dt><dd>Check the whole model, check one table for gaps and overlaps, and check the wizard.</dd></div>
          <div><dt>Test</dt><dd>Run all test cases, evaluate one case or many cases at a time with the reasons, and propose new test cases.</dd></div>
          <div><dt>Build</dt><dd>Propose a change of the model, the tests or the sidecar. A proposal can add, rename or remove an import and make lines to imported elements. List and open the models of the workspace. Make a new, empty model file: this needs no Accept, and a file that exists is never replaced. Build the HTML file of the wizard.</dd></div>
        </dl>
        <Note>{chatName} cannot change the model without your <Ui>Accept</Ui>. It cannot open another model or build the HTML file while you have changes that are not saved.</Note>
        {!inChatApp && <Note tone="warn">Without a connection to {chatName}, the window says “Not connected to {chatName}”. The request is then not sent. The panel shows the text that {chatName} would get. You can copy it into a chat.</Note>}
      </>
    ),
  },
  // ------------------------------------------------------------------ 9
  {
    id: 'files', title: 'Files and saving', about: 'The model and its three companion files, undo, unsaved changes, changes on disk and export.',
    subs: [{ id: 'files-kinds', title: 'The files' }, { id: 'files-save', title: 'Saving' }, { id: 'files-undo', title: 'Undo and redo' }, { id: 'files-unsaved', title: 'Unsaved changes' }, { id: 'files-disk', title: 'Changes on disk' }, { id: 'files-export', title: 'Export' }],
    body: () => (
      <>
        <Sub id="files-kinds">The files</Sub>
        <p>A model is one file, and up to three companion files with the same name, next to it. Keep them together when you move or copy a model.</p>
        <div class="hp-files" data-help-files>
          <div class="hp-filecard"><File>name.dmn</File><b>The model</b><span>DMN XML. The workbench reads DMN 1.1 to 1.6 and writes DMN 1.6. XML that it does not know is kept and written back.</span></div>
          <div class="hp-filecard"><File>name.tests.yaml</File><b>The test cases</b><span>Made when you save the first test case. Comments and layout are kept.</span></div>
          <div class="hp-filecard"><File>name.wizard.yaml</File><b>The wizard sidecar</b><span>The wording of the wizard. Made when you create a sidecar and save.</span></div>
          <div class="hp-filecard"><File>name.service.yaml</File><b>The service file</b><span>The decision service and the version that a build exports. Written by <Ui>Save the choice</Ui> under <a href="#help-files-export" data-help-go="files-export">Export</a>.</span></div>
        </div>
        <p>A companion file can also end in <File>.yml</File>, for example <File>name.tests.yml</File>. The workbench then reads and writes that file. A new file always ends in <File>.yaml</File>.</p>
        <p>The workbench also writes files that are made from the model, next to it: the built wizard (<File>name.wizard.html</File>, from <Ui>Build HTML file</Ui>) and the exports (<File>name.diagram.svg</File>, <File>name.diagram.png</File>, <File>name.docs.html</File>, <File>name.docs.md</File>). Make them again after a change: they do not change by themselves.</p>
        <p>Click the file name in the top bar, or press <Keys k="Ctrl|K" />, to open another model of the workspace or to make a new one.</p>
        {inChatApp && <Note>In {chatName}, the workspace is the folder of the open model. The list of models, a new model and an import use that folder only, not the folders inside it. A file name has no folder: <File>loan.dmn</File>, not <File>models/loan.dmn</File>. To work in another folder, open a model there.</Note>}
        <p>A model can also use other models: see <a href="#help-imports" data-help-go="imports">Imported models</a>. An imported model is a <File>.dmn</File> file of its own, somewhere in the workspace. The model that imports it keeps only the name of the import, the namespace and the place of the file. Saving never writes to an imported file.</p>

        <Sub id="files-save">Saving</Sub>
        <p><Ui>Save</Ui> (<Keys k="Ctrl|S" />) writes the model, the tests and the sidecar in one go. The diagram is saved in the model file: the positions of the nodes and the bends of the lines.</p>
        <p>The service file is not a part of Save. <Ui>Save the choice</Ui> in Export writes it at once, and Undo does not take it back.</p>

        <Sub id="files-undo">Undo and redo</Sub>
        <p>Every change is one undo step: a cell, a rule, a moved node, a renamed type, a test case, a line of the sidecar, an accepted proposal. <Keys k="Ctrl|Z" /> takes the last step back. <Keys k="Ctrl|Y" /> does it again. A short message says what was undone. The Undo button in the top bar names the next step.</p>

        <Sub id="files-unsaved">Unsaved changes</Sub>
        <ul>
          <li>A small yellow dot beside the file name means: there are changes that are not saved.</li>
          <li>When you open another model with unsaved changes, the workbench asks first: <Ui>Save and go on</Ui>, <Ui>Go on without saving</Ui> or <Ui>Stay here</Ui>.</li>
          <li>The browser asks too when you close the page with unsaved changes.</li>
        </ul>

        <Sub id="files-disk">Changes on disk</Sub>
        <p>The workbench watches the files. Another program{hasChat() ? `, or ${chatName},` : ''} may change a file on disk.</p>
        <ul>
          <li>When you have no unsaved changes, the new file loads at once. Your place in the model is kept.</li>
          <li>When you have unsaved changes, a yellow bar asks: <Ui>Load the file from disk</Ui> or <Ui>Keep my version</Ui>.</li>
          <li>When the file of an imported model changes, it is loaded again at once. Your own changes are not touched.</li>
        </ul>

        <Sub id="files-export">Export</Sub>
        <p>The button with the arrow up in the top bar opens <Ui>Export</Ui>. When a narrow panel has no room for the button, press <Keys k="Ctrl|K" /> and type “Export”. It gives the Map as a picture, and the model as documentation, for a wiki page such as Confluence, a document, a mail or a chat.</p>
        <p>The diagram:</p>
        <ul>
          <li><Ui>Copy as picture</Ui> puts the diagram on the clipboard. Paste it where you want it.</li>
          <li><Ui>Save as PNG</Ui> and <Ui>Save as SVG</Ui> write a file next to the model: <File>name.diagram.png</File> or <File>name.diagram.svg</File>. An SVG picture stays sharp at every size. <Ui>Open</Ui> opens the file, and <Ui>Copy path</Ui> copies where it is.</li>
          <li><Ui>Size of the PNG picture</Ui> sets how many pixels the picture has. Sharp (2x) is right for most pages and for print.</li>
          <li>Without <Ui>White background</Ui>, the picture is see-through.</li>
        </ul>
        <p>The documentation is the model in words and tables: the inputs, each decision with its question and its logic, the business knowledge models, the data types and the test cases. A decision table stays a real table, with the conditions under "When" and the results under "Then".</p>
        <ul>
          <li><Ui>Copy formatted</Ui> puts the documentation on the clipboard with headings and tables. Paste it into a page of Confluence, a Word document, a mail in Outlook or a message in Teams. A copy holds no picture: add the diagram with <Ui>Copy as picture</Ui>.</li>
          <li><Ui>Save as HTML file</Ui> writes <File>name.docs.html</File> next to the model: one page with the diagram in it. Open it in a browser and print it to get a PDF file. A table row is never cut by the end of a page.</li>
          <li><Ui>Save as Markdown file</Ui> writes <File>name.docs.md</File>, for a wiki or a repository. With the diagram, it also writes <File>name.diagram.svg</File>, and the text points to it. <Ui>Copy as Markdown</Ui> puts the same text on the clipboard.</li>
          <li><Ui>What</Ui> chooses the whole model or one element, for example one decision table. For the whole model, you choose if the data types, the test cases and the diagram are a part of it.</li>
        </ul>
        <p>The picture and the documentation show the model as it is now, also with changes that are not saved. The picture is always in the light colours. The values of a test case and the selection are not in it.</p>
        <h4>The decisions for a program or an agent</h4>
        <p>The part <Ui>Decision service</Ui> of Export is for a build on the command line, for example <Code>npx @trohde/dmn build name.dmn --target apm</Code>. A build reads the saved files, not the changes on the screen. It runs the test cases first and stops at a case that fails. So save, run <Code>npx @trohde/dmn test name.dmn</Code>, and fix the failures before you build.</p>
        <dl class="hp-defs" data-help-targets>
          <div><dt>apm</dt><dd>An APM package (Agent Package Manager): a skill with a script, so that an agent can make the decisions.</dd></div>
          <div><dt>js</dt><dd>A JavaScript package, with TypeScript types, for a web page or a program.</dd></div>
          <div><dt>batch</dt><dd>A script that decides each case of a CSV file or a JSON Lines file, and compares two versions of the model on the same cases. A CSV file needs a map from its columns to the inputs.</dd></div>
          <div><dt>python</dt><dd>One Python file, with the standard library only. The build checks it against the engine with each test case. The check needs Python 3.9 or later on the computer of the build: without it, the build gives a warning.</dd></div>
          <div><dt>excel</dt><dd>An Excel workbook. Type the inputs of a case in a row, and a cell gives the decision and the reason. It uses Python in Excel, so your Excel must have that feature. The build checks the workbook against the engine, as for <Code>python</Code>.</dd></div>
        </dl>
        <p>With no service chosen, a build offers each decision service of the model. A model with no decision service offers its top decisions: the decisions that no other decision reads. The command <Code>npx @trohde/dmn help &lt;target&gt;</Code> tells more about a target, for example <Code>npx @trohde/dmn help excel</Code>.</p>
        <ul>
          <li><Ui>Service</Ui> chooses one decision service. The part shows its inputs, the input decisions that the caller gives, and its results.</li>
          <li><Ui>Save the choice</Ui> writes the service and the <Ui>Version of the model</Ui> into <File>name.service.yaml</File> next to the model. A build on the command line reads it, so it makes the same. The file is saved at once: it is not a part of Undo or Save.</li>
          <li>With a saved service, the test rail runs each case as that service, as the build does. A case that the build would stop at fails, with the reason. The values in the columns of the rail still come from the whole model. When the two differ, a remark on the case says so.</li>
          <li><Ui>Copy command</Ui> puts the command that builds the <Ui>Target</Ui> on the clipboard. Run it in the folder of the model. Save a changed version first: a build reads it from the service file.</li>
          <li>Choose a service and select <Ui>Preview one case</Ui>. Choose a test case or change the invented inputs of <Ui>Temporary example</Ui>. Compare each service result with the form wizard, the JSON response, the Excel row or the batch call. The same name and value must occur on both sides for <Ui>Same</Ui>.</li>
          <li>The worksheet uses the words and inputs of the form. It can show a different decision. When the form cannot run, you can print the service answer instead. <Ui>Download for print</Ui> makes an HTML file. Check the values before you share it.</li>
          <li>Workbench reads the Excel input cells back and runs the service with those values. Check the workbook in Excel after you build it. To copy a build command, save your work first.</li>
          <li><Ui>Make a decision service</Ui> proposes a service with the top decisions as its results. Accept it or reject it.</li>
        </ul>
      </>
    ),
  },
  // ------------------------------------------------------------------ imported models
  {
    id: 'imports', title: 'Imported models', about: 'Use the decisions, inputs, functions and data types of another model.',
    subs: [
      { id: 'imports-what', title: 'What an import is' }, { id: 'imports-panel', title: 'The Imports panel' }, { id: 'imports-map', title: 'Imported nodes on the Map' },
      { id: 'imports-names', title: 'Names in FEEL and in types' }, { id: 'imports-tests', title: 'Test cases and wizards' }, { id: 'imports-problems', title: 'When an import is not loaded' },
    ],
    body: () => (
      <>
        <Sub id="imports-what">What an import is</Sub>
        <p>A model can use parts of another model: its decisions, its input data, its functions (BKMs and decision services) and its data types. The other model stays a file of its own. Many models can share it, for example one file with the rates of the company.</p>
        <p>Each import has a <b>name</b>. That name comes first in the names of the imported elements: with the import <Code>rates</Code>, the decision “Base rate” of that model is <Code>rates.Base rate</Code> here.</p>
        <p>The samples show it: <File>quote-with-rates.dmn</File> imports <File>rates.dmn</File>.</p>
        <Note>Imported elements are read only. To change one, open its own model: <Ui>Open in its own model</Ui>.</Note>

        <Sub id="imports-panel">The Imports panel</Sub>
        <p>Open it with the small <Ui>Imports</Ui> button beside the file name, or with <Keys k="Ctrl|K" /> and “Imports”. <Ui>Imports</Ui> in the toolbar of the Map opens it too when the model has no import yet. When it has one, that button opens the list of imported elements: press <Ui>Manage imports…</Ui> there.</p>
        <dl class="hp-defs">
          <div><dt>Add an import</dt><dd>Choose a <File>.dmn</File> file of the workspace and press <Ui>Add import</Ui>. The name comes from the name of that model, made safe for FEEL. The file and the namespace are filled in.</dd></div>
          <div><dt>Rename</dt><dd>Type a new name and press <Keys k="Enter" />. The names in FEEL, in types, in the test cases and in the wizard sidecar change with it, in one undo step.</dd></div>
          <div><dt>Open</dt><dd>Opens the imported model in the workbench. With unsaved changes, the workbench asks first.</dd></div>
          <div><dt>Choose the file…</dt><dd>Points the import at another file of the workspace. When that file has another namespace than the import, the panel asks first: with <Ui>Use this file and its namespace</Ui> the import takes the namespace of the file, and the lines and the nodes on the Map then point to the elements of that file with the same ids.</dd></div>
          <div><dt>Remove</dt><dd>An import that is still used is not removed. The panel lists where it is used. <Ui>Remove the uses too</Ui> takes away the lines, the nodes, the types and the values in the test cases. FEEL text is never changed for you.</dd></div>
        </dl>
        <p>The panel shows for each import its file, the name of its model, its namespace, and if it is loaded. When the imported model has problems of its own, the panel lists them at the import: a fault in its FEEL, a type warning, a broken line. Open the model to correct them.</p>

        <Sub id="imports-map">Imported nodes on the Map</Sub>
        <p><Ui>Imports</Ui> in the toolbar of the Map opens the list of imported elements. Click one to put it on the Map, or drag it there. Then drag from its small circle to a decision of your model: that makes the line.</p>
        <ul>
          <li>An imported node has a lighter fill, a dotted outline and the small mark “imported”. Its name starts with the name of the import.</li>
          <li>It cannot be renamed or changed. <Keys k="Del" /> takes it off the Map, with the lines to it. The element stays in its own model.</li>
          <li>Double-click it to see it in Focus, read only, with its own table or FEEL and with the result for the selected test case.</li>
          <li>A line that you draw always ends at an element of your model. When two imported elements are on the Map and one needs the other in its own model, the Map shows that line too, in a lighter tone. It belongs to the imported model, so you cannot select or change it.</li>
          <li>An imported function shows in Focus its calls in the selected test case, and <Ui>Try it</Ui> calls it with your own values.</li>
          <li>An imported decision service is one box. The box names the decisions that give its result. In Focus you see its output decisions, the hidden steps inside it and what it needs from outside.</li>
          <li>A model can be imported two times, under two names. The list of imported elements then shows its elements under each name. An element is still one node on the Map: the node has the first name, and it says the other name under it.</li>
        </ul>

        <Sub id="imports-names">Names in FEEL and in types</Sub>
        <p>A decision can use an imported element when it has a line to it, as with every other element. Then write the qualified name:</p>
        <ul>
          <li><Code>rates.Base rate</Code> is the result of an imported decision.</li>
          <li><Code>rates.Customer.region</Code> is a field of an imported input.</li>
          <li><Code>rates.Loyalty discount(3)</Code> calls an imported function.</li>
          <li><Code>rates.tCustomer</Code> is an imported data type. It is in every list of types.</li>
        </ul>
        <p>The FEEL editor offers these names. Type the name of the import and a dot to see what the import has.</p>

        <Sub id="imports-tests">Test cases and wizards</Sub>
        <ul>
          <li>An input of an imported model is an input of your test cases, under its qualified name: <Code>rates.Customer</Code>. The case editor shows its fields.</li>
          <li><Ui>Imported results</Ui> in the test rail adds the result of an imported decision as a column. A case can then check it too.</li>
          <li>The wizard asks for the imported inputs as its own steps. <Ui>Create sidecar</Ui> writes a step for each of them, with the fields of its type. <Ui>Build HTML file</Ui> puts the imported models into the HTML file.</li>
          <li>The columns that you choose with <Ui>Imported results</Ui> are kept for the model file, with the rest of your view.</li>
        </ul>

        <Sub id="imports-problems">When an import is not loaded</Sub>
        <p>The workbench looks for the file that the import names, seen from the folder of your model. When there is no such file, it looks for a <File>.dmn</File> file in the workspace with the namespace of the import.</p>
        <dl class="hp-defs">
          <div><dt>File not found</dt><dd>No file was found. A bar at the top says so. Press <Ui>Choose the file…</Ui> and pick the right file.</dd></div>
          <div><dt>Wrong namespace</dt><dd>The file is another model than the import asks for. Choose the right file, or choose this file again to take its namespace.</dd></div>
        </dl>
        <p>The workbench watches the files of the imported models. When one changes on disk, it is loaded again and all test cases run again.</p>
        <p>The list of problems covers the imported models too. A problem of an imported model starts with “In the imported model”, with the name of the import and the file. It shows at the import in the Imports panel, and in Focus when you open the imported element.</p>
      </>
    ),
  },
  // ------------------------------------------------------------------ 10
  {
    id: 'problems', title: 'Problems and their meaning', about: 'The most common messages of the engine and what to do.',
    subs: [{ id: 'problems-where', title: 'Where problems show' }, { id: 'problems-feel', title: 'Problems in FEEL' }, { id: 'problems-types', title: 'Type warnings' }, { id: 'problems-model', title: 'Problems in the model' }, { id: 'problems-tests', title: 'Problems with inputs and tests' }],
    body: () => (
      <>
        <Sub id="problems-where">Where problems show</Sub>
        <p>The engine never stops on a problem. It gives the best result that it can, often null, and a message in plain English.</p>
        <ul>
          <li><b>In a table cell:</b> a red line under the cell, or a yellow line for a warning. Select the cell to read the message under the table.</li>
          <li><b>In a FEEL editor:</b> a red line at the wrong place (yellow for a warning), and the message under the editor.</li>
          <li><b>In the head of Focus:</b> a red pill with the number of errors.</li>
          {hasChat() && <li><b>Beside a message:</b> <Ui>Ask {chatName} to fix this</Ui>.</li>}
        </ul>
        <p>An <b>error</b> means that there is no result. A <b>warning</b> means that there is a result, often null, but something is not right.</p>

        <Sub id="problems-feel">Problems in FEEL</Sub>
        <p>Each example gives one problem. The message is the one that the engine gives. Change the text to see the message go away.</p>
        <div class="hp-problem-list">
          {PROBLEM_EXAMPLES.map(p => (
            <section class="hp-problem" data-problem={p.code}>
              <h4>{p.title}</h4>
              <ProblemTry feel={p.feel} title={p.title} />
              <p><b>What to do.</b> {p.fix}</p>
            </section>
          ))}
        </div>

        <Sub id="problems-types">Type warnings</Sub>
        <p>The engine knows the type of a value before a test case runs: from the type of an input, of a parameter, of a column, and from the text itself. Where two types surely do not fit, it gives a warning: a yellow line in the editor, a yellow line under a table cell, and a line in the list under the logic.</p>
        <dl class="hp-defs msgs">
          <div><dt>"+" cannot add a number and a string. The result is null.</dt><dd>One side has the wrong type. Change it, or convert it: <Code>string(Applicant.age) + " years"</Code>.</dd></div>
          <div><dt>A number is compared with a string. The result is null, so the comparison is never true.</dt><dd>Compare values of the same type: <Code>Applicant.age &gt; 18</Code>, not <Code>Applicant.age &gt; "18"</Code>.</dd></div>
          <div><dt>The value is a number, and it is compared with a string. This test never matches.</dt><dd>A cell of a decision table tests a value of another type than its column has. The rule can never match because of this cell.</dd></div>
          <div><dt>The type tApplicant has no field “agee”. Its fields are: …</dt><dd>The name of the field is wrong. Type the dot again and choose the field from the list.</dd></div>
          <div><dt>Parameter 1 of “substring” must be a string, but it gets a number.</dt><dd>A built-in function gets a value of a type that it does not take. A BKM says the same about its parameters.</dd></div>
          <div><dt>The value is a string, but the type of “…” is number. A value that does not fit its type becomes null.</dt><dd>The logic gives another kind of value than the declared type says. Change the logic or the type.</dd></div>
        </dl>
        <p>A type warning is a warning only. It never stops a save, a test case or a proposal. The engine says nothing where it cannot know the type: an input with no type, a list with values of different types, the test of a boxed filter. So a text with no warning can still have a type fault, and a test case then shows it.</p>

        <Sub id="problems-model">Problems in the model</Sub>
        <dl class="hp-defs msgs">
          <div><dt>The decision “…” has no logic yet, so it has no result.</dt><dd>Open the decision in Focus and choose a decision table, a FEEL expression or a context.</dd></div>
          <div><dt>Rules 1 and 2 of “…” all match. With hit policy UNIQUE only one rule may match, so the result is null.</dt><dd>Two rules overlap. Open the gap and overlap check to see where. Change a rule, or choose another hit policy, such as First.</dd></div>
          <div><dt>Rules 1 and 2 of “…” match but give different outputs. With hit policy ANY all matching rules must give the same output, so the result is null.</dt><dd>Give the rules the same output, or change one rule so that they do not overlap.</dd></div>
          <div><dt>Hit policy PRIORITY needs a list of output values on an output column. The order of the list is the priority.</dt><dd>The output column has no list of allowed values. Press <Ui>Allowed values</Ui> above the table and type the list on the output column, the highest priority first.</dd></div>
          <div><dt>The decision table of “…” has more than one output, so each output column needs a name.</dt><dd>Type a name in the head of each output column.</dd></div>
          <div><dt>There is a loop in the requirements: A → B → A. A decision cannot need itself.</dt><dd>Delete one line of the loop on the Map.</dd></div>
          <div><dt>The name “…” is used by 2 elements. Names must be different, because expressions refer to elements by name.</dt><dd>Rename one of the nodes.</dd></div>
          <div><dt>… does not fit its type …. So the result is null.</dt><dd>The logic gives another kind of value than the result type says. Change the logic, or change the type in the pill of Focus.</dd></div>
          <div><dt>Input data cannot connect to input data. / This connection would make a loop.</dt><dd>These come from the Map when a line is not possible. See <a href="#help-map-lines" data-help-go="map-lines">The kinds of lines</a>.</dd></div>
        </dl>

        <Sub id="problems-tests">Problems with inputs and tests</Sub>
        <dl class="hp-defs msgs">
          <div><dt>The input “Applicant.age” must be of type number, but the value is "old".</dt><dd>The test case, or the person who fills in the wizard, gave a value of the wrong kind. Change the value.</dd></div>
          <div><dt>The value "Pilot" is not allowed for “Applicant.employment”. Allowed values: "Employed", "Self-employed", "Student", "Retired".</dt><dd>The data type has permitted values, and this value is not one of them. Change the value, or add it to the permitted values of the type.</dd></div>
          <div><dt>A red cell in the test rail: expected "High"</dt><dd>The model gives another result than the case expects. Either the model or the case is wrong. Open the decision to see why the result came out.{hasChat() && <> Or press <Ui>Ask {chatName} why</Ui>.</>}</dd></div>
          <div><dt>The tests file has an error</dt><dd>The YAML of the tests file cannot be read. The workbench does not write to a tests file that it cannot read. Fix the file by hand, then open the model again.</dd></div>
        </dl>
      </>
    ),
  },
  // ------------------------------------------------------------------ 11
  {
    id: 'shortcuts', title: 'Keyboard shortcuts', about: 'The full list of keys.',
    subs: [],
    body: () => (
      <>
        <p>On a Mac, use <Keys k="Cmd" /> where this list says <Keys k="Ctrl" />. Press <Keys k="?" /> in any view to see this list in a small window.</p>
        <KeyList />
        <h4>In this help</h4>
        <dl class="hp-keylist solo">
          <dt><Keys k="/" /></dt><dd>Go to the search box</dd>
          <dt><Keys k="Enter" /></dt><dd>In the search box: go to the next match (Shift: the match before). A heading that matches comes first. The box then says which match it is, for example “3 of 41”</dd>
          <dt><Keys k="Esc" /></dt><dd>In the search box: empty it. With an empty box, or outside a box: go back to the view or the tile that you came from. In the contents menu of a narrow panel: close the menu</dd>
        </dl>
      </>
    ),
  },
  // ------------------------------------------------------------------ 12
  {
    id: 'limits', title: 'Limits', about: 'What is not supported yet.',
    subs: [],
    body: () => (
      <>
        <p>These things do not work yet, or work in a limited way.</p>
        <dl class="hp-defs">
          <div><dt>Imported models</dt><dd>Imported elements are read only: open the imported model to change them. The files must be in the workspace: a web address is not loaded. A type of an imported model is written <Code>rates.tCustomer</Code>; the older way with an XML prefix is kept in the file but not understood. A model that is imported under two names has one set of input values. A line between two imported elements shows in a lighter tone, and you cannot change it. The problems of an imported model are listed, but you correct them in its own model: <Ui>Manage imports…</Ui> shows them at the import.</dd></div>
          <div><dt>Java and PMML functions</dt><dd>They are kept in the file. A call gives null and a message.</dd></div>
          <div><dt>Numbers</dt><dd>Numbers have 34 digits. The functions <Code>sqrt</Code>, <Code>log</Code>, <Code>exp</Code> and <Code>stddev</Code>, and powers that are not whole numbers, work with 15 digits.</dd></div>
          <div><dt>Names with spaces</dt><dd>A name with spaces is read correctly when it is known: a node, a field of a type, a parameter, or a name that the expression defines itself.</dd></div>
          <div><dt>The standard test suite</dt><dd>The engine passes all 126 tests of DMN compliance level 2. Of level 3, 3,377 of 3,397 checks pass (99 %, December 2026), and 18 more are skipped because they call a function directly. Of the 20 that fail, 14 need Java functions, 4 ask that a group with a missing field does not fit its type, 1 gives a value as input for an imported decision, and 1 expects <Code>exp(-1)</Code> with fewer digits.</dd></div>
          <div><dt>The gap and overlap check</dt><dd>It works on cells that compare with fixed values. Some tables cannot be checked, for example a table that compares text with &lt; or &gt;. The pill gives the reason. See <a href="#help-focus-check" data-help-go="focus-check">The gap and overlap check</a>.</dd></div>
          <div><dt>Wizards</dt><dd>The built-in texts come in English, Danish, Swedish, Norwegian Bokmål and German (<Ui>Language</Ui> in the Look tab). <Code>labels</Code> in the sidecar replaces one of them. Your own words (titles, questions, help) are not translated. A wizard saves nothing between visits. The check of a guided wizard follows its routes for up to 100 steps, and takes only the first way to each question: walk the important routes yourself.</dd></div>
          <div><dt>Required fields in a wizard</dt><dd>A DMN model does not say which values are needed. So the sidecar says it. <Code>required: true</Code> on a step makes its fields needed, with two exceptions: a list (an empty list is often right) and a yes or no switch (a switch that is off is an answer). Give such a field <Code>required: true</Code> of its own when it is needed. A field with <Code>required: false</Code> stays optional on a required step. Test it: try to go on with the step empty.</dd></div>
          <div><dt>The rename of a field of a type</dt><dd>The workbench changes the name in FEEL text, in tables and in test cases where it can read the use for sure. It names the other elements, so that you can check them. In the test of a boxed filter, a field is changed when the model says the type of the list. When it does not, the element is named.</dd></div>
          <div><dt>A sum with no rule</dt><dd>A table with the hit policy Collect and a sum, a minimum or a maximum gives null when no rule matches. The check shows that as a gap. When 0 is the right result there, give the output the default output 0 (<Ui>Allowed values</Ui>, then <Ui>Default</Ui>): it is used only when no rule matches. Do not add a rule with a dash in each input cell: it matches every case, so it can change the minimum or the maximum. For example, the minimum of 0 and 5 is 0. A rule that covers only the gap also works. Test a case that matches and a case in the gap.</dd></div>
          <div><dt>One diagram</dt><dd>The Map shows the first diagram of the file.</dd></div>
        </dl>
      </>
    ),
  },
];

// ------------------------------------------------------------------ small pictures that belong to one section

function TinyContext() {
  return (
    <figure class="hp-fig">
      <div class="hp-table-scroll">
        <table class="hp-bx">
          <tbody>
            <tr><th>Net</th><td><code>Net amount(Order.amount, Discount rate)</code></td><td class="live">1800</td></tr>
            <tr><th>Tax</th><td><code>Net * 0.25</code></td><td class="live">450</td></tr>
            <tr class="result"><th>Result</th><td><code>Net + Tax</code></td><td class="live">2250</td></tr>
          </tbody>
        </table>
      </div>
      <figcaption>A context like the one of “Price” in the sample order-price.dmn: two named steps and a result. The right column is the value of each entry for the selected test case.</figcaption>
    </figure>
  );
}

function RailPicture() {
  return (
    <figure class="hp-fig">
      <div class="hp-table-scroll">
        <table class="hp-rail">
          <thead><tr><th>Case</th><th class="fn">Monthly instalment</th><th>Affordability</th><th>Credit risk category</th><th>Pre-approval</th><th>Result</th></tr></thead>
          <tbody>
            <tr class="on"><th>Medium risk, can pay</th><td class="fn">1100.2727</td><td>Yes <i class="tick">✓</i></td><td>Medium <i class="tick">✓</i></td><td>Approved <i class="tick">✓</i></td><td class="ok">Pass</td></tr>
            <tr><th>Low risk</th><td class="fn">875.6466</td><td>Yes</td><td>Low <i class="tick">✓</i></td><td>Approved <i class="tick">✓</i></td><td class="ok">Pass</td></tr>
            <tr><th>Score at limit 620</th><td class="fn">948.9741</td><td>Yes</td><td>Medium</td><td class="fail">Approved <span>expected Referred</span></td><td class="bad">Fail</td></tr>
          </tbody>
        </table>
      </div>
      <figcaption>The test rail. The first row is the selected case. The grey column is a function (BKM). The red cell shows a result that the case did not expect.</figcaption>
    </figure>
  );
}

function WizardPicture() {
  return (
    <figure class="hp-fig">
      <div class="hp-flow" role="img" aria-label="The model and the sidecar go into the wizard. The wizard shows in the preview and can be built into one HTML file.">
        <div class="hp-flow-col">
          <div class="hp-flow-box"><File>name.dmn</File><span>The logic, the inputs, the types</span></div>
          <div class="hp-flow-box soft"><File>name.wizard.yaml</File><span>The wording (the sidecar)</span></div>
        </div>
        <span class="hp-flow-arrow" aria-hidden="true">→</span>
        <div class="hp-flow-box strong"><b>The wizard</b><span>Steps, fields, result, reasons</span></div>
        <span class="hp-flow-arrow" aria-hidden="true">→</span>
        <div class="hp-flow-col">
          <div class="hp-flow-box"><b>Preview</b><span>In the Wizard view</span></div>
          <div class="hp-flow-box"><File>name.wizard.html</File><span>One file that runs alone</span></div>
        </div>
      </div>
    </figure>
  );
}

/** How an assistant reaches the workbench when the page cannot send it a request. It is not the same in each app. */
function AssistantConnect() {
  if (inChatApp) return (
    <div data-assistant-host="chat">
      <p>This window cannot send a request to {chatName}. Write your request in the chat of {chatName}. {chatName} uses the tools of DMN Workbench with the model that is open here. It sees the model as it is on your screen, with the changes that are not saved.</p>
    </div>
  );
  if (assistantKind() === 'none') return <p data-assistant-host="none">No assistant is connected to this workbench. You can still do all the work yourself: the model, the tests and the wizard.</p>;
  return (
    <div data-assistant-host="desktop">
      <p>The workbench has no assistant of its own. It has an MCP server. An AI assistant that you already have can connect to it, when that assistant is an MCP client. You write your requests in that assistant, not here.</p>
      <p>The dialog <Ui>Connect an assistant</Ui> of the app has the settings for your assistant. The connection has a secret token. For a program that cannot send a token, switch <Ui>Ask for the token</Ui> off. Then each program on your computer can connect. A web page and another computer cannot.</p>
      <p>The assistant then works with the model that is open here. It sees the model as it is on your screen, with the changes that are not saved.</p>
    </div>
  );
}

/** The title of the first part of the section Assistants: how an assistant reaches the workbench in this host. */
const connectTitle = () => (inChatApp ? `Ask ${chatName} in the chat` : assistantKind() === 'none' ? 'No assistant' : 'Connect an assistant');
/** In place of the Copilot section, for a host where an assistant works through the actions only (an MCP server). */
const assistantSection = (): HelpSection => ({
  id: 'assistant', title: 'Assistants', about: 'Proposals from an assistant that you connect, and what it can do.',
  subs: [{ id: 'assistant-connect', title: connectTitle() }, { id: 'assistant-proposals', title: 'Proposals' }, { id: 'assistant-actions', title: 'What an assistant can do' }],
  body: () => (
    <>
      <Sub id="assistant-connect">{connectTitle()}</Sub>
      <AssistantConnect />

      <Sub id="assistant-proposals">Proposals</Sub>
      <p>An assistant does not change your model. It makes a <b>proposal</b>. A bar at the top says what it proposes.</p>
      <ProposalPicture />
      <ul>
        <li><b>See it first.</b> The bar lists the changes and says how the tests go with the change. New nodes show on the Map with a dashed outline. In a table, a new rule has a plus, and a removed rule is struck through. A change of the sidecar shows as a list of changed lines.</li>
        <ReviewItem />
        <li><b>Accept</b> makes the proposal part of the model. It is one undo step. The files do not change until you save: a bar says <q>Accepted, not saved yet</q> and has a <Ui>Save</Ui> button.</li>
        <li><b>Accept and save</b> does the two steps in one: the proposal goes into the model, and the model, the tests and the wizard sidecar are saved.</li>
        <li><b>Reject</b> drops it. Nothing changes.</li>
        <li><b>Undo</b> (<Keys k="Ctrl|Z" />) takes an accepted proposal out again.</li>
        <li>A new proposal replaces one that is waiting. If you changed the model after the proposal was made, it cannot be accepted. Ask for the change again.</li>
          <li>A proposal that waits stays when you close the workbench. It is there again when you open the model, if the files of the model are the same. It is not kept when the model had unsaved changes, or when the proposal is very large.</li>
      </ul>

      <Sub id="assistant-actions">What an assistant can do</Sub>
      <dl class="hp-defs">
        <div><dt>Explain</dt><dd>Read the model: a summary, one element in full (also an imported one), what you selected, the imports, the DMN text, and the wizard sidecar. It can also select a node or a test case, so that you see what it talks about.</dd></div>
        <div><dt>Check</dt><dd>Check the whole model, check one table for gaps and overlaps, and check the wizard.</dd></div>
        <div><dt>Test</dt><dd>Run all test cases, evaluate one case or many cases at a time with the reasons, and propose new test cases.</dd></div>
        <div><dt>Build</dt><dd>Propose a change of the model, the tests or the sidecar. A proposal can add, rename or remove an import and make lines to imported elements. List and open the models of the workspace. Make a new, empty model file: this needs no Accept, and a file that exists is never replaced. Build the HTML file of the wizard.</dd></div>
      </dl>
      <Note>An assistant cannot change the model without your <Ui>Accept</Ui>. It cannot open another model or build the HTML file while you have changes that are not saved.</Note>
    </>
  ),
});

/** The sections of the Help view for this host. */
export const helpSections = (): HelpSection[] => (hasChat() ? SECTIONS : SECTIONS.map(section => (section.id === 'copilot' ? assistantSection() : section)));

/** The Review button of a proposal (since 1.28.0). */
function ReviewItem() {
  return <li data-help-review><b>Review</b> compares with the test cases as they were before the proposal. A pass count alone can hide a wrong change: a proposal can change a result and the expected value of its test case together. The review shows the results that change, the expected values that the proposal changes or removes, and the errors. When the change moves a number limit in a decision table, the review asks what the result must be just below, on and just above the limit. You answer first. Then you see the result now and with the change, with the rule and its note. Each answer is a new test case of the proposal: if the change gives another result, that test case fails. Choose <Ui>Unclear</Ui> when the policy does not say. When an answer disagrees with the change, <Ui>Accept</Ui> asks again: choose <Ui>Accept anyway</Ui> or <Ui>Back to the review</Ui>. The questions are for a table with one result (hit policy Unique, Any, First or Priority), a column that reads an input, and outputs that are fixed texts, numbers or true/false values.</li>;
}

function ProposalPicture() {
  return (
    <figure class="hp-fig">
      <div class="hp-proposal" role="img" aria-label="The proposal bar: the title of the proposal, the number of changes, the results and the expected values that change, how the tests go with the change, and the buttons Review, Accept, Accept and save, and Reject.">
        <div><b>{Who()} proposes: Extra rule.</b> <span>1 change · 1 result changes · 0 expected values change · Tests with this change: <b class="ok-text">8 passed</b> (now 7 passed, 1 failed)</span></div>
        <span class="hp-fake-btn">Review</span><span class="hp-fake-btn dark">Accept</span><span class="hp-fake-btn">Accept and save</span><span class="hp-fake-btn">Reject</span>
      </div>
      <figcaption>The proposal bar. Nothing changes until you press Accept.</figcaption>
    </figure>
  );
}
