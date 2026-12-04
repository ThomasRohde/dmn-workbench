/**
 * What each action does to the world, as MCP tool annotations. A client uses them to decide if it asks the user
 * before a call. No action changes the model by itself: a proposal waits for the user in the workbench.
 */
import type { ToolAnnotations } from '@modelcontextprotocol/server';

/** Reads only. */
const READ: ToolAnnotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
/** Changes what the workbench shows (the selection, the open model, a waiting proposal). It removes nothing. */
const SHOW: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
/** Makes a proposal that waits for the user. A new proposal replaces the one that waits. */
const PROPOSE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
/** Writes a built file next to the model, and replaces the file of the build before. */
/** Opens a page of the local server in the browser of the user. It changes no file. */
const OPEN: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const BUILD: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };

/** Makes a new file. It never replaces or removes a file. */
const CREATE: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };

export const ANNOTATIONS: Record<string, ToolAnnotations> = {
  get_model_summary: READ, get_selection: READ, get_element: READ, get_neighbourhood: READ, get_rule: READ, get_data_types: READ,
  get_test_cases: READ, get_coverage: READ, get_model_xml: READ, list_imports: READ, list_models: READ, validate_model: READ, analyze_table: READ,
  run_tests: READ, evaluate_case: READ, evaluate_cases: READ, get_proposal_status: READ, get_wizard_sidecar: READ, validate_wizard: READ,
  open_file: SHOW, select: SHOW,
  create_model: CREATE,
  propose_test_cases: PROPOSE, propose_change: PROPOSE,
  build_wizard: BUILD,
  preview_wizard: OPEN,
};

/** "get_model_summary" as "Get model summary", for the lists of a client. */
export const titleOf = (name: string) => { const words = name.replace(/_/g, ' '); return words[0].toUpperCase() + words.slice(1); };
