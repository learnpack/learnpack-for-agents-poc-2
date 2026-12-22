import { afterEach, describe, expect, it, vi } from "vitest";

// The web's demo identity, tab by tab: each tab is loaded as its own copy of web/api.ts, with its own URL and
// sessionStorage, over the same browser's localStorage.

class FakeStorage {
  private items = new Map<string, string>();
  getItem(key: string) {
    return this.items.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.items.set(key, value);
  }
  removeItem(key: string) {
    this.items.delete(key);
  }
}

type Api = typeof import("../web/api.js");

/** One browser: the storage its tabs share. */
function browser() {
  const shared = new FakeStorage();
  /** A tab opened at `href`; `session` is the tab's own storage, kept when the tab reloads. */
  async function tab(href: string, session = new FakeStorage()) {
    const location = {
      href,
      get search() {
        return new URL(this.href).search;
      },
    };
    const install = () => {
      vi.stubGlobal("location", location);
      vi.stubGlobal("history", { replaceState: (_s: unknown, _t: string, url: URL) => (location.href = String(url)) });
      vi.stubGlobal("localStorage", shared);
      vi.stubGlobal("sessionStorage", session);
    };
    install();
    vi.resetModules();
    const api = (await import("../web/api.js")) as Api;
    /** Runs `fn` in this tab: its URL and storage are the globals while it runs. */
    const inTab = <T>(fn: (api: Api) => T): T => (install(), fn(api));
    return { inTab, location, session };
  }
  return { tab, shared };
}

afterEach(() => vi.unstubAllGlobals());

describe("the web's demo learner", () => {
  it("the picker puts the learner in the URL, keeping the page, and remembers it for a tab opened without one", async () => {
    const { tab } = browser();
    const a = await tab("http://localhost:3100/?as=ana#/programs/fp");
    a.inTab((api) => api.setLearner("valentina"));
    expect(a.location.href).toBe("http://localhost:3100/?as=valentina#/programs/fp");
    expect(a.inTab((api) => api.learner())).toBe("valentina");

    const fresh = await tab("http://localhost:3100/");
    expect(fresh.inTab((api) => api.learner())).toBe("valentina");
  });

  it("each tab stays on its own learner when another tab picks someone else", async () => {
    const { tab } = browser();
    const a = await tab("http://localhost:3100/");
    a.inTab((api) => api.setLearner("ana"));
    const b = await tab("http://localhost:3100/");
    b.inTab((api) => api.setLearner("valentina"));
    expect(a.inTab((api) => api.learner())).toBe("ana");
    expect(b.inTab((api) => api.learner())).toBe("valentina");
  });
});

describe("the studio's staff session", () => {
  it("each tab keeps its own person, also after a reload, and a new tab starts on the last one picked", async () => {
    const { tab } = browser();
    const a = await tab("http://localhost:3100/#/studio");
    a.inTab((api) => api.setStaffSession("lps_ines"));
    const b = await tab("http://localhost:3100/#/studio");
    expect(b.inTab((api) => api.staffSession())).toBe("lps_ines");
    b.inTab((api) => api.setStaffSession("lps_julian"));

    expect(a.inTab((api) => api.staffSession())).toBe("lps_ines");
    const reloaded = await tab(a.location.href, a.session);
    expect(reloaded.inTab((api) => api.staffSession())).toBe("lps_ines");
    expect((await tab("http://localhost:3100/#/studio")).inTab((api) => api.staffSession())).toBe("lps_julian");
  });

  it("ending one tab's session leaves the other tab's alone", async () => {
    const { tab } = browser();
    const a = await tab("http://localhost:3100/#/studio");
    a.inTab((api) => api.setStaffSession("lps_camila"));
    const b = await tab("http://localhost:3100/#/studio");
    b.inTab((api) => api.setStaffSession("lps_tomas"));

    a.inTab((api) => api.setStaffSession(null));
    expect(a.inTab((api) => api.staffSession())).toBeNull();
    expect(b.inTab((api) => api.staffSession())).toBe("lps_tomas");
  });

  it("without storage, the session still lasts in the tab", async () => {
    const { tab } = browser();
    const a = await tab("http://localhost:3100/#/studio");
    const noStorage = (api: Api) => {
      vi.stubGlobal("sessionStorage", undefined);
      vi.stubGlobal("localStorage", undefined);
      return api;
    };
    a.inTab((api) => noStorage(api).setStaffSession("lps_rosa"));
    expect(a.inTab((api) => noStorage(api).staffSession())).toBe("lps_rosa");
  });
});
