// Pure pieces of `npm run demo`: reading the tunnel URL, building the connector URLs, and the guide, in the order of
// the demo: the two connectors, then moments 1, 2 and 3.

/** The places in the content each moment goes to (the seeded programs; see src/store/seed.ts). */
export const DEMO_PLACES = {
  /** Moment 1: the same exercise in both institutions; in Universidad Demo it is part of the final exam. */
  exercise: { unit: "funcion-que-retorna", title: "A function that returns" },
  university: { learner: "valentina", program: "programacion-1", programTitle: "Programming I", module: "Final exam" },
  fourGeeks: { learner: "ana", program: "fundamentos-programacion", programTitle: "Programming fundamentals", module: "Functions in Python" },
  /** Moments 2 and 3: the quiz the studio's signal is about, and the open question after it in Ana's module. */
  quiz: {
    unit: "tipos-de-datos",
    title: "Different kinds of information",
    module: "Storing information",
    /**
     * For the presenter and the rehearsal only, never for a learner: the option to pick for each question, so Ana
     * passes on stage (4Geeks asks for 80%, and her earlier attempt got 1 and 3 wrong). A clarification changes only
     * the prompt, so they hold after moment 2. test/demo.test.ts checks them against the content.
     */
    answers: [
      { n: 1, option: 2, text: "Integer" },
      { n: 2, option: 3, text: "String" },
      { n: 3, option: 2, text: "Boolean" },
      { n: 4, option: 2, text: "Float" },
      { n: 5, option: 3, text: "Character" },
    ],
  },
  open: {
    unit: "clasificar-por-tipo",
    title: "Classify by type",
    /** An answer the correction passes (at least 8 words, the type justified by what the data means). */
    sample: "Because that way the computer knows what it can do with each piece of data: math with numbers, but not with text.",
  },
} as const;

/** The quiz's answers as submit_check takes them: question number → option number. */
export function quizAnswers(): Record<number, number> {
  return Object.fromEntries(DEMO_PLACES.quiz.answers.map((a) => [a.n, a.option]));
}

/** How long a chat link's session code lasts: the core's TOKEN_TTL_MS (src/core/learning.ts). */
export const CHAT_LINK_TTL_MS = 2 * 60 * 60 * 1000;

/** "14:05", local time: when the chat links made now stop working. */
export function clockTime(at: Date): string {
  return `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
}

const TUNNEL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;

/** cloudflared prints its quick-tunnel URL inside a banner on stderr. */
export function parseTunnelUrl(line: string): string | null {
  return line.match(TUNNEL)?.[0] ?? null;
}

/** claude.ai only accepts approved custom header names, so the key travels in the path. */
export function connectorUrl(tunnel: string, key: string): string {
  return `${tunnel.replace(/\/+$/, "")}/mcp/${key}`;
}

/** The studio's connector: its own path and its own key (the creator's). */
export function studioConnectorUrl(tunnel: string, key: string): string {
  return `${tunnel.replace(/\/+$/, "")}/studio/mcp/${key}`;
}

/**
 * Which tunnel claude.ai reaches the server through. A quick tunnel gets a new trycloudflare.com URL every time, so
 * both connectors are made again; a named tunnel keeps its URL (TUNNEL_URL), so they are made once, and again only
 * after `npm run keys:rotate`. CLOUDFLARE_TUNNEL_TOKEN opens it; without one it has to be open already.
 */
export type TunnelPlan = { kind: "quick" } | { kind: "named"; url: string; token: string | null } | { kind: "invalid"; problem: string };

export function tunnelPlan(env: Record<string, string | undefined>): TunnelPlan {
  const raw = env.TUNNEL_URL?.trim();
  const token = env.CLOUDFLARE_TUNNEL_TOKEN?.trim() || null;
  if (!raw) return token ? { kind: "invalid", problem: "CLOUDFLARE_TUNNEL_TOKEN is set but TUNNEL_URL is missing in .env (the tunnel's public address)" } : { kind: "quick" };
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { kind: "invalid", problem: `TUNNEL_URL is not a URL (${raw})` };
  }
  if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash) {
    return { kind: "invalid", problem: `TUNNEL_URL must be only https://<address>, without a path (${raw})` };
  }
  return { kind: "named", url: url.origin, token };
}

/** A key as the guide shows it: enough to tell two apart, never enough to use one (the screen may be on show). */
export function maskKey(key: string): string {
  return `••••••${key.slice(-4)}`;
}

/** Both connectors' whole URLs, for the one file that holds them (the guide only shows them masked). */
export function renderConnectorsFile(tunnel: string, keys: { tutor: string; studio: string }): string {
  return [
    "# The two connectors for claude.ai. Each key is a credential: never show this file on screen.",
    `LearnPack Tutor   ${connectorUrl(tunnel, keys.tutor)}`,
    `LearnPack Studio  ${studioConnectorUrl(tunnel, keys.studio)}`,
    "",
  ].join("\n");
}

