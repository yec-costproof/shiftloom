import { mutation, type MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import {
  DAY_MS,
  DEMO_ORG_NAME,
  DEMO_SLUG,
  HOUR_MS,
  formatWindowUtc,
  startOfNextWeekUtc,
} from "./lib/time";

export const seedDemoData = async (
  ctx: MutationCtx,
  now: number,
): Promise<Id<"orgs">> => {
  const orgId = await ctx.db.insert("orgs", {
    name: DEMO_ORG_NAME,
    slug: DEMO_SLUG,
    policy: {
      maxWeeklyHours: 40,
      overtimeThreshold: 38,
      minRestHours: 11,
      swapNoticeHours: 12,
      requireRoleMatch: true,
    },
    policyUpdatedAt: 0,
    createdAt: now,
    updatedAt: now,
  });

  const memberSpecs = [
    { name: "Maya Chen", role: "Barista", initials: "MC", color: "#C65434", hourlyRate: 18.5, manager: false },
    { name: "Leo Martins", role: "Barista", initials: "LM", color: "#2F6F5E", hourlyRate: 17.5, manager: false },
    { name: "Sam Okafor", role: "Barista", initials: "SO", color: "#B8751D", hourlyRate: 17, manager: false },
    { name: "Tessa Grant", role: "Barista", initials: "TG", color: "#4E5F9A", hourlyRate: 17.5, manager: false },
    { name: "Priya Nair", role: "Shift Lead", initials: "PN", color: "#7A4E8C", hourlyRate: 22, manager: false },
    { name: "Noah Kim", role: "Kitchen", initials: "NK", color: "#3E7C8C", hourlyRate: 18, manager: false },
    { name: "Elena Rossi", role: "Store Manager", initials: "ER", color: "#8C4B3F", hourlyRate: 28, manager: true },
  ];

  const members: Array<{ id: Id<"members">; role: string; name: string }> = [];
  for (let index = 0; index < memberSpecs.length; index++) {
    const spec = memberSpecs[index];
    const id = await ctx.db.insert("members", {
      orgId,
      ...spec,
      order: index,
    });
    members.push({ id, role: spec.role, name: spec.name });
  }

  const weekStart = startOfNextWeekUtc(now);

  const addShift = async (
    memberIndex: number,
    day: number,
    startHour: number,
    endHour: number,
    title: string,
    notes?: string,
  ): Promise<Id<"shifts">> => {
    const member = members[memberIndex];
    return await ctx.db.insert("shifts", {
      orgId,
      memberId: member.id,
      role: member.role,
      title,
      notes,
      startAt: weekStart + day * DAY_MS + startHour * HOUR_MS,
      endAt: weekStart + day * DAY_MS + endHour * HOUR_MS,
    });
  };

  // Maya (0) — four shifts, including the Saturday closing she will offer to swap.
  await addShift(0, 1, 7, 15, "Opening barista");
  await addShift(0, 3, 7, 15, "Opening barista");
  await addShift(0, 4, 11, 19, "Mid barista");
  const mayaSaturdayShift = await addShift(
    0,
    5,
    15,
    23,
    "Closing barista",
    "Closing checklist + till count",
  );

  // Leo (1) — already at 40h, so taking another shift pushes him over the cap.
  await addShift(1, 0, 7, 15, "Opening barista");
  await addShift(1, 1, 11, 19, "Mid barista");
  await addShift(1, 2, 7, 15, "Opening barista");
  await addShift(1, 3, 11, 19, "Mid barista");
  await addShift(1, 4, 11, 19, "Mid barista");

  // Sam (2) — has a Sunday opening right after the Saturday closing, so rest is only 8h.
  await addShift(2, 0, 15, 23, "Closing barista");
  await addShift(2, 2, 15, 23, "Closing barista");
  await addShift(2, 4, 15, 23, "Closing barista");
  await addShift(2, 6, 7, 15, "Opening barista");

  // Tessa (3) — 24h scheduled, free Saturday evening, same role: the clean cover.
  await addShift(3, 0, 11, 19, "Mid barista");
  await addShift(3, 1, 7, 15, "Opening barista");
  await addShift(3, 3, 7, 15, "Opening barista");

  // Priya (4) — shift lead; role guard blocks her from a barista shift.
  await addShift(4, 1, 11, 19, "Floor lead");
  await addShift(4, 3, 11, 19, "Floor lead");
  await addShift(4, 6, 11, 19, "Floor lead");

  // Noah (5) — kitchen; also posts a second swap request.
  await addShift(5, 0, 8, 16, "Kitchen prep");
  const noahWednesdayShift = await addShift(5, 2, 8, 16, "Kitchen prep");
  await addShift(5, 4, 8, 16, "Kitchen prep");
  await addShift(5, 5, 8, 16, "Kitchen prep");
  await addShift(5, 6, 8, 16, "Kitchen prep");

  // Elena (6) — store manager.
  await addShift(6, 0, 9, 17, "Store manager");
  await addShift(6, 2, 9, 17, "Store manager");
  await addShift(6, 4, 9, 17, "Store manager");

  const saturdayStart = weekStart + 5 * DAY_MS + 15 * HOUR_MS;
  const saturdayEnd = weekStart + 5 * DAY_MS + 23 * HOUR_MS;
  const wednesdayStart = weekStart + 2 * DAY_MS + 8 * HOUR_MS;
  const wednesdayEnd = weekStart + 2 * DAY_MS + 16 * HOUR_MS;

  await ctx.db.insert("swapRequests", {
    orgId,
    shiftId: mayaSaturdayShift,
    requesterId: members[0].id,
    reason: "Family event out of town — need coverage for the closing shift.",
    status: "open",
    createdAt: now - 6 * HOUR_MS,
  });

  await ctx.db.insert("swapRequests", {
    orgId,
    shiftId: noahWednesdayShift,
    requesterId: members[5].id,
    reason: "Dentist appointment in the morning — happy to trade for another kitchen shift.",
    status: "open",
    createdAt: now - 3 * HOUR_MS,
  });

  await ctx.db.insert("auditLogs", {
    orgId,
    actorId: members[6].id,
    actorLabel: "Elena Rossi",
    action: "schedule_published",
    detail: "Published next week's rota — 27 shifts across 7 teammates.",
    automated: false,
    createdAt: now - 20 * HOUR_MS,
  });

  await ctx.db.insert("auditLogs", {
    orgId,
    actorId: members[0].id,
    actorLabel: "Maya Chen",
    action: "swap_requested",
    detail: `Requested cover for ${formatWindowUtc(saturdayStart, saturdayEnd)} closing barista.`,
    automated: false,
    createdAt: now - 6 * HOUR_MS,
  });

  await ctx.db.insert("auditLogs", {
    orgId,
    actorId: members[5].id,
    actorLabel: "Noah Kim",
    action: "swap_requested",
    detail: `Requested cover for ${formatWindowUtc(wednesdayStart, wednesdayEnd)} kitchen prep.`,
    automated: false,
    createdAt: now - 3 * HOUR_MS,
  });

  await ctx.db.insert("auditLogs", {
    orgId,
    actorLabel: "ShiftLoom automation",
    action: "policy_guard_online",
    detail: "Mastra swap-policy-guard armed with the team's four-point swap policy.",
    automated: true,
    createdAt: now - 19 * HOUR_MS,
  });

  return orgId;
};

export const ensureDemo = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", DEMO_SLUG))
      .unique();
    if (existing) return existing._id;
    return await seedDemoData(ctx, Date.now());
  },
});

