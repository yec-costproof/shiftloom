import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";

export type BoardData = NonNullable<FunctionReturnType<typeof api.board.getBoard>>;
export type MemberSummary = BoardData["members"][number];
export type ShiftView = BoardData["shifts"][number];
export type SwapRequestView = BoardData["requests"][number];
export type OfferView = SwapRequestView["offers"][number];
export type AuditLogView = BoardData["auditLogs"][number];
export type OrgView = NonNullable<BoardData["org"]>;
export type Policy = OrgView["policy"];
export type EvaluationCheck = NonNullable<OfferView["evaluation"]>["checks"][number];

export type ToastTone = "success" | "error" | "info" | "amber";
export type ToastItem = {
  id: number;
  tone: ToastTone;
  title: string;
  body?: string;
};
