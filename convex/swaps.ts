import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { addAuditLog } from "./lib/audit";
import {
  HOUR_MS,
  endOfWeekUtc,
  formatWindowUtc,
  overlapMs,
  startOfWeekUtc,
} from "./lib/time";

async function requireManager(
  ctx: MutationCtx,
  managerId: Id<"members">,
  orgId: Id<"orgs">,
) {
  const member = await ctx.db.get(managerId);
  if (!member || member.orgId !== orgId) {
    throw new Error("Manager account not found in this workspace.");
  }
  if (!member.manager) {
    throw new Error("Only a manager can approve or decline swap offers.");
  }
  return member;
}

export const createRequest = mutation({
  args: {
    orgId: v.id("orgs"),
    shiftId: v.id("shifts"),
    requesterId: v.id("members"),
    reason: v.string(),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const [org, shift, requester] = await Promise.all([
      ctx.db.get(args.orgId),
      ctx.db.get(args.shiftId),
      ctx.db.get(args.requesterId),
    ]);

    if (!org || !shift || !requester) {
      throw new Error("Shift or teammate not found.");
    }
    if (shift.orgId !== org._id || requester.orgId !== org._id) {
      throw new Error("Shift and teammate must belong to this workspace.");
    }
    if (shift.memberId !== requester._id) {
      throw new Error("You can only request a swap for a shift assigned to you.");
    }
    if (shift.startAt <= now) {
      throw new Error("This shift has already started.");
    }

    const reason = args.reason.trim();
    if (reason.length < 3) {
      throw new Error("Add a short reason so teammates know what's up.");
    }
    if (reason.length > 280) {
      throw new Error("Keep the reason under 280 characters.");
    }

    const existing = await ctx.db
      .query("swapRequests")
      .withIndex("by_shift", (q) => q.eq("shiftId", args.shiftId))
      .collect();
    if (existing.some((request) => request.status === "open")) {
      throw new Error("This shift already has an open swap request.");
    }

    const requestId = await ctx.db.insert("swapRequests", {
      orgId: org._id,
      shiftId: shift._id,
      requesterId: requester._id,
      reason,
      status: "open",
      createdAt: now,
    });

    await addAuditLog(ctx, {
      orgId: org._id,
      actorId: requester._id,
      actorLabel: requester.name,
      action: "swap_requested",
      detail: `Requested cover for ${formatWindowUtc(shift.startAt, shift.endAt)} ${shift.title.toLowerCase()} — "${reason}"`,
      refId: requestId,
      createdAt: now,
    });

    return requestId;
  },
});

export const cancelRequest = mutation({
  args: {
    requestId: v.id("swapRequests"),
    actorId: v.id("members"),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) throw new Error("Swap request not found.");
    const actor = await ctx.db.get(args.actorId);
    if (!actor || actor.orgId !== request.orgId) {
      throw new Error("Teammate not found in this workspace.");
    }
    if (actor._id !== request.requesterId && !actor.manager) {
      throw new Error("Only the requester or a manager can cancel this request.");
    }
    if (request.status !== "open") {
      throw new Error("This swap request is already closed.");
    }

    const now = Date.now();
    const shift = await ctx.db.get(request.shiftId);
    if (!shift) throw new Error("Shift not found.");

    await ctx.db.patch(request._id, { status: "cancelled", resolvedAt: now });

    const offers = await ctx.db
      .query("offers")
      .withIndex("by_request", (q) => q.eq("swapRequestId", request._id))
      .collect();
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
      orgId: request.orgId,
      actorId: actor._id,
      actorLabel: actor.name,
      action: "swap_cancelled",
      detail: `Cancelled the swap request for ${formatWindowUtc(shift.startAt, shift.endAt)} ${shift.title.toLowerCase()}.`,
      refId: request._id,
      createdAt: now,
    });

    return null;
  },
});