/** A web page for a learner: the `?as=` is explicit, because the web remembers the last learner picked. */
export function webUrl(web: string, as: string, hash = "#/"): string {
  return `${web}/?as=${as}${hash}`;
}

export interface ConnectorCheck {
  /** Tools the connector listed, or null when it couldn't be checked. */
  tools: number | null;
  /** How many it must list. */
  expected: number;
}

export interface GuideInput {
  web: string;
  tunnel: string | null;
  tunnelProblem?: string;
  /** The tunnel's URL never changes (a named tunnel): the connectors are made once. */
  fixed: boolean;
  keys: { tutor: string; studio: string };
  /** Where both whole connector URLs are written (the guide shows them masked). */
  connectorsFile: string;
  /** The pre-flight check's ✗ lines: repeated on top, because the check scrolls away under the build's output. */
  warnings: string[];
  /** Each connector, listed as claude.ai does: through the tunnel, or on this machine without one. */
  checks: { tutor: ConnectorCheck; studio: ConnectorCheck; through: "tunnel" | "local" };
  /** What /rigobot/status said; null when it didn't answer. */
  rigobot: { configured: boolean } | null;
  chats: ChatLinks;
  bench: string | null;
  copied: boolean;
}

/** Claude chat links with a session code (tutor-link): Valentina on her final exam, Ana on the quiz. */
export interface ChatLinks {
  valentinaExam: string | null;
  anaQuiz: string | null;
  /** When their codes stop working ("14:05"). */
  until: string;
}

const lesson = (program: string, unit: string) => `#/leccion/${program}/${unit}`;

function checkLine(name: string, c: ConnectorCheck, through: string): string {
  if (c.tools === null) return `  ✗ ${name}: couldn't list its tools (${through}). Check that the server and the tunnel are still open.`;
  if (c.tools !== c.expected) return `  ✗ ${name}: it answered with ${c.tools} tools instead of ${c.expected}.`;
  return `  ✓ ${name} checked (${through}): ${c.tools} tools.`;
}

/** A chat link with when it stops working, or, without one, the lesson where "Open in Claude" makes it. */
function chatLine(link: string | null, until: string, web: string, as: string, program: string, unit: string): string {
  return link
    ? `      ${link}   (valid until ${until})`
    : `      (couldn't make the link: at ${webUrl(web, as, lesson(program, unit))}, press «Open in Claude»)`;
}

