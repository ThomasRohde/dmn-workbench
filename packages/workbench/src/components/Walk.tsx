import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { setState } from '../store';
import { Dialog } from './Dialogs';
import { IconClose, IconLeft, IconRight } from './icons';

interface WalkProps {
  title: string;
  caption: string;
  step: number;
  count: number;
  change: (step: number) => void;
  next?: string;
  children: ComponentChildren;
  actions?: ComponentChildren;
}

export const closeWalk = () => setState({ walk: undefined });

/** A small presentation with no change to the editor, its selections or the layout. */
export function Walk({ title, caption, step, count, change, next, children, actions }: WalkProps) {
  const panel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { panel.current?.scrollTo(0, 0); }, [step]);
  const last = step === count - 1;
  return <Dialog label={title} cls="walk" onClose={closeWalk}>
    <div class="walk-body" onKeyDown={(e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || (e.target as Element).closest('input,textarea,select,summary')) return;
      if (e.key === 'ArrowRight' && !last) { e.preventDefault(); change(step + 1); }
      if (e.key === 'ArrowLeft' && step) { e.preventDefault(); change(step - 1); }
    }}>
      <div class="dialog-head">
        <h2>{title}</h2><span class="grow" /><span class="walk-caption">{caption}</span>
        <button class="btn ghost icon" aria-label="Close" onClick={closeWalk}><IconClose /></button>
      </div>
      <div class="walk-progress"><div style={{ width: `${100 * (step + 1) / count}%` }} /></div>
      <div ref={panel} class="dialog-body" data-walk-step={step + 1}>
        {children}
      </div>
      <div class="dialog-foot">
        <span class="muted" aria-live="polite">Step {step + 1} of {count}</span>
        {actions}
        <span class="grow" />
        <button class="btn outline" disabled={!step} onClick={() => change(step - 1)}><IconLeft />Back</button>
        <button class="btn primary" data-autofocus onClick={() => last ? closeWalk() : change(step + 1)}>
          {last ? 'Finish' : next ?? 'Next'}{!last && <IconRight />}
        </button>
      </div>
    </div>
  </Dialog>;
}
