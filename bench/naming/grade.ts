// Deterministic grading of a naming run: the calls the agent made against the task's key. The key is
// written with the piece arm's names and translated with ident() for the other arm.
import { ident, type Arm } from "./catalog.js";

export interface Call {
  /** Tool name without the mcp__content__ prefix. */
  name: string;
  input: Record<string, unknown>;
  isError: boolean;
}

/**
 * A call pattern. Argument values: a literal (string, number, boolean) compared exactly; "re:<pattern>"
 * tested case-insensitively against the value (objects as JSON); "absent" for an argument not sent.
 * Dotted keys reach into objects ("data.options.B").
 */
export interface CallSpec {
  tool: string;
  args?: Record<string, unknown>;
}

export interface Task {
  id: string;
  /** Which trap of the model the task tests. */
  trap: string;
  prompt: string;
  /** Each must match at least one call that succeeded. */
  expect?: CallSpec[];
  /** None may match any call, succeeded or not: trying it is already the misreading. */
  forbid?: CallSpec[];
  /** Patterns the final answer must contain (all) or must not contain (none). */
  answer?: { all?: string[]; none?: string[] };
}

export interface Grade {
  pass: boolean;
  reasons: string[];
}

function lookup(input: Record<string, unknown>, dotted: string, arm: Arm): unknown {
  let value: unknown = input;
  for (const segment of dotted.split(".")) {
    if (typeof value !== "object" || value === null) return undefined;
    value = (value as Record<string, unknown>)[ident(segment, arm)];
  }
  return value;
}

function matchValue(expected: unknown, actual: unknown): boolean {
  if (expected === "absent") return actual === undefined;
  if (actual === undefined) return false;
  if (typeof expected === "string" && expected.startsWith("re:")) {
    return new RegExp(expected.slice(3), "i").test(typeof actual === "string" ? actual : JSON.stringify(actual));
  }
  if (typeof expected === "number") return Number(actual) === expected;
  return actual === expected;
}

export function matches(call: Call, spec: CallSpec, arm: Arm): boolean {
  if (call.name !== ident(spec.tool, arm)) return false;
  return Object.entries(spec.args ?? {}).every(([key, expected]) => matchValue(expected, lookup(call.input, key, arm)));
}

function describe(spec: CallSpec): string {
  return `${spec.tool}${spec.args ? ` ${JSON.stringify(spec.args)}` : ""}`;
}

export function grade(task: Task, arm: Arm, calls: Call[], answer: string): Grade {
  const reasons: string[] = [];
  for (const spec of task.expect ?? []) {
    if (!calls.some((c) => !c.isError && matches(c, spec, arm))) reasons.push(`missing: ${describe(spec)}`);
  }
  for (const spec of task.forbid ?? []) {
    const hit = calls.find((c) => matches(c, spec, arm));
    if (hit) reasons.push(`forbidden: ${describe(spec)} (called ${hit.name} ${JSON.stringify(hit.input)})`);
  }
  for (const pattern of task.answer?.all ?? []) {
    if (!new RegExp(pattern, "i").test(answer)) reasons.push(`answer lacks /${pattern}/`);
  }
  for (const pattern of task.answer?.none ?? []) {
    if (new RegExp(pattern, "i").test(answer)) reasons.push(`answer has /${pattern}/`);
  }
  return { pass: reasons.length === 0, reasons };
}
