// What changes between two runs, in the viewer's words: their configurations (meta.versions) field by field. Pure,
// with no Node imports: the viewer bundles it, and the tests read it.
import type { RunMeta } from "../run.js";

export interface Change {
  field: string;
  /** The field's name for people. */
  label: string;
  from: string;
  to: string;
}

type Versions = Partial<RunMeta["versions"]>;
type Run = Pick<RunMeta, "scenario" | "variant" | "n"> & { versions?: Versions };

const ARM: Record<string, string> = { claude: "Claude Code", rigobot: "Rigobot" };
const HOST: Record<string, string> = { cards: "tarjetas", text: "solo texto" };

/**
 * Field by field, in the order a reader asks: who answered, under which rules, for whom. The commit is left out
 * (each batch has its own, and what it changed shows in the other fields), and so is a tenant's policy hash when
 * the tenant changes too (the policy line already says how).
 */
export function whatChanges(a: Run, b: Run): Change[] {
  const va: Versions = a.versions ?? {};
  const vb: Versions = b.versions ?? {};
  const out: Change[] = [];
  const add = (field: string, label: string, from: string | undefined, to: string | undefined) => {
    if ((from ?? "") !== (to ?? "")) out.push({ field, label, from: from ?? "—", to: to ?? "—" });
  };
  add("scenario", "escenario", a.scenario, b.scenario);
  add("arm", "tutor", ARM[va.arm ?? "claude"], ARM[vb.arm ?? "claude"]);
  add("model", "modelo", va.tutor?.model, vb.tutor?.model);
  add("effort", "esfuerzo", va.tutor?.effort, vb.tutor?.effort);
  add("conventions", "convenciones", conventionsName(va.conventions, vb.conventions), conventionsName(vb.conventions, va.conventions));
  add("host", "chat", va.host && HOST[va.host], vb.host && HOST[vb.host]);
  add("discoveryPath", "discovery_path", yesNo(va.discoveryPath), yesNo(vb.discoveryPath));
  add("tenant", "institución", va.tenantName ?? va.tenant, vb.tenantName ?? vb.tenant);
  add("learner", "alumno", va.learner, vb.learner);
  add("program", "programa", va.program, vb.program);
  add("policy", "política", policyName(va.policy), policyName(vb.policy));
  if (va.tenant === vb.tenant) add("policyHash", "ajustes de la institución", va.policyHash, vb.policyHash);
  add("student", "alumno simulado", va.student?.model, vb.student?.model);
  // Between two Rigobot runs, the pinned Claude Code is only the simulated student's.
  const studentOnly = va.arm === "rigobot" && vb.arm === "rigobot";
  add("claude", studentOnly ? "Claude Code del alumno simulado" : "Claude Code", va.claude, vb.claude);
  return out;
}

/** "Cambia: institución (4Geeks → Universidad Demo) · política (5 tipos → solo explicar conceptos, bloqueada)". */
export function changeLine(changes: Change[]): string {
  if (!changes.length) return "No cambia nada de la configuración: la misma variante, otra corrida.";
  return `Cambia: ${changes.map((c) => `${c.label} (${c.from} → ${c.to})`).join(" · ")}`;
}

/** A run as the viewer names it: its variant and which repetition. */
export function runName(run: Pick<RunMeta, "variant" | "n">): string {
  return `${run.variant} #${run.n}`;
}

function yesNo(value: boolean | undefined): string | undefined {
  return value === undefined ? undefined : value ? "sí" : "no";
}

/**
 * "bench/variants/conventions-v5.md (3f2a…)" → "conventions-v5", and the live ones (src/mcp/conventions/tutor.md)
 * → "vivas"; the hash too when both files have the same name.
 */
function conventionsName(label: string | undefined, other: string | undefined): string | undefined {
  if (!label) return undefined;
  const name = (l: string) => {
    const path = l.split(" (")[0];
    return path.endsWith("src/mcp/conventions/tutor.md") ? "vivas" : (path.split(/[\\/]/).pop() ?? path).replace(/\.md$/, "");
  };
  const hash = /\(([0-9a-f]+)\)/.exec(label)?.[1];
  return other && name(other) === name(label) && hash ? `${name(label)} ${hash.slice(0, 7)}` : name(label);
}

function policyName(policy: Versions["policy"]): string | undefined {
  if (!policy) return undefined;
  const labels = policy.labels ?? (Array.isArray(policy.value) ? policy.value.map(String) : []);
  const what = labels.length === 1 ? `solo ${labels[0]}` : `${labels.length} tipos`;
  return policy.locked ? `${what}, bloqueada` : what;
}
