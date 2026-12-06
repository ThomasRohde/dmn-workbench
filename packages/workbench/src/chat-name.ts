/** Chosen at build time because menu labels and request templates are constructed at module load. */
interface ChatHost { name: string; icon: 'copilot' | 'chat'; howToRead: string; readOnlyCompanions: boolean; /** True: the host has no stand-in host page for a built wizard. The build result then has no Preview button. */ noWizardHostPreview?: boolean }
declare const __WORKBENCH_CHAT_HOST__: ChatHost;
export const chatHost: ChatHost = typeof __WORKBENCH_CHAT_HOST__ === 'undefined'
  ? { name: 'Copilot', icon: 'copilot', readOnlyCompanions: false, howToRead: '- The model is open in the "dmn-workbench" canvas. Read more with its actions (invoke_canvas_action): get_model_summary, get_element, get_neighbourhood, get_rule, get_data_types, get_test_cases, get_coverage, evaluate_case, analyze_table, validate_model, run_tests.' }
  : __WORKBENCH_CHAT_HOST__;
export const chatName = chatHost.name;
