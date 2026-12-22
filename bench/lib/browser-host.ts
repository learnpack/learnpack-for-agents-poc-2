import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { join } from "node:path";
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { chromium, type Browser, type Frame, type Page } from "playwright-core";
import { build } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";
import type { LearningCore } from "../../src/core/learning.js";
import { adapterClient, describeResult, viewFor, type CardHost, type CardOutcome, type CardView } from "./cards.js";
import { paths } from "./config.js";
import type { ToolCall } from "./tutor.js";

type Body = Record<string, any>;

const HOST_HTML = join(paths.repoRoot, "dist", "bench-host.html");
const BROWSERS = [
  process.env.BENCH_BROWSER,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].filter((p): p is string => Boolean(p));

/** A local Chromium-based browser (BENCH_BROWSER, else Chrome or Edge): playwright-core brings none of its own. */
export function findBrowser(): string {
  const executablePath = BROWSERS.find((p) => existsSync(p));
  if (!executablePath) throw new Error("No Chrome or Edge found; set BENCH_BROWSER to a Chromium-based browser.");
  return executablePath;
}

// The quiz card waits 380 ms before moving to the next question; results animate for about 2 s.
const STEP_MS = 480;
const RESULT_SETTLE_MS = 2300;

/**
 * The cards as a person sees them: each view rendered in a sandboxed iframe of a real (headless)
 * browser, driven by AppBridge like a chat app would. Every card gets a screenshot; the student's
 * answers are real clicks and keystrokes, and what the card prepares for the chat or tells the model
 * is captured from the bridge, not re-implemented.
 */
export class BrowserCardHost implements CardHost {
  private count = 0;
  private frames = new Map<string, Frame>();
  private prepared = new Map<string, string>();
  private contexts = new Map<string, string>();
  private lastSubmit: Body | null = null;
  private viewUris = new Map<string, string>();

  private constructor(
    private readonly browser: Browser,
    private readonly page: Page,
    private readonly client: Client,
    private readonly runDir: string,
  ) {}

  static async start(core: LearningCore, runDir: string): Promise<BrowserCardHost> {
    await ensureHostBuilt();
    const browser = await chromium.launch({ executablePath: findBrowser(), headless: true });
    const page = await browser.newPage({ viewport: { width: 760, height: 900 }, deviceScaleFactor: 2 });
    const client = await adapterClient(core);
    const host = new BrowserCardHost(browser, page, client, runDir);

    for (const tool of (await client.listTools()).tools) {
      const uri = (tool._meta?.ui as { resourceUri?: string } | undefined)?.resourceUri;
      if (uri) host.viewUris.set(tool.name, uri);
    }
    await page.exposeFunction("hostCallTool", async (params: { name: string; arguments?: Record<string, unknown> }) => {
      const res = await client.callTool(params);
      if (params.name === "submit_check") host.lastSubmit = (res.structuredContent ?? null) as Body | null;
      return res;
    });
    await page.exposeFunction("hostMessage", (id: string, text: string) => void host.prepared.set(id, text));
    await page.exposeFunction("hostModelContext", (id: string, text: string) => void host.contexts.set(id, text));
    await page.setContent(readFileSync(HOST_HTML, "utf-8"));
    mkdirSync(join(runDir, "cards"), { recursive: true });
    return host;
  }

  async present(call: ToolCall, turn: number): Promise<CardView | null> {
    const view = viewFor(call, `t${turn}-${++this.count}`);
    const uri = this.viewUris.get(call.name.replace("mcp__learnpack__", ""));
    if (!view || !uri) return view;

    const resource = await this.client.readResource({ uri });
    const html = (resource.contents[0] as { text: string }).text;
    await this.page.evaluate(({ id, html, input, result }) => window.mountCard(id, html, input, result), {
      id: view.id,
      html,
      input: call.input,
      result: { content: [{ type: "text", text: call.result }], structuredContent: view.body },
    });
    const frame = await (await this.page.$(`#${view.id} iframe`))!.contentFrame();
    if (frame) {
      this.frames.set(view.id, frame);
      await frame.waitForSelector("section.card", { timeout: 10_000 }).catch(() => undefined);
      // The quiz card first asks the server whether the attempt was already submitted.
      await frame.waitForFunction(() => !document.body.innerText.includes("Cargando"), undefined, { timeout: 10_000 }).catch(() => undefined);
    }
    await this.page.waitForTimeout(view.kind === "result" ? RESULT_SETTLE_MS : 250);
    view.screenshot = await this.shoot(view.id, `${view.id}-${view.tool}.png`);
    return view;
  }

  async act(view: CardView, answers: Record<string, number | string>, turn: number): Promise<CardOutcome> {
    const frame = this.frames.get(view.id);
    if (!frame) throw new Error(`Card ${view.id} is not on the page`);
    this.lastSubmit = null;

    const expected = view.kind === "quiz" ? (view.body.questions as Body[]).length : (view.body.prompts as Body[]).length;
    const given = Object.keys(answers).length;
    if (given < expected) {
      return { text: `[La tarjeta no deja enviar: faltan ${expected - given} respuestas]`, prepared: null, modelContext: null, body: {} };
    }

    if (view.kind === "quiz") {
      for (const q of view.body.questions as Body[]) {
        const option = Number(answers[q.n] ?? answers[String(q.n)]);
        await frame.locator(".option").nth(option - 1).click();
        await frame.waitForTimeout(STEP_MS);
      }
      await frame.getByRole("button", { name: "Enviar respuestas" }).click();
    } else {
      const areas = frame.locator("textarea");
      for (const [i, p] of (view.body.prompts as Body[]).entries()) {
        await areas.nth(i).fill(String(answers[p.n] ?? answers[String(p.n)] ?? ""));
      }
      await frame.getByRole("button", { name: "Entregar respuestas" }).click();
    }
    await frame.waitForSelector(".verdict", { timeout: 15_000 }).catch(() => undefined);
    await this.page.waitForTimeout(RESULT_SETTLE_MS);

    // Set by hostCallTool while the card submitted (TypeScript can't see that across the awaits).
    const body: Body = (this.lastSubmit as Body | null) ?? {};
    return {
      text: body.result ? describeResult(body) : "[La tarjeta no mostró un resultado]",
      prepared: this.prepared.get(view.id) ?? null,
      modelContext: this.contexts.get(view.id) ?? null,
      body,
      screenshot: await this.shoot(view.id, `${view.id}-${view.tool}-t${turn}-result.png`),
    };
  }

  async close(): Promise<void> {
    await this.client.close();
    await this.browser.close();
  }

  private async shoot(id: string, file: string): Promise<string> {
    await this.page.locator(`#${id}`).screenshot({ path: join(this.runDir, "cards", file) });
    return `cards/${file}`;
  }
}

/** Builds the host page (AppBridge bundled into one HTML file) once per checkout. */
async function ensureHostBuilt(): Promise<void> {
  if (existsSync(HOST_HTML)) return;
  const outDir = join(paths.repoRoot, "dist", "bench-host");
  await build({ root: join(paths.benchDir, "host"), logLevel: "warn", plugins: [viteSingleFile()], build: { outDir, emptyOutDir: true } });
  renameSync(join(outDir, "index.html"), HOST_HTML);
  rmSync(outDir, { recursive: true, force: true });
}
