/**
 * What lies over the views: the dialogs, the menus, the value viewer and the messages. Each window of the
 * workbench has this part, and only the window where the user is draws it. So a menu or a dialog shows
 * where the user asked for it, also in a view that has a window of its own.
 */
import { useStore } from '../store';
import { useIsActiveWin } from '../windows';
import { CaseDialog } from './TestRail';
import { ImportsPanel } from '../imports/ImportsUI';
import { GoTo } from './GoTo';
import { AskDialog, AnswerPanel, ConfirmDialog, HelpSheet } from './Dialogs';
import { ExportDialog } from '../export/ExportDialog';
import { CoverageDialog } from './CoverageDialog';
import { SourcesDialog } from './SourcesDialog';
import { ValueViewer } from './ValueView';
import { CopilotHost } from '../copilot/CopilotUI';

export function Overlays({ narrow }: { narrow: boolean }) {
  const s = useStore();
  const here = useIsActiveWin();
  if (!here) return null;
  return (
    <>
      {s.editCase !== null && s.model && <CaseDialog />}
      {s.answerOpen && <AnswerPanel />}
      {s.goTo && <GoTo narrow={narrow} />}
      {s.exportOpen && s.model && <ExportDialog />}
      {s.coverageOpen && s.model && <CoverageDialog />}
      {s.sourcesEdit && s.model && <SourcesDialog />}
      {s.importsPanel && s.model && <ImportsPanel />}
      {s.ask && <AskDialog />}
      <CopilotHost />
      {s.help && <HelpSheet />}
      <ValueViewer />
      {s.confirm && <ConfirmDialog />}
      {s.toast && <div class={`toast ${s.toast.kind}`} role="status">{s.toast.text}</div>}
    </>
  );
}
