# ShiftLoom

**Cover found. Rules checked. Rota woven.**

ShiftLoom is a realtime shift-swap board for small teams. Teammates raise a hand to cover a shift, a **Mastra workflow** checks every offer against the store's swap policy, and a manager approves the cleared offer in one click — the rota updates live for everyone.

- **Live app:** https://confident-mongoose-95.convex.site
- **Build log:** [hackathon.md](./hackathon.md) (Convex Build Break, Week 1)
- **Stack:** Convex + Mastra + React + Vite

## What it does

Juniper & Co. Coffee is a seeded demo workspace with seven teammates and next week's 27-shift rota. No sign-in is needed: switch personas from the top-right menu to try both sides of a swap.

1. **Request cover** — from your rota, open a shift and post a swap request.
2. **Offer to cover** — any teammate can offer from the swap desk. Every offer is evaluated immediately by the Mastra `swap-policy-guard` workflow running inside a Convex Node action.
3. **Policy guard** — four blocking checks run in parallel:
   - `weekly_hours` — would the swap push the offerer past the weekly cap, or the requester into overtime?
   - `rest_window` — enough rest before and after the swapped shift (clopens caught).
   - `role_match` — same-role cover by default, toggleable by a manager.
   - `notice_period` — how far ahead the shift starts.
4. **Approve** — a manager can approve only an offer that passed and was evaluated under the current policy. Approval reassigns the shift, marks the request covered, withdraws the other offers, and logs an approval digest.

Change the policy as a manager and earlier offers are flagged **stale** until re-run. The seeded story: Tessa clears every check for Maya's closing barista shift, while Leo fails the weekly cap, Sam fails the rest window, and Priya fails the role match.

## Architecture

| Layer | What it does | Where |
|---|---|---|
| Schema | orgs, members, shifts, swapRequests, offers, auditLogs with indexes | `convex/schema.ts` |
| Policy guard | Deterministic Mastra workflow (`normalize-offer` → four parallel checks → `verdict`) | `convex/mastra/swapPolicy.ts` |
| Node action | Loads offer context, runs the workflow, saves the verdict or error | `convex/offersNode.ts`, `convex/offersData.ts` |
| Mutations | request, cancel, offer, withdraw, decline, approve with manager guard and revalidation | `convex/swaps.ts` |
| Policy | manager-only policy updates with clamping and audit log | `convex/orgs.ts` |
| Automation | 6-hour cron sweep, scheduled approval digest, on-demand reminder sweep | `convex/crons.ts`, `convex/automation.ts`, `convex/lib/sweep.ts` |
| Realtime board | one aggregated reactive query feeding the whole UI | `convex/board.ts`, `src/App.tsx` |
| Hosting | Convex static hosting component serving the Vite build | `convex/convex.config.ts` |

### Partner evidence

- **Convex** — schema, indexes, realtime queries, mutations, Node actions, crons, scheduled functions, and the static hosting component.
- **Mastra** — `createWorkflow` / `createStep` from `@mastra/core/workflows` implement `swap-policy-guard`, imported by the Convex Node action `convex/offersNode.ts` (`package.json`, `convex/mastra/swapPolicy.ts`, `convex/offersNode.ts`).

## Run locally

```bash
npm install
npx convex dev      # creates/uses your own Convex deployment
npm run dev         # http://localhost:5173
```

Set `VITE_CONVEX_URL` in `.env.local` (the Convex CLI writes it for you) or rely on the fallback in `src/main.tsx`. The app seeds the demo workspace on first load; **Reset demo** restores the original rota, requests and policy at any time.

Optional: set `VITE_SENTRY_DSN` at build time to enable the Sentry error boundary wired in `src/lib/sentry.ts`. Without a DSN the boundary still catches render errors and Sentry stays off.

### Build and typecheck

```bash
npm run build       # tsc --noEmit && vite build
npm run deploy      # deploy backend + frontend to Convex static hosting
```

### Verification

- `npx tsc --noEmit` — clean.
- Browser QA (Playwright, desktop 1440px + mobile 390px): Tessa clears all four checks; Leo blocked by weekly cap; Sam blocked by rest window; Priya blocked by role match; manager approval updates the rota; policy change marks the passed offer stale and blocks approval until re-run; disabling role match lets Priya clear Noah's kitchen request; reset restores the demo; zero console errors and zero horizontal overflow.

## Notes

- Juniper & Co. Coffee is a fictional café. All names, rates and shifts are seeded demo data.
- The demo is intentionally login-free; persona switching drives manager vs. teammate permissions.

Built for [Convex Build Break](https://buildbreak.sh).
