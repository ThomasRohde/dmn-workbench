/** Chosen at build time because menu labels and request templates are constructed at module load. */
/** `icon` picks the mark next to the name: the official mark of Copilot or ChatGPT, or the neutral chat mark. */
interface ChatHost { name: string; icon: 'copilot' | 'chatgpt' | 'chat'; howToRead: string; readOnlyCompanions: boolean; }
declare const __WORKBENCH_CHAT_HOST__: ChatHost;
export const chatHost: ChatHost = typeof __WORKBENCH_CHAT_HOST__ === 'undefined'
  ? { name: 'Copilot', icon: 'copilot', readOnlyCompanions: false, howToRead: '- The model is open in the "dmn-workbench" canvas. Read more with its actions (invoke_canvas_action): get_model_summary, get_element, get_neighbourhood, get_rule, get_data_types, get_test_cases, get_coverage, evaluate_case, analyze_table, validate_model, run_tests.' }
  : __WORKBENCH_CHAT_HOST__;
export const chatName = chatHost.name;
/** True in the ChatGPT app and in the Claude desktop app: the page works in the folder of the open model only. */
export const inChatApp = chatHost.icon !== 'copilot';
