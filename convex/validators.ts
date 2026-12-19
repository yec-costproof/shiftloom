import { v } from "convex/values";

export const policyValidator = v.object({
  maxWeeklyHours: v.number(),
  overtimeThreshold: v.number(),
  minRestHours: v.number(),
  swapNoticeHours: v.number(),
  requireRoleMatch: v.boolean(),
});

export const policyCheckValidator = v.object({
  id: v.string(),
  label: v.string(),
  passed: v.boolean(),
  severity: v.union(v.literal("blocking"), v.literal("warning")),
  detail: v.string(),
});

export const evaluationValidator = v.object({
  eligible: v.boolean(),
  fitScore: v.number(),
  summary: v.string(),
  projectedWeeklyHours: v.number(),
  existingWeeklyHours: v.number(),
  overtimeHours: v.number(),
  restBeforeHours: v.number(),
  restAfterHours: v.number(),
  noticeHours: v.number(),
  checks: v.array(policyCheckValidator),
});

export const requestStatusValidator = v.union(
  v.literal("open"),
  v.literal("approved"),
  v.literal("cancelled"),
);

export const offerStatusValidator = v.union(
  v.literal("evaluating"),
  v.literal("passed"),
  v.literal("failed"),
  v.literal("selected"),
  v.literal("withdrawn"),
  v.literal("declined"),
);
