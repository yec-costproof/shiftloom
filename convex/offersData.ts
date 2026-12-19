import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { evaluationValidator } from "./validators";
import { formatWindowUtc } from "./lib/time";

export const getOfferContext = internalQuery({
  args: { offerId: v.id("offers") },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerId);
    if (!offer) return null;

    const request = await ctx.db.get(offer.swapRequestId);
    if (!request) return null;

    const org = await ctx.db.get(offer.orgId);
    if (!org) return null;

    const shift = await ctx.db.get(request.shiftId);
    if (!shift) return null;

    const requester = await ctx.db.get(request.requesterId);
    const offerer = await ctx.db.get(offer.offererId);
    if (!requester || !offerer) return null;

    const offererShifts = await ctx.db
      .query("shifts")
      .withIndex("by_org_member_start", (q) =>
        q.eq("orgId", offer.orgId).eq("memberId", offerer._id),
      )
      .collect();

    return {
      offerStatus: offer.status,
      requestStatus: request.status,
      policyUpdatedAt: org.policyUpdatedAt,
      input: {
        offerId: offer._id,
        requester: {
          id: requester._id,
          name: requester.name,
          role: requester.role,
        },
        offerer: {
          id: offerer._id,
          name: offerer.name,
          role: offerer.role,
        },
        shift: {
          id: shift._id,
          title: shift.title,
          role: shift.role,
          startAt: shift.startAt,
          endAt: shift.endAt,
        },
        reason: request.reason,
        policy: org.policy,
        offererShifts: offererShifts.map((item) => ({
          id: item._id,
          title: item.title,
          role: item.role,
          startAt: item.startAt,
          endAt: item.endAt,
        })),
      },
    };
  },
});

export const saveEvaluation = internalMutation({
  args: {
    offerId: v.id("offers"),
    evaluation: evaluationValidator,
    workflowRunId: v.optional(v.string()),
    workflowSteps: v.optional(v.array(v.string())),
    policyUpdatedAt: v.number(),
  },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerId);
    if (!offer) return null;

    if (
      offer.status === "selected" ||
      offer.status === "withdrawn" ||
      offer.status === "declined"
    ) {
      return null;
    }

    const request = await ctx.db.get(offer.swapRequestId);
    if (!request || request.status !== "open") return null;

    const shift = await ctx.db.get(request.shiftId);
    const offerer = await ctx.db.get(offer.offererId);
    const requester = await ctx.db.get(request.requesterId);
    if (!shift || !offerer || !requester) return null;

    const now = Date.now();
    const org = await ctx.db.get(offer.orgId);
    const policyChanged = org !== null && org.policyUpdatedAt > args.policyUpdatedAt;
    await ctx.db.patch(args.offerId, {
      status: args.evaluation.eligible ? "passed" : "failed",
      evaluation: args.evaluation,
      workflowRunId: args.workflowRunId,
      workflowSteps: args.workflowSteps,
      evaluatedAt: policyChanged ? args.policyUpdatedAt : now,
    });

    await ctx.db.insert("auditLogs", {
      orgId: offer.orgId,
      actorLabel: "Mastra workflow",
      action: args.evaluation.eligible ? "policy_check_passed" : "policy_check_blocked",
      detail: `${offerer.name}'s offer for ${requester.name}'s ${shift.title} (${formatWindowUtc(shift.startAt, shift.endAt)}) ${args.evaluation.eligible ? "cleared" : "blocked"} — ${args.evaluation.summary}`,
      automated: true,
      createdAt: now,
    });

    return null;
  },
});

export const saveEvaluationError = internalMutation({
  args: {
    offerId: v.id("offers"),
    message: v.string(),
  },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerId);
    if (!offer) return null;
    if (
      offer.status === "selected" ||
      offer.status === "withdrawn" ||
      offer.status === "declined"
    ) {
      return null;
    }

    const now = Date.now();
    const message = args.message.slice(0, 400);
    await ctx.db.patch(args.offerId, {
      status: "failed",
      evaluation: {
        eligible: false,
        fitScore: 0,
        summary: `Policy check could not finish: ${message}`,
        projectedWeeklyHours: 0,
        existingWeeklyHours: 0,
        overtimeHours: 0,
        restBeforeHours: 0,
        restAfterHours: 0,
        noticeHours: 0,
        checks: [],
      },
      workflowRunId: undefined,
      workflowSteps: undefined,
      evaluatedAt: now,
    });

    await ctx.db.insert("auditLogs", {
      orgId: offer.orgId,
      actorLabel: "Mastra workflow",
      action: "policy_check_error",
      detail: `Policy check could not finish for an offer — ${message}`,
      automated: true,
      createdAt: now,
    });

    return null;
  },
});
