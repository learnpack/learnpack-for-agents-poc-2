import { describe, expect, it } from "vitest";
import { contentChanged } from "../ui/_shared/check-form.js";
import { ApiError } from "../web/api.js";
import { checkFormBody, lessonCheckDeps } from "../web/check-deps.js";

type Body = Record<string, any>;

const V1 = "pkg@1.0.0/quiz@1.0.0";
const V2 = "pkg@1.0.0/quiz@1.1.0";
const unitPage = (ref: string, prompt: string): Body => ({
  unit: { slug: "tipos-de-datos", title: "Distintos tipos de información" },
  check: { kind: "quiz", content_ref: ref, questions: [{ n: 1, prompt, options: ["Carácter", "Booleano"] }] },
});

/** A fake REST: records each call, answers from a script of replies (a function may throw like the API does). */
function fakeApi(replies: Record<string, Array<Body | (() => never)>>) {
  const calls: { path: string; body?: Body }[] = [];
  const answer = async (path: string, body?: unknown) => {
    calls.push({ path, body: body as Body | undefined });
    const key = Object.keys(replies).find((k) => path.startsWith(k));
    const next = key ? replies[key].shift() : undefined;
    if (!next) throw new Error(`no reply for ${path}`);
    return typeof next === "function" ? next() : next;
  };
  return { calls, api: { get: answer, post: answer } };
}
const refuse = (code: string, status = 409) => () => {
  throw new ApiError("refused", status, code);
};

describe("the lesson's check form", () => {
  it("builds the card's body from the unit page, with the version it shows and no attempt yet", () => {
    const page = unitPage(V1, "¿Qué tipo es una luz?");
    expect(checkFormBody(page.unit, page.check)).toEqual({
      attempt_id: null,
      unit: { slug: "tipos-de-datos", title: "Distintos tipos de información" },
      content_ref: V1,
      questions: [{ n: 1, prompt: "¿Qué tipo es una luz?", options: [{ n: 1, text: "Carácter" }, { n: 2, text: "Booleano" }] }],
    });
  });

  it("opens the attempt on the version shown, then grades it", async () => {
    const { calls, api } = fakeApi({ "/programs/": [{ attempt_id: "att_1" }], "/checks/att_1": [{ result: "passed" }] });
    const graded: Body[] = [];
    const deps = lessonCheckDeps({ program: "fp", unit: "tipos-de-datos", contentRef: V1 }, api, (r) => graded.push(r));
    expect(await deps.send("", { 1: 2 })).toEqual({ result: "passed" });
    expect(calls).toEqual([
      { path: "/programs/fp/units/tipos-de-datos/check", body: { content_ref: V1 } },
      { path: "/checks/att_1", body: { answers: { 1: 2 } } },
    ]);
    expect(graded).toEqual([{ result: "passed" }]);
  });

  it("turns a new version into the card's content_changed, and starting over sends the current questions' version", async () => {
    const { calls, api } = fakeApi({
      "/programs/fp/units/tipos-de-datos/check": [refuse("content_changed"), { attempt_id: "att_2" }],
      "/programs/fp/units/tipos-de-datos": [unitPage(V2, "¿Qué tipo es una luz que solo se prende o se apaga?")],
      "/checks/att_2": [{ result: "passed" }],
    });
    const deps = lessonCheckDeps({ program: "fp", unit: "tipos-de-datos", contentRef: V1 }, api);
    expect(contentChanged(await deps.send("", { 1: 2 }))).toBe(true);

    const fresh = await deps.restart!("tipos-de-datos");
    expect(fresh).toMatchObject({ attempt_id: null, content_ref: V2, questions: [{ prompt: expect.stringContaining("solo se prende") }] });
    expect(await deps.send("", { 1: 2 })).toEqual({ result: "passed" });
    expect(calls.filter((c) => c.path.endsWith("/check")).map((c) => c.body)).toEqual([{ content_ref: V1 }, { content_ref: V2 }]);
  });

  it("forgets an attempt the server closed, so the next send opens a new one", async () => {
    const { calls, api } = fakeApi({
      "/programs/": [{ attempt_id: "att_1" }],
      "/checks/att_1": [refuse("attempt_closed")],
    });
    const deps = lessonCheckDeps({ program: "fp", unit: "tipos-de-datos", contentRef: V1 }, api);
    expect(contentChanged(await deps.send("", { 1: 2 }))).toBe(true);
    await deps.send("", { 1: 2 }).catch(() => null);
    expect(calls.filter((c) => c.path.endsWith("/check"))).toHaveLength(2);
  });

  it("keeps the attempt after any other failure, so a retry doesn't open a second one", async () => {
    const { calls, api } = fakeApi({
      "/programs/": [{ attempt_id: "att_1" }],
      "/checks/att_1": [refuse("internal", 500), { result: "failed" }],
    });
    const deps = lessonCheckDeps({ program: "fp", unit: "tipos-de-datos", contentRef: V1 }, api);
    expect(await deps.send("", { 1: 1 })).toBeNull();
    expect(await deps.send("", { 1: 1 })).toEqual({ result: "failed" });
    expect(calls.filter((c) => c.path.endsWith("/check"))).toHaveLength(1);
  });
});
