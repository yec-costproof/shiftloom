const HOUR_MS = 60 * 60 * 1000;

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const WEEKDAYS_LONG = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
const MONTHS_SHORT = [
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
] as const;

/** All rota times are stored and displayed in UTC so every viewer sees the same week. */
export function clockTime(ts: number): string {
  const d = new Date(ts);
  const hours = d.getUTCHours();
  const minutes = d.getUTCMinutes();
  const suffix = hours >= 12 ? "PM" : "AM";
  const display = hours % 12 === 0 ? 12 : hours % 12;
  return `${display}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

export function timeRange(startAt: number, endAt: number): string {
  return `${clockTime(startAt)} \u2013 ${clockTime(endAt)}`;
}

export function shortWindow(startAt: number, endAt: number): string {
  const d = new Date(startAt);
  return `${WEEKDAYS_SHORT[d.getUTCDay()]} ${clockTime(startAt)} \u2013 ${clockTime(endAt)}`;
}

export function dayParts(ts: number) {
  const d = new Date(ts);
  return {
    dow: WEEKDAYS_SHORT[d.getUTCDay()],
    weekday: WEEKDAYS_LONG[d.getUTCDay()],
    day: String(d.getUTCDate()),
    month: MONTHS_SHORT[d.getUTCMonth()],
    monthIndex: d.getUTCMonth(),
    year: d.getUTCFullYear(),
  };
}

export function weekRange(startAt: number, endExclusive: number): string {
  const start = dayParts(startAt);
  const end = dayParts(endExclusive - 1);
  if (start.month === end.month) {
    return `${start.dow} ${start.day} \u2013 ${end.dow} ${end.day} ${end.month}`;
  }
  return `${start.dow} ${start.day} ${start.month} \u2013 ${end.dow} ${end.day} ${end.month}`;
}

export function longDate(ts: number): string {
  const d = dayParts(ts);
  return `${d.weekday}, ${d.day} ${d.month}`;
}

export function hoursBetween(startAt: number, endAt: number): number {
  return Math.round(((endAt - startAt) / HOUR_MS) * 10) / 10;
}

export function formatHours(hours: number): string {
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}

export function money(value: number, digits = 0): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function timeAgo(ts: number, now: number): string {
  const seconds = Math.max(0, Math.round((now - ts) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export function initialsFromName(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function describePolicyText(policy: {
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
