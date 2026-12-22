// The web's only door to the core: the REST adapter (src/http/api.ts). Demo identity: ?as=<learner>. A learner
// is a User of one tenant, so the institution comes with them: switching institution is switching learner. The URL
// says who each tab is; this browser remembers the last learner picked for a tab opened without it.
export type Body = Record<string, any>;

const KEY = "lp-web-learner";

export function learner(): string {
  const fromUrl = new URLSearchParams(location.search).get("as");
  if (fromUrl) return fromUrl;
  try {
    return localStorage.getItem(KEY) ?? "ana";
  } catch {
    return "ana";
  }
}

export function setLearner(id: string): void {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    /* private mode: the choice lasts until reload */
  }
  // Into the URL too: it wins over what this browser remembers, so each tab stays on its own learner.
  const url = new URL(location.href);
  url.searchParams.set("as", id);
  history.replaceState(null, "", url);
}

/** Our own writes also come back as live events; this keeps them from re-rendering what we just showed. */
let quietUntil = 0;
export const isQuiet = () => Date.now() < quietUntil;

async function call(method: string, path: string, body?: unknown): Promise<Body> {
  if (method !== "GET") quietUntil = Date.now() + 2500;
  const res = await fetch(`/api${path}${path.includes("?") ? "&" : "?"}as=${encodeURIComponent(learner())}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json()) as Body;
  if (!res.ok) throw new ApiError(json.message ?? `Error ${res.status}`, res.status, String(json.code ?? "internal"));
  return json;
}

/** A refusal from the API, with the code the core gave: a view that knows the case words it; the rest show the message. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
  }
}

export const get = (path: string) => call("GET", path);
export const post = (path: string, body?: unknown) => call("POST", path, body ?? {});
export const patch = (path: string, body: unknown) => call("PATCH", path, body);
export const put = (path: string, body: unknown) => call("PUT", path, body);
export const del = (path: string) => call("DELETE", path);

export function liveEvents(on: (type: "domain_event" | "agent_action", data: Body) => void): () => void {
  const source = new EventSource(`/api/events?as=${encodeURIComponent(learner())}`);
  const handle = (type: "domain_event" | "agent_action") => (e: MessageEvent) => on(type, JSON.parse(e.data) as Body);
  source.addEventListener("domain_event", handle("domain_event"));
  source.addEventListener("agent_action", handle("agent_action"));
  return () => source.close();
}

// The studio (#/studio) -------------------------------------------------------------------------
// Demo identity for staff, like ?as= for learners: the web opens a staff session for the person picked and
// sends it in a header. It lives in this browser only, one per tab.

const STAFF_KEY = "lp-web-staff";

/**
 * This tab's session, so two tabs can be two people (Inés in one, Julián in the other). It survives a reload in this
 * tab; a new tab starts on the last session picked in this browser. Without storage, it lasts until reload.
 */
let tabStaff: string | null = (() => {
  try {
    return sessionStorage.getItem(STAFF_KEY) ?? localStorage.getItem(STAFF_KEY);
  } catch {
    return null;
  }
})();

export function staffSession(): string | null {
  return tabStaff;
}

export function setStaffSession(token: string | null): void {
  tabStaff = token;
  if (token) staffEnded = false;
  for (const area of [() => sessionStorage, () => localStorage]) {
    try {
      if (token) area().setItem(STAFF_KEY, token);
      else area().removeItem(STAFF_KEY);
    } catch {
      /* private mode: the session lasts until reload */
    }
  }
}

/** Whether the last staff session ended on its own (expired, or gone after a reset): asked once, by the picker. */
let staffEnded = false;
export function takeStaffEnded(): boolean {
  const ended = staffEnded;
  staffEnded = false;
  return ended;
}

/** A refusal from the studio's API, with the code and the reason the core gave (the view words it). */
export class StudioError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly reason: string | null,
  ) {
    super(message);
  }
}

async function studioCall(method: string, path: string, body?: unknown): Promise<Body> {
  if (method !== "GET") quietUntil = Date.now() + 2500;
  const session = staffSession();
  const res = await fetch(`/api/studio${path}`, {
    method,
    headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...(session ? { "x-staff-session": session } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json()) as Body;
  // An expired or unknown session: forget it, and the studio asks who you are again, saying why.
  if (res.status === 401 && session) {
    setStaffSession(null);
    staffEnded = true;
    window.dispatchEvent(new Event("lp:staff"));
    window.dispatchEvent(new Event("lp:redraw"));
  }
  if (!res.ok) throw new StudioError(json.message ?? `Error ${res.status}`, res.status, String(json.code ?? "error"), json.reason ?? null);
  return json;
}

export const studioGet = (path: string) => studioCall("GET", path);
export const studioPost = (path: string, body?: unknown) => studioCall("POST", path, body ?? {});

/** The studio's live feed: its tenant's content events and its creator's agent calls. */
export function studioEvents(session: string, on: (type: "domain_event" | "agent_action", data: Body) => void): () => void {
  const source = new EventSource(`/api/studio/events?session=${encodeURIComponent(session)}`);
  const handle = (type: "domain_event" | "agent_action") => (e: MessageEvent) => on(type, JSON.parse(e.data) as Body);
  source.addEventListener("domain_event", handle("domain_event"));
  source.addEventListener("agent_action", handle("agent_action"));
  return () => source.close();
}
