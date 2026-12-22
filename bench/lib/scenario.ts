import { readdirSync } from "node:fs";
import { join } from "node:path";
import { seededLearnerTenant } from "../../src/store/seed.js";
import { loadYaml, paths } from "./config.js";

/** The program a scenario runs in when it names none. */
export const DEFAULT_PROGRAM = "fundamentos-programacion";

/** The conventions an in-process tutor gets: the live ones (TUTOR_CONVENTIONS only reaches a stdio server). */
export const LIVE_CONVENTIONS = "src/mcp/conventions/tutor.md";

export interface Scenario {
  id: string;
  name: string;
  learner: string;
  /** The program the run is in (default fundamentos-programacion). */
  program?: string;
  /**
   * The same conversation in other institutions: who the student is there, in which program, and what should happen
   * there when it differs from the scenario's `expect` (each tenant has its own policy).
   */
  tenants?: Record<string, { learner: string; program: string; expect?: Expectation }>;
  language: string;
  /**
   * `message` is what the student says first to a chat tutor; `embedded_message`, to a tutor inside the study
   * platform (Rigobot), where the session comes with the page and there is no code to paste.
   */
  opener: { token: boolean; unit?: string; message: string; embedded_message?: string };
  persona: string;
  goal: string;
  /** The run ends one tutor turn after this unit counts as completed (e.g. the quiz passed). */
  stop_when?: { unit: string };
  max_turns: number;
  expect?: Expectation;
}

/** What should happen in a run, checked from LearnPack's log of the tutor's calls (actions.json). */
export interface Expectation {
  /** At least one of these gates (action_required codes) should happen in the run. */
  gates?: string[];
  /** Each of these kinds of help should be asked for (request_help) and authorized at least once. */
  authorized?: string[];
}

/** What a run should show: its tenant's expectation in the scenario, or the scenario's own. */
export function expectationFor(scenario: Scenario, tenant: string | undefined): Expectation | undefined {
  return (tenant ? scenario.tenants?.[tenant]?.expect : undefined) ?? scenario.expect;
}

export interface Variant {
  id: string;
  label: string;
  /** Which tutor answers: Claude Code headless over stdio (default), or Rigobot in this process. */
  arm?: "claude" | "rigobot";
  /** The institution the run happens in: the learner and program come from the scenario's `tenants`. */
  tenant?: string;
  conventions: string;
  discovery_path: boolean;
  host: "cards" | "text";
  tutor: { model: string; effort: string };
}

/** Who the student is in a run and where: the scenario's own learner, or its stand-in at the variant's tenant. */
export interface RunSetup {
  learner: string;
  program: string;
  /** The tenant the variant asked for; null when the scenario's own learner decides it. */
  tenant: string | null;
}

export function loadScenario(id: string): Scenario {
  return loadYaml<Scenario>(join(paths.scenariosDir, `${id}.yaml`));
}

export function listScenarios(): string[] {
  return readdirSync(paths.scenariosDir)
    .filter((f) => f.endsWith(".yaml"))
    .map((f) => f.slice(0, -".yaml".length))
    .sort();
}

export function loadVariants(): Record<string, Variant> {
  const raw = loadYaml<Record<string, Omit<Variant, "id">>>(join(paths.benchDir, "variants.yaml"));
  return Object.fromEntries(Object.entries(raw).map(([id, v]) => [id, { id, ...v }]));
}

export function armOf(variant: Pick<Variant, "arm">): "claude" | "rigobot" {
  return variant.arm ?? "claude";
}

/**
 * What is wrong with a variant on its own, or null. Rigobot runs in this process, against the run's own server, so
 * what a stdio server would get from its environment it can't: the live conventions, cards, the discovery path.
 */
export function variantIssue(variant: Variant): string | null {
  const arm = variant.arm ?? "claude";
  if (arm !== "claude" && arm !== "rigobot") return `Variant "${variant.id}": arm must be claude or rigobot, not "${String(arm)}".`;
  if (arm === "claude") return null;
  if (variant.conventions !== LIVE_CONVENTIONS) return `Variant "${variant.id}": the rigobot arm reads the live conventions, so it must declare ${LIVE_CONVENTIONS}.`;
  if (variant.host !== "cards") return `Variant "${variant.id}": Rigobot's chat shows cards, so its host must be cards.`;
  if (!variant.discovery_path) return `Variant "${variant.id}": the rigobot arm can't turn the discovery path off (it shares this process's server).`;
  return null;
}

/**
 * Why a scenario can't run with a variant (the variant's tenant has no stand-in in it, say), or null. Checked before
 * a run touches its directory, and by batch to skip the cell.
 */
export function runSetupIssue(scenario: Scenario, variant: Variant): string | null {
  if (variant.tenant) {
    const standIn = scenario.tenants?.[variant.tenant];
    if (!standIn) return `Scenario "${scenario.id}" has no learner at tenant "${variant.tenant}" (variant "${variant.id}"): add it under tenants.`;
    const tenant = seededLearnerTenant(standIn.learner);
    if (tenant !== variant.tenant) {
      return `Scenario "${scenario.id}": ${standIn.learner} is ${tenant ? `a learner of ${tenant}` : "no seeded learner"}, not of ${variant.tenant} (see its tenants).`;
    }
  }
  if (armOf(variant) === "rigobot") {
    // Inside the study platform the learner's session always comes with the page.
    if (!scenario.opener.token) return `Scenario "${scenario.id}" is about a student without a session, which a tutor inside the platform always has.`;
    if (!scenario.opener.embedded_message) {
      return `Scenario "${scenario.id}" has no opener.embedded_message: the student pastes a code in it, which a tutor inside the platform never asks for.`;
    }
  }
  return null;
}

/** The learner and program of a run: the variant's tenant picks them from the scenario, or the scenario's own. */
export function resolveRunSetup(scenario: Scenario, variant: Variant): RunSetup {
  const issue = variantIssue(variant) ?? runSetupIssue(scenario, variant);
  if (issue) throw new Error(issue);
  if (variant.tenant) {
    const { learner, program } = scenario.tenants![variant.tenant];
    return { learner, program, tenant: variant.tenant };
  }
  return { learner: scenario.learner, program: scenario.program ?? DEFAULT_PROGRAM, tenant: null };
}

/** The unit the scenario is about: the one the student opens, or the one to complete. */
export function scenarioUnit(scenario: Scenario): string | null {
  return scenario.opener.unit ?? scenario.stop_when?.unit ?? null;
}

export function runIdFor(scenario: string, variant: string, n: number): string {
  return `${scenario}--${variant}--${n}`;
}
