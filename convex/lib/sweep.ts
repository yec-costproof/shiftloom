import type { MutationCtx } from "../_generated/server";
import { addAuditLog } from "./audit";
import { HOUR_MS, formatWindowUtc } from "./time";

/**
 * Periodic sweep for the rota:
 *  - auto-cancels open swaps whose shift has already started, and
 *  - logs one reminder (per 12h) when an open swap is inside 72h with no offers.
 */
export async function sweepOpenSwaps(
  ctx: MutationCtx,
): Promise<{ checked: number; reminders: number; cancelled: number }> {
  const now = Date.now();
  const orgs = await ctx.db.query("orgs").collect();

  let checked = 0;
  let reminders = 0;
  let cancelled = 0;

  for (const org of orgs) {
    const openRequests = await ctx.db
      .query("swapRequests")
      .withIndex("by_org_status", (q) => q.eq("orgId", org._id).eq("status", "open"))
      .collect();

    for (const request of openRequests) {
      checked++;
      const shift = await ctx.db.get(request.shiftId);
      if (!shift) continue;

      const offers = await ctx.db
        .query("offers")
        .withIndex("by_request", (q) => q.eq("swapRequestId", request._id))
        .collect();

      if (shift.startAt <= now) {
        await ctx.db.patch(request._id, {
          status: "cancelled",
          resolvedAt: now,
        });
        for (const offer of offers) {
          if (
            offer.status === "evaluating" ||
            offer.status === "passed" ||
            offer.status === "failed"
          ) {
            await ctx.db.patch(offer._id, { status: "withdrawn" });
          }
        }
        await addAuditLog(ctx, {
          orgId: org._id,
          actorLabel: "ShiftLoom automation",
          action: "auto_cancelled",
          detail: `Closed the open swap for ${formatWindowUtc(shift.startAt, shift.endAt)} — the shift has already started.`,
          automated: true,
          refId: request._id,
          createdAt: now,
        });
        cancelled++;
        continue;
      }

      const hoursAway = (shift.startAt - now) / HOUR_MS;
      if (hoursAway > 72) continue;

      const hasViableOffer = offers.some(
        (offer) => offer.status === "evaluating" || offer.status === "passed",
      );
      if (hasViableOffer) continue;

      const recentLogs = await ctx.db
        .query("auditLogs")
        .withIndex("by_org_created", (q) => q.eq("orgId", org._id))
        .order("desc")
        .take(80);
      const alreadyReminded = recentLogs.some(
        (log) =>
          log.action === "swap_reminder" &&
          log.refId === request._id &&
          log.createdAt > now - 12 * HOUR_MS,
      );
      if (alreadyReminded) continue;

      await addAuditLog(ctx, {
        orgId: org._id,
        actorLabel: "ShiftLoom automation",
        action: "swap_reminder",
        detail: `Reminder: no cover yet for ${formatWindowUtc(shift.startAt, shift.endAt)} — starts in ${Math.round(hoursAway)}h.`,
        automated: true,
        refId: request._id,
        createdAt: now,
      });
      reminders++;
    }
  }

  return { checked, reminders, cancelled };
}
