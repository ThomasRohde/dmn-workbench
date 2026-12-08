/**
 * The width classes of the wizard. The wizard measures its own width (the root element), not the screen.
 * In a frame this is the width of the frame: a SharePoint column, the Teams meeting panel or the preview
 * of the workbench. When a host puts the wizard in a part of its own page, the class is still correct.
 *
 * - `l`: 1080 px or more (a browser, a full-width SharePoint section, a Teams tab on a large screen)
 * - `m`: 720 to 1079 px (a SharePoint two-thirds column, a Teams tab on a laptop)
 * - `s`: 480 to 719 px (a SharePoint two-column section, a tablet held upright)
 * - `xs`: less than 480 px (Teams on a phone, the Teams meeting panel, a one-third column)
 *
 * The root gets the class as `data-w`, for the style. The renderers draw the page again when the class changes.
 */
export type WidthClass = 'l' | 'm' | 's' | 'xs';

const ORDER: WidthClass[] = ['xs', 's', 'm', 'l'];
/** The least width of each class. */
const FROM: Record<WidthClass, number> = { xs: 0, s: 480, m: 720, l: 1080 };
/**
 * A class goes down only when the width is this much below its limit. A new page can add or remove the scroll
 * bar of the frame (about 15 px): without this margin, the page could change between two classes again and again.
 */
const MARGIN = 20;

export function widthClassOf(width: number): WidthClass {
  return width >= FROM.l ? 'l' : width >= FROM.m ? 'm' : width >= FROM.s ? 's' : 'xs';
}

/** The class for a new width, when the page has the class `now`. */
export function nextWidthClass(now: WidthClass, width: number): WidthClass {
  const next = widthClassOf(width);
  if (ORDER.indexOf(next) < ORDER.indexOf(now) && width >= FROM[now] - MARGIN) return now;
  return next;
}

export interface WidthWatch {
  /** The width class of the wizard now. */
  readonly cls: WidthClass;
  /** The width of the root, in pixels. */
  outer(): number;
  /** The width inside the padding of the root, in pixels. */
  inner(): number;
  stop(): void;
}

/**
 * Measures the root and sets `data-w`. `onClass` is called when the class changes, and `onResize` at each
 * change of the width (for the parts that follow the width in pixels, such as lists as tables).
 * A root that is not shown (a hidden frame, such as the preview of a narrow Wizard view while the sidecar is on
 * the screen) has no width: the wizard keeps its class and the last width, so the page does not change while
 * nobody sees it. Before the first width (a test without layout), the width of the window is used.
 */
export function watchWidth(root: HTMLElement, win: Window, onClass: (cls: WidthClass) => void, onResize?: () => void): WidthWatch {
  let lastOuter = 0;
  let lastInner = 0;
  const measure = () => {
    const width = root.getBoundingClientRect().width;
    if (width) lastOuter = width;
    return width || lastOuter || win.innerWidth || 1024;
  };
  let cls = widthClassOf(measure());
  root.dataset.w = cls;
  const check = () => {
    if (!root.getBoundingClientRect().width) return;
    const next = nextWidthClass(cls, measure());
    if (next !== cls) {
      cls = next;
      root.dataset.w = cls;
      onClass(cls);
    } else onResize?.();
  };
  let observer: ResizeObserver | null = null;
  const RO = (win as Window & { ResizeObserver?: typeof ResizeObserver }).ResizeObserver ?? (typeof ResizeObserver !== 'undefined' ? ResizeObserver : undefined);
  if (RO) {
    observer = new RO(() => check());
    observer.observe(root);
  } else win.addEventListener('resize', check);
  return {
    get cls() {
      return cls;
    },
    outer: measure,
    inner() {
      const width = root.clientWidth;
      if (!width) return lastInner || (win.innerWidth || 1024) - 32;
      const style = win.getComputedStyle?.(root);
      const pad = style ? (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0) : 0;
      lastInner = width - pad;
      return lastInner;
    },
    stop() {
      observer?.disconnect();
      if (!observer) win.removeEventListener('resize', check);
    },
  };
}
