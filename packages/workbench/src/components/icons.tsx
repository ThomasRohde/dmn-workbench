/** Small inline icons (stroke SVG, 16px). Decorative: the button around them has the label. */
import type { ComponentChildren } from 'preact';
import { chatHost, chatName } from '../chat-name';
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
/**
 * The official marks of the assistants. Do not change the path data. docs/brand-marks.md gives the source and
 * the terms of each mark.
 * Copilot: the icon `copilot-16` of GitHub's Octicons (@primer/octicons 19.43.0, MIT), the icon that GitHub
 * uses for Copilot in its own product.
 */
const COPILOT_16 = ['M7.998 15.035c-4.562 0-7.873-2.914-7.998-3.749V9.338c.085-.628.677-1.686 1.588-2.065.013-.07.024-.143.036-.218.029-.183.06-.384.126-.612-.201-.508-.254-1.084-.254-1.656 0-.87.128-1.769.693-2.484.579-.733 1.494-1.124 2.724-1.261 1.206-.134 2.262.034 2.944.765.05.053.096.108.139.165.044-.057.094-.112.143-.165.682-.731 1.738-.899 2.944-.765 1.23.137 2.145.528 2.724 1.261.566.715.693 1.614.693 2.484 0 .572-.053 1.148-.254 1.656.066.228.098.429.126.612.012.076.024.148.037.218.924.385 1.522 1.471 1.591 2.095v1.872c0 .766-3.351 3.795-8.002 3.795Zm0-1.485c2.28 0 4.584-1.11 5.002-1.433V7.862l-.023-.116c-.49.21-1.075.291-1.727.291-1.146 0-2.059-.327-2.71-.991A3.222 3.222 0 0 1 8 6.303a3.24 3.24 0 0 1-.544.743c-.65.664-1.563.991-2.71.991-.652 0-1.236-.081-1.727-.291l-.023.116v4.255c.419.323 2.722 1.433 5.002 1.433ZM6.762 2.83c-.193-.206-.637-.413-1.682-.297-1.019.113-1.479.404-1.713.7-.247.312-.369.789-.369 1.554 0 .793.129 1.171.308 1.371.162.181.519.379 1.442.379.853 0 1.339-.235 1.638-.54.315-.322.527-.827.617-1.553.117-.935-.037-1.395-.241-1.614Zm4.155-.297c-1.044-.116-1.488.091-1.681.297-.204.219-.359.679-.242 1.614.091.726.303 1.231.618 1.553.299.305.784.54 1.638.54.922 0 1.28-.198 1.442-.379.179-.2.308-.578.308-1.371 0-.765-.123-1.242-.37-1.554-.233-.296-.693-.587-1.713-.7Z',
  'M6.25 9.037a.75.75 0 0 1 .75.75v1.501a.75.75 0 0 1-1.5 0V9.787a.75.75 0 0 1 .75-.75Zm4.25.75v1.501a.75.75 0 0 1-1.5 0V9.787a.75.75 0 0 1 1.5 0Z'];
/**
 * ChatGPT: the Blossom of OpenAI, from OAI_OpenAI-Blossom_Black.svg and _White.svg in
 * https://cdn.openai.com/brand/openai-logos.zip. Its box of 716 is as supplied and keeps the clear space round
 * the mark. The mark is only black or white: no other colour.
 */
