export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
export const DEMO_SLUG = "juniper-coffee";
export const DEMO_ORG_NAME = "Juniper & Co. Coffee";
export const WORKFLOW_ID = "swap-policy-guard";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Monday 00:00 UTC of the week containing ts. */
export function startOfWeekUtc(ts: number): number {
  const d = new Date(ts);
  const day = d.getUTCDay();
  const daysSinceMonday = (day + 6) % 7;
  return (
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) -
    daysSinceMonday * DAY_MS
  );
}

/** Monday 00:00 UTC of next week, so seeded shifts always have notice. */
export function startOfNextWeekUtc(ts: number): number {
  return startOfWeekUtc(ts) + 7 * DAY_MS;
}

export function endOfWeekUtc(ts: number): number {
  return startOfWeekUtc(ts) + 7 * DAY_MS;
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatHour(hour: number): string {
  const whole = Math.floor(hour) % 24;
  const minutes = Math.round((hour - Math.floor(hour)) * 60);
  const suffix = whole >= 12 ? "PM" : "AM";
  const display = whole % 12 === 0 ? 12 : whole % 12;
  return `${display}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

export function formatTimeUtc(ts: number): string {
  const d = new Date(ts);
  return `${formatHour(d.getUTCHours() + d.getUTCMinutes() / 60)}`;
}

export function formatWindowUtc(startAt: number, endAt: number): string {
  const start = new Date(startAt);
  const day = WEEKDAYS[start.getUTCDay()];
  return `${day} ${formatTimeUtc(startAt)}–${formatTimeUtc(endAt)}`;
}

export function formatLongDateUtc(ts: number): string {
  const d = new Date(ts);
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${WEEKDAYS[d.getUTCDay()]}, ${months[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** Overlap of [aStart, aEnd] and [bStart, bEnd] in milliseconds. */
export function overlapMs(
  aStart: number,
  aEnd: number,
  bStart: number,
  bEnd: number,
): number {
  return Math.max(0, Math.min(aEnd, bEnd) - Math.max(aStart, bStart));
}

export function describePolicy(policy: {
  maxWeeklyHours: number;
  overtimeThreshold: number;
  minRestHours: number;
  swapNoticeHours: number;
  requireRoleMatch: boolean;
}): string {
  const role = policy.requireRoleMatch
    ? "same-role cover only"
    : "cross-role cover allowed";
  return `Max ${policy.maxWeeklyHours}h/week (overtime after ${policy.overtimeThreshold}h), ${policy.minRestHours}h rest between shifts, ${policy.swapNoticeHours}h notice, ${role}.`;
}
