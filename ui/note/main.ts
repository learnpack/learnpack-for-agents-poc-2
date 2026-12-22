// The note card: the tutor proposes, the learner decides. Nothing is kept until they press Save,
// and they can reword it first. The decision goes straight to the server, never through the model.
import { h, startView, type Body } from "../_shared/view.js";
import "../_shared/check-form.css";
import "./note.css";

const root = document.getElementById("root")!;
let session: string | undefined;

const ready = startView("learnpack-note", {
  onInput: (args) => {
    if (typeof args.session === "string") session = args.session;
  },
  onResult: (body) => {
    session ??= body.session;
    if (body.note) void open(body.note);
    else if (body.success === false) root.replaceChildren(h("section", { class: "card" }, h("p", {}, body.message ?? "Couldn't propose the note.")));
  },
});
const app = await ready;

/** Hosts re-mount a card when it scrolls back into view and replay the proposal: ask where it stands. */
async function open(note: Body): Promise<void> {
  let current = note;
  try {
    const res = await app.callServerTool({ name: "get_note", arguments: { session, note_id: note.id } });
    current = ((res.structuredContent as Body | undefined)?.note as Body | undefined) ?? note;
  } catch {
    /* show the proposal as it came */
  }
  root.replaceChildren(current.status === "proposed" ? proposal(current) : decided(current));
}

function proposal(note: Body): HTMLElement {
  const text = h("textarea", { rows: 4, "aria-label": "Note text" }) as HTMLTextAreaElement;
  text.value = note.text;
  const save = h("button", { class: "primary", type: "button" }, "Save") as HTMLButtonElement;
  const discard = h("button", { class: "ghost", type: "button" }, "Discard") as HTMLButtonElement;
  const status = h("span", { class: "small muted" }, "It is only saved if you accept it. You can edit it first.");

  text.addEventListener("input", () => (save.disabled = !text.value.trim()));
  const decide = async (decision: "save" | "discard") => {
    save.disabled = discard.disabled = true;
    text.readOnly = true;
    try {
      const res = await app.callServerTool({ name: "decide_note", arguments: { session, note_id: note.id, decision, ...(decision === "save" ? { text: text.value } : {}) } });
      const saved = (res.structuredContent as Body | undefined)?.note as Body | undefined;
      if (!saved) throw new Error("no note");
      // The tutor doesn't see the card: tell it what the learner decided.
      await app.updateModelContext({
        content: [{ type: "text", text: decision === "save" ? `The learner saved the note: «${saved.text}»` : "The learner discarded the proposed note." }],
      });
      root.replaceChildren(decided(saved));
    } catch {
      save.disabled = discard.disabled = false;
      text.readOnly = false;
      status.textContent = "Couldn't send it. Try again.";
      status.className = "small verdict retry";
    }
  };
  save.addEventListener("click", () => void decide("save"));
  discard.addEventListener("click", () => void decide("discard"));

  return h(
    "section",
    { class: "card note" },
    header("Your tutor suggests a note", note.where),
    text,
    h("footer", { class: "actions" }, status, h("div", { class: "actions-end" }, discard, save)),
  );
}

function decided(note: Body): HTMLElement {
  const saved = note.status === "saved";
  return h(
    "section",
    { class: "card note" },
    header(saved ? "Note saved" : "Note discarded", note.where),
    saved ? h("p", { class: "note-text" }, note.text) : null,
    h("p", { class: `small ${saved ? "verdict pass" : "muted"}` }, saved ? "You can find it in 4Geeks, in the lesson and in Notes." : "Nothing was saved."),
  );
}

function header(title: string, where: Body): HTMLElement {
  const place = [where.unit, where.section].filter(Boolean).join(" › ") || where.program;
  return h("header", { class: "check-head" }, h("h1", {}, title), h("p", { class: "small muted" }, `In: ${place}`));
}