const OPENAI_BLOSSOM = 'M508.749 317.399C516.777 287.314 508.991 253.884 485.389 230.282C461.788 206.681 428.36 198.895 398.273 206.923C376.231 184.928 343.39 174.956 311.148 183.596C278.906 192.234 255.45 217.292 247.36 247.361C217.291 255.451 192.233 278.91 183.595 311.149C174.957 343.391 184.927 376.232 206.924 398.274C198.896 428.359 206.683 461.789 230.284 485.391C253.885 508.992 287.313 516.779 317.401 508.75C339.442 530.745 372.286 540.717 404.525 532.079C436.767 523.441 460.223 498.384 468.313 468.315C498.383 460.224 523.44 436.766 532.078 404.526C540.716 372.285 530.747 339.443 508.749 317.402V317.399ZM470.899 244.776C486.892 260.77 493.488 282.601 490.687 303.412L415.577 260.046C412.411 258.218 408.509 258.218 405.345 260.046L317.401 310.82V277.526C317.401 275.191 318.652 273.005 320.676 271.837L387.644 233.174C414.178 218.353 448.346 222.223 470.901 244.776H470.899ZM357.837 311.144L398.275 334.491V381.185L357.837 404.532L317.398 381.185V334.491L357.837 311.144ZM264.776 269.693C265.207 239.305 285.644 211.649 316.453 203.393C338.3 197.54 360.505 202.744 377.127 215.573L302.014 258.937C298.848 260.764 296.898 264.144 296.898 267.798V369.346L268.065 352.699C266.043 351.531 264.776 349.353 264.776 347.017V269.691V269.693ZM203.391 316.454C209.244 294.608 224.854 277.978 244.276 269.999V356.73C244.276 360.384 246.226 363.763 249.392 365.591L337.337 416.365L308.503 433.013C306.481 434.181 303.961 434.188 301.939 433.02L234.971 394.357C208.868 378.789 195.138 347.261 203.391 316.454ZM244.775 470.9C228.781 454.906 222.186 433.075 224.986 412.264L300.096 455.63C303.263 457.457 307.164 457.457 310.328 455.63L398.273 404.856V438.149C398.273 440.485 397.022 442.671 394.997 443.839L328.029 482.502C301.495 497.322 267.327 493.452 244.772 470.9H244.775ZM450.897 445.982C450.466 476.371 430.029 504.027 399.22 512.283C377.373 518.136 355.168 512.932 338.547 500.102L413.659 456.738C416.826 454.911 418.775 451.532 418.775 447.877V346.329L447.609 362.977C449.631 364.145 450.897 366.323 450.897 368.659V445.985V445.982ZM512.282 399.221C506.429 421.068 490.819 437.697 471.397 445.676V358.946C471.397 355.292 469.448 351.912 466.281 350.085L378.336 299.311L407.17 282.663C409.192 281.495 411.712 281.487 413.734 282.655L480.702 321.318C506.805 336.887 520.536 368.415 512.282 399.221Z';

/**
 * The mark of the assistant of the host, next to its name. Copilot and ChatGPT have their official marks.
 * Claude has the neutral chat mark: Anthropic lets others use its marks only with its written approval.
 */
export function IconAssistant({ palette = false }: { palette?: boolean }) {
  const name = hasChat() ? chatName : undefined;
  const mark = name ? chatHost.icon : 'chat';
  const glyph = palette ? { class: 'glyph' } : {};
  if (mark === 'copilot') {
    return <svg width={palette ? 20 : 16} height={palette ? 14 : 16} viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" {...glyph} data-assistant-icon={name}>
      {COPILOT_16.map(d => <path d={d} />)}
    </svg>;
  }
  if (mark === 'chatgpt') {
    // 28 px with its clear space, so the mark itself is about 14 px. The negative margin keeps the box of a 16 px
    // icon (20 x 14 in lists). The clear space (7 px) still has nothing in it: buttons and rows have a gap of 6 px
    // or more between the icon and the text.
    return <svg width="28" height="28" viewBox="0 0 716 716" aria-hidden="true" {...glyph} style={{ margin: palette ? '-7px -4px' : '-6px' }} data-assistant-icon={name} data-mark="openai-blossom">
      <path d={OPENAI_BLOSSOM} fill="#000" />
    </svg>;
  }
  return <svg {...base} {...(palette ? { width: 20, height: 14, class: 'glyph' } : {})} data-assistant-icon={name ?? 'neutral'}>
    <path d="M2.5 3.5h11v7.5h-6l-3 2.5v-2.5h-2z" />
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
