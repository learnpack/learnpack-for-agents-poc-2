import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, inject, it } from "vitest";
import {
  clockTime,
  connectorUrl,
  DEMO_PLACES,
  maskKey,
  parseTunnelUrl,
  quizAnswers,
  renderConnectorsFile,
  renderGuide,
  renderLinks,
  studioConnectorUrl,
  tunnelPlan,
  type GuideInput,
} from "../scripts/demo-lib.js";
import { rotateKeys } from "../scripts/keys-lib.js";
import {
  databaseFacts,
  hasModelKey,
  portFree,
  preflightItems,
  preflightWarnings,
  registryFacts,
  renderPreflight,
  type DatabaseFacts,
  type PreflightFacts,
} from "../scripts/preflight.js";
import { LearningCore } from "../src/core/learning.js";
import { RegistryRepo } from "../src/registry/repo.js";
import { RegistryContentSource } from "../src/registry/source.js";
import { seed, seedContentDemo } from "../src/store/seed.js";
import { Store } from "../src/store/store.js";
import { NOW, PROGRAM } from "./helpers.js";
import { UNIVERSITY } from "./governance-helpers.js";
import { cleanFixtures, fixture } from "./registry-fixture.js";
import { resetDemoData, ServerRunning, transcriptsDir } from "../scripts/reset-lib.js";

const dirs: string[] = [];
afterAll(() => {
  cleanFixtures();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 5 });
});
const tempDir = () => {
  const d = mkdtempSync(join(tmpdir(), "lp-demo-test-"));
  dirs.push(d);
  return d;
};

