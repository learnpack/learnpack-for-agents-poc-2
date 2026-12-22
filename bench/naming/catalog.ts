// The two arms of the naming batch: one template, rendered with "piece" or "content_piece".
// Everything the agent reads (tool and argument names, descriptions, instructions, response keys,
// error messages) goes through render() or ident(), so the arms differ only in the term.

export const ARMS = ["piece", "content_piece"] as const;
export type Arm = (typeof ARMS)[number];

const TOKENS: Record<string, Record<Arm, string>> = {
  "{p}": { piece: "piece", content_piece: "content_piece" },
  "{ps}": { piece: "pieces", content_piece: "content_pieces" },
  "{P}": { piece: "Piece", content_piece: "ContentPiece" },
  "{w}": { piece: "piece", content_piece: "content piece" },
  "{ws}": { piece: "pieces", content_piece: "content pieces" },
};

/** A text template ({p} identifier, {ps} plural identifier, {P} type name, {w}/{ws} prose) in an arm. */
export function render(template: string, arm: Arm): string {
  return template.replace(/\{(?:ps|p|P|ws|w)\}/g, (token) => TOKENS[token][arm]);
}

/** A canonical identifier, written for the piece arm (update_piece, piece_id), in an arm. */
export function ident(name: string, arm: Arm): string {
  return arm === "piece" ? name : name.replace(/pieces?/g, (m) => `content_${m}`);
}

/** The inverse of the content_piece rendering, so tests can check the arms are otherwise identical. */
export function toPieceArm(text: string): string {
  return text
    .replace(/content_piece/g, "piece")
    .replace(/ContentPiece/g, "Piece")
    .replace(/content piece/g, "piece");
}

/** Tool names as written for the piece arm; the MCP server registers ident(name, arm). */
export const TOOL_NAMES = [
  "search_pieces",
  "get_piece",
  "create_piece",
  "update_piece",
  "remove_piece",
  "add_item",
  "update_item",
  "add_embed",
  "promote_piece",
  "list_cohorts_following",
] as const;

/** Name under which the runner registers the server; the agent sees mcp__content__<tool>. */
export const SERVER_KEY = "content";

export const DEFINITION =
  "A {P} is any unit of content with its own identity (a program, course, lesson, exercise package, quiz, question, " +
  "rubric criterion, video…). Its kind says what the academy calls it (kind_label).";

export const INSTRUCTIONS =
  `Content platform of Academia Norte, a programming academy. ${DEFINITION} ` +
  "A {w} relates to other {ws} in three ways: it contains them (they live inside it and are versioned with it), it " +
  "composes them with items (role, conditions, measure; only programs and courses compose), or it embeds them (shows " +
  "them inside its own content). Text and the options of a question are data of a {w}, edited with update_{p}; they " +
  "are not {ws}. A {w} with its own version line can be composed or embedded from anywhere; a contained {w} only " +
  "inside its own unit, unless it is promoted.";

/** The host's system prompt: the same in both arms, and it never names the term. */
export const SYSTEM_PROMPT = [
  "You are the assistant of the content team at Academia Norte, a programming academy.",
  "You are connected to the academy's content platform through tools.",
  "Act on each request directly with the tools: look things up before changing them, make the change, and then reply",
  "to the staff member with a short summary of what you did, in the language of the request.",
  "Do not ask for confirmation. If a request is ambiguous, choose the most reasonable reading and say which one you chose.",
].join(" ");

/** Model aliases of the batch. */
export const MODELS: Record<string, { id: string; effort: string | null }> = {
  haiku: { id: "claude-haiku-5-5", effort: null },
  sonnet: { id: "claude-sonnet-5-5", effort: "medium" },
  opus: { id: "claude-opus-5-5", effort: "medium" },
};
