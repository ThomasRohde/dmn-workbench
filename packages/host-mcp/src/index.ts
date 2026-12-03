/**
 * The MCP server of DMN Workbench. A host without an assistant of its own (the desktop app) starts it next to
 * the workbench of the host core, and an MCP client then uses the same actions as the Copilot canvas.
 */
export { ANNOTATIONS, titleOf } from './annotations';
export { PROMPTS, type PromptInfo } from './prompts';
export { DEFAULT_INSTRUCTIONS, MCP_PATH, RESOURCES, SERVER_NAME, buildServer, startMcpServer, toolResult, type ActionSource, type McpEndpoint, type McpOptions } from './server';
export { READ_SKILL, attachSkills, loadSkills, skillInstructions, type LoadedSkills, type SkillInfo } from './skills';
export { NOT_RUNNING, remoteSource, serveBridge, type BridgeOptions } from './bridge';
