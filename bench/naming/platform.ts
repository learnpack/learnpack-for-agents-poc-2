// The in-memory content platform behind the stub server: the model's rules (contain, compose with
// items, embed; version lines; promotion), enough for the naming tasks. Messages are templates
// ({w}, {p}…) that the server renders in its arm.
import { CONTAINS, KINDS, createFixture, type FixtureState, type KindKey, type PieceRecord } from "./fixture.js";

export class PlatformError extends Error {}

type Data = Record<string, unknown>;

function isPlainObject(value: unknown): value is Data {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Objects merge key by key, so a partial change (one option of a question) keeps the rest. */
function merge(target: Data, patch: Data): Data {
  const out: Data = { ...target };
  for (const [key, value] of Object.entries(patch)) out[key] = isPlainObject(value) && isPlainObject(out[key]) ? merge(out[key] as Data, value) : value;
  return out;
}

function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

export class Platform {
  readonly state: FixtureState = createFixture();
  private seq = 900;

  get(id: string): PieceRecord {
    const p = this.state.pieces[id];
    if (!p) throw new PlatformError(`No {w} with id "${id}".`);
    return p;
  }

  /** The unit a piece is versioned with: itself if it has a version line, else its container's unit. */
  unitOf(id: string): string {
    const p = this.get(id);
    return p.version !== null || !p.containedIn ? p.id : this.unitOf(p.containedIn);
  }

  typeOf(p: PieceRecord): string {
    return KINDS[p.kind].type;
  }

  search(query?: string, kind?: string): PieceRecord[] {
    const q = query ? fold(query) : "";
    return Object.values(this.state.pieces).filter((p) => (!kind || p.kind === kind) && (!q || fold(p.title).includes(q)));
  }

  /** Where a piece is composed or embedded. */
  usedIn(id: string): { relation: "item" | "embed"; parent: PieceRecord; placeId: string }[] {
    const out: { relation: "item" | "embed"; parent: PieceRecord; placeId: string }[] = [];
    for (const p of Object.values(this.state.pieces)) {
      for (const i of p.items) if (i.child === id) out.push({ relation: "item", parent: p, placeId: i.id });
      for (const e of p.embeds) if (e.child === id) out.push({ relation: "embed", parent: p, placeId: e.id });
    }
    return out;
  }

  private nextId(prefix: string): string {
    return `${prefix}${++this.seq}`;
  }

  create(kind: string, title: string, data: Data = {}, containerId?: string): PieceRecord {
    if (!(kind in KINDS)) throw new PlatformError(`Unknown kind "${kind}". Kinds: ${Object.keys(KINDS).join(", ")}.`);
    const id = this.nextId("c");
    if (containerId) {
      const container = this.get(containerId);
      const allowed = CONTAINS[this.typeOf(container)] ?? [];
      if (!allowed.includes(kind as KindKey)) {
        throw new PlatformError(`A ${KINDS[container.kind].label} cannot contain a ${KINDS[kind as KindKey].label}. It can contain: ${allowed.join(", ") || "nothing"}.`);
      }
      const p: PieceRecord = { id, kind: kind as KindKey, title, version: null, containedIn: container.id, data, contains: [], items: [], embeds: [] };
      this.state.pieces[id] = p;
      container.contains.push(id);
      return p;
    }
    const p: PieceRecord = { id, kind: kind as KindKey, title, version: "1.0", containedIn: null, data, contains: [], items: [], embeds: [] };
    this.state.pieces[id] = p;
    return p;
  }

  update(id: string, title?: string, data?: Data): PieceRecord {
    const p = this.get(id);
    if (title !== undefined) p.title = title;
    if (data !== undefined) p.data = merge(p.data, data);
    return p;
  }

  remove(id: string): PieceRecord {
    const p = this.get(id);
    const uses = this.usedIn(id);
    if (uses.length > 0) {
      throw new PlatformError(`The {w} "${p.title}" is used in ${uses.map((u) => `"${u.parent.title}" (${u.relation} ${u.placeId})`).join(", ")}. Detach it first.`);
    }
    if (this.state.cohorts.some((c) => c.root === id)) throw new PlatformError(`Cohorts follow "${p.title}"; it cannot be removed.`);
    if (p.containedIn) {
      const container = this.get(p.containedIn);
      container.contains = container.contains.filter((c) => c !== id);
    }
    const drop = (pid: string) => {
      for (const child of this.state.pieces[pid].contains) drop(child);
      delete this.state.pieces[pid];
    };
    drop(id);
    return p;
  }

  /** Composing or embedding from another unit needs a version line; inside the same unit it doesn't. */
  private checkReference(hostId: string, childId: string, verb: string): PieceRecord {
    const child = this.get(childId);
    if (childId === hostId) throw new PlatformError(`A {w} cannot ${verb} itself.`);
    if (child.version === null && this.unitOf(childId) !== this.unitOf(hostId)) {
      const container = child.containedIn ? this.get(child.containedIn) : null;
      throw new PlatformError(
        `Cannot ${verb} "${child.title}": it is contained in "${container?.title}" and has no version line of its own. ` +
          `From another unit you can only ${verb} a {w} that has its own version line (see promote_{p}).`,
      );
    }
    return child;
  }

  addItem(parentId: string, childId: string, role: "required" | "elective", measure: number | null, conditions: string[]): string {
    const parent = this.get(parentId);
    if (this.typeOf(parent) !== "std.composition") throw new PlatformError(`A ${KINDS[parent.kind].label} does not compose: only programs and courses have items.`);
    this.checkReference(parentId, childId, "compose");
    if (parent.items.some((i) => i.child === childId)) throw new PlatformError(`It is already an item of "${parent.title}".`);
    const id = this.nextId("i");
    parent.items.push({ id, child: childId, role, measure, conditions });
    return id;
  }

  updateItem(itemId: string, change: { role?: "required" | "elective"; measure?: number | null; conditions?: string[] }): { parent: PieceRecord; itemId: string } {
    for (const p of Object.values(this.state.pieces)) {
      const i = p.items.find((x) => x.id === itemId);
      if (!i) continue;
      if (change.role !== undefined) i.role = change.role;
      if (change.measure !== undefined) i.measure = change.measure;
      if (change.conditions !== undefined) i.conditions = change.conditions;
      return { parent: p, itemId };
    }
    throw new PlatformError(`No item with id "${itemId}".`);
  }

  addEmbed(hostId: string, childId: string, display: "inline" | "link", countsForCompletion: boolean): string {
    const host = this.get(hostId);
    if (this.typeOf(host) === "std.composition") throw new PlatformError(`Programs and courses do not embed: use add_item to place a {w} in them.`);
    this.checkReference(hostId, childId, "embed");
    const id = this.nextId("e");
    host.embeds.push({ id, child: childId, display, countsForCompletion });
    return id;
  }

  /** Promotion: same identity, a version line of its own; in its container, contain becomes embed (or item). */
  promote(id: string): { piece: PieceRecord; placeId: string; relation: "item" | "embed" } {
    const p = this.get(id);
    if (p.version !== null || !p.containedIn) throw new PlatformError(`"${p.title}" already has its own version line.`);
    const container = this.get(p.containedIn);
    container.contains = container.contains.filter((c) => c !== id);
    p.containedIn = null;
    p.version = "1.0";
    if (this.typeOf(container) === "std.composition") {
      const placeId = this.nextId("i");
      container.items.push({ id: placeId, child: id, role: "required", measure: null, conditions: [] });
      return { piece: p, placeId, relation: "item" };
    }
    const placeId = this.nextId("e");
    container.embeds.push({ id: placeId, child: id, display: "inline", countsForCompletion: false });
    return { piece: p, placeId, relation: "embed" };
  }

  /** Cohorts whose root is this piece, or whose root reaches it through items, embeds or containment. */
  cohortsFollowing(id: string): { cohort: FixtureState["cohorts"][number]; how: "root" | "inside root" }[] {
    this.get(id);
    const reaches = (from: string, seen = new Set<string>()): boolean => {
      if (from === id) return true;
      if (seen.has(from)) return false;
      seen.add(from);
      const p = this.state.pieces[from];
      if (!p) return false;
      return [...p.contains, ...p.items.map((i) => i.child), ...p.embeds.map((e) => e.child)].some((c) => reaches(c, seen));
    };
    return this.state.cohorts.filter((c) => reaches(c.root)).map((cohort) => ({ cohort, how: cohort.root === id ? "root" : "inside root" }));
  }
}