export const submitOffer = mutation({
  args: {
    requestId: v.id("swapRequests"),
    offererId: v.id("members"),
  },
  handler: async (ctx, args) => {
    const request = await ctx.db.get(args.requestId);
    if (!request) throw new Error("Swap request not found.");
    if (request.status !== "open") {
      throw new Error("This swap request is no longer open.");
    }

    const [shift, offerer, requester, org] = await Promise.all([
      ctx.db.get(request.shiftId),
      ctx.db.get(args.offererId),
      ctx.db.get(request.requesterId),
      ctx.db.get(request.orgId),
    ]);
    if (!shift || !offerer || !requester || !org) {
      throw new Error("Shift or teammate not found.");
    }
    if (offerer.orgId !== request.orgId) {
      throw new Error("That teammate is not in this workspace.");
    }
    if (offerer._id === request.requesterId) {
      throw new Error("You can't offer to cover your own swap request.");
    }

    const now = Date.now();
    const existingOffers = await ctx.db
      .query("offers")
      .withIndex("by_request", (q) => q.eq("swapRequestId", request._id))
      .collect();
    const mine = existingOffers.find((offer) => offer.offererId === offerer._id);

    let offerId: Id<"offers">;
    if (
      mine &&
      (mine.status === "evaluating" ||
        mine.status === "passed" ||
        mine.status === "selected")
    ) {
      return mine._id;
    }

    if (mine) {
      await ctx.db.patch(mine._id, {
        status: "evaluating",
        evaluation: undefined,
        workflowRunId: undefined,
        workflowSteps: undefined,
        evaluatedAt: undefined,
        createdAt: now,
      });
      offerId = mine._id;
    } else {
      offerId = await ctx.db.insert("offers", {
        orgId: request.orgId,
        swapRequestId: request._id,
        offererId: offerer._id,
        status: "evaluating",
        createdAt: now,
      });
    }

    await addAuditLog(ctx, {
      orgId: request.orgId,
      actorId: offerer._id,
      actorLabel: offerer.name,
      action: "offer_submitted",
      detail: `Offered to cover ${requester.name}'s ${formatWindowUtc(shift.startAt, shift.endAt)} ${shift.title.toLowerCase()}.`,
      refId: request._id,
      createdAt: now,
    });

    return offerId;
  },
});

export const withdrawOffer = mutation({
  args: {
    offerId: v.id("offers"),
    actorId: v.id("members"),
  },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerId);
    if (!offer) throw new Error("Offer not found.");
    const actor = await ctx.db.get(args.actorId);
    if (!actor || actor.orgId !== offer.orgId) {
      throw new Error("Teammate not found in this workspace.");
    }
    if (actor._id !== offer.offererId && !actor.manager) {
      throw new Error("Only the offerer or a manager can withdraw this offer.");
    }
    if (
      offer.status !== "evaluating" &&
      offer.status !== "passed" &&
      offer.status !== "failed"
    ) {
      throw new Error("This offer can no longer be withdrawn.");
    }

    const request = await ctx.db.get(offer.swapRequestId);
    const shift = request ? await ctx.db.get(request.shiftId) : null;
    if (!request || !shift) throw new Error("Shift not found.");

    const now = Date.now();
    await ctx.db.patch(offer._id, { status: "withdrawn" });
    await addAuditLog(ctx, {
      orgId: offer.orgId,
      actorId: actor._id,
      actorLabel: actor.name,
      action: "offer_withdrawn",
      detail: `Withdrew their offer to cover ${formatWindowUtc(shift.startAt, shift.endAt)} ${shift.title.toLowerCase()}.`,
      refId: request._id,
      createdAt: now,
    });

    return null;
  },
});