export const resetDemo = mutation({
  args: {},
  handler: async (ctx) => {
    const existing = await ctx.db
      .query("orgs")
      .withIndex("by_slug", (q) => q.eq("slug", DEMO_SLUG))
      .unique();

    if (existing) {
      const orgId = existing._id;
      const offers = await ctx.db
        .query("offers")
        .withIndex("by_org", (q) => q.eq("orgId", orgId))
        .collect();
      for (const doc of offers) await ctx.db.delete(doc._id);

      const requests = await ctx.db
        .query("swapRequests")
        .withIndex("by_org_created", (q) => q.eq("orgId", orgId))
        .collect();
      for (const doc of requests) await ctx.db.delete(doc._id);

      const shifts = await ctx.db
        .query("shifts")
        .withIndex("by_org_start", (q) => q.eq("orgId", orgId))
        .collect();
      for (const doc of shifts) await ctx.db.delete(doc._id);

      const members = await ctx.db
        .query("members")
        .withIndex("by_org", (q) => q.eq("orgId", orgId))
        .collect();
      for (const doc of members) await ctx.db.delete(doc._id);

      const logs = await ctx.db
        .query("auditLogs")
        .withIndex("by_org_created", (q) => q.eq("orgId", orgId))
        .collect();
      for (const doc of logs) await ctx.db.delete(doc._id);

      await ctx.db.delete(orgId);
    }

    return await seedDemoData(ctx, Date.now());
  },
});
