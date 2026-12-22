/** Every tool the server registers. next_actions and discovery_path may only name these (tested). */
export const TOOLS = {
  start_learning_session: "start_learning_session",
  get_progress: "get_progress",
  get_unit: "get_unit",
  get_unit_playbook: "get_unit_playbook",
  start_check: "start_check",
  submit_check: "submit_check",
  get_check_result: "get_check_result",
  request_solution: "request_solution",
  request_skip: "request_skip",
  request_help: "request_help",
  propose_note: "propose_note",
  decide_note: "decide_note",
  get_note: "get_note",
  search_content: "search_content",
} as const;

export type ToolName = keyof typeof TOOLS;

export const CATALOG: ReadonlySet<string> = new Set(Object.values(TOOLS));

/**
 * The creator's tools, on their own server (`learnpack-studio`, /studio/mcp/:key) with their own key: the tutor's
 * server and Rigobot never list them, and their responses point only to these.
 */
export const CREATOR_TOOLS = {
  get_signals: "get_signals",
  get_piece: "get_piece",
  propose_change: "propose_change",
} as const;

export type CreatorToolName = keyof typeof CREATOR_TOOLS;

export const CREATOR_CATALOG: ReadonlySet<string> = new Set(Object.values(CREATOR_TOOLS));
