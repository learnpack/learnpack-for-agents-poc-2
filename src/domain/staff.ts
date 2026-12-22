// Organization's staff side, the part this POC needs for content governance: the factory roles a staff session acts
// with and the permissions each one brings. A staff session
// carries one ActingRole, never the union of a person's roles.

/** The permissions of the closed catalog this POC checks. */
export type Permission = "acceptProposal" | "manageAcceptanceDelegations" | "viewReservedMaterial" | "manageServiceGrants";

/** Factory roles at tenant or academy level (RoleAssignments). */
export const STAFF_ROLES = ["Author", "AcademyAdmin", "TenantAdmin"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const ROLE_PERMISSIONS: Record<StaffRole, readonly Permission[]> = {
  // `acceptProposal` subject to content.distinctAcceptor.
  Author: ["acceptProposal", "viewReservedMaterial"],
  AcademyAdmin: ["acceptProposal", "manageAcceptanceDelegations"],
  TenantAdmin: ["acceptProposal", "manageAcceptanceDelegations", "manageServiceGrants"],
};

export function isStaffRole(value: unknown): value is StaffRole {
  return typeof value === "string" && (STAFF_ROLES as readonly string[]).includes(value);
}

export function roleAllows(role: StaffRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

/** Who makes a request (organization.md): the person, an agent (AgentGrant or ServiceGrant), or a tenant system. */
export type ActorKind = "user" | "agent" | "system";

/** A tenant's RoleAssignment: a role at the tenant or in one of its academies. */
export interface RoleAssignment {
  user_id: string;
  tenant_id: string;
  academy_id: string | null;
  role: StaffRole;
}

/**
 * Permission of an autonomous agent of the tenant (a Content reviewer): created by a person with
 * `manageServiceGrants`, scoped, expiring, traced to its creator. Requests with it carry `actorKind = agent`.
 */
export interface ServiceGrant {
  id: string;
  tenant_id: string;
  /** The LearnPack agent that holds it (`agent:<name>`): valid only when that agent presents it. */
  holder: string;
  permissions: Permission[];
  created_by: string;
  created_at: string;
  expires_at: string;
}
