"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action } from "./_generated/server";
import { runSwapPolicyWorkflow } from "./mastra/swapPolicy";

/**
 * Runs the Mastra swap-policy-guard workflow for one offer, then stores the
 * structured verdict on the offer so the board stays in sync in real time.
 */
export const evaluateOffer = action({
  args: { offerId: v.id("offers") },
  handler: async (ctx, args) => {
    const context = await ctx.runQuery(internal.offersData.getOfferContext, {
      offerId: args.offerId,
    });

    if (!context) {
      throw new Error("Offer not found.");
    }
    if (context.requestStatus !== "open") {
      throw new Error("This swap request is no longer open.");
    }
    if (!["evaluating", "passed", "failed"].includes(context.offerStatus)) {
      throw new Error("This offer can no longer be evaluated.");
    }

    try {
      const result = await runSwapPolicyWorkflow({
        ...context.input,
        now: Date.now(),
      });

      await ctx.runMutation(internal.offersData.saveEvaluation, {
        offerId: args.offerId,
        evaluation: result.evaluation,
        workflowRunId: result.runId,
        workflowSteps: result.steps,
        policyUpdatedAt: context.policyUpdatedAt,
      });

      return result.evaluation;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await ctx.runMutation(internal.offersData.saveEvaluationError, {
        offerId: args.offerId,
        message: message.slice(0, 400),
      });
      throw new Error(`Policy workflow failed: ${message}`);
    }
  },
});