export const approveOffer = mutation({
  args: {
    offerId: v.id("offers"),
    managerId: v.id("members"),
  },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerId);
    if (!offer) throw new Error("Offer not found.");
    const manager = await requireManager(ctx, args.managerId, offer.orgId);
    if (offer.status !== "passed" || !offer.evaluation?.eligible) {
      throw new Error("This offer must clear every policy check before it can be approved.");
    }
    if (offer.evaluatedAt === undefined) {
      throw new Error("Run the policy check before approving this offer.");
    }

    const request = await ctx.db.get(offer.swapRequestId);
    if (!request) throw new Error("Swap request not found.");
    if (request.status !== "open") {
      throw new Error("This swap request is no longer open.");
    }

    const org = await ctx.db.get(offer.orgId);
    const shift = await ctx.db.get(request.shiftId);
    const offerer = await ctx.db.get(offer.offererId);
    const requester = await ctx.db.get(request.requesterId);
    if (!org || !shift || !offerer || !requester) {
      throw new Error("Shift or teammate not found.");
    }

    if (offer.evaluatedAt < org.policyUpdatedAt) {
      throw new Error(
        "The swap policy changed after this check. Re-run the policy check before approving.",
      );
    }

    const now = Date.now();
    if (shift.startAt <= now) {
      throw new Error("This shift has already started.");
    }

    // Guard against a schedule that changed after the workflow ran.
    const offererShifts = await ctx.db
      .query("shifts")
      .withIndex("by_org_member_start", (q) =>
        q.eq("orgId", offer.orgId).eq("memberId", offerer._id),
      )
      .collect();
    const conflict = offererShifts.find(
      (other) =>
        other._id !== shift._id &&
        other.startAt < shift.endAt &&
        other.endAt > shift.startAt,
    );
    if (conflict) {
      throw new Error(
        `${offerer.name} now has an overlapping shift (${conflict.title}). Re-run the check.`,
      );
    }

    const weekStart = startOfWeekUtc(shift.startAt);
    const weekEnd = endOfWeekUtc(shift.startAt);
    const weeklyMs =
      offererShifts
        .filter(
          (other) =>
            other._id !== shift._id &&
            other.startAt >= weekStart &&
            other.startAt < weekEnd,
        )
        .reduce(
          (total, other) =>
            total + overlapMs(other.startAt, other.endAt, weekStart, weekEnd),
          0,
        ) + (shift.endAt - shift.startAt);
    if (weeklyMs / HOUR_MS > org.policy.maxWeeklyHours + 0.001) {
      throw new Error(
        `Approving this would put ${offerer.name} over the ${org.policy.maxWeeklyHours}h weekly cap. Re-run the check.`,
      );
    }

    await ctx.db.patch(shift._id, { memberId: offerer._id });
    await ctx.db.patch(request._id, {
      status: "approved",
      resolvedAt: now,
    });
    await ctx.db.patch(offer._id, { status: "selected" });

    const otherOffers = await ctx.db
      .query("offers")
      .withIndex("by_request", (q) => q.eq("swapRequestId", request._id))
      .collect();
    for (const other of otherOffers) {
      if (
        other._id !== offer._id &&
        (other.status === "evaluating" ||
          other.status === "passed" ||
          other.status === "failed")
      ) {
        await ctx.db.patch(other._id, { status: "withdrawn" });
      }
    }

    await addAuditLog(ctx, {
      orgId: offer.orgId,
      actorId: manager._id,
      actorLabel: manager.name,
      action: "swap_approved",
      detail: `Approved ${offerer.name} to cover ${requester.name}'s ${shift.title} (${formatWindowUtc(shift.startAt, shift.endAt)}). Rota updated.`,
      refId: request._id,
      createdAt: now,
    });

    await ctx.scheduler.runAfter(1200, internal.automation.logApprovalDigest, {
      orgId: offer.orgId,
      shiftId: shift._id,
      shiftStartAt: shift.startAt,
      shiftEndAt: shift.endAt,
      managerName: manager.name,
      offererName: offerer.name,
      requesterName: requester.name,
    });

    return null;
  },
});

export const declineOffer = mutation({
  args: {
    offerId: v.id("offers"),
    managerId: v.id("members"),
  },
  handler: async (ctx, args) => {
    const offer = await ctx.db.get(args.offerId);
    if (!offer) throw new Error("Offer not found.");
    const manager = await requireManager(ctx, args.managerId, offer.orgId);
    if (
      offer.status !== "evaluating" &&
      offer.status !== "passed" &&
      offer.status !== "failed"
    ) {
      throw new Error("This offer can no longer be declined.");
    }
    const request = await ctx.db.get(offer.swapRequestId);
    if (!request || request.status !== "open") {
      throw new Error("This swap request is no longer open.");
    }
    const shift = await ctx.db.get(request.shiftId);
    const offerer = await ctx.db.get(offer.offererId);
    if (!shift || !offerer) throw new Error("Shift or teammate not found.");

    await ctx.db.patch(offer._id, { status: "declined" });
    await addAuditLog(ctx, {
      orgId: offer.orgId,
      actorId: manager._id,
      actorLabel: manager.name,
      action: "offer_declined",
      detail: `Declined ${offerer.name}'s offer to cover ${formatWindowUtc(shift.startAt, shift.endAt)} ${shift.title.toLowerCase()}.`,
      refId: request._id,
    });

    return null;
  },
});
