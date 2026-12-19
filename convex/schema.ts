import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  evaluationValidator,
  offerStatusValidator,
  policyValidator,
  requestStatusValidator,
} from "./validators";

export default defineSchema({
  orgs: defineTable({
    name: v.string(),
    slug: v.string(),
    policy: policyValidator,
    policyUpdatedAt: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]),

  members: defineTable({
    orgId: v.id("orgs"),
    name: v.string(),
    role: v.string(),
    initials: v.string(),
    color: v.string(),
    hourlyRate: v.number(),
    manager: v.boolean(),
    order: v.number(),
  }).index("by_org", ["orgId"]),

  shifts: defineTable({
    orgId: v.id("orgs"),
    memberId: v.id("members"),
    title: v.string(),
    role: v.string(),
    notes: v.optional(v.string()),
    startAt: v.number(),
    endAt: v.number(),
  })
    .index("by_org_start", ["orgId", "startAt"])
    .index("by_org_member_start", ["orgId", "memberId", "startAt"]),

  swapRequests: defineTable({
    orgId: v.id("orgs"),
    shiftId: v.id("shifts"),
    requesterId: v.id("members"),
    reason: v.string(),
    status: requestStatusValidator,
    createdAt: v.number(),
    resolvedAt: v.optional(v.number()),
  })
    .index("by_org_status", ["orgId", "status"])
    .index("by_org_created", ["orgId", "createdAt"])
    .index("by_shift", ["shiftId"]),

  offers: defineTable({
    orgId: v.id("orgs"),
    swapRequestId: v.id("swapRequests"),
    offererId: v.id("members"),
    status: offerStatusValidator,
    evaluation: v.optional(evaluationValidator),
    workflowRunId: v.optional(v.string()),
    workflowSteps: v.optional(v.array(v.string())),
    createdAt: v.number(),
    evaluatedAt: v.optional(v.number()),
  })
    .index("by_org", ["orgId"])
    .index("by_request", ["swapRequestId"])
    .index("by_offerer", ["offererId"]),

  auditLogs: defineTable({
    orgId: v.id("orgs"),
    actorId: v.optional(v.id("members")),
    actorLabel: v.string(),
    action: v.string(),
    detail: v.string(),
    automated: v.boolean(),
    refId: v.optional(v.string()),
    createdAt: v.number(),
  }).index("by_org_created", ["orgId", "createdAt"]),
});
