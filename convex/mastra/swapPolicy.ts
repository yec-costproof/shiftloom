"use node";

import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import {
  DAY_MS,
  HOUR_MS,
  formatWindowUtc,
  overlapMs,
  round1,
  startOfWeekUtc,
  WORKFLOW_ID,
} from "../lib/time";

/**
 * Swap Policy Guard — a Mastra workflow that checks a proposed shift swap
 * against the store's scheduling policy.
 *
 * normalizeOffer -> parallel(weekly_hours, rest_window, role_match, notice_period)
 *                -> verdict
 */

const shiftSchema = z.object({
  id: z.string(),
  title: z.string(),
  role: z.string(),
  startAt: z.number(),
  endAt: z.number(),
});

const policySchema = z.object({
  maxWeeklyHours: z.number(),
  overtimeThreshold: z.number(),
  minRestHours: z.number(),
  swapNoticeHours: z.number(),
  requireRoleMatch: z.boolean(),
});

export const swapPolicyInputSchema = z.object({
  offerId: z.string(),
  now: z.number(),
  requester: z.object({
    id: z.string(),
    name: z.string(),
    role: z.string(),
  }),
  offerer: z.object({
    id: z.string(),
    name: z.string(),
    role: z.string(),
  }),
  shift: shiftSchema,
  reason: z.string(),
  policy: policySchema,
  offererShifts: z.array(shiftSchema),
});

const normalizedSchema = swapPolicyInputSchema.extend({
  existingShifts: z.array(shiftSchema),
  weekStart: z.number(),
  weekEnd: z.number(),
  shiftHours: z.number(),
});

const weeklyHoursSchema = z.object({
  id: z.literal("weekly_hours"),
  label: z.literal("Weekly hour cap"),
  passed: z.boolean(),
  severity: z.literal("blocking"),
  detail: z.string(),
  existingWeeklyHours: z.number(),
  projectedWeeklyHours: z.number(),
  overtimeHours: z.number(),
});

const restWindowSchema = z.object({
  id: z.literal("rest_window"),
  label: z.literal("Rest window"),
  passed: z.boolean(),
  severity: z.literal("blocking"),
  detail: z.string(),
  restBeforeHours: z.number(),
  restAfterHours: z.number(),
});

const roleMatchSchema = z.object({
  id: z.literal("role_match"),
  label: z.literal("Role match"),
  passed: z.boolean(),
  severity: z.literal("blocking"),
  detail: z.string(),
  matched: z.boolean(),
});

const noticePeriodSchema = z.object({
  id: z.literal("notice_period"),
  label: z.literal("Swap notice"),
  passed: z.boolean(),
  severity: z.literal("blocking"),
  detail: z.string(),
  noticeHours: z.number(),
});

const checkSchema = z.object({
  id: z.string(),
  label: z.string(),
  passed: z.boolean(),
  severity: z.enum(["blocking", "warning"]),
  detail: z.string(),
});

const evaluationSchema = z.object({
  eligible: z.boolean(),
  fitScore: z.number(),
  summary: z.string(),
  projectedWeeklyHours: z.number(),
  existingWeeklyHours: z.number(),
  overtimeHours: z.number(),
  restBeforeHours: z.number(),
  restAfterHours: z.number(),
  noticeHours: z.number(),
  checks: z.array(checkSchema),
});

const normalizeOffer = createStep({
  id: "normalize-offer",
  inputSchema: swapPolicyInputSchema,
  outputSchema: normalizedSchema,
  execute: async ({ inputData }) => {
    const existingShifts = inputData.offererShifts
      .filter((shift) => shift.id !== inputData.shift.id)
      .slice()
      .sort((a, b) => a.startAt - b.startAt);

    const weekStart = startOfWeekUtc(inputData.shift.startAt);
    return {
      ...inputData,
      existingShifts,
      weekStart,
      weekEnd: weekStart + 7 * DAY_MS,
      shiftHours: Math.max(0, (inputData.shift.endAt - inputData.shift.startAt) / HOUR_MS),
    };
  },
});

