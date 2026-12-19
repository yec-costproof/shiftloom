/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as automation from "../automation.js";
import type * as board from "../board.js";
import type * as crons from "../crons.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_sweep from "../lib/sweep.js";
import type * as lib_time from "../lib/time.js";
import type * as mastra_swapPolicy from "../mastra/swapPolicy.js";
import type * as offersData from "../offersData.js";
import type * as offersNode from "../offersNode.js";
import type * as orgs from "../orgs.js";
import type * as seed from "../seed.js";
import type * as swaps from "../swaps.js";
import type * as validators from "../validators.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  automation: typeof automation;
  board: typeof board;
  crons: typeof crons;
  "lib/audit": typeof lib_audit;
  "lib/sweep": typeof lib_sweep;
  "lib/time": typeof lib_time;
  "mastra/swapPolicy": typeof mastra_swapPolicy;
  offersData: typeof offersData;
  offersNode: typeof offersNode;
  orgs: typeof orgs;
  seed: typeof seed;
  swaps: typeof swaps;
  validators: typeof validators;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
