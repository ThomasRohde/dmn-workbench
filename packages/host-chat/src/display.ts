import type { App } from '@modelcontextprotocol/ext-apps';

/** The workbench fills its frame. Measuring that frame alone repeats the host's default 150px iframe height. */
export function fitEditor(app: App, source: string, auto = false) {
  const bar = document.querySelector<HTMLElement>('#host-bar')!;
  const button = document.querySelector<HTMLButtonElement>('#host-expand')!;
  const label = document.querySelector<HTMLElement>('#host-source')!;
  label.textContent = source;
  bar.hidden = false;
  let previousHeight = 0;
  function fit(mode = app.getHostContext()?.displayMode) {
    const context = app.getHostContext();
    const fullscreen = mode === 'fullscreen';
    button.hidden = fullscreen || (context?.availableDisplayModes != null && !context.availableDisplayModes.includes('fullscreen'));
    if (fullscreen) {
      document.body.style.minHeight = '';
      previousHeight = 0;
      return;
    }
    const limits = context?.containerDimensions;
    const maximum = limits && 'maxHeight' in limits ? limits.maxHeight : undefined;
    const height = Math.min(maximum || Infinity, Math.max(560, Math.min(820, Math.round(screen.availHeight * 0.8))));
    document.body.style.minHeight = height + 'px';
    if (height !== previousHeight) {
      previousHeight = height;
      void app.sendSizeChanged({ height }).catch(() => { previousHeight = 0; });
    }
  }
  const expand = async () => {
    try {
      const result = await app.requestDisplayMode({ mode: 'fullscreen' });
      fit(result.mode);
      if (result.mode !== 'fullscreen') button.title = 'Use the expand control next to the workbench title.';
    } catch { button.title = 'Use the expand control next to the workbench title.'; }
  };
  button.onclick = expand;
  app.addEventListener('hostcontextchanged', () => fit());
  fit();
  // A host with no rule for the first size shows the page as a small card. The workbench needs the room, so it asks for full screen itself.
  if (auto && !button.hidden) void expand();
}
