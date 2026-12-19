import { v } from "convex/values";
import { query } from "./_generated/server";
import { HOUR_MS, startOfNextWeekUtc, startOfWeekUtc } from "./lib/time";

export const getBoard = query({
  args: { orgId: v.id("orgs") },
  handler: async (ctx, args) => {
    const org = await ctx.db.get(args.orgId);
    if (!org) return null;

    const members = await ctx.db
      .query("members")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .collect();
    members.sort((a, b) => a.order - b.order);

    const shifts = await ctx.db
      .query("shifts")
      .withIndex("by_org_start", (q) => q.eq("orgId", args.orgId))
      .collect();

    const requests = await ctx.db
      .query("swapRequests")
      .withIndex("by_org_created", (q) => q.eq("orgId", args.orgId))
      .order("desc")
      .collect();

    const offers = await ctx.db
      .query("offers")
      .withIndex("by_org", (q) => q.eq("orgId", args.orgId))
      .collect();

    const auditLogs = await ctx.db
      .query("auditLogs")
      .withIndex("by_org_created", (q) => q.eq("orgId", args.orgId))
      .order("desc")
      .take(40);

    const now = Date.now();
    const weekStart =
      shifts.length > 0
        ? startOfWeekUtc(Math.min(...shifts.map((shift) => shift.startAt)))
        : startOfNextWeekUtc(now);
    const weekEnd = weekStart + 7 * 24 * HOUR_MS;

    const shiftById = new Map(shifts.map((shift) => [shift._id, shift]));

    const memberSummaries = members.map((member) => {
      const ownShifts = shifts.filter((shift) => shift.memberId === member._id);
      const scheduledHours =
        Math.round(
          ownShifts.reduce((total, shift) => total + (shift.endAt - shift.startAt), 0) /
            HOUR_MS *
            10,
        ) / 10;
      return {
        ...member,
        scheduledHours,
        scheduledPay: Math.round(scheduledHours * member.hourlyRate * 100) / 100,
        shiftCount: ownShifts.length,
      };
    });
    const memberSummaryById = new Map(
      memberSummaries.map((member) => [member._id, member]),
    );

    const openRequestByShift = new Map(
      requests
        .filter((request) => request.status === "open")
        .map((request) => [request.shiftId, request]),
    );

    const approvedRequestByShift = new Map(
      requests
        .filter((request) => request.status === "approved")
        .map((request) => [request.shiftId, request]),
    );

    const decoratedShifts = shifts.map((shift) => {
      const openRequest = openRequestByShift.get(shift._id);
      const approvedRequest = approvedRequestByShift.get(shift._id);
      const assignedMember = memberSummaryById.get(shift.memberId) ?? null;
      const originalRequester = approvedRequest
        ? memberSummaryById.get(approvedRequest.requesterId) ?? null
        : null;
      return {
        ...shift,
        hours: Math.round(((shift.endAt - shift.startAt) / HOUR_MS) * 10) / 10,
        assignedMember,
        openRequestId: openRequest?._id ?? null,
        approvedRequestId: approvedRequest?._id ?? null,
        originalRequester,
      };
    });

    const offersByRequest = new Map<string, typeof offers>();
    for (const offer of offers) {
      const list = offersByRequest.get(offer.swapRequestId) ?? [];
      list.push(offer);
      offersByRequest.set(offer.swapRequestId, list);
    }

    const enrichedRequests = requests
      .map((request) => {
        const shift = shiftById.get(request.shiftId) ?? null;
        const requester = memberSummaryById.get(request.requesterId) ?? null;
        const requestOffers = (offersByRequest.get(request._id) ?? [])
          .slice()
          .sort((a, b) => b.createdAt - a.createdAt)
          .map((offer) => ({
            ...offer,
            offerer: memberSummaryById.get(offer.offererId) ?? null,
          }));
        return {
          ...request,
          shift,
          requester,
          offers: requestOffers,
        };
      });

    const totalScheduledHours =
      Math.round(
        shifts.reduce((total, shift) => total + (shift.endAt - shift.startAt), 0) /
          HOUR_MS *
          10,
      ) / 10;
    const totalLaborCost =
      Math.round(
        memberSummaries.reduce((total, member) => total + member.scheduledPay, 0) * 100,
      ) / 100;

    return {
      org,
      weekStart,
      weekEnd,
      now,
      members: memberSummaries,
      shifts: decoratedShifts,
      requests: enrichedRequests,
      auditLogs,
      totals: {
        shifts: shifts.length,
        hours: totalScheduledHours,
        laborCost: totalLaborCost,
        openRequests: requests.filter((request) => request.status === "open").length,
        approvedRequests: requests.filter((request) => request.status === "approved").length,
        clearedOffers: offers.filter(
          (offer) => offer.status === "passed" || offer.status === "selected",
        ).length,
        blockedOffers: offers.filter(
          (offer) => offer.status === "failed" || offer.status === "declined",
        ).length,
        overtimeRisk: memberSummaries.filter(
          (member) => member.scheduledHours > org.policy.overtimeThreshold,
        ).length,
      },
    };
  },
});
