export type Tone = "neutral" | "terracotta" | "forest" | "amber" | "plum" | "ink" | "muted";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export function errorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const cleaned = raw
    .replace(/^\[Request ID: [^\]]+\]\s*/i, "")
    .replace(/^Server Error\s*/i, "")
    .replace(/^Uncaught Error:\s*/i, "")
    .replace(/^ConvexError:\s*/i, "")
    .trim();
  const firstLine = cleaned.split("\n")[0]?.trim();
  return firstLine || "Something went wrong. Please try again.";
}
