// The two d3 modules ship no type files. The Map uses only these few calls.
declare module 'd3-zoom' {
  export interface ZoomTransform { x: number; y: number; k: number; translate(x: number, y: number): ZoomTransform; scale(k: number): ZoomTransform }
  export const zoomIdentity: ZoomTransform;
  export interface ZoomBehavior {
    (selection: unknown): void;
    scaleExtent(extent: [number, number]): ZoomBehavior;
    filter(fn: (event: any) => boolean): ZoomBehavior;
    on(type: string, fn: ((event: any) => void) | null): ZoomBehavior;
    transform: (selection: unknown, transform: ZoomTransform) => void;
    scaleBy: (selection: unknown, factor: number) => void;
  }
  export function zoom(): ZoomBehavior;
}
declare module 'd3-selection' {
  export interface Selection {
    call(fn: (selection: Selection, ...args: any[]) => void, ...args: any[]): Selection;
    on(type: string, fn: ((event: any) => void) | null): Selection;
  }
  export function select(node: Element): Selection;
}

// style sheets that a module imports for the build (esbuild puts them into app.css)
declare module '*.css';
