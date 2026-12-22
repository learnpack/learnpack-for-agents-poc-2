// How big an exported page may be: an Artifact page holds up to 16 MB, data: URIs included. Pure, for the tests.

/** Below the Artifact's 16 MB however a megabyte is counted, with room for what the platform wraps around the page. */
export const PAGE_BUDGET_BYTES = 15_500_000;

export interface PageSize {
  /** The whole page, in bytes. */
  totalBytes: number;
  /** What each run adds (its data and its images), in bytes, by run id. */
  runs: Record<string, number>;
}

export interface BudgetCheck {
  ok: boolean;
  /** The page, what is not any run's (the viewer, the index), and each run from the biggest down. */
  report: string;
}

export function checkBudget(size: PageSize, budget = PAGE_BUDGET_BYTES): BudgetCheck {
  const runs = Object.entries(size.runs).sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  const shared = size.totalBytes - runs.reduce((n, [, bytes]) => n + bytes, 0);
  const ok = size.totalBytes <= budget;
  const head = `${ok ? "Page" : "Page over budget"}: ${mb(size.totalBytes)} of ${mb(budget)}`;
  const lines = [head, `  ${mb(shared).padStart(9)}  viewer and index`, ...runs.map(([id, bytes]) => `  ${mb(bytes).padStart(9)}  ${id}`)];
  return { ok, report: lines.join("\n") };
}

function mb(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(2)} MB`;
}
