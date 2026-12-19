import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

export type AuditInput = {
  orgId: Id<"orgs">;
  actorId?: Id<"members">;
  actorLabel: string;
  action: string;
  detail: string;
  automated?: boolean;
  refId?: string;
  createdAt?: number;
};

export async function addAuditLog(
  ctx: MutationCtx,
  entry: AuditInput,
): Promise<Id<"auditLogs">> {
  return await ctx.db.insert("auditLogs", {
    orgId: entry.orgId,
    actorId: entry.actorId,
    actorLabel: entry.actorLabel,
    action: entry.action,
    detail: entry.detail,
    automated: entry.automated ?? false,
    refId: entry.refId,
    createdAt: entry.createdAt ?? Date.now(),
  });
}
