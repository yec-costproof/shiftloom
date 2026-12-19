import { v } from "convex/values";
import { internalMutation, mutation } from "./_generated/server";
import { addAuditLog } from "./lib/audit";
import { sweepOpenSwaps as runSweep } from "./lib/sweep";
import { formatWindowUtc } from "./lib/time";

/** Cron entry point: sweep stale open swaps every 6 hours. */
export const sweepOpenSwaps = internalMutation({
  args: {},
  handler: async (ctx) => {
    return await runSweep(ctx);
  },
});

/** Lets the demo UI run the same sweep on demand and show the summary. */
export const runReminderSweep = mutation({
  args: {},
  handler: async (ctx) => {
    return await runSweep(ctx);
  },
});

/** Scheduled right after a manager approves a swap. */
export const logApprovalDigest = internalMutation({
  args: {
    orgId: v.id("orgs"),
    shiftId: v.id("shifts"),
    shiftStartAt: v.number(),
    shiftEndAt: v.number(),
    managerName: v.string(),
    offererName: v.string(),
    requesterName: v.string(),
  },
  handler: async (ctx, args) => {
    await addAuditLog(ctx, {
      orgId: args.orgId,
      actorLabel: "ShiftLoom automation",
      action: "approval_digest",
      detail: `Coverage confirmed for ${formatWindowUtc(args.shiftStartAt, args.shiftEndAt)} — ${args.offererName} is on the rota and ${args.managerName}'s digest notes the handoff from ${args.requesterName}.`,
      automated: true,
    });
    return null;
  },
});
