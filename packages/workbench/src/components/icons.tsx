/** Small inline icons (stroke SVG, 16px). Decorative: the button around them has the label. */
import type { ComponentChildren } from 'preact';
import { chatIcon, chatName } from '../chat-name';
import { hasChat } from '../assistant';

const base = { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' } as const;
const icon = (children: ComponentChildren) => () => <svg {...base}>{children}</svg>;

export const IconUndo = icon(<><path d="M5.5 3.5 2.5 6.5l3 3" /><path d="M2.5 6.5h7a4 4 0 0 1 0 8H7" /></>);
export const IconRedo = icon(<><path d="m10.5 3.5 3 3-3 3" /><path d="M13.5 6.5h-7a4 4 0 0 0 0 8H9" /></>);
export const IconSearch = icon(<><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3.5 3.5" /></>);
export const IconPlus = icon(<path d="M8 3v10M3 8h10" />);
export const IconQuote = icon(<><path d="M3 3.5h10v7H8l-3 2.5v-2.5H3z" /><path d="M5.5 6h5M5.5 8h3" /></>);
export const IconTrash = icon(<><path d="M2.5 4.5h11M6.5 4.5v-2h3v2M4 4.5l.7 9h6.6l.7-9" /></>);
export const IconCopy = icon(<><rect x="5.5" y="5.5" width="8" height="8" rx="1" /><path d="M10.5 5.5v-3h-8v8h3" /></>);
export const IconEdit = icon(<><path d="m10.5 2.5 3 3-8 8h-3v-3z" /></>);
export const IconUp = icon(<path d="m4 10 4-4 4 4" />);
export const IconDown = icon(<path d="m4 6 4 4 4-4" />);
export const IconLeft = icon(<path d="m10 4-4 4 4 4" />);
export const IconRight = icon(<path d="m6 4 4 4-4 4" />);
export const IconCheck = icon(<path d="m3 8.5 3.2 3L13 4.5" />);
export const IconClose = icon(<path d="m4 4 8 8M12 4l-8 8" />);
export const IconRestore = icon(<path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5" />);
export const IconFit = icon(<><path d="M2.5 6v-3.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></>);
export const IconLayout = icon(<><rect x="5.5" y="1.5" width="5" height="3.5" rx=".5" /><rect x="1.5" y="11" width="5" height="3.5" rx=".5" /><rect x="9.5" y="11" width="5" height="3.5" rx=".5" /><path d="M8 5v3M4 11V8h8v3" /></>);
export const IconSave = icon(<><path d="M2.5 2.5h8.5l2.5 2.5v8.5h-11z" /><path d="M5 2.5v3.5h5V2.5M5 13.5v-4h6v4" /></>);
export const IconExport = icon(<><path d="M8 10V2.500M5 5.500l3-3 3 3" /><path d="M2.500 9.500v4h11v-4" /></>);
export const IconOpen = icon(<><path d="M6.5 3.5h-4v9h9v-4" /><path d="M9 2.5h4.5V7M13.5 2.5 7.5 8.5" /></>);
export const IconWarn = icon(<><path d="M8 2 1.5 13.5h13z" /><path d="M8 6.5v3.5M8 12v.2" /></>);
/** The active host supplies a monochrome mark alongside its accessible assistant name. */
export function IconAssistant({ palette = false }: { palette?: boolean }) {
  const size = palette ? { width: 20, height: 14, class: 'glyph' } : {};
  const name = hasChat() ? chatName : undefined;
  return <svg {...base} {...size} data-assistant-icon={name ?? 'neutral'}>
    {name && chatIcon ? <image href={chatIcon} width="16" height="16" />
      : name === 'Copilot' ? <><rect x="1.800" y="5.700" width="12.400" height="7.800" rx="3.400" /><path d="M3.900 5.900V4.700a2.100 2.100 0 0 1 2.100-2.100h.200A1.800 1.800 0 0 1 8 4.400v1.300M8 5.700V4.400a1.800 1.800 0 0 1 1.800-1.800h.200a2.100 2.100 0 0 1 2.100 2.100v1.200" /><path d="M6.200 8.700v2M9.800 8.700v2" /></>
      : <path d="M2.5 3.5h11v7.5h-6l-3 2.5v-2.5h-2z" />}
  </svg>;
}
/** The tiled layout: panes side by side and one below. */
export const IconTiles = icon(<><rect x="2" y="2.500" width="12" height="11" rx="1" /><path d="M2 9h12M9 2.500V9" /></>);
/** Run: for "Run tests". */
export const IconPlay = icon(<path d="M5 3.200v9.600l7.800-4.800z" />);
/** A keyboard, for the list of the keyboard shortcuts. */
export const IconKeyboard = icon(<><rect x="1.500" y="4" width="13" height="8.500" rx="1.200" /><path d="M4 6.700h.2M6.500 6.700h.2M9 6.700h.2M11.800 6.700h.2M4 9.800h.2M11.800 9.800h.2M6.300 9.800h3.400" /></>);
export const IconSelect = icon(<><path d="M2.500 4.500v-2h2M7 2.500h2M11.500 2.500h2v2M13.500 7v2M13.500 11.500v2h-2M9 13.500H7M4.500 13.500h-2v-2M2.500 9V7" /></>);
export const IconSun = icon(<><circle cx="8" cy="8" r="2.800" /><path d="M8 1.800v1.400M8 12.800v1.400M1.800 8h1.400M12.800 8h1.400M3.600 3.600l1 1M11.400 11.400l1 1M3.600 12.400l1-1M11.400 4.600l1-1" /></>);
export const IconMoon = icon(<path d="M13 9.600A5.600 5.600 0 0 1 6.400 3 5.600 5.600 0 1 0 13 9.600z" />);
export const IconThemeAuto = icon(<><circle cx="8" cy="8" r="5.700" /><path d="M8 2.300v11.400M8 4.500l3.800 3.800M8 8l3.300 3.300" /></>);
export const IconHelp = icon(<><circle cx="8" cy="8" r="6" /><path d="M6.300 6.300a1.800 1.800 0 1 1 2.600 1.600c-.600.300-.900.700-.900 1.300M8 11.300v.2" /></>);
export const IconChat = icon(<><path d="M2.500 3.500h11v7.500h-6l-3 2.500v-2.500h-2z" /><path d="M5.500 6.500h5M5.500 8.500h3" /></>);

/** The DMN shape of each node kind, as a tiny glyph for buttons and lists. */
export function KindGlyph({ kind }: { kind: string }) {
  if (kind === 'copilot') return <IconAssistant palette />;
  const p = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linejoin': 'round' } as const;
  return (
    <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true" class="glyph">
      {kind === 'decision' && <rect x="1" y="1.5" width="18" height="11" rx="1" {...p} />}
      {kind === 'inputData' && <rect x="1" y="2" width="18" height="10" rx="5" {...p} />}
      {kind === 'bkm' && <path d="M5 1.5h14v7l-4 4H1v-7z" {...p} />}
      {kind === 'knowledgeSource' && <path d="M1 1.5h18v9c-4-2.5-5 2.5-9 0s-5 2.500-9 0z" {...p} />}
      {kind === 'textAnnotation' && <path d="M6 1.5H2v11h4M9 5h9M9 9h6" {...p} />}
      {kind === 'decisionService' && <rect x="1" y="1.5" width="18" height="11" rx="4" {...p} />}
      {kind === 'type' && <path d="M3 3.5h14M3 7h14M3 10.5h8" {...p} />}
      {kind === 'case' && <path d="m4 7 3.500 3.500 8-8" {...p} />}
      {kind === 'file' && <path d="M5 1.500h7l3.500 3.500v7.500h-10.500z" {...p} />}
      {kind === 'command' && <path d="m6 3.500 4 3.500-4 3.500M11.500 11h4" {...p} />}
    </svg>
  );
}
export const IconTable = icon(<><rect x="2" y="2.500" width="12" height="11" rx="1" /><path d="M2 6.500h12M2 10h12M6.500 6.500v7" /></>);
export const IconList = icon(<><path d="M6 4h8M6 8h8M6 12h8" /><path d="M2.500 4h.5M2.500 8h.5M2.500 12h.5" /></>);
export const IconGroup = icon(<><rect x="2" y="2.500" width="12" height="11" rx="1" /><path d="M4.500 6.500h2.500M9 6.500h2.500M4.500 9.500h2.500M9 9.500h2.500" /></>);