const weeklyHoursStep = createStep({
  id: "weekly-hours",
  inputSchema: normalizedSchema,
  outputSchema: weeklyHoursSchema,
  execute: async ({ inputData }) => {
    const { existingShifts, weekStart, weekEnd, shiftHours, policy } = inputData;
    const inWeek = existingShifts.filter(
      (shift) => shift.startAt >= weekStart && shift.startAt < weekEnd,
    );
    const existingMs = inWeek.reduce(
      (sum, shift) => sum + overlapMs(shift.startAt, shift.endAt, weekStart, weekEnd),
      0,
    );

    const existingWeeklyHours = round1(existingMs / HOUR_MS);
    const projectedWeeklyHours = round1(existingWeeklyHours + shiftHours);
    const overtimeHours = round1(
      Math.max(0, projectedWeeklyHours - policy.overtimeThreshold),
    );
    const passed = projectedWeeklyHours <= policy.maxWeeklyHours + 0.001;

    let detail: string;
    if (passed) {
      detail =
        overtimeHours > 0
          ? `${projectedWeeklyHours.toFixed(1)}h scheduled — ${overtimeHours.toFixed(1)}h into overtime, still under the ${policy.maxWeeklyHours}h cap`
          : `${projectedWeeklyHours.toFixed(1)}h scheduled — ${(policy.maxWeeklyHours - projectedWeeklyHours).toFixed(1)}h under the ${policy.maxWeeklyHours}h cap`;
    } else {
      detail = `Would reach ${projectedWeeklyHours.toFixed(1)}h — ${(projectedWeeklyHours - policy.maxWeeklyHours).toFixed(1)}h over the ${policy.maxWeeklyHours}h cap`;
    }

    return {
      id: "weekly_hours" as const,
      label: "Weekly hour cap" as const,
      passed,
      severity: "blocking" as const,
      detail,
      existingWeeklyHours,
      projectedWeeklyHours,
      overtimeHours,
    };
  },
});

const restWindowStep = createStep({
  id: "rest-window",
  inputSchema: normalizedSchema,
  outputSchema: restWindowSchema,
  execute: async ({ inputData }) => {
    const { existingShifts, shift, policy } = inputData;

    const overlap = existingShifts.find(
      (other) => other.startAt < shift.endAt && other.endAt > shift.startAt,
    );

    if (overlap) {
      return {
        id: "rest_window" as const,
        label: "Rest window" as const,
        passed: false,
        severity: "blocking" as const,
        detail: `Overlaps an existing shift (${overlap.title}, ${formatWindowUtc(overlap.startAt, overlap.endAt)})`,
        restBeforeHours: 0,
        restAfterHours: 0,
      };
    }

    const before = existingShifts
      .filter((other) => other.endAt <= shift.startAt)
      .at(-1);
    const after = existingShifts.find((other) => other.startAt >= shift.endAt);

    // 999 is a sentinel meaning "no adjacent shift on that side".
    let restBeforeHours = 999;
    let restAfterHours = 999;
    if (before) {
      restBeforeHours = round1((shift.startAt - before.endAt) / HOUR_MS);
    }
    if (after) {
      restAfterHours = round1((after.startAt - shift.endAt) / HOUR_MS);
    }

    const minRest = Math.min(restBeforeHours, restAfterHours);
    const passed = minRest >= policy.minRestHours;

    const parts: string[] = [];
    if (before) parts.push(`${restBeforeHours.toFixed(1)}h rest before`);
    if (after) parts.push(`${restAfterHours.toFixed(1)}h rest after`);

    let detail: string;
    if (parts.length === 0) {
      detail = "No adjacent shifts — clear on both sides of the swap";
    } else if (passed) {
      detail = `Cleared with ${parts.join(" and ")} the swap (policy minimum ${policy.minRestHours}h)`;
    } else {
      detail = `${parts.join(" and ")} the swap is below the ${policy.minRestHours}h rest minimum`;
    }

    return {
      id: "rest_window" as const,
      label: "Rest window" as const,
      passed,
      severity: "blocking" as const,
      detail,
      restBeforeHours,
      restAfterHours,
    };
  },
});

const roleMatchStep = createStep({
  id: "role-match",
  inputSchema: normalizedSchema,
  outputSchema: roleMatchSchema,
  execute: async ({ inputData }) => {
    const { offerer, shift, policy } = inputData;
    const matches = offerer.role === shift.role;
    const passed = !policy.requireRoleMatch || matches;

    let detail: string;
    if (matches) {
      detail = `${offerer.name} is a ${offerer.role} — matches the ${shift.role} shift`;
    } else if (policy.requireRoleMatch) {
      detail = `Shift needs a ${shift.role}; ${offerer.name} is a ${offerer.role}`;
    } else {
      detail = `${offerer.name} is a ${offerer.role}; cross-role cover is allowed by policy`;
    }

    return {
      id: "role_match" as const,
      label: "Role match" as const,
      passed,
      severity: "blocking" as const,
      detail,
      matched: matches,
    };
  },
});

