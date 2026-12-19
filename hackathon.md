# Hackathon log

- **Project:** ShiftLoom
- **Event:** Build Break
- **What it does:** Realtime shift-swap board where teammates offer to cover shifts, a Mastra workflow checks every offer against weekly hours, rest, role and notice rules, and managers approve cleared swaps that update the rota live.
- **Live app:** https://confident-mongoose-95.convex.site
- **Repo:** https://github.com/yec-costproof/shiftloom
- **Frontend:** Convex static hosting
- **Convex deployment:** https://confident-mongoose-95.convex.cloud
- **Components:** @convex-dev/static-hosting
- **Partner stack:** convex, mastra
- **Convex features:** schema, indexes, queries, mutations, actions, crons, scheduled functions, realtime queries
- **Auth:** none
- **AI models:** none
- **Started:** 2026-12-19T20:54:56Z
- **Last updated:** 2026-12-19T20:58:35Z

## Partner evidence

- **Convex:** schema, realtime queries, mutations, Node actions, crons and scheduled functions, static hosting component (`convex/schema.ts`, `convex/board.ts`, `convex/swaps.ts`, `convex/offersNode.ts`, `convex/automation.ts`, `convex/crons.ts`, `convex/convex.config.ts`, `src/App.tsx`)
- **Mastra:** `swap-policy-guard` workflow runs four parallel policy checks for every offer inside a Convex Node action (`convex/mastra/swapPolicy.ts`, `convex/offersNode.ts`, `package.json`)

## Log

### 2026-12-19 - cc7ed27
Built ShiftLoom, a realtime shift-swap board for a seeded café rota. Teammates request cover and offer swaps; a Mastra `swap-policy-guard` workflow normalizes each offer and runs four parallel checks (weekly hours, rest window, role match, notice period) inside a Convex Node action, writing the verdict back to the board. Managers approve only cleared offers evaluated under the current policy; approval reassigns the shift, withdraws other offers and schedules an approval digest, while a 6-hour cron sweep closes started requests and logs reminders. Frontend is a Vite + React app served by Convex static hosting with persona switching, a live audit feed and an editable manager policy (`convex/schema.ts`, `convex/swaps.ts`, `convex/offersNode.ts`, `convex/mastra/swapPolicy.ts`, `convex/automation.ts`, `convex/crons.ts`, `src/App.tsx`). Convex features: schema, indexes, queries, mutations, actions, crons, scheduled functions, realtime queries. Partners: Convex, Mastra.

### 2026-12-19 - bdc06b6
Fixed the sticky nav scroll-spy to measure the policy column against the document, so Overview stays active at the top and anchor navigation highlights Swap desk, Rota, Team and Policy correctly (`src/App.tsx`).
