import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { HelpTrace } from "../domain/assistance.js";
import type { ImpactReport } from "../domain/impact.js";
import type { PolicySetting, PolicyTrace } from "../domain/policy.js";
import type { AcceptanceDelegation, AcceptanceDenialReason, AcceptanceTrace, ChangeCause, ChangeClass, DelegationMode, ProposalStatus, QuizDiff } from "../domain/proposals.js";
import type { QuestionSignal } from "../domain/signals.js";
import type { ActorKind, RoleAssignment, ServiceGrant, StaffRole } from "../domain/staff.js";
import type { Academy, Delivery, Evidence, EvidenceKind, EvidenceSource, Learner, Membership, Note, PieceKind, Tenant } from "../domain/types.js";

// SQLite here, Postgres in production: the only durable state is tenants and their learners, deliveries and
// memberships, staff roles and sessions, policy, evidence, help requests, content proposals and their acceptances,
// usage signals, events and the agent audit log. Everything else (content, progress, achievements) is rebuilt on start;
// accepted content versions live in the registry's git history.
export const MIGRATIONS: { version: number; sql: string }[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE learners (id TEXT PRIMARY KEY, name TEXT NOT NULL, goal TEXT NOT NULL, locale TEXT NOT NULL);
      CREATE TABLE enrollments (
        learner_id TEXT NOT NULL REFERENCES learners(id), program_slug TEXT NOT NULL, enrolled_at TEXT NOT NULL,
        PRIMARY KEY (learner_id, program_slug));
      CREATE TABLE evidence (
        id INTEGER PRIMARY KEY AUTOINCREMENT, learner_id TEXT NOT NULL REFERENCES learners(id),
        program_slug TEXT NOT NULL, unit_slug TEXT NOT NULL, kind TEXT NOT NULL,
        passed INTEGER, score REAL, detail TEXT NOT NULL, source TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE INDEX evidence_by_learner ON evidence (learner_id, program_slug, created_at);
      CREATE TABLE check_attempts (
        id TEXT PRIMARY KEY, learner_id TEXT NOT NULL, program_slug TEXT NOT NULL, unit_slug TEXT NOT NULL,
        status TEXT NOT NULL, created_at TEXT NOT NULL, submitted_at TEXT);
      CREATE TABLE session_tokens (
        token TEXT PRIMARY KEY, learner_id TEXT NOT NULL, program_slug TEXT NOT NULL, unit_slug TEXT,
        created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
      CREATE TABLE domain_events (
        id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT NOT NULL, learner_id TEXT, payload TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE agent_actions (
        id INTEGER PRIMARY KEY AUTOINCREMENT, tool TEXT NOT NULL, learner_id TEXT, args TEXT NOT NULL,
        outcome TEXT NOT NULL, next_actions TEXT NOT NULL, duration_ms INTEGER NOT NULL, created_at TEXT NOT NULL);
    `,
  },
  {
    // The graded response of each attempt, so a card rendered again (hosts re-mount views on scroll)
    // shows what really happened instead of an empty quiz.
    version: 2,
    sql: "ALTER TABLE check_attempts ADD COLUMN result TEXT;",
  },
  {
    // The learner's notes: their own, or the tutor's once accepted. Unlike evidence they change
    // (edited, deleted), so they live apart. The anchor is content (package + step), not a program.
    version: 3,
    sql: `
      CREATE TABLE notes (
        id TEXT PRIMARY KEY, learner_id TEXT NOT NULL REFERENCES learners(id), program_slug TEXT NOT NULL,
        package TEXT, step TEXT, unit_slug TEXT, section TEXT, text TEXT NOT NULL, source TEXT NOT NULL,
        status TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
      CREATE INDEX notes_by_learner ON notes (learner_id, status, package, step);
    `,
  },
  {
    // Which version of the content evidence was produced on (package@version/activity@version) and the
    // registry commit: a later change to the content never silently rewrites what a learner did.
    version: 4,
    sql: `
      ALTER TABLE evidence ADD COLUMN content_ref TEXT;
      ALTER TABLE evidence ADD COLUMN registry_rev TEXT;
      ALTER TABLE check_attempts ADD COLUMN content_ref TEXT;
      ALTER TABLE check_attempts ADD COLUMN registry_rev TEXT;
    `,
  },
  {
    // What the learner chose in a program (the company they work for in AI Engineering). A preference that
    // changes what they see, not evidence of learning: it can change, so it lives apart from evidence.
    version: 5,
    sql: `
      CREATE TABLE program_choices (
        learner_id TEXT NOT NULL REFERENCES learners(id), program_slug TEXT NOT NULL, choice TEXT NOT NULL,
        value TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (learner_id, program_slug, choice));
    `,
  },
  {
    // Organization and Delivery: the tenants, the Deliveries that give a program to a group, the memberships each
    // tenant reports, and the layered policy. Every learner is a User of one tenant; the same human in two tenants
    // is two Users. Enrollments become memberships in one 4Geeks Delivery per program: the table stays, but
    // nothing reads it for access any more.
    version: 6,
    sql: `
      CREATE TABLE tenants (id TEXT PRIMARY KEY, name TEXT NOT NULL);
      CREATE TABLE academies (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), name TEXT NOT NULL);
      CREATE TABLE piece_kinds (
        tenant_id TEXT NOT NULL REFERENCES tenants(id), key TEXT NOT NULL, name_es TEXT NOT NULL, name_en TEXT NOT NULL,
        PRIMARY KEY (tenant_id, key));
      CREATE TABLE deliveries (
        id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), academy_id TEXT NOT NULL REFERENCES academies(id),
        root_program TEXT NOT NULL, name TEXT NOT NULL, ends_at TEXT, closed_at TEXT);
      CREATE TABLE memberships (
        delivery_id TEXT NOT NULL REFERENCES deliveries(id), user_id TEXT NOT NULL REFERENCES learners(id),
        type TEXT NOT NULL CHECK (type IN ('learner', 'staff')), role TEXT,
        status TEXT NOT NULL CHECK (status IN ('active', 'inactive', 'ended')), source TEXT NOT NULL, recorded_at TEXT NOT NULL,
        PRIMARY KEY (delivery_id, user_id));
      CREATE INDEX memberships_by_user ON memberships (user_id);
      CREATE TABLE policy_settings (
        id INTEGER PRIMARY KEY AUTOINCREMENT, point TEXT NOT NULL, layer TEXT NOT NULL, scope_kind TEXT NOT NULL,
        scope_id TEXT NOT NULL, piece_kind TEXT, scope_tenant TEXT, value TEXT NOT NULL, locked INTEGER NOT NULL, set_by TEXT NOT NULL,
        effective_from TEXT NOT NULL);
      CREATE INDEX policy_settings_by_point ON policy_settings (point, layer, scope_kind, scope_id, effective_from);
      ALTER TABLE learners ADD COLUMN tenant_id TEXT NOT NULL DEFAULT '4geeks';
      ALTER TABLE session_tokens ADD COLUMN tenant_id TEXT;
      ALTER TABLE session_tokens ADD COLUMN delivery_id TEXT;
      INSERT INTO tenants (id, name) VALUES ('4geeks', '4Geeks');
      INSERT INTO academies (id, tenant_id, name) VALUES ('4geeks-academy', '4geeks', '4Geeks Academy');
      INSERT INTO deliveries (id, tenant_id, academy_id, root_program, name)
        SELECT DISTINCT '4geeks:' || program_slug, '4geeks', '4geeks-academy', program_slug, program_slug FROM enrollments;
      INSERT INTO memberships (delivery_id, user_id, type, role, status, source, recorded_at)
        SELECT '4geeks:' || program_slug, learner_id, 'learner', NULL, 'active', 'integration', enrolled_at FROM enrollments;
    `,
  },
  {
    // Assistance: every help request a tutor makes about a piece, authorized or denied, with the trace that decided.
    // Part of the learning record, not evidence: nothing here counts for progress. The piece goes by its address
    // (program, unit, the piece's id and the content it was on) and the Delivery it was asked in.
    version: 7,
    sql: `
      CREATE TABLE help_requests (
        id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES learners(id), delivery_id TEXT NOT NULL REFERENCES deliveries(id),
        program_slug TEXT NOT NULL, unit_slug TEXT NOT NULL, piece TEXT NOT NULL, content_ref TEXT,
        kind TEXT NOT NULL, question TEXT, code TEXT, channel TEXT NOT NULL, tutor_kind TEXT NOT NULL,
        decision TEXT NOT NULL CHECK (decision IN ('authorized', 'denied')), reason TEXT, trace TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE INDEX help_requests_by_user ON help_requests (user_id, piece, created_at);
    `,
  },
  {
    // Which tutor made each agent call: its TutorKind and the credential it came with (the connector, Rigobot).
    version: 8,
    sql: `
      ALTER TABLE agent_actions ADD COLUMN tutor_kind TEXT;
      ALTER TABLE agent_actions ADD COLUMN tutor TEXT;
    `,
  },
  {
    // Content governance and the staff side it needs. Staff Users are rows of `learners` (the table of every User),
    // kept out of the web's learner picker with `listed`, like the seeded cohorts. RoleAssignments give a staff
    // session its ActingRole; a ServiceGrant lets a tenant's autonomous agent act. Proposals, their acceptances and
    // the delegations under which an agent may accept; usage signals, one row per piece, version and question.
    version: 9,
    sql: `
      ALTER TABLE learners ADD COLUMN listed INTEGER NOT NULL DEFAULT 1;
      CREATE TABLE role_assignments (
        user_id TEXT NOT NULL REFERENCES learners(id), tenant_id TEXT NOT NULL REFERENCES tenants(id), academy_id TEXT REFERENCES academies(id),
        role TEXT NOT NULL, recorded_at TEXT NOT NULL, PRIMARY KEY (user_id, role));
      CREATE TABLE staff_sessions (
        token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES learners(id), tenant_id TEXT NOT NULL REFERENCES tenants(id),
        academy_id TEXT, role TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
      CREATE TABLE service_grants (
        id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), holder TEXT NOT NULL, permissions TEXT NOT NULL,
        created_by TEXT NOT NULL REFERENCES learners(id), created_at TEXT NOT NULL, expires_at TEXT NOT NULL);
      CREATE TABLE acceptance_delegations (
        id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), name TEXT NOT NULL, scope_kind TEXT NOT NULL, scope_id TEXT NOT NULL,
        classes TEXT NOT NULL, causes TEXT NOT NULL, mode TEXT NOT NULL CHECK (mode IN ('shadow', 'active', 'paused')),
        created_by TEXT NOT NULL REFERENCES learners(id), created_at TEXT NOT NULL, mode_set_by TEXT NOT NULL, mode_set_at TEXT NOT NULL);
      CREATE TABLE content_proposals (
        id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES tenants(id), piece TEXT NOT NULL, program_slug TEXT NOT NULL, unit_slug TEXT NOT NULL,
        base_content_ref TEXT, base_rev TEXT NOT NULL, branch TEXT NOT NULL, branch_rev TEXT NOT NULL, diff TEXT NOT NULL,
        cause TEXT NOT NULL, rationale TEXT NOT NULL, suggested_class TEXT NOT NULL, minimum_class TEXT NOT NULL, confirmed_class TEXT,
        status TEXT NOT NULL CHECK (status IN ('draft', 'submitted', 'accepted', 'rejected', 'withdrawn')),
        proposer_actor TEXT NOT NULL, actor_kind TEXT NOT NULL, proposer_user TEXT NOT NULL REFERENCES learners(id), co_proposers TEXT NOT NULL,
        generator_agent TEXT, impact TEXT, shadow TEXT, decided_by TEXT, decision_note TEXT,
        created_at TEXT NOT NULL, submitted_at TEXT, decided_at TEXT);
      CREATE INDEX content_proposals_by_tenant ON content_proposals (tenant_id, status, created_at);
      CREATE TABLE content_acceptances (
        id TEXT PRIMARY KEY, proposal_id TEXT NOT NULL UNIQUE REFERENCES content_proposals(id), accepted_by TEXT NOT NULL, actor_kind TEXT NOT NULL,
        service_grant_id TEXT REFERENCES service_grants(id), delegation_id TEXT REFERENCES acceptance_delegations(id), confirmed_class TEXT NOT NULL,
        trace TEXT NOT NULL, change_note TEXT NOT NULL, rev TEXT NOT NULL, content_ref TEXT NOT NULL, tag TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE TABLE content_signals (
        tenant_id TEXT NOT NULL REFERENCES tenants(id), piece TEXT NOT NULL, content_ref TEXT NOT NULL, question_id TEXT NOT NULL,
        question_n INTEGER NOT NULL, program_slug TEXT NOT NULL, unit_slug TEXT NOT NULL, learners INTEGER NOT NULL, failed INTEGER NOT NULL,
        rate REAL NOT NULL, wrong_options TEXT NOT NULL, raised_at TEXT NOT NULL, PRIMARY KEY (tenant_id, piece, content_ref, question_id));
    `,
  },
  {
    // Every decision that uses a policy keeps its trace: refused acceptances (append-only, next to the accepted
    // ones), the mode a new delegation started in, the data use a signal was computed under, and whether impact
    // was measured. A ChangeNote is the acceptor's own text for learners, so an acceptance may have none.
    version: 10,
    sql: `
      CREATE TABLE content_acceptances_v10 (
        id TEXT PRIMARY KEY, proposal_id TEXT NOT NULL UNIQUE REFERENCES content_proposals(id), accepted_by TEXT NOT NULL, actor_kind TEXT NOT NULL,
        service_grant_id TEXT REFERENCES service_grants(id), delegation_id TEXT REFERENCES acceptance_delegations(id), confirmed_class TEXT NOT NULL,
        trace TEXT NOT NULL, change_note TEXT, rev TEXT NOT NULL, content_ref TEXT NOT NULL, tag TEXT NOT NULL, created_at TEXT NOT NULL);
      INSERT INTO content_acceptances_v10 SELECT * FROM content_acceptances;
      DROP TABLE content_acceptances;
      ALTER TABLE content_acceptances_v10 RENAME TO content_acceptances;
      CREATE TABLE content_acceptance_denials (
        id TEXT PRIMARY KEY, proposal_id TEXT NOT NULL REFERENCES content_proposals(id), tenant_id TEXT NOT NULL REFERENCES tenants(id),
        actor TEXT NOT NULL, actor_kind TEXT NOT NULL, service_grant_id TEXT REFERENCES service_grants(id), confirmed_class TEXT NOT NULL,
        reason TEXT NOT NULL, trace TEXT NOT NULL, created_at TEXT NOT NULL);
      CREATE INDEX content_acceptance_denials_by_proposal ON content_acceptance_denials (proposal_id, created_at);
      ALTER TABLE acceptance_delegations ADD COLUMN mode_trace TEXT;
      ALTER TABLE content_signals ADD COLUMN policy_trace TEXT;
      ALTER TABLE content_proposals ADD COLUMN impact_trace TEXT;
    `,
  },
  {
    // The tenant an agent call was made in (the creator's from their staff session, a tutor's from its learner), so
    // the studio's feed follows its own tenant's calls. Calls logged before keep null.
    version: 11,
    sql: `
      ALTER TABLE agent_actions ADD COLUMN tenant_id TEXT;
      CREATE INDEX agent_actions_by_tenant ON agent_actions (tenant_id, id);
    `,
  },
];

/** The Delivery a tenant gives a program in when it reports a learner without naming one (4Geeks: one per program). */
export function defaultDeliveryId(tenantId: string, programSlug: string): string {
  return `${tenantId}:${programSlug}`;
}

/** A membership with the Delivery it is in. */
export interface MembershipInDelivery extends Membership {
  delivery: Delivery;
}

/** The content version a write is stamped with; empty for content that doesn't come from the registry. */
export interface ContentStamp {
  content_ref?: string;
  registry_rev?: string;
}

export interface NewEvidence {
  learner_id: string;
  program_slug: string;
  unit_slug: string;
  kind: EvidenceKind;
  passed?: boolean | null;
  score?: number | null;
  detail?: Record<string, unknown>;
  source: EvidenceSource;
  created_at?: string;
  content_ref?: string;
  registry_rev?: string;
}

export interface CheckAttempt {
  id: string;
  learner_id: string;
  program_slug: string;
  unit_slug: string;
  status: "open" | "submitted";
  created_at: string;
  submitted_at: string | null;
  /** The content version it was opened on (its questions are what the learner answers). */
  content_ref?: string | null;
}

export interface SessionToken {
  token: string;
  learner_id: string;
  program_slug: string;
  unit_slug: string | null;
  /** Null only on tokens issued before tenants existed: they are resolved again on use. */
  tenant_id: string | null;
  delivery_id: string | null;
  expires_at: string;
}

export interface DomainEvent {
  id: number;
  type: string;
  learner_id: string | null;
  payload: Record<string, unknown>;
  created_at: string;
}

export interface AgentAction {
  id: number;
  tool: string;
  learner_id: string | null;
  args: Record<string, unknown>;
  outcome: string;
  next_actions: unknown[];
  duration_ms: number;
  /** The caller's TutorKind and credential; null on calls logged before they were recorded. */
  tutor_kind: string | null;
  tutor: string | null;
  /** The tenant the call was made in; null on calls logged before it was recorded, or with no session. */
  tenant_id: string | null;
  created_at: string;
}

/** One help request as recorded: what was asked, by which tutor, through which channel, and what was decided. */
export interface HelpRequestRecord {
  id: string;
  user_id: string;
  delivery_id: string;
  program_slug: string;
  unit_slug: string;
  /** The piece's id (never a version) and the content it was on. */
  piece: string;
  content_ref: string | null;
  kind: string;
  question: string | null;
  code: string | null;
  channel: string;
  tutor_kind: string;
  decision: "authorized" | "denied";
  reason: string | null;
  /** What decided: the AIPolicy's trace and, for revealed material, the reveal condition then. */
  trace: HelpTrace;
  created_at: string;
}

/** A staff session (scope `staff`): one User of one tenant acting with one role, until it expires. */
export interface StaffSession {
  token: string;
  user_id: string;
  tenant_id: string;
  academy_id: string | null;
  role: StaffRole;
  expires_at: string;
}

/** A proposal as recorded: where it points, what it changes, who proposed it and how far it went. */
export interface ProposalRecord {
  id: string;
  tenant_id: string;
  piece: string;
  program_slug: string;
  unit_slug: string;
  /** The version it was made on, and the registry commit and branch that hold it. */
  base_content_ref: string | null;
  base_rev: string;
  branch: string;
  branch_rev: string;
  diff: QuizDiff;
  cause: ChangeCause;
  rationale: string;
  suggested_class: ChangeClass;
  minimum_class: ChangeClass;
  confirmed_class: ChangeClass | null;
  status: ProposalStatus;
  /** Who sent it (the agent, or the person) and as what; the person behind it and whoever edited it since. */
  proposer_actor: string;
  actor_kind: ActorKind;
  proposer_user: string;
  co_proposers: string[];
  generator_agent: string | null;
  impact: ImpactReport | null;
  /** Whether impact could be measured (assessment.impactMeasurement), with its trace; null until it is sent. */
  impact_trace: PolicyTrace | null;
  /** What a delegation in shadow would have done. */
  shadow: { delegation: string; would_accept: boolean; trace: AcceptanceTrace } | null;
  decided_by: string | null;
  decision_note: string | null;
  created_at: string;
  submitted_at: string | null;
  decided_at: string | null;
}

/** Who or what accepted a proposal, under which delegation and policy, and the version it gave. */
export interface AcceptanceRecord {
  id: string;
  proposal_id: string;
  accepted_by: string;
  actor_kind: ActorKind;
  service_grant_id: string | null;
  delegation_id: string | null;
  confirmed_class: ChangeClass;
  trace: AcceptanceTrace;
  /** The acceptor's own note for learners; null when they wrote none (never the proposer's rationale). */
  change_note: string | null;
  rev: string;
  content_ref: string;
  tag: string;
  created_at: string;
}

/** A refused acceptance, with the trace of the decision (append-only, next to the accepted ones). */
export interface AcceptanceDenialRecord {
  id: string;
  proposal_id: string;
  tenant_id: string;
  actor: string;
  actor_kind: ActorKind;
  service_grant_id: string | null;
  confirmed_class: ChangeClass;
  reason: AcceptanceDenialReason;
  trace: AcceptanceTrace;
  created_at: string;
}

/** A usage signal as Content keeps it: a tenant's question on one piece and version, with aggregates only. */
export interface SignalRecord extends QuestionSignal {
  tenant_id: string;
  piece: string;
  program_slug: string;
  unit_slug: string;
  raised_at: string;
  /** The trace of `content.signalDataUse` it was computed under. */
  policy_trace: PolicyTrace | null;
}

type Row = Record<string, unknown>;

export class Store {
  readonly db: DatabaseSync;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    // busy_timeout: in bench runs the stdio server and the card host write to the same file.
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    this.migrate();
  }

  /** Idempotent: safe to run on every start, which is what makes redeploys a non-event. */
  private migrate(): void {
    this.db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
    const applied = new Set(this.db.prepare("SELECT version FROM schema_migrations").all().map((r) => Number(r.version)));
    for (const m of MIGRATIONS) {
      if (applied.has(m.version)) continue;
      this.db.exec("BEGIN");
      this.db.exec(m.sql);
      this.db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(m.version, now());
      this.db.exec("COMMIT");
    }
  }

  // Tenants ------------------------------------------------------------------------------------

  upsertTenant(t: Tenant): void {
    this.db.prepare("INSERT INTO tenants (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name").run(t.id, t.name);
  }

  getTenant(id: string): Tenant | undefined {
    const row = this.db.prepare("SELECT id, name FROM tenants WHERE id = ?").get(id);
    return row ? (row as unknown as Tenant) : undefined;
  }

  tenants(): Tenant[] {
    return this.db.prepare("SELECT id, name FROM tenants ORDER BY rowid").all() as unknown as Tenant[];
  }

  upsertAcademy(a: Academy): void {
    this.db.prepare("INSERT INTO academies (id, tenant_id, name) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name").run(a.id, a.tenant_id, a.name);
  }

  academies(tenantId: string): Academy[] {
    return this.db.prepare("SELECT id, tenant_id, name FROM academies WHERE tenant_id = ? ORDER BY rowid").all(tenantId) as unknown as Academy[];
  }

  upsertPieceKind(k: PieceKind): void {
    this.db
      .prepare(
        "INSERT INTO piece_kinds (tenant_id, key, name_es, name_en) VALUES (?, ?, ?, ?) " +
          "ON CONFLICT(tenant_id, key) DO UPDATE SET name_es = excluded.name_es, name_en = excluded.name_en",
      )
      .run(k.tenant_id, k.key, k.name_es, k.name_en);
  }

  pieceKinds(tenantId: string): PieceKind[] {
    return this.db.prepare("SELECT tenant_id, key, name_es, name_en FROM piece_kinds WHERE tenant_id = ? ORDER BY key").all(tenantId) as unknown as PieceKind[];
  }

  // Learners (each one a User of one tenant) ---------------------------------------------------

  /**
   * Without a tenant, a learner is 4Geeks' (what every learner was before tenants). A User never changes tenant.
   * `listed: false` keeps a User out of the web's learner picker (staff, the seeded cohorts).
   */
  upsertLearner(learner: Omit<Learner, "tenant_id"> & { tenant_id?: string; listed?: boolean }): void {
    this.db
      .prepare(
        "INSERT INTO learners (id, name, goal, locale, tenant_id, listed) VALUES (?, ?, ?, ?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET name = excluded.name, goal = excluded.goal, locale = excluded.locale, listed = COALESCE(?, listed)",
      )
      // An existing User's `listed` changes only when the caller says so: leaving it out never lists them again.
      .run(learner.id, learner.name, learner.goal, learner.locale, learner.tenant_id ?? "4geeks", learner.listed === false ? 0 : 1, learner.listed === undefined ? null : learner.listed ? 1 : 0);
  }

  getLearner(id: string): Learner | undefined {
    const row = this.db.prepare("SELECT id, name, goal, locale, tenant_id FROM learners WHERE id = ?").get(id);
    return row ? (row as unknown as Learner) : undefined;
  }

  /** Every listed learner (the web's picker), or a tenant's. */
  listAllLearners(tenantId?: string): Learner[] {
    const where = tenantId ? " WHERE listed = 1 AND tenant_id = ?" : " WHERE listed = 1";
    return this.db.prepare(`SELECT id, name, goal, locale, tenant_id FROM learners${where} ORDER BY name`).all(...(tenantId ? [tenantId] : [])) as unknown as Learner[];
  }

  /** The learners with a membership in a Delivery of this program. */
  listLearners(programSlug: string): Learner[] {
    return this.db
      .prepare(
        "SELECT DISTINCT l.id, l.name, l.goal, l.locale, l.tenant_id FROM learners l JOIN memberships m ON m.user_id = l.id " +
          "JOIN deliveries d ON d.id = m.delivery_id WHERE d.root_program = ? AND m.type = 'learner' ORDER BY l.name",
      )
      .all(programSlug) as unknown as Learner[];
  }

  // Deliveries and memberships -----------------------------------------------------------------

  upsertDelivery(d: Omit<Delivery, "ends_at" | "closed_at"> & Partial<Pick<Delivery, "ends_at" | "closed_at">>): void {
    this.db
      .prepare(
        "INSERT INTO deliveries (id, tenant_id, academy_id, root_program, name, ends_at, closed_at) VALUES (?, ?, ?, ?, ?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET name = excluded.name, ends_at = excluded.ends_at, closed_at = excluded.closed_at",
      )
      .run(d.id, d.tenant_id, d.academy_id, d.root_program, d.name, d.ends_at ?? null, d.closed_at ?? null);
  }

  getDelivery(id: string): Delivery | undefined {
    const row = this.db.prepare("SELECT id, tenant_id, academy_id, root_program, name, ends_at, closed_at FROM deliveries WHERE id = ?").get(id);
    return row ? (row as unknown as Delivery) : undefined;
  }

  /** A tenant's Deliveries. */
  deliveries(tenantId: string): Delivery[] {
    return this.db
      .prepare("SELECT id, tenant_id, academy_id, root_program, name, ends_at, closed_at FROM deliveries WHERE tenant_id = ? ORDER BY id")
      .all(tenantId) as unknown as Delivery[];
  }

  /** The Users with a learner membership in a Delivery. */
  learnersIn(deliveryId: string): string[] {
    return this.db
      .prepare("SELECT user_id FROM memberships WHERE delivery_id = ? AND type = 'learner' ORDER BY user_id")
      .all(deliveryId)
      .map((r) => String(r.user_id));
  }

  /** What the tenant reports about one person in one Delivery. The copy keeps its latest report; LearnPack never decides it. */
  recordMembership(m: Omit<Membership, "recorded_at" | "role"> & { role?: string | null; recorded_at?: string }): void {
    this.db
      .prepare(
        "INSERT INTO memberships (delivery_id, user_id, type, role, status, source, recorded_at) VALUES (?, ?, ?, ?, ?, ?, ?) " +
          "ON CONFLICT(delivery_id, user_id) DO UPDATE SET type = excluded.type, role = excluded.role, status = excluded.status, " +
          "source = excluded.source, recorded_at = excluded.recorded_at",
      )
      .run(m.delivery_id, m.user_id, m.type, m.role ?? null, m.status, m.source, m.recorded_at ?? now());
  }

  /** Every membership of a User, each with its Delivery, by program (what enrollments listed) and then oldest first. */
  memberships(userId: string): MembershipInDelivery[] {
    return this.db
      .prepare(
        "SELECT m.delivery_id, m.user_id, m.type, m.role, m.status, m.source, m.recorded_at, " +
          "d.tenant_id, d.academy_id, d.root_program, d.name, d.ends_at, d.closed_at " +
          "FROM memberships m JOIN deliveries d ON d.id = m.delivery_id WHERE m.user_id = ? ORDER BY d.root_program, m.recorded_at, d.id",
      )
      .all(userId)
      .map((r) => ({
        delivery_id: String(r.delivery_id),
        user_id: String(r.user_id),
        type: r.type as Membership["type"],
        role: r.role === null ? null : String(r.role),
        status: r.status as Membership["status"],
        source: String(r.source),
        recorded_at: String(r.recorded_at),
        delivery: {
          id: String(r.delivery_id),
          tenant_id: String(r.tenant_id),
          academy_id: String(r.academy_id),
          root_program: String(r.root_program),
          name: String(r.name),
          ends_at: r.ends_at === null ? null : String(r.ends_at),
          closed_at: r.closed_at === null ? null : String(r.closed_at),
        },
      }));
  }

  /**
   * What a tenant's system reports when it gives a learner a program without naming a Delivery: an active learner
   * membership in the tenant's Delivery of that program (4Geeks has one per program), opened on first use in the
   * tenant's first academy. Reporting it again changes nothing.
   */
  enroll(learnerId: string, programSlug: string, at = now()): void {
    const learner = this.getLearner(learnerId);
    if (!learner) throw new Error(`Unknown learner "${learnerId}"`);
    const id = defaultDeliveryId(learner.tenant_id, programSlug);
    if (!this.getDelivery(id)) {
      const academy = this.academies(learner.tenant_id)[0];
      if (!academy) throw new Error(`Tenant "${learner.tenant_id}" has no academy to give "${programSlug}" in`);
      this.upsertDelivery({ id, tenant_id: learner.tenant_id, academy_id: academy.id, root_program: programSlug, name: programSlug });
    }
    if (this.memberships(learnerId).some((m) => m.delivery_id === id)) return;
    this.recordMembership({ delivery_id: id, user_id: learnerId, type: "learner", status: "active", source: "integration", recorded_at: at });
  }

  // Policy -------------------------------------------------------------------------------------

  /** Append-only: a change is a new setting, effective from its date; nothing is overwritten or deleted. */
  addPolicySetting(s: Omit<PolicySetting, "id">): PolicySetting {
    const result = this.db
      .prepare("INSERT INTO policy_settings (point, layer, scope_kind, scope_id, piece_kind, scope_tenant, value, locked, set_by, effective_from) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(s.point, s.layer, s.scope.kind, s.scope.id, s.scope.pieceKind ?? null, s.scope.tenant ?? null, JSON.stringify(s.value), s.locked ? 1 : 0, s.set_by, s.effective_from);
    return { ...s, id: Number(result.lastInsertRowid) };
  }

  /** Every setting of a point, in every layer and at every date: resolving picks the one that holds. */
  policySettings(point: string): PolicySetting[] {
    return this.db
      .prepare("SELECT * FROM policy_settings WHERE point = ? ORDER BY id")
      .all(point)
      .map((r) => ({
        id: Number(r.id),
        point: String(r.point),
        layer: r.layer as PolicySetting["layer"],
        scope: {
          kind: r.scope_kind as PolicySetting["scope"]["kind"],
          id: String(r.scope_id),
          ...(r.piece_kind === null ? {} : { pieceKind: String(r.piece_kind) }),
          ...(r.scope_tenant === null ? {} : { tenant: String(r.scope_tenant) }),
        },
        value: JSON.parse(String(r.value)),
        locked: Number(r.locked) === 1,
        set_by: String(r.set_by),
        effective_from: String(r.effective_from),
      }));
  }

  choose(learnerId: string, programSlug: string, choice: string, value: string, at = now()): void {
    this.db
      .prepare(
        "INSERT INTO program_choices (learner_id, program_slug, choice, value, updated_at) VALUES (?, ?, ?, ?, ?) " +
          "ON CONFLICT (learner_id, program_slug, choice) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
      )
      .run(learnerId, programSlug, choice, value, at);
  }

  choices(learnerId: string, programSlug: string): Record<string, string> {
    const rows = this.db.prepare("SELECT choice, value FROM program_choices WHERE learner_id = ? AND program_slug = ?").all(learnerId, programSlug);
    return Object.fromEntries(rows.map((r) => [String(r.choice), String(r.value)]));
  }

  // Evidence -----------------------------------------------------------------------------------

  addEvidence(e: NewEvidence): Evidence {
    const createdAt = e.created_at ?? now();
    const passed = e.passed === undefined || e.passed === null ? null : e.passed ? 1 : 0;
    const result = this.db
      .prepare(
        "INSERT INTO evidence (learner_id, program_slug, unit_slug, kind, passed, score, detail, source, created_at, content_ref, registry_rev) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(e.learner_id, e.program_slug, e.unit_slug, e.kind, passed, e.score ?? null, JSON.stringify(e.detail ?? {}), e.source, createdAt, e.content_ref ?? null, e.registry_rev ?? null);
    return {
      id: Number(result.lastInsertRowid),
      learner_id: e.learner_id,
      unit_slug: e.unit_slug,
      kind: e.kind,
      passed: passed === null ? null : passed === 1,
      score: e.score ?? null,
      detail: e.detail ?? {},
      source: e.source,
      created_at: createdAt,
      ...(e.content_ref ? { content_ref: e.content_ref } : {}),
      ...(e.registry_rev ? { registry_rev: e.registry_rev } : {}),
    };
  }

  evidence(learnerId: string, programSlug: string): Evidence[] {
    return this.db
      .prepare("SELECT * FROM evidence WHERE learner_id = ? AND program_slug = ? ORDER BY created_at, id")
      .all(learnerId, programSlug)
      .map(toEvidence);
  }

  // Notes --------------------------------------------------------------------------------------

  addNote(n: Note): Note {
    this.db
      .prepare("INSERT INTO notes (id, learner_id, program_slug, package, step, unit_slug, section, text, source, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(n.id, n.learner_id, n.program_slug, n.package, n.step, n.unit_slug, n.section, n.text, n.source, n.status, n.created_at, n.updated_at);
    return n;
  }

  getNote(id: string): Note | undefined {
    const row = this.db.prepare("SELECT * FROM notes WHERE id = ?").get(id);
    return row ? (row as unknown as Note) : undefined;
  }

  updateNote(id: string, change: { text?: string; status?: Note["status"] }, at: string): void {
    const note = this.getNote(id);
    if (!note) return;
    this.db.prepare("UPDATE notes SET text = ?, status = ?, updated_at = ? WHERE id = ?").run(change.text ?? note.text, change.status ?? note.status, at, id);
  }

  deleteNote(id: string): void {
    this.db.prepare("DELETE FROM notes WHERE id = ?").run(id);
  }

  /** Newest first. `step: null` asks for the notes about a whole program. */
  notes(learnerId: string, filter: { status?: Note["status"]; package?: string; step?: string | null } = {}): Note[] {
    const where = ["learner_id = ?"];
    const args: string[] = [learnerId];
    const eq = (column: string, value: string) => {
      where.push(`${column} = ?`);
      args.push(value);
    };
    if (filter.status) eq("status", filter.status);
    if (filter.package) eq("package", filter.package);
    if (filter.step === null) where.push("step IS NULL");
    else if (filter.step !== undefined) eq("step", filter.step);
    return this.db.prepare(`SELECT * FROM notes WHERE ${where.join(" AND ")} ORDER BY created_at DESC, rowid DESC`).all(...args) as unknown as Note[];
  }

  // Help requests (Assistance) ----------------------------------------------------------------

  addHelpRequest(r: HelpRequestRecord): HelpRequestRecord {
    this.db
      .prepare(
        "INSERT INTO help_requests (id, user_id, delivery_id, program_slug, unit_slug, piece, content_ref, kind, question, code, channel, tutor_kind, decision, reason, trace, created_at) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(r.id, r.user_id, r.delivery_id, r.program_slug, r.unit_slug, r.piece, r.content_ref, r.kind, r.question, r.code, r.channel, r.tutor_kind, r.decision, r.reason, JSON.stringify(r.trace), r.created_at);
    return r;
  }

  /** A User's help requests, newest first. */
  helpRequests(userId: string): HelpRequestRecord[] {
    return this.db
      .prepare("SELECT * FROM help_requests WHERE user_id = ? ORDER BY created_at DESC, rowid DESC")
      .all(userId)
      .map((r) => ({ ...(r as unknown as HelpRequestRecord), trace: JSON.parse(String(r.trace)) as HelpTrace }));
  }

  // Check attempts -----------------------------------------------------------------------------

  openAttempt(a: Omit<CheckAttempt, "status" | "created_at" | "submitted_at">, stamp: ContentStamp = {}): CheckAttempt {
    const attempt: CheckAttempt = { ...a, status: "open", created_at: now(), submitted_at: null };
    this.db
      .prepare("INSERT INTO check_attempts (id, learner_id, program_slug, unit_slug, status, created_at, content_ref, registry_rev) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(attempt.id, attempt.learner_id, attempt.program_slug, attempt.unit_slug, attempt.status, attempt.created_at, stamp.content_ref ?? null, stamp.registry_rev ?? null);
    return attempt;
  }

  getAttempt(id: string): CheckAttempt | undefined {
    const row = this.db.prepare("SELECT id, learner_id, program_slug, unit_slug, status, created_at, submitted_at, content_ref FROM check_attempts WHERE id = ?").get(id);
    return row ? (row as unknown as CheckAttempt) : undefined;
  }

  saveAttemptResult(id: string, result: Record<string, unknown>): void {
    this.db.prepare("UPDATE check_attempts SET result = ? WHERE id = ?").run(JSON.stringify(result), id);
  }

  attemptResult(id: string): Record<string, unknown> | undefined {
    const row = this.db.prepare("SELECT result FROM check_attempts WHERE id = ?").get(id);
    return row?.result ? JSON.parse(String(row.result)) : undefined;
  }

  closeAttempt(id: string): void {
    this.db.prepare("UPDATE check_attempts SET status = 'submitted', submitted_at = ? WHERE id = ?").run(now(), id);
  }

  // Session tokens (the "Continue with your tutor" button) ------------------------------------

  saveToken(t: SessionToken): void {
    this.db
      .prepare("INSERT INTO session_tokens (token, learner_id, program_slug, unit_slug, tenant_id, delivery_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(t.token, t.learner_id, t.program_slug, t.unit_slug, t.tenant_id, t.delivery_id, now(), t.expires_at);
  }

  getToken(token: string): SessionToken | undefined {
    const row = this.db
      .prepare("SELECT token, learner_id, program_slug, unit_slug, tenant_id, delivery_id, expires_at FROM session_tokens WHERE token = ?")
      .get(token);
    return row ? (row as unknown as SessionToken) : undefined;
  }

  // Staff: role assignments, staff sessions, service grants ------------------------------------

  /** A role at the tenant or in one of its academies. Reporting it again changes nothing. */
  assignRole(a: RoleAssignment, at = now()): void {
    this.db
      .prepare("INSERT INTO role_assignments (user_id, tenant_id, academy_id, role, recorded_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id, role) DO NOTHING")
      .run(a.user_id, a.tenant_id, a.academy_id, a.role, at);
  }

  roleAssignments(userId: string): RoleAssignment[] {
    return this.db.prepare("SELECT user_id, tenant_id, academy_id, role FROM role_assignments WHERE user_id = ? ORDER BY rowid").all(userId) as unknown as RoleAssignment[];
  }

  /** Every role assignment in a tenant. */
  tenantRoles(tenantId: string): RoleAssignment[] {
    return this.db.prepare("SELECT user_id, tenant_id, academy_id, role FROM role_assignments WHERE tenant_id = ? ORDER BY user_id, rowid").all(tenantId) as unknown as RoleAssignment[];
  }

  saveStaffSession(s: StaffSession): void {
    this.db
      .prepare("INSERT INTO staff_sessions (token, user_id, tenant_id, academy_id, role, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(s.token, s.user_id, s.tenant_id, s.academy_id, s.role, now(), s.expires_at);
  }

  getStaffSession(token: string): StaffSession | undefined {
    const row = this.db.prepare("SELECT token, user_id, tenant_id, academy_id, role, expires_at FROM staff_sessions WHERE token = ?").get(token);
    return row ? (row as unknown as StaffSession) : undefined;
  }

  addServiceGrant(g: ServiceGrant): ServiceGrant {
    this.db
      .prepare("INSERT INTO service_grants (id, tenant_id, holder, permissions, created_by, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(g.id, g.tenant_id, g.holder, JSON.stringify(g.permissions), g.created_by, g.created_at, g.expires_at);
    return g;
  }

  serviceGrants(tenantId: string): ServiceGrant[] {
    return this.db.prepare("SELECT * FROM service_grants WHERE tenant_id = ? ORDER BY created_at, rowid").all(tenantId).map(toServiceGrant);
  }

  getServiceGrant(id: string): ServiceGrant | undefined {
    const row = this.db.prepare("SELECT * FROM service_grants WHERE id = ?").get(id);
    return row ? toServiceGrant(row) : undefined;
  }

  // Content governance -------------------------------------------------------------------------

  addDelegation(d: AcceptanceDelegation): AcceptanceDelegation {
    this.db
      .prepare(
        "INSERT INTO acceptance_delegations (id, tenant_id, name, scope_kind, scope_id, classes, causes, mode, created_by, created_at, mode_set_by, mode_set_at, mode_trace) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(
        d.id,
        d.tenant_id,
        d.name,
        d.scope.kind,
        d.scope.id,
        JSON.stringify(d.classes),
        JSON.stringify(d.causes),
        d.mode,
        d.created_by,
        d.created_at,
        d.created_by,
        d.created_at,
        d.mode_trace ? JSON.stringify(d.mode_trace) : null,
      );
    return d;
  }

  setDelegationMode(id: string, mode: DelegationMode, by: string, at: string): void {
    this.db.prepare("UPDATE acceptance_delegations SET mode = ?, mode_set_by = ?, mode_set_at = ? WHERE id = ?").run(mode, by, at, id);
  }

  delegations(tenantId: string): AcceptanceDelegation[] {
    return this.db.prepare("SELECT * FROM acceptance_delegations WHERE tenant_id = ? ORDER BY created_at, rowid").all(tenantId).map(toDelegation);
  }

  getDelegation(id: string): AcceptanceDelegation | undefined {
    const row = this.db.prepare("SELECT * FROM acceptance_delegations WHERE id = ?").get(id);
    return row ? toDelegation(row) : undefined;
  }

  addProposal(p: ProposalRecord): ProposalRecord {
    const columns = Object.keys(p) as (keyof ProposalRecord)[];
    const json = new Set<keyof ProposalRecord>(["diff", "co_proposers", "impact", "impact_trace", "shadow"]);
    this.db
      .prepare(`INSERT INTO content_proposals (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
      .run(...columns.map((c) => (json.has(c) ? (p[c] === null ? null : JSON.stringify(p[c])) : (p[c] as string | null))));
    return p;
  }

  /** A proposal's status and what came with it (submitted: impact, shadow; decided: who, why, when). */
  updateProposal(
    id: string,
    change: Partial<Pick<ProposalRecord, "status" | "confirmed_class" | "impact" | "impact_trace" | "shadow" | "decided_by" | "decision_note" | "submitted_at" | "decided_at">>,
  ): void {
    const current = this.getProposal(id);
    if (!current) return;
    const p = { ...current, ...change };
    const json = (v: unknown) => (v ? JSON.stringify(v) : null);
    this.db
      .prepare("UPDATE content_proposals SET status = ?, confirmed_class = ?, impact = ?, impact_trace = ?, shadow = ?, decided_by = ?, decision_note = ?, submitted_at = ?, decided_at = ? WHERE id = ?")
      .run(p.status, p.confirmed_class, json(p.impact), json(p.impact_trace), json(p.shadow), p.decided_by, p.decision_note, p.submitted_at, p.decided_at, id);
  }

  getProposal(id: string): ProposalRecord | undefined {
    const row = this.db.prepare("SELECT * FROM content_proposals WHERE id = ?").get(id);
    return row ? toProposal(row) : undefined;
  }

  /** A tenant's proposals, newest first. */
  proposals(tenantId: string): ProposalRecord[] {
    return this.db.prepare("SELECT * FROM content_proposals WHERE tenant_id = ? ORDER BY created_at DESC, rowid DESC").all(tenantId).map(toProposal);
  }

  addAcceptance(a: AcceptanceRecord): AcceptanceRecord {
    this.db
      .prepare(
        "INSERT INTO content_acceptances (id, proposal_id, accepted_by, actor_kind, service_grant_id, delegation_id, confirmed_class, trace, change_note, rev, content_ref, tag, created_at) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(a.id, a.proposal_id, a.accepted_by, a.actor_kind, a.service_grant_id, a.delegation_id, a.confirmed_class, JSON.stringify(a.trace), a.change_note, a.rev, a.content_ref, a.tag, a.created_at);
    return a;
  }

  addAcceptanceDenial(d: AcceptanceDenialRecord): AcceptanceDenialRecord {
    this.db
      .prepare(
        "INSERT INTO content_acceptance_denials (id, proposal_id, tenant_id, actor, actor_kind, service_grant_id, confirmed_class, reason, trace, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .run(d.id, d.proposal_id, d.tenant_id, d.actor, d.actor_kind, d.service_grant_id, d.confirmed_class, d.reason, JSON.stringify(d.trace), d.created_at);
    return d;
  }

  /** A proposal's refused acceptances, oldest first. */
  acceptanceDenials(proposalId: string): AcceptanceDenialRecord[] {
    return this.db
      .prepare("SELECT * FROM content_acceptance_denials WHERE proposal_id = ? ORDER BY created_at, rowid")
      .all(proposalId)
      .map((r) => ({ ...(r as unknown as AcceptanceDenialRecord), service_grant_id: r.service_grant_id === null ? null : String(r.service_grant_id), trace: JSON.parse(String(r.trace)) as AcceptanceTrace }));
  }

  /** Several writes that stand or fall together. */
  transaction<T>(write: () => T): T {
    this.db.exec("BEGIN");
    try {
      const result = write();
      this.db.exec("COMMIT");
      return result;
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw err;
    }
  }

  acceptanceOf(proposalId: string): AcceptanceRecord | undefined {
    const row = this.db.prepare("SELECT * FROM content_acceptances WHERE proposal_id = ?").get(proposalId);
    return row ? { ...(row as unknown as AcceptanceRecord), trace: JSON.parse(String(row.trace)) as AcceptanceTrace } : undefined;
  }

  /** One signal per tenant, piece, version and question: raising it again replaces its figures. */
  upsertSignal(s: SignalRecord): void {
    this.db
      .prepare(
        "INSERT INTO content_signals (tenant_id, piece, content_ref, question_id, question_n, program_slug, unit_slug, learners, failed, rate, wrong_options, raised_at, policy_trace) " +
          "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (tenant_id, piece, content_ref, question_id) DO UPDATE SET " +
          "question_n = excluded.question_n, program_slug = excluded.program_slug, unit_slug = excluded.unit_slug, learners = excluded.learners, " +
          "failed = excluded.failed, rate = excluded.rate, wrong_options = excluded.wrong_options, raised_at = excluded.raised_at, policy_trace = excluded.policy_trace",
      )
      .run(
        s.tenant_id,
        s.piece,
        s.content_ref,
        s.question_id,
        s.question_n,
        s.program_slug,
        s.unit_slug,
        s.learners,
        s.failed,
        s.rate,
        JSON.stringify(s.wrong_options),
        s.raised_at,
        s.policy_trace ? JSON.stringify(s.policy_trace) : null,
      );
  }

  deleteSignal(tenantId: string, piece: string, contentRef: string, questionId: string): void {
    this.db.prepare("DELETE FROM content_signals WHERE tenant_id = ? AND piece = ? AND content_ref = ? AND question_id = ?").run(tenantId, piece, contentRef, questionId);
  }

  /** A tenant's signals, the strongest first. */
  signals(tenantId: string): SignalRecord[] {
    return this.db
      .prepare("SELECT * FROM content_signals WHERE tenant_id = ? ORDER BY rate DESC, piece, content_ref, question_n")
      .all(tenantId)
      .map((r) => ({
        tenant_id: String(r.tenant_id),
        piece: String(r.piece),
        content_ref: String(r.content_ref),
        question_id: String(r.question_id),
        question_n: Number(r.question_n),
        program_slug: String(r.program_slug),
        unit_slug: String(r.unit_slug),
        learners: Number(r.learners),
        failed: Number(r.failed),
        rate: Number(r.rate),
        wrong_options: JSON.parse(String(r.wrong_options)) as Record<string, number>,
        raised_at: String(r.raised_at),
        policy_trace: r.policy_trace ? (JSON.parse(String(r.policy_trace)) as PolicyTrace) : null,
      }));
  }

  // Domain events and agent audit log ---------------------------------------------------------

  addEvent(type: string, learnerId: string | null, payload: Record<string, unknown>): DomainEvent {
    const createdAt = now();
    const result = this.db
      .prepare("INSERT INTO domain_events (type, learner_id, payload, created_at) VALUES (?, ?, ?, ?)")
      .run(type, learnerId, JSON.stringify(payload), createdAt);
    return { id: Number(result.lastInsertRowid), type, learner_id: learnerId, payload, created_at: createdAt };
  }

  events(limit = 50): DomainEvent[] {
    return this.db
      .prepare("SELECT * FROM domain_events ORDER BY id DESC LIMIT ?")
      .all(limit)
      .map((r) => ({ ...(r as Row), payload: JSON.parse(String(r.payload)) }) as DomainEvent);
  }

  addAgentAction(a: Omit<AgentAction, "id" | "created_at" | "tenant_id"> & { tenant_id?: string | null }): AgentAction {
    const createdAt = now();
    const tenantId = a.tenant_id ?? null;
    const result = this.db
      .prepare("INSERT INTO agent_actions (tool, learner_id, args, outcome, next_actions, duration_ms, tutor_kind, tutor, tenant_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(a.tool, a.learner_id, JSON.stringify(a.args), a.outcome, JSON.stringify(a.next_actions), a.duration_ms, a.tutor_kind, a.tutor, tenantId, createdAt);
    return { ...a, tenant_id: tenantId, id: Number(result.lastInsertRowid), created_at: createdAt };
  }

  agentActions(limit = 50): AgentAction[] {
    return this.db
      .prepare("SELECT * FROM agent_actions ORDER BY id DESC LIMIT ?")
      .all(limit)
      .map(toAgentAction);
  }

  /** A tenant's staff-side agent calls (no learner in them), newest first: what the studio's feed replays. */
  staffAgentActions(tenantId: string, limit = 15): AgentAction[] {
    return this.db
      .prepare("SELECT * FROM agent_actions WHERE tenant_id = ? AND learner_id IS NULL ORDER BY id DESC LIMIT ?")
      .all(tenantId, limit)
      .map(toAgentAction);
  }

  /** A tenant's content events (no learner in them, the tenant in their payload), newest first. */
  tenantEvents(tenantId: string, limit = 15): DomainEvent[] {
    return this.db
      .prepare("SELECT * FROM domain_events WHERE learner_id IS NULL AND json_extract(payload, '$.tenant_id') = ? ORDER BY id DESC LIMIT ?")
      .all(tenantId, limit)
      .map((r) => ({ ...(r as Row), payload: JSON.parse(String(r.payload)) }) as DomainEvent);
  }
}

function toAgentAction(r: Row): AgentAction {
  return { ...(r as Row), tenant_id: r.tenant_id === undefined || r.tenant_id === null ? null : String(r.tenant_id), args: JSON.parse(String(r.args)), next_actions: JSON.parse(String(r.next_actions)) } as AgentAction;
}

function toServiceGrant(r: Row): ServiceGrant {
  return {
    id: String(r.id),
    tenant_id: String(r.tenant_id),
    holder: String(r.holder),
    permissions: JSON.parse(String(r.permissions)),
    created_by: String(r.created_by),
    created_at: String(r.created_at),
    expires_at: String(r.expires_at),
  };
}

function toDelegation(r: Row): AcceptanceDelegation {
  return {
    id: String(r.id),
    tenant_id: String(r.tenant_id),
    name: String(r.name),
    scope: { kind: r.scope_kind as AcceptanceDelegation["scope"]["kind"], id: String(r.scope_id) },
    classes: JSON.parse(String(r.classes)),
    causes: JSON.parse(String(r.causes)),
    mode: r.mode as DelegationMode,
    created_by: String(r.created_by),
    created_at: String(r.created_at),
    mode_trace: r.mode_trace ? (JSON.parse(String(r.mode_trace)) as PolicyTrace) : null,
  };
}

function toProposal(r: Row): ProposalRecord {
  const opt = (v: unknown) => (v === null || v === undefined ? null : String(v));
  return {
    id: String(r.id),
    tenant_id: String(r.tenant_id),
    piece: String(r.piece),
    program_slug: String(r.program_slug),
    unit_slug: String(r.unit_slug),
    base_content_ref: opt(r.base_content_ref),
    base_rev: String(r.base_rev),
    branch: String(r.branch),
    branch_rev: String(r.branch_rev),
    diff: JSON.parse(String(r.diff)) as QuizDiff,
    cause: r.cause as ChangeCause,
    rationale: String(r.rationale),
    suggested_class: r.suggested_class as ChangeClass,
    minimum_class: r.minimum_class as ChangeClass,
    confirmed_class: opt(r.confirmed_class) as ChangeClass | null,
    status: r.status as ProposalStatus,
    proposer_actor: String(r.proposer_actor),
    actor_kind: r.actor_kind as ActorKind,
    proposer_user: String(r.proposer_user),
    co_proposers: JSON.parse(String(r.co_proposers)) as string[],
    generator_agent: opt(r.generator_agent),
    impact: r.impact ? (JSON.parse(String(r.impact)) as ImpactReport) : null,
    impact_trace: r.impact_trace ? (JSON.parse(String(r.impact_trace)) as PolicyTrace) : null,
    shadow: r.shadow ? JSON.parse(String(r.shadow)) : null,
    decided_by: opt(r.decided_by),
    decision_note: opt(r.decision_note),
    created_at: String(r.created_at),
    submitted_at: opt(r.submitted_at),
    decided_at: opt(r.decided_at),
  };
}

function toEvidence(r: Row): Evidence {
  return {
    id: Number(r.id),
    learner_id: String(r.learner_id),
    unit_slug: String(r.unit_slug),
    kind: r.kind as EvidenceKind,
    passed: r.passed === null ? null : Number(r.passed) === 1,
    score: r.score === null ? null : Number(r.score),
    detail: JSON.parse(String(r.detail)),
    source: r.source as EvidenceSource,
    created_at: String(r.created_at),
    ...(r.content_ref ? { content_ref: String(r.content_ref) } : {}),
    ...(r.registry_rev ? { registry_rev: String(r.registry_rev) } : {}),
  };
}

export function now(): string {
  return new Date().toISOString();
}
