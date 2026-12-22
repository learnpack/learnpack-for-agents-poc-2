import type { Delivery, Membership } from "./types.js";

/** Why a learning request is denied, from Organization's closed catalog (the part this POC decides). */
export type AccessDenialReason = "noMembership" | "membershipInactive" | "membershipEnded" | "outsideDeliveryDates" | "ambiguousDelivery";

export type DeliveryDecision = { delivery: Delivery } | { denied: AccessDenialReason; deliveries: Delivery[] };

/**
 * Whether a membership lets its User learn now: active, in a Delivery that isn't closed and hasn't reached its end
 * date. The membership is the tenant's report: this reads it, never changes it.
 */
export function membershipDenial(m: Membership & { delivery: Delivery }, at: string): AccessDenialReason | null {
  if (m.status === "ended" || (m.delivery.closed_at !== null && m.delivery.closed_at <= at)) return "membershipEnded";
  if (m.status === "inactive") return "membershipInactive";
  if (m.delivery.ends_at !== null && m.delivery.ends_at <= at) return "outsideDeliveryDates";
  return null;
}

/**
 * The Delivery a learning request is in, among the User's learner memberships whose Delivery has the program as its
 * root (a session names one: then only that one counts). Exactly one that lets them learn is the answer; more than
 * one leaves the request ambiguous; none denies it, with the reason of the one they have, if they have one.
 */
export function pickDelivery(memberships: (Membership & { delivery: Delivery })[], programSlug: string, at: string, named?: string | null): DeliveryDecision {
  const mine = memberships.filter((m) => m.type === "learner" && m.delivery.root_program === programSlug && (!named || m.delivery_id === named));
  const open = mine.filter((m) => membershipDenial(m, at) === null);
  if (open.length === 1) return { delivery: open[0].delivery };
  if (open.length > 1) return { denied: "ambiguousDelivery", deliveries: open.map((m) => m.delivery) };
  const last = mine.at(-1);
  return { denied: last ? (membershipDenial(last, at) ?? "noMembership") : "noMembership", deliveries: [] };
}