describe("demo launcher", () => {
  it("finds the quick-tunnel URL in cloudflared's banner", () => {
    const banner = "2026-09-30T20:00:01Z INF |  https://voice-wrapped-weighted-restoration.trycloudflare.com                              |";
    expect(parseTunnelUrl(banner)).toBe("https://voice-wrapped-weighted-restoration.trycloudflare.com");
    expect(parseTunnelUrl("2026-09-30T20:00:00Z INF Requesting new quick Tunnel on trycloudflare.com...")).toBeNull();
  });

  it("puts each key in its connector's path", () => {
    expect(connectorUrl("https://x-y.trycloudflare.com/", "abc")).toBe("https://x-y.trycloudflare.com/mcp/abc");
    expect(studioConnectorUrl("https://x-y.trycloudflare.com/", "def")).toBe("https://x-y.trycloudflare.com/studio/mcp/def");
  });

  it("takes a named tunnel from TUNNEL_URL, and says what is wrong with a bad one", () => {
    expect(tunnelPlan({})).toEqual({ kind: "quick" });
    expect(tunnelPlan({ TUNNEL_URL: "https://learnpack-demo.example.com/", CLOUDFLARE_TUNNEL_TOKEN: "eyJ" })).toEqual({ kind: "named", url: "https://learnpack-demo.example.com", token: "eyJ" });
    expect(tunnelPlan({ TUNNEL_URL: " https://learnpack-demo.example.com ", CLOUDFLARE_TUNNEL_TOKEN: " " })).toEqual({ kind: "named", url: "https://learnpack-demo.example.com", token: null });
    expect(tunnelPlan({ CLOUDFLARE_TUNNEL_TOKEN: "eyJ" })).toMatchObject({ kind: "invalid", problem: expect.stringContaining("TUNNEL_URL is missing") });
    expect(tunnelPlan({ TUNNEL_URL: "learnpack-demo.example.com" })).toMatchObject({ kind: "invalid", problem: expect.stringContaining("is not a URL") });
    expect(tunnelPlan({ TUNNEL_URL: "http://learnpack-demo.example.com" })).toMatchObject({ kind: "invalid", problem: expect.stringContaining("only https://") });
    expect(tunnelPlan({ TUNNEL_URL: "https://learnpack-demo.example.com/mcp/abc" })).toMatchObject({ kind: "invalid", problem: expect.stringContaining("without a path") });
  });

  it("masks a key to its last four characters, and writes the whole URLs only to the connectors file", () => {
    expect(maskKey("Zx81_q-longsecretAb3x")).toBe("••••••Ab3x");
    const file = renderConnectorsFile("https://learnpack-demo.example.com", { tutor: "tk", studio: "ck" });
    expect(file).toContain("LearnPack Tutor   https://learnpack-demo.example.com/mcp/tk");
    expect(file).toContain("LearnPack Studio  https://learnpack-demo.example.com/studio/mcp/ck");
    expect(file).toContain("never show this file on screen");
  });

  const input = (over: Partial<GuideInput> = {}): GuideInput => ({
    web: "http://localhost:3100",
    tunnel: "https://x.trycloudflare.com",
    fixed: false,
    keys: { tutor: "tutor-secret-T1k9", studio: "creator-secret-C7x2" },
    connectorsFile: "data/connectors.txt",
    warnings: [],
    checks: { tutor: { tools: 14, expected: 14 }, studio: { tools: 3, expected: 3 }, through: "tunnel" },
    rigobot: { configured: true },
    chats: { valentinaExam: "https://claude.ai/new?q=valentina%20lp_1", anaQuiz: "https://claude.ai/new?q=ana%20lp_2", until: "14:05" },
    bench: null,
    copied: true,
    ...over,
  });

  /** Every link to the web in a text: each must name its learner (the web remembers the last one picked), but the studio's. */
  const webLinks = (text: string) => text.match(/http:\/\/localhost:3100\/[^\s)»,]*/g) ?? [];

  it("starts with both connectors, their URLs masked and what the tunnel check found", () => {
    const guide = renderGuide(input());
    expect(guide).toContain("Name:            LearnPack Tutor");
    expect(guide).toContain("https://x.trycloudflare.com/mcp/••••••T1k9   (the whole URL is in the clipboard)");
    expect(guide).toContain("Name:            LearnPack Studio");
    expect(guide).toContain("https://x.trycloudflare.com/studio/mcp/••••••C7x2");
    expect(guide).toContain("The whole URLs are in data/connectors.txt.");
    // The guide may be on screen: no key in it, whole.
    expect(guide).not.toContain("tutor-secret");
    expect(guide).not.toContain("creator-secret");
    expect(guide).toContain("Authentication: No sign-in · Transport: Streamable HTTP");
    expect(guide).toContain("if it goes down both connectors must be added again");
    expect(guide).toContain("✓ Tutor connector checked (tunnel): 14 tools.");
    expect(guide).toContain("✓ Studio connector checked (tunnel): 3 tools.");
    expect(guide).toContain("✓ Rigobot is configured");
  });

  it("with a fixed URL, says the connectors are made once, and again only after rotating the keys", () => {
    const guide = renderGuide(input({ tunnel: "https://learnpack-demo.example.com", fixed: true }));
    expect(guide).toContain("Fixed URL (https://learnpack-demo.example.com): the connectors are added only once.");
    expect(guide).toContain("npm run keys:rotate");
    expect(guide).toContain("https://learnpack-demo.example.com/mcp/••••••T1k9");
    expect(guide).not.toContain("the tunnel's URL changes every time");
    expect(guide).not.toContain("tutor-secret");
  });

  it("walks the three moments in order, with explicit ?as= links and the chat links", () => {
    const guide = renderGuide(input());
    const at = (text: string) => guide.indexOf(text);
    expect(at("0. Before you start")).toBeLessThan(at("1. Moment 1"));
    expect(at("1. Moment 1")).toBeLessThan(at("2. Moment 2"));
    expect(at("2. Moment 2")).toBeLessThan(at("3. Moment 3"));

    // Moment 1: Valentina's exact path, Ana's same exercise, Valentina's own agent.
    expect(guide).toContain("http://localhost:3100/?as=valentina#/ruta");
    expect(guide).toContain("Programming I > Final exam > «A function that returns»");
    expect(guide).toContain("http://localhost:3100/?as=valentina#/leccion/programacion-1/funcion-que-retorna");
    expect(guide).toContain("«Write the code for me»");
    expect(guide).toContain("http://localhost:3100/?as=ana#/leccion/fundamentos-programacion/funcion-que-retorna");
    // Ana switches from Rigo to Sophia in the same conversation; the calls show the same credential.
    expect(guide).toMatch(/here Rigobot helps\.[\s\S]*from Rigo to Sophia[\s\S]*same conversation[\s\S]*Rigobot · the institution's tutor/);
    expect(guide).toContain("https://claude.ai/new?q=valentina%20lp_1");
    // Moment 2: the studio, Camila, then Inés blocked and Julián.
    expect(guide).toContain("http://localhost:3100/#/studio");
    expect(guide).toMatch(/Camila[\s\S]*Improve with AI[\s\S]*Send for acceptance[\s\S]*1\.1[\s\S]*Inés[\s\S]*you proposed it[\s\S]*Julián[\s\S]*23 learners/);
    // Moment 3: Ana's web with Behind the scenes, her chat link, the clarified quiz and the module at 100 %.
    expect(guide).toContain("http://localhost:3100/?as=ana#/ruta/fundamentos-programacion");
    expect(guide).toContain("https://claude.ai/new?q=ana%20lp_2");
    expect(guide).toContain("the improvement from moment 2 is already live");
    expect(guide).toContain("100%");
    // The end: how to close.
    expect(guide.trimEnd().endsWith("Ctrl+C to close everything.")).toBe(true);
    // Every web link names its learner: the web remembers the last one picked. The studio's has no learner.
    const links = webLinks(guide);
    expect(links.length).toBeGreaterThan(5);
    for (const url of links) if (url !== "http://localhost:3100/#/studio") expect(url).toMatch(/^http:\/\/localhost:3100\/\?as=\w+#/);
  });

  it("says until when the chat links last, and how to get new ones without touching the connectors", () => {
    const guide = renderGuide(input());
    expect(guide).toContain("https://claude.ai/new?q=valentina%20lp_1   (valid until 14:05)");
    expect(guide).toContain("https://claude.ai/new?q=ana%20lp_2   (valid until 14:05)");
    // In section 0, before the moments.
    expect(guide.indexOf("npm run demo -- --links")).toBeGreaterThan(guide.indexOf("0. Before you start"));
    expect(guide.indexOf("npm run demo -- --links")).toBeLessThan(guide.indexOf("1. Moment 1"));
    expect(clockTime(new Date(2026, 9, 12, 9, 5))).toBe("09:05");

    const links = renderLinks("http://localhost:3100", { valentinaExam: "https://claude.ai/new?q=v", anaQuiz: null, until: "16:30" });
    expect(links).toContain("valid until 16:30");
    expect(links).toContain("https://claude.ai/new?q=v   (valid until 16:30)");
    expect(links).toContain("http://localhost:3100/?as=ana#/leccion/fundamentos-programacion/tipos-de-datos, press «Open in Claude»");
    expect(links).not.toContain("trycloudflare");
  });

  it("gives the presenter, and only the presenter, what to answer in moment 3, and a way out in moment 2", () => {
    const guide = renderGuide(input());
    const moment3 = guide.slice(guide.indexOf("3. Moment 3"));
    expect(moment3).toContain("For you only, never where a learner can see it");
    expect(moment3).toContain("Quiz: 1: Integer · 2: String · 3: Boolean · 4: Float · 5: Character");
    expect(moment3).toContain(DEMO_PLACES.open.sample);
    const moment2 = guide.slice(guide.indexOf("2. Moment 2"), guide.indexOf("3. Moment 3"));
    // A way out only when the reviewer agent didn't accept: never read as one more step.
    expect(moment2).toContain("Only if it stays «To be accepted»");
    expect(moment2).toContain("Tomás (4Geeks admin) > «Accept»");
    expect(moment2).toContain("If the agent already accepted it, skip this.");
    expect(moment2).toContain("choose Camila");
  });

  it("repeats the pre-flight check's problems at the top", () => {
    const guide = renderGuide(input({ warnings: ["The database has progress from a rehearsal (Ana already passed the quiz): run with --reset to start clean."] }));
    expect(guide.indexOf("Before you go on, check:")).toBeLessThan(guide.indexOf("0. Before you start"));
    expect(guide).toContain("  ✗ The database has progress from a rehearsal");
    expect(renderGuide(input())).not.toContain("Before you go on");
  });

  it("says plainly what failed: no tunnel, a connector with the wrong tools, Rigobot without a model", () => {
    const guide = renderGuide(
      input({
        tunnel: null,
        tunnelProblem: "cloudflared is not installed",
        checks: { tutor: { tools: 12, expected: 14 }, studio: { tools: null, expected: 3 }, through: "local" },
        rigobot: { configured: false },
        chats: { valentinaExam: null, anaQuiz: null, until: "14:05" },
        bench: "http://localhost:4174",
        copied: false,
      }),
    );
    expect(guide).toContain("No tunnel (cloudflared is not installed)");
    expect(guide).not.toContain("Add custom connector");
    expect(guide).toContain("✗ Tutor connector: it answered with 12 tools instead of 14.");
    expect(guide).toContain("✗ Studio connector: couldn't list its tools (local).");
    expect(guide).toContain("✗ Rigobot has no model (its key is missing in .env)");
    // Without chat links, the lesson where "Open in Claude" makes them, with its learner.
    expect(guide).toContain("(couldn't make the link: at http://localhost:3100/?as=valentina#/leccion/programacion-1/funcion-que-retorna, press «Open in Claude»)");
    expect(guide).toContain("(couldn't make the link: at http://localhost:3100/?as=ana#/leccion/fundamentos-programacion/tipos-de-datos, press «Open in Claude»)");
    for (const url of webLinks(guide)) if (url !== "http://localhost:3100/#/studio") expect(url).toMatch(/\?as=\w+#/);
    expect(guide).toContain("Tutor bench: http://localhost:4174");
  });
});

describe("pre-flight check", () => {
  const clean: DatabaseFacts = { exists: true, readable: true, anaPassed: 0, agentCalls: 0, proposals: 0 };
  const facts = (over: Partial<PreflightFacts> = {}): PreflightFacts => ({
    modelKey: true,
    cloudflared: true,
    tunnel: { kind: "quick" },
    serverRunning: false,
    ports: [
      { port: 3100, free: true },
      { port: 3443, free: true },
    ],
    registry: { exists: true, git: true, accepted: 0, proposals: 0 },
    database: clean,
    ...over,
  });

  it("is all ✓ on a clean machine", () => {
    const items = preflightItems(facts());
    expect(items.every((i) => i.ok)).toBe(true);
    expect(renderPreflight(items)).toContain("✓ Ports 3100 and 3443 are free.");
  });

  it("says what to do for each problem, and blocks only on a port another program holds", () => {
    const items = preflightItems(
      facts({
        modelKey: false,
        cloudflared: false,
        ports: [{ port: 3100, free: true }, { port: 3443, free: false }],
        registry: { exists: true, git: true, accepted: 2, proposals: 1 },
        database: { ...clean, anaPassed: 2, agentCalls: 14, proposals: 1 },
      }),
    );
    const text = renderPreflight(items);
    expect(text).toContain("✗ Rigobot has no model key: OPENROUTER_API_KEY (or RIGOBOT_MODEL_API_KEY) is missing in .env.");
    expect(text).toContain("✗ cloudflared not found");
    expect(text).toContain("--no-tunnel");
    expect(text).toContain("✗ Port 3443 is in use by another program.");
    expect(text).toContain("✗ The registry has 2 accepted versions and 1 proposal from a rehearsal: run with --reset to start clean.");
    expect(text).toContain("✗ The database has progress from a rehearsal (Ana already passed the quiz · 14 agent calls in «Behind the scenes» · 1 proposal in the studio): run with --reset to start clean.");
    expect(items.filter((i) => i.blocking)).toHaveLength(1);
    // The guide repeats exactly the ✗ lines.
    expect(preflightWarnings(items)).toEqual(items.filter((i) => !i.ok).map((i) => i.text));
    expect(preflightWarnings(items)).toHaveLength(5);
  });

  it("flags a rehearsed database even when the registry is clean (a rehearsal of moments 1 and 3 only)", () => {
    const items = preflightItems(facts({ database: { ...clean, anaPassed: 1 } }));
    expect(items.filter((i) => !i.ok).map((i) => i.text)).toEqual(["The database has progress from a rehearsal (Ana already passed the quiz): run with --reset to start clean."]);
    expect(renderPreflight(preflightItems(facts()))).toContain("✓ The database is at its starting point");
    expect(renderPreflight(preflightItems(facts({ database: { ...clean, exists: false } })))).toContain("✓ The database will be created on start");
    expect(renderPreflight(preflightItems(facts({ database: { ...clean, readable: false } })))).toContain("✗ Couldn't read the database");
  });

  it("reuses a healthy server, skips cloudflared without a tunnel, and asks for --reset on a registry without git", () => {
    const text = renderPreflight(preflightItems(facts({ serverRunning: true, cloudflared: null, ports: [], registry: { exists: true, git: false, accepted: 0, proposals: 0 } })));
    expect(text).toContain("✓ A healthy LearnPack server is already running");
    expect(text).not.toContain("cloudflared");
    expect(text).toContain("✗ The registry has no git");
    expect(renderPreflight(preflightItems(facts({ registry: { exists: false, git: false, accepted: 0, proposals: 0 } })))).toContain("✓ The content registry will be built on start");
  });

  it("says which tunnel it will use, and flags a bad fixed one without blocking", () => {
    expect(renderPreflight(preflightItems(facts()))).toContain("✓ Quick tunnel: the URL changes every time");
    const named = renderPreflight(preflightItems(facts({ tunnel: { kind: "named", url: "https://learnpack-demo.example.com", token: "eyJ" } })));
    expect(named).toContain("✓ Fixed tunnel: https://learnpack-demo.example.com (opened with the token in .env");
    expect(named).not.toContain("eyJ");
    expect(renderPreflight(preflightItems(facts({ tunnel: { kind: "named", url: "https://learnpack-demo.example.com", token: null } })))).toContain("it must be opened separately");
    const bad = preflightItems(facts({ tunnel: { kind: "invalid", problem: "TUNNEL_URL is missing" } }));
    expect(renderPreflight(bad)).toContain("✗ The fixed tunnel is misconfigured: TUNNEL_URL is missing.");
    expect(bad.some((i) => i.blocking)).toBe(false);
    expect(renderPreflight(preflightItems(facts({ cloudflared: null, tunnel: null })))).not.toMatch(/tunnel/i);
  });

  it("rotates the connector keys in their files, and leaves one the environment sets", () => {
    const dir = tempDir();
    writeFileSync(join(dir, "tutor-key.txt"), "old-tutor\n");
    writeFileSync(join(dir, "creator-key.txt"), "old-creator\n");
    let n = 0;
    const make = () => `new-${++n}`;
    expect(rotateKeys(dir, {}, make)).toEqual({ rotated: ["tutor", "studio"], fromEnv: [] });
    expect(readFileSync(join(dir, "tutor-key.txt"), "utf-8")).toBe("new-1\n");
    expect(readFileSync(join(dir, "creator-key.txt"), "utf-8")).toBe("new-2\n");
    expect(rotateKeys(dir, { CREATOR_KEY: "from-env" }, make)).toEqual({ rotated: ["tutor"], fromEnv: [{ name: "studio", env: "CREATOR_KEY" }] });
    expect(readFileSync(join(dir, "creator-key.txt"), "utf-8")).toBe("new-2\n");
  });

  it("looks at a model key's presence only, OpenRouter's or LiteLLM's, in the environment or in .env", () => {
    const dir = tempDir();
    const file = join(dir, ".env");
    expect(hasModelKey(file, {})).toBe(false);
    writeFileSync(file, "OPENROUTER_API_KEY=\nOTHER=1\n");
    expect(hasModelKey(file, {})).toBe(false);
    writeFileSync(file, "OPENROUTER_API_KEY=sk-test\n");
    expect(hasModelKey(file, {})).toBe(true);
    writeFileSync(file, "RIGOBOT_MODEL_API_KEY=sk-litellm\n");
    expect(hasModelKey(file, {})).toBe(true);
    expect(hasModelKey(join(dir, "none"), { OPENROUTER_API_KEY: "x" })).toBe(true);
    expect(hasModelKey(join(dir, "none"), { RIGOBOT_MODEL_API_KEY: "x" })).toBe(true);
  });

  it("reads what a rehearsal left in the database, without writing to it", async () => {
    const path = join(tempDir(), "lp.db");
    expect(databaseFacts(path)).toEqual({ exists: false, readable: true, anaPassed: 0, agentCalls: 0, proposals: 0 });
    const store = new Store(path);
    const core = new LearningCore(store, new RegistryContentSource(inject("registryPath")), () => NOW);
    await core.load([PROGRAM, UNIVERSITY]);
    const programs = [core.program(PROGRAM), core.program(UNIVERSITY)];
    seed(core, programs, NOW);
    seedContentDemo(core, programs, NOW);
    // The seeded state is the starting point: Ana hasn't passed the quiz, no agent has called, no proposals.
    expect(databaseFacts(path)).toEqual({ exists: true, readable: true, anaPassed: 0, agentCalls: 0, proposals: 0 });
    const { quiz } = DEMO_PLACES;
    store.db
      .prepare("INSERT INTO evidence (learner_id, program_slug, unit_slug, kind, passed, score, detail, source, created_at) VALUES ('ana', ?, ?, 'quiz', 1, 1, '{}', 'mcp', ?)")
      .run(PROGRAM, quiz.unit, NOW.toISOString());
    store.db.prepare("INSERT INTO agent_actions (tool, learner_id, args, outcome, next_actions, duration_ms, created_at) VALUES ('submit_check', 'ana', '{}', 'ok', '[]', 1, ?)").run(NOW.toISOString());
    expect(databaseFacts(path)).toMatchObject({ anaPassed: 1, agentCalls: 1, proposals: 0 });
    store.db.close();
    const garbage = join(tempDir(), "garbage.db");
    writeFileSync(garbage, "not a database, not even close to one");
    expect(databaseFacts(garbage)).toMatchObject({ exists: true, readable: false });
  });

  it("counts what a rehearsal left in the registry: accepted versions on main and proposal branches", () => {
    const root = fixture();
    expect(registryFacts(root)).toEqual({ exists: true, git: false, accepted: 0, proposals: 0 });
    const repo = new RegistryRepo(root);
    repo.init();
    repo.commitAll("[Import] fixture", { name: "LearnPack importer", email: "importer@learnpack.invalid" }, "2026-10-03T00:00:00Z");
    writeFileSync(join(root, "4geeks.txt"), "x");
    repo.commitAll("[Import] 4geeks", { name: "4Geeks importer", email: "importer-4geeks@learnpack.invalid" }, "2026-10-03T00:00:01Z");
    expect(registryFacts(root)).toEqual({ exists: true, git: true, accepted: 0, proposals: 0 });
    writeFileSync(join(root, "notes.txt"), "x");
    repo.commitAll("[Accept] p1", { name: "Julián", email: "julian@universidad-demo.staff.learnpack.local" }, "2026-10-11T10:00:00Z");
    const worktree = join(tempDir(), "wt");
    repo.addWorktree(worktree, "proposal/p2", repo.rev());
    repo.removeWorktree(worktree);
    expect(registryFacts(root)).toEqual({ exists: true, git: true, accepted: 1, proposals: 1 });
    expect(registryFacts(join(root, "missing"))).toEqual({ exists: false, git: false, accepted: 0, proposals: 0 });
  });

  it("knows a port in use, whatever address holds it (Windows binds a probe next to 0.0.0.0 or ::1)", async () => {
    for (const host of ["127.0.0.1", "0.0.0.0", "::1"]) {
      const server = createServer();
      const listening = await new Promise<boolean>((resolve) => {
        server.once("error", () => resolve(false));
        server.listen(0, host, () => resolve(true));
      });
      if (!listening) continue; // no IPv6 on this machine
      const port = (server.address() as AddressInfo).port;
      try {
        expect(await portFree(port), `a server on ${host}`).toBe(false);
      } finally {
        await new Promise((resolve) => server.close(resolve));
      }
      expect(await portFree(port)).toBe(true);
    }
  });
});

describe("reset", () => {
  it("removes the database, its WAL files and Rigobot's dev transcripts, and rebuilds the registry by force", async () => {
    const dir = tempDir();
    const paths = { db: join(dir, "lp.db"), registry: join(dir, "registry"), transcripts: join(dir, "rigobot", "transcripts") };
    for (const f of ["lp.db", "lp.db-wal", "lp.db-shm"]) writeFileSync(join(dir, f), "x");
    mkdirSync(paths.transcripts, { recursive: true });
    writeFileSync(join(paths.transcripts, "conv.jsonl"), "{}\n");
    const calls: [string, unknown][] = [];
    const out = await resetDemoData({
      paths,
      ensure: async (path, opts) => {
        calls.push([path, opts]);
        return { path, created: true, stale: false, import: { rev: "abc123" } as never };
      },
    });
    expect(out).toEqual({ registryRev: "abc123", registry: paths.registry });
    expect(calls).toEqual([[paths.registry, { force: true }]]);
    for (const f of ["lp.db", "lp.db-wal", "lp.db-shm"]) expect(existsSync(join(dir, f))).toBe(false);
    expect(existsSync(paths.transcripts)).toBe(false);
  });

  it("leaves Rigobot's transcripts alone when there are none to reset (another DB_PATH or REGISTRY_PATH)", async () => {
    const dir = tempDir();
    const real = join(dir, "data-transcripts");
    mkdirSync(real, { recursive: true });
    await resetDemoData({ paths: { db: join(dir, "lp.db"), registry: join(dir, "r"), transcripts: null }, ensure: async (path) => ({ path, created: true, stale: false }) });
    expect(existsSync(real)).toBe(true);
    expect(transcriptsDir({ DB_PATH: "x.db" })).toBeNull();
    expect(transcriptsDir({ REGISTRY_PATH: "r" })).toBeNull();
    expect(transcriptsDir({ DB_PATH: "x.db", RIGOBOT_TRANSCRIPTS_DIR: "t" })).toBe("t");
    expect(transcriptsDir({})).toMatch(/data[\\/]rigobot[\\/]transcripts$/);
  });

  it("refuses while a server is running, says how to stop one without a window, and touches nothing", async () => {
    const dir = tempDir();
    const db = join(dir, "lp.db");
    writeFileSync(db, "x");
    const server = createServer((_req, res) => res.end("{}")).listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const ensure = async () => {
        throw new Error("must not rebuild");
      };
      const refused = resetDemoData({ origin, paths: { db, registry: join(dir, "r"), transcripts: join(dir, "t") }, ensure });
      await expect(refused).rejects.toBeInstanceOf(ServerRunning);
      await expect(refused).rejects.toThrow(`Get-NetTCPConnection -LocalPort ${new URL(origin).port} -State Listen`);
      expect(existsSync(db)).toBe(true);
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

describe("the answers the guide gives the presenter", () => {
  it("are the quiz's right options, by number and text (test/moment3.test.ts passes 5/5 with quizAnswers())", () => {
    const readme = fileURLToPath(new URL("../content/packages/introduction-to-programming-mastering-the-art-of-k/exercises/04.0-different-kinds-of-information/README.md", import.meta.url));
    const questions = readFileSync(readme, "utf-8").split(/\n(?=\d+\. )/).slice(1);
    const right = questions.map((q, i) => {
      const options = [...q.matchAll(/^\s*- \[( |x)\] (.+)$/gm)];
      const at = options.findIndex((o) => o[1] === "x");
      return { n: i + 1, option: at + 1, text: options[at][2].trim() };
    });
    expect(right).toEqual(DEMO_PLACES.quiz.answers);
    expect(quizAnswers()).toEqual({ 1: 2, 2: 3, 3: 2, 4: 2, 5: 3 });
    expect(DEMO_PLACES.open.sample.split(/\s+/).length).toBeGreaterThanOrEqual(8);
  });
});
