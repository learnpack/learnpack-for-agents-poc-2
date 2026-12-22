import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { tutorKindOf, type TutorCredential } from "../auth.js";
import type { LearningCore } from "../core/learning.js";
import type { TutorKind } from "../domain/assistance.js";
import { CONVENTIONS } from "./conventions.js";
import { registerCheckTools } from "./tools/checks.js";
import { registerGateTools } from "./tools/gates.js";
import { registerHelpTools } from "./tools/help.js";
import { registerNoteTools } from "./tools/notes.js";
import { registerSearchTools } from "./tools/search.js";
import { registerSessionTools } from "./tools/session.js";
import { registerUnitTools } from "./tools/units.js";
import { bindCaller } from "./register.js";
import { registerViews } from "./ui.js";

// Many hosts drop server instructions, so the real bootstrap is start_learning_session.
const INSTRUCTIONS =
  "LearnPack tutor: the user's own course at their institution. When the user wants to continue or start their course, call " +
  "start_learning_session first (no need to ask which platform) and follow its tutor_conventions and next_actions. " +
  `Conventions version ${CONVENTIONS.version}.`;

/** A tutor, from the credential the transport checked: the tools never ask the tutor what it is. */
export interface TutorCaller {
  kind?: "tutor";
  tutorKind: TutorKind;
  /** Which credential it came with (the connector, Rigobot): the agent action log names the tutor by it. */
  credential?: TutorCredential;
}

/** The creator's agent on the studio server: who it acts for comes from the staff session it passes. */
export interface CreatorCaller {
  kind: "creator";
  credential: "creator_key";
}

/** Who is calling, from the credential the transport checked. */
export type McpCaller = TutorCaller | CreatorCaller;

export function createMcpServer(core: LearningCore, caller: McpCaller = { tutorKind: tutorKindOf("connector_key"), credential: "connector_key" }): McpServer {
  // The tutor's server is never opened for the creator: its tools live on the studio's own server.
  if (caller.kind === "creator") throw new Error("The tutor server is for tutors; the creator has the studio server.");
  const mcp = new McpServer({ name: "learnpack-tutor", version: "0.2.0" }, { instructions: INSTRUCTIONS });
  bindCaller(mcp, caller);
  registerSessionTools(mcp, core);
  registerUnitTools(mcp, core);
  registerCheckTools(mcp, core);
  registerGateTools(mcp, core, caller);
  registerHelpTools(mcp, core, caller);
  registerNoteTools(mcp, core);
  registerSearchTools(mcp, core);
  registerViews(mcp);
  return mcp;
}