const noticePeriodStep = createStep({
  id: "notice-period",
  inputSchema: normalizedSchema,
  outputSchema: noticePeriodSchema,
  execute: async ({ inputData }) => {
    const { shift, now, policy } = inputData;
    const noticeHours = round1(Math.max(0, (shift.startAt - now) / HOUR_MS));
    const passed = noticeHours >= policy.swapNoticeHours;

    const detail = passed
      ? `${noticeHours.toFixed(1)}h of notice before the shift — policy asks for ${policy.swapNoticeHours}h`
      : `Only ${noticeHours.toFixed(1)}h of notice — policy asks for at least ${policy.swapNoticeHours}h`;

    return {
      id: "notice_period" as const,
      label: "Swap notice" as const,
      passed,
      severity: "blocking" as const,
      detail,
      noticeHours,
    };
  },
});

const verdictStep = createStep({
  id: "verdict",
  inputSchema: z.object({
    "weekly-hours": weeklyHoursSchema,
    "rest-window": restWindowSchema,
    "role-match": roleMatchSchema,
    "notice-period": noticePeriodSchema,
  }),
  outputSchema: evaluationSchema,
  execute: async ({ inputData }) => {
    const weekly = inputData["weekly-hours"];
    const rest = inputData["rest-window"];
    const role = inputData["role-match"];
    const notice = inputData["notice-period"];

    const checks = [
      {
        id: weekly.id,
        label: weekly.label,
        passed: weekly.passed,
        severity: weekly.severity,
        detail: weekly.detail,
      },
      {
        id: rest.id,
        label: rest.label,
        passed: rest.passed,
        severity: rest.severity,
        detail: rest.detail,
      },
      {
        id: role.id,
        label: role.label,
        passed: role.passed,
        severity: role.severity,
        detail: role.detail,
      },
      {
        id: notice.id,
        label: notice.label,
        passed: notice.passed,
        severity: notice.severity,
        detail: notice.detail,
      },
    ];

    const failed = checks.filter((check) => !check.passed);
    const eligible = failed.length === 0;
    const fitScore = Math.round((checks.filter((check) => check.passed).length / checks.length) * 100);

    const restParts: string[] = [];
    if (rest.restBeforeHours < 900) {
      restParts.push(`${rest.restBeforeHours.toFixed(1)}h rest before`);
    }
    if (rest.restAfterHours < 900) {
      restParts.push(`${rest.restAfterHours.toFixed(1)}h rest after`);
    }
    const restSummary =
      restParts.length > 0 ? restParts.join(" and ") : "no adjacent shifts";

    const roleSummary = role.matched
      ? "role match confirmed"
      : "cross-role cover allowed by policy";
    const summary = eligible
      ? `Clears all four checks — ${weekly.projectedWeeklyHours.toFixed(1)}h scheduled${
          weekly.overtimeHours > 0
            ? ` (${weekly.overtimeHours.toFixed(1)}h overtime)`
            : ""
        }, ${restSummary}, ${roleSummary}, ${notice.noticeHours.toFixed(1)}h notice.`
      : `Blocked by ${failed.map((check) => check.label.toLowerCase()).join(", ")} — ${failed[0]?.detail ?? "review the checks"}.`;

    return {
      eligible,
      fitScore,
      summary,
      projectedWeeklyHours: weekly.projectedWeeklyHours,
      existingWeeklyHours: weekly.existingWeeklyHours,
      overtimeHours: weekly.overtimeHours,
      restBeforeHours: rest.restBeforeHours,
      restAfterHours: rest.restAfterHours,
      noticeHours: notice.noticeHours,
      checks,
    };
  },
});

export const swapPolicyWorkflow = createWorkflow({
  id: WORKFLOW_ID,
  inputSchema: swapPolicyInputSchema,
  outputSchema: evaluationSchema,
})
  .then(normalizeOffer)
  .parallel([weeklyHoursStep, restWindowStep, roleMatchStep, noticePeriodStep])
  .then(verdictStep)
  .commit();

export type SwapPolicyInput = z.infer<typeof swapPolicyInputSchema>;
export type SwapEvaluation = z.infer<typeof evaluationSchema>;

export async function runSwapPolicyWorkflow(input: SwapPolicyInput): Promise<{
  evaluation: SwapEvaluation;
  runId: string;
  steps: string[];
}> {
  const run = await swapPolicyWorkflow.createRun();
  const result = await run.start({ inputData: input });

  if (result.status !== "success" || !result.result) {
    const failed = Object.entries(result.steps ?? {})
      .filter(([, step]) => step && typeof step === "object" && "status" in step && step.status === "failed")
      .map(([name]) => name);
    throw new Error(
      `Swap policy workflow did not finish (${result.status}${failed.length ? `: ${failed.join(", ")}` : ""})`,
    );
  }

  const steps = Object.keys(result.steps ?? {}).filter(
    (key) => key !== "input" && key !== "verdict",
  );

  return {
    evaluation: result.result,
    runId: run.runId,
    steps,
  };
}
