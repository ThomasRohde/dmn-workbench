/**
 * What lies over the views: the dialogs, the menus, the value viewer and the messages. Each window of the
 * workbench has this part, and only the window where the user is draws it. So a menu or a dialog shows
 * where the user asked for it, also in a view that has a window of its own.
 *
 * A dialog that is open stays in its window when the user goes to the other window (to look at the model, for
 * example): what the user typed in it is kept. The next dialog opens where the user is then.
 */
import { useStore } from '../store';
import { activeWin, allWins, useIsActiveWin, useWin } from '../windows';
import { CaseDialog } from './TestRail';
import { ImportsPanel } from '../imports/ImportsUI';
import { GoTo } from './GoTo';
import { AskDialog, AnswerPanel, ConfirmDialog, HelpSheet } from './Dialogs';
import { ExportDialog } from '../export/ExportDialog';
import { CoverageDialog } from './CoverageDialog';
import { ExploreDialog } from './ExploreDialog';
import { PolicyDialog } from '../policy/PolicyDialog';
import { PasteDialog } from './PasteDialog';
import { LayoutsDialog } from './LayoutsDialog';
import { BasketLesson } from './BasketLesson';
import { PresentCase } from './PresentCase';
import { ReviewDialog } from './ReviewDialog';
import { SourcesDialog } from './SourcesDialog';
import { ValueViewer } from './ValueView';
import { CopilotHost } from '../copilot/CopilotUI';

/** The window that draws the overlays now. */
let host: Window | null = null;

export function Overlays({ narrow }: { narrow: boolean }) {
  const s = useStore();
  const win = useWin();
  // draws again when the user goes to another window
  useIsActiveWin();
  const dialogOpen = !!(s.editCase !== null || s.answerOpen || s.goTo || s.exportOpen || s.coverageOpen || s.exploreOpen || s.policyOpen ||
    s.tablePaste || s.layoutsOpen || s.walk || s.reviewOpen || s.sourcesEdit || s.importsPanel || s.ask || s.help || s.confirm);
  if (!dialogOpen || !host || !allWins().includes(host)) host = activeWin();
  if (host !== win) return null;
  return (
    <>
      {s.editCase !== null && s.model && <CaseDialog />}
      {s.answerOpen && <AnswerPanel />}
      {s.goTo && <GoTo narrow={narrow} />}
      {s.exportOpen && s.model && <ExportDialog />}
      {s.coverageOpen && s.model && <CoverageDialog />}
      {s.exploreOpen && s.model && <ExploreDialog />}
      {s.policyOpen && s.model && <PolicyDialog />}
      {s.tablePaste && s.model && <PasteDialog />}
      {s.layoutsOpen && <LayoutsDialog />}
      {s.walk === 'lesson' && <BasketLesson />}
      {s.walk === 'present' && s.model && <PresentCase />}
      {s.reviewOpen && s.proposal && <ReviewDialog />}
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
