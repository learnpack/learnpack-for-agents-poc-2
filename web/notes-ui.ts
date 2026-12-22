// The learner's notes, as the lesson and the Apuntes page show them. Notes are theirs: what the tutor
// proposes waits for a decision here too, and nothing the tutor writes is kept without it.
import { del, patch, post, type Body } from "./api.js";
import { ago, h, lessonHref, toast } from "./ui.js";

const MAX = 1000;

/** Where a note points, as a link: the unit (and section) it's about. */
export function noteLink(note: Body): HTMLElement | null {
  const w = note.where as Body | undefined;
  if (!w?.unit) return null;
  const label = [w.unit.title, w.section?.title].filter(Boolean).join(" › ");
  return h("a", { href: lessonHref(w.program.slug, w.unit.slug) + (w.section ? `/${w.section.id}` : "") }, label);
}

/** One saved note: its text, who wrote it, when, and edit or delete (only its owner gets here). */
export function noteItem(note: Body, opts: { onChange: () => void; where?: HTMLElement | null; sectionHref?: string }): HTMLElement {
  const item = h("li", { class: "note-item", "data-note-id": note.id });
  const section = (note.section ?? note.where?.section) as Body | null;
  const view = () => {
    const edit = h("button", { class: "linkish small", type: "button" }, "Edit");
    const remove = h("button", { class: "linkish small", type: "button" }, "Delete");
    edit.addEventListener("click", () => item.replaceChildren(editor(note.text, "Save changes", async (text) => {
      await patch(`/notes/${note.id}`, { text });
      opts.onChange();
    }, view)));
    remove.addEventListener("click", async () => {
      if (!confirm("Delete this note?")) return;
      await del(`/notes/${note.id}`);
      toast("Note deleted.");
      opts.onChange();
    });
    item.replaceChildren(
      h("p", { class: "note-text" }, note.text),
      h(
        "p",
        { class: "note-meta small muted" },
        h("span", {}, note.source === "tutor" ? "Proposed by your tutor" : "Yours"),
        h("span", {}, ago(note.updated_at)),
        opts.where ?? null,
        section && opts.sectionHref ? h("a", { href: `${opts.sectionHref}/${section.id}` }, `§ ${section.title}`) : null,
        h("span", { class: "note-actions" }, edit, remove),
      ),
    );
  };
  view();
  return item;
}

/** A proposal from the tutor: the learner can reword it, keep it or let it go. */
export function proposalItem(note: Body, opts: { onChange: () => void; where?: HTMLElement | null }): HTMLElement {
  const text = h("textarea", { rows: 3, maxlength: MAX, "aria-label": "Note proposed by your tutor" }) as HTMLTextAreaElement;
  text.value = note.text;
  const save = h("button", { class: "btn primary small", type: "button" }, "Save") as HTMLButtonElement;
  const discard = h("button", { class: "btn ghost small", type: "button" }, "Discard") as HTMLButtonElement;
  const decide = async (decision: "save" | "discard") => {
    save.disabled = discard.disabled = true;
    try {
      await post(`/notes/${note.id}/decision`, decision === "save" ? { decision, text: text.value } : { decision });
      toast(decision === "save" ? "Note saved." : "Proposal discarded.");
      opts.onChange();
    } catch (err) {
      save.disabled = discard.disabled = false;
      toast(`That didn't work: ${(err as Error).message}`);
    }
  };
  save.addEventListener("click", () => void decide("save"));
  discard.addEventListener("click", () => void decide("discard"));
  text.addEventListener("input", () => (save.disabled = !text.value.trim()));
  return h(
    "li",
    { class: "note-item proposal" },
    h("p", { class: "small note-meta" }, h("strong", {}, "Your tutor suggests"), h("span", { class: "muted" }, ago(note.created_at)), opts.where ?? null),
    text,
    h("div", { class: "note-buttons" }, h("span", { class: "small muted" }, "It is only saved if you accept it."), discard, save),
  );
}

/** Writing a new note: text, and optionally the section of the lesson it's about. */
export function noteComposer(target: { program: string; unit?: string; sections?: Body[]; inView?: () => string | undefined }, onSaved: () => void): HTMLElement {
  const box = h("div", { class: "note-composer" });
  const open = h("button", { class: "linkish", type: "button" }, "+ Add a note");
  const closed = () => box.replaceChildren(open);
  open.addEventListener("click", () => {
    const sections = target.sections ?? [];
    const pick = sections.length
      ? (h(
          "select",
          { class: "small", "aria-label": "Section of the lesson" },
          h("option", { value: "" }, "About the whole lesson"),
          ...sections.map((s) => h("option", { value: s.id }, s.level === 3 ? `  ${s.title}` : s.title)),
        ) as HTMLSelectElement)
      : null;
    // Writing while reading a section: the note starts about that section.
    const here = target.inView?.();
    if (pick && here && sections.some((s) => s.id === here)) pick.value = here;
    box.replaceChildren(
      editor("", "Save", async (text) => {
        await post("/notes", { program: target.program, unit: target.unit ?? null, section: pick?.value || null, text });
        toast("Note saved.");
        onSaved();
      }, closed, pick),
    );
  });
  closed();
  return box;
}

/** The small form shared by writing and editing: a textarea and its buttons. */
function editor(initial: string, label: string, save: (text: string) => Promise<void>, cancel: () => void, extra: HTMLElement | null = null): HTMLElement {
  const text = h("textarea", { rows: 3, maxlength: MAX, placeholder: "In your own words: what you want to remember." }) as HTMLTextAreaElement;
  text.value = initial;
  const ok = h("button", { class: "btn primary small", type: "button", disabled: !initial.trim() }, label) as HTMLButtonElement;
  const no = h("button", { class: "btn ghost small", type: "button" }, "Cancel");
  text.addEventListener("input", () => (ok.disabled = !text.value.trim()));
  ok.addEventListener("click", async () => {
    ok.disabled = true;
    try {
      await save(text.value);
    } catch (err) {
      ok.disabled = false;
      toast(`Couldn't save it: ${(err as Error).message}`);
    }
  });
  no.addEventListener("click", cancel);
  queueMicrotask(() => text.focus());
  return h("div", { class: "note-editor" }, text, h("div", { class: "note-buttons" }, extra, no, ok));
}
