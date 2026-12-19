import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "sweep open swap requests",
  { hours: 6 },
  internal.automation.sweepOpenSwaps,
  {},
);

export default crons;