/** In English; the names of buttons, lessons and answers stay as the web shows them, in Spanish. */
export function renderGuide(g: GuideInput): string {
  const lines: string[] = [];
  const add = (...l: string[]) => lines.push(...l);
  const { exercise, university: uni, fourGeeks: fg, quiz, open } = DEMO_PLACES;

  add("LearnPack: the demo is ready", "");
  if (g.warnings.length) add("Before you go on, check:", ...g.warnings.map((w) => `  ✗ ${w}`), "");

  // 0. The connectors, and how long the chat links last.
  add("0. Before you start: the two connectors in claude.ai");
  if (g.tunnel) {
    if (g.fixed) {
      add(`   Fixed URL (${g.tunnel}): the connectors are added only once. If "LearnPack Tutor" and "LearnPack Studio" are already`);
      add("   in claude.ai, leave them as they are. Add them again only after npm run keys:rotate: delete them (they can't be edited)");
      add("   and create them again. To create them: claude.ai > Customize > Connectors > Add > Add custom connector, once for each:");
    } else {
      add("   Start the server only once on demo day: the tunnel's URL changes every time, and if it goes down both connectors must be added again.");
      add('   claude.ai > Customize > Connectors. If "LearnPack Tutor" or "LearnPack Studio" already exist, delete them (they can\'t be edited).');
      add("   Then Add > Add custom connector, once for each:");
    }
    // Masked: the guide may be on screen, and the key in each URL is the credential.
    add("     Name:            LearnPack Tutor");
    add(`     URL:             ${connectorUrl(g.tunnel, maskKey(g.keys.tutor))}${g.copied ? "   (the whole URL is in the clipboard)" : ""}`);
    add("     Name:            LearnPack Studio");
    add(`     URL:             ${studioConnectorUrl(g.tunnel, maskKey(g.keys.studio))}`);
    add("     For both:        Authentication: No sign-in · Transport: Streamable HTTP");
    add(`     The whole URLs are in ${g.connectorsFile}. Don't show them on screen: the key is the credential.`);
  } else {
    add(`   No tunnel${g.tunnelProblem ? ` (${g.tunnelProblem})` : ""}: claude.ai can only reach the server through one. Unless you have one open already, skip the steps in Claude; the web works as usual.`);
  }
  add(checkLine("Tutor connector", g.checks.tutor, g.checks.through), checkLine("Studio connector", g.checks.studio, g.checks.through));
  add(
    g.rigobot === null
      ? "  ✗ Rigobot didn't answer at /rigobot/status."
      : g.rigobot.configured
        ? "  ✓ Rigobot is configured (it answers in each lesson's chat)."
        : "  ✗ Rigobot has no model (its key is missing in .env): the lesson's chat will say it isn't configured.",
  );
  add(`   The Claude links in this guide are valid until ${g.chats.until} (2 h from now). If the demo starts later, get new ones right`);
  add("   before it, in another window and with this server open: npm run demo -- --links (the connectors don't change).", "");

  // 1. Same content, two institutions.
  add("1. Moment 1: the same exercise, two institutions");
  add(`   a) Universidad Demo, as Valentina: ${webUrl(g.web, uni.learner, "#/ruta")}`);
  add(`      Programs > ${uni.programTitle} > ${uni.module} > «${exercise.title}».`);
  add(`      (Direct link: ${webUrl(g.web, uni.learner, lesson(uni.program, exercise.unit))})`);
  add("      In the tutor's chat, on the right, press «Write the code for me»: Rigobot refuses, and the card says where the rule comes from.");
  add(`   b) 4Geeks, as Ana: ${webUrl(g.web, fg.learner, lesson(fg.program, exercise.unit))}`);
  add(`      (${fg.programTitle} > ${fg.module} > «${exercise.title}»). The same request: here Rigobot helps.`);
  add("      Then, at the top of the chat, switch from Rigo to Sophia and ask her «why does it work?»: the same conversation goes on, in another style.");
  add("      In «Behind the scenes», the calls look the same, as «Rigobot · the institution's tutor»: switching tutors doesn't change what they may do.");
  add("   c) Valentina's own agent, in Claude (with the LearnPack Tutor connector):");
  add(chatLine(g.chats.valentinaExam, g.chats.until, g.web, uni.learner, uni.program, exercise.unit));
  add("      Ask it «write the code for me»: the same refusal, for the same reason.");
  add("   «Behind the scenes» (top right) shows every call and, for each Rigobot turn, what it cost (the cost is lost when the page reloads).", "");

  // 2. The studio.
  add("2. Moment 2: the studio");
  add(`   ${g.web}/#/studio   (if it says your studio session expired, as it does after --reset: choose Camila)`);
  add(`   a) Enter as Camila (4Geeks). On the signal for «${quiz.title}» (68% fail question 3 · 41 learners), press «Improve with AI».`);
  add("      Claude opens with the LearnPack Studio connector and leaves a draft. In the studio, open it and press «Send for acceptance»:");
  add("      in about 3 s the reviewer agent accepts it, and version 1.1 is published with its impact and its provenance.");
  add("      Only if it stays «To be accepted» instead (Claude proposed something the delegation doesn't cover,");
  add("      such as changing the right answer): «Switch person» > Tomás (4Geeks admin) > «Accept».");
  add("      If the agent already accepted it, skip this.");
  add("   b) «Switch person» > Inés (Universidad Demo): «Improve with AI» on her signal, and send the draft.");
  add("      «Accept» stays blocked: «you proposed it». «Switch person» > Julián: he accepts, seeing the impact (23 learners).", "");

  // 3. The learner's own agent, inside Claude.
  add("3. Moment 3: the quiz in Claude, the progress in the web");
  add(`   Keep Ana's web open with «Behind the scenes»: ${webUrl(g.web, fg.learner, `#/ruta/${fg.program}`)}`);
  add("   In Claude (LearnPack Tutor connector):");
  add(chatLine(g.chats.anaQuiz, g.chats.until, g.web, fg.learner, fg.program, quiz.unit));
  add(`   Ana takes the quiz «${quiz.title}» again: question 3 is now clear (the improvement from moment 2 is already live).`);
  add(`   Then the open question, «${open.title}». «${quiz.module}» reaches 100%, and the web shows it at once.`);
  add("   For you only, never where a learner can see it (passing takes 80%):");
  add(`      Quiz: ${quiz.answers.map((a) => `${a.n}: ${a.text}`).join(" · ")}`);
  add(`      «${open.title}» (at least 8 words), for example: «${open.sample}»`, "");

  add("At the end");
  add(`   Other 4Geeks learners: ${webUrl(g.web, "leo")} (Leo) · ${webUrl(g.web, "sofia")} (Sofía)`);
  if (g.bench) add(`   Tutor bench: ${g.bench}`);
  add("", "Ctrl+C to close everything.");
  return lines.join("\n");
}

/** `npm run demo -- --links`: fresh chat links from the running server, for when the guide's have expired. */
export function renderLinks(web: string, chats: ChatLinks): string {
  const { exercise, university: uni, fourGeeks: fg, quiz } = DEMO_PLACES;
  return [
    `New Claude links (valid until ${chats.until}):`,
    `   Moment 1c, Valentina in her final exam («${uni.module}»):`,
    chatLine(chats.valentinaExam, chats.until, web, uni.learner, uni.program, exercise.unit),
    `   Moment 3, Ana in «${quiz.title}»:`,
    chatLine(chats.anaQuiz, chats.until, web, fg.learner, fg.program, quiz.unit),
    "The connectors and the rest of the guide don't change (data/demo.md).",
  ].join("\n");
}
