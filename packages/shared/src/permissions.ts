export type Role = "owner" | "admin" | "manager" | "member";
export type PrincipalType = "human" | "agent";

export interface Principal { id: string; type: PrincipalType; role?: Role; orgId: string }
export interface PermissionGrant { tool: string; scope?: string; grantedBy: string }

/** Actions that only a human Owner may perform. Agents can never do these. */
export const OWNER_ONLY_ACTIONS = [
  "permission.grant", "permission.revoke", "agent.create_unvalidated",
  "approval.decide", "finance.payment", "emergency_stop.release",
] as const;

export const APPROVAL_REQUIRED_TOOLS = [
  "email.send_external", "proposal.send", "bulk_outreach.send",
  "finance.payment", "finance.purchase", "vapt.begin",
] as const;

export type Denial = { allowed: false; reason: string };
export type Allow = { allowed: true; needsApproval: boolean };

export function authorizeToolCall(
  p: Principal, tool: string, grants: PermissionGrant[], opts: { globalStop: boolean },
): Allow | Denial {
  if (opts.globalStop) return { allowed: false, reason: "global_emergency_stop" };
  if ((OWNER_ONLY_ACTIONS as readonly string[]).includes(tool) && !(p.type === "human" && p.role === "owner"))
    return { allowed: false, reason: "owner_only" };
  if (p.type === "agent" && !grants.some((g) => g.tool === tool))
    return { allowed: false, reason: "no_grant" };
  // Grants must have been issued by a human, never self-issued.
  if (p.type === "agent" && grants.some((g) => g.tool === tool && g.grantedBy === p.id))
    return { allowed: false, reason: "self_granted" };
  return { allowed: true, needsApproval: (APPROVAL_REQUIRED_TOOLS as readonly string[]).includes(tool) };
}

