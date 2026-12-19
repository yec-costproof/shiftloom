import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { policyValidator } from "./validators";
import { DEMO_SLUG, describePolicy } from "./lib/time";

export const getDemo = query({
  args: {},
  handler: async (ctx) => {
    return await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", DEMO_SLUG))
      .unique();
  },
});

export const updatePolicy = mutation({
  args: {
    orgId: v.id("orgs"),
    actorId: v.id("members"),
    policy: policyValidator,
  },
  handler: async (ctx, args) => {
    const org = await ctx.db.get(args.orgId);
    if (!org) throw new Error("Workspace not found.");

    const actor = await ctx.db.get(args.actorId);
    if (!actor || actor.orgId !== args.orgId) {
      throw new Error("Teammate not found in this workspace.");
    }
    if (!actor.manager) {
      throw new Error("Only a manager can change the swap policy.");
    }

    const maxWeeklyHours = Math.min(60, Math.max(20, Math.round(args.policy.maxWeeklyHours * 10) / 10));
    const overtimeThreshold = Math.min(
      maxWeeklyHours,
      Math.max(0, Math.round(args.policy.overtimeThreshold * 10) / 10),
    );
    const minRestHours = Math.min(24, Math.max(0, Math.round(args.policy.minRestHours * 10) / 10));
    const swapNoticeHours = Math.min(168, Math.max(0, Math.round(args.policy.swapNoticeHours * 10) / 10));

    if (
      !Number.isFinite(maxWeeklyHours) ||
      !Number.isFinite(overtimeThreshold) ||
      !Number.isFinite(minRestHours) ||
      !Number.isFinite(swapNoticeHours)
    ) {
      throw new Error("Policy values must be numbers.");
    }

    const cleanPolicy = {
      maxWeeklyHours,
      overtimeThreshold,
      minRestHours,
      swapNoticeHours,
      requireRoleMatch: args.policy.requireRoleMatch,
    };

    const old = org.policy;
    const changed =
      old.maxWeeklyHours !== cleanPolicy.maxWeeklyHours ||
      old.overtimeThreshold !== cleanPolicy.overtimeThreshold ||
      old.minRestHours !== cleanPolicy.minRestHours ||
      old.swapNoticeHours !== cleanPolicy.swapNoticeHours ||
      old.requireRoleMatch !== cleanPolicy.requireRoleMatch;

    if (!changed) return null;

    const now = Date.now();
    await ctx.db.patch(args.orgId, {
      policy: cleanPolicy,
      policyUpdatedAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      orgId: args.orgId,
      actorId: actor._id,
      actorLabel: actor.name,
      action: "policy_updated",
      detail: `Updated swap policy — ${describePolicy(cleanPolicy)}`,
      automated: false,
      createdAt: now,
    });

    return null;
  },
});
