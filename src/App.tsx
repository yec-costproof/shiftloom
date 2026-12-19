import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Info,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { Logo, Modal, PersonaMenu, ToastStack } from "./components/ui";
import { SwapDesk } from "./components/SwapDesk";
import { Rota } from "./components/Rota";
import { TeamSection } from "./components/TeamSection";
import { PolicySection } from "./components/PolicySection";
import { ActivityFeed, GuardCard } from "./components/Rail";
import { errorMessage } from "./lib/ui";
import {
  dayParts,
  formatHours,
  money,
  weekRange,
} from "./lib/format";
import { sentryEnabled } from "./lib/sentry";
import type { Policy, ToastItem, ToastTone } from "./lib/types";

const REPO_URL = "https://github.com/yec-costproof/shiftloom";
const BUILD_LOG_URL = `${REPO_URL}/blob/main/hackathon.md`;
const DEFAULT_VIEWER_ORDER = 3; // Tessa Grant — the clean cover in the seeded story.

const NAV_ITEMS = [
  { id: "overview", label: "Overview" },
  { id: "swaps", label: "Swap desk" },
  { id: "rota", label: "Rota" },
  { id: "team", label: "Team" },
  { id: "policy", label: "Policy" },
] as const;

type NavId = (typeof NAV_ITEMS)[number]["id"];

function isoWeek(ts: number): number {
  const date = new Date(ts);
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export default function App() {
  const org = useQuery(api.orgs.getDemo, {});
  const board = useQuery(api.board.getBoard, org ? { orgId: org._id } : "skip");

  const ensureDemo = useMutation(api.seed.ensureDemo);
  const resetDemo = useMutation(api.seed.resetDemo);
  const createRequest = useMutation(api.swaps.createRequest);
  const cancelRequest = useMutation(api.swaps.cancelRequest);
  const submitOffer = useMutation(api.swaps.submitOffer);
  const withdrawOffer = useMutation(api.swaps.withdrawOffer);
  const approveOffer = useMutation(api.swaps.approveOffer);
  const declineOffer = useMutation(api.swaps.declineOffer);
  const updatePolicy = useMutation(api.orgs.updatePolicy);
  const runReminderSweep = useMutation(api.automation.runReminderSweep);
  const evaluateOffer = useAction(api.offersNode.evaluateOffer);

  const [viewerOrder, setViewerOrder] = useState(DEFAULT_VIEWER_ORDER);
  const [now, setNow] = useState(() => Date.now());
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [lastSweep, setLastSweep] = useState<{
    checked: number;
    reminders: number;
    cancelled: number;
  } | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<NavId>("overview");
  const ensuredRef = useRef(false);
  const toastSeq = useRef(0);

  const dismissToast = useCallback((id: number) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: ToastTone, title: string, body?: string) => {
      const id = ++toastSeq.current;
      setToasts((previous) => [...previous.slice(-2), { id, tone, title, body }]);
      window.setTimeout(() => dismissToast(id), 7000);
    },
    [dismissToast],
  );

  // Create the demo workspace once if the database is empty.
  useEffect(() => {
    if (org !== null || ensuredRef.current) return;
    ensuredRef.current = true;
    ensureDemo().catch((error) => {
      setBootError(errorMessage(error));
    });
  }, [org, ensureDemo]);

  // Keep relative timestamps fresh.
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Scroll-spy for the sticky nav.
  useEffect(() => {
    if (!board) return;
    const onScroll = () => {
      const probe = window.scrollY + window.innerHeight * 0.3;
      let current: NavId = "overview";
      for (const item of NAV_ITEMS) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        const top = el.getBoundingClientRect().top + window.scrollY;
        if (top <= probe) current = item.id;
      }
      if (
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 8
      ) {
        current = "policy";
      }
      setActiveSection(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, [board]);

  const viewer = useMemo(() => {
    if (!board) return null;
    return (
      board.members.find((member) => member.order === viewerOrder) ??
      board.members[0] ??
      null
    );
  }, [board, viewerOrder]);

  const staleOfferCount = useMemo(() => {
    if (!board) return 0;
    const policyUpdatedAt = board.org.policyUpdatedAt;
    if (!policyUpdatedAt) return 0;
    let count = 0;
    for (const request of board.requests) {
      if (request.status !== "open") continue;
      for (const offer of request.offers) {
        if (
          offer.status !== "selected" &&
          offer.status !== "withdrawn" &&
          offer.status !== "declined" &&
          offer.evaluatedAt !== undefined &&
          offer.evaluatedAt < policyUpdatedAt
        ) {
          count += 1;
        }
      }
    }
    return count;
  }, [board]);

  const handleSelectViewer = useCallback(
    (memberId: Id<"members">) => {
      const chosen = board?.members.find((member) => member._id === memberId);
      if (!chosen) return;
      setViewerOrder(chosen.order);
      pushToast(
        "info",
        `Viewing as ${chosen.name}`,
        `${chosen.role}${chosen.manager ? " · Store Manager privileges on" : " · teammate view"}`,
      );
    },
    [board, pushToast],
  );

  const handleOffer = useCallback(
    async (requestId: Id<"swapRequests">) => {
      if (!viewer || !board) return;
      try {
        const offerId = await submitOffer({ requestId, offererId: viewer._id });
        pushToast(
          "info",
          "Offer raised — checking the policy",
          `${viewer.name} offered to cover. Mastra swap-policy-guard is running the four checks.`,
        );
        try {
          const evaluation = await evaluateOffer({ offerId });
          if (evaluation?.eligible) {
            pushToast("success", "Cleared by the policy guard", evaluation.summary);
          } else {
            pushToast(
              "amber",
              "Blocked by the policy guard",
              evaluation?.summary ?? "This offer did not clear every check.",
            );
          }
        } catch (error) {
          pushToast("error", "Policy check didn't finish", errorMessage(error));
        }
      } catch (error) {
        pushToast("error", "Couldn't submit the offer", errorMessage(error));
      }
    },
    [viewer, board, submitOffer, evaluateOffer, pushToast],
  );

  const handleEvaluate = useCallback(
    async (offerId: Id<"offers">) => {
      try {
        const evaluation = await evaluateOffer({ offerId });
        if (evaluation?.eligible) {
          pushToast("success", "Cleared again under the current policy", evaluation.summary);
        } else {
          pushToast(
            "amber",
            "Still blocked by the policy guard",
            evaluation?.summary ?? "This offer did not clear every check.",
          );
        }
      } catch (error) {
        pushToast("error", "Policy check didn't finish", errorMessage(error));
      }
    },
    [evaluateOffer, pushToast],
  );

  const handleWithdraw = useCallback(
    async (offerId: Id<"offers">) => {
      if (!viewer) return;
      try {
        await withdrawOffer({ offerId, actorId: viewer._id });
        pushToast("info", "Offer withdrawn", "It's off the board — the request is open for someone else.");
      } catch (error) {
        pushToast("error", "Couldn't withdraw the offer", errorMessage(error));
      }
    },
    [viewer, withdrawOffer, pushToast],
  );

  const handleApprove = useCallback(
    async (offerId: Id<"offers">) => {
      if (!viewer || !board) return;
      const request = board.requests.find((item) =>
        item.offers.some((offer) => offer._id === offerId),
      );
      const offer = request?.offers.find((item) => item._id === offerId);
      try {
        await approveOffer({ offerId, managerId: viewer._id });
        const where =
          request?.shift && offer?.offerer
            ? `${offer.offerer.name} now covers ${request.shift.title.toLowerCase()} for ${request.requester?.name.split(" ")[0] ?? "the requester"}. The rota is updated live.`
            : "The rota is updated live for everyone.";
        pushToast("success", "Swap approved — rota updated", where);
      } catch (error) {
        pushToast("error", "Couldn't approve the swap", errorMessage(error));
      }
    },
    [viewer, board, approveOffer, pushToast],
  );

  const handleDecline = useCallback(
    async (offerId: Id<"offers">) => {
      if (!viewer) return;
      try {
        await declineOffer({ offerId, managerId: viewer._id });
        pushToast("info", "Offer declined", "The request stays open for other teammates.");
      } catch (error) {
        pushToast("error", "Couldn't decline the offer", errorMessage(error));
      }
    },
    [viewer, declineOffer, pushToast],
  );

  const handleCancel = useCallback(
    async (requestId: Id<"swapRequests">) => {
      if (!viewer) return;
      try {
        await cancelRequest({ requestId, actorId: viewer._id });
        pushToast("info", "Swap request cancelled", "The shift stays on the original teammate's rota.");
      } catch (error) {
        pushToast("error", "Couldn't cancel the request", errorMessage(error));
      }
    },
    [viewer, cancelRequest, pushToast],
  );

  const handleCreateRequest = useCallback(
    async (shiftId: Id<"shifts">, reason: string): Promise<boolean> => {
      if (!viewer || !board) return false;
      try {
        await createRequest({
          orgId: board.org._id,
          shiftId,
          requesterId: viewer._id,
          reason,
        });
        pushToast(
          "success",
          "Swap request posted",
          "Teammates can now offer to cover. Their offers are policy-checked automatically.",
        );
        return true;
      } catch (error) {
        pushToast("error", "Couldn't post the request", errorMessage(error));
        return false;
      }
    },
    [viewer, board, createRequest, pushToast],
  );

  const handleSavePolicy = useCallback(
    async (policy: Policy): Promise<boolean> => {
      if (!viewer || !board) return false;
      try {
        await updatePolicy({ orgId: board.org._id, actorId: viewer._id, policy });
        pushToast(
          "success",
          "Policy saved",
          "Offers checked under the old rules are now flagged stale until they're re-run.",
        );
        return true;
      } catch (error) {
        pushToast("error", "Couldn't save the policy", errorMessage(error));
        return false;
      }
    },
    [viewer, board, updatePolicy, pushToast],
  );

  const handleSweep = useCallback(async () => {
    try {
      const result = await runReminderSweep({});
      setLastSweep(result);
      pushToast(
        "info",
        "Sweep finished",
        `Checked ${result.checked} open ${result.checked === 1 ? "request" : "requests"} · ${result.cancelled} auto-closed · ${result.reminders} ${result.reminders === 1 ? "reminder" : "reminders"} logged.`,
      );
    } catch (error) {
      pushToast("error", "Sweep failed", errorMessage(error));
    }
  }, [runReminderSweep, pushToast]);

  const handleReset = useCallback(async () => {
    if (resetBusy) return;
    setResetBusy(true);
    try {
      await resetDemo({});
      setResetOpen(false);
      setLastSweep(null);
      pushToast(
        "success",
        "Demo workspace reset",
        "Juniper & Co. is back to its original rota, two open swaps and the default policy.",
      );
    } catch (error) {
      pushToast("error", "Couldn't reset the demo", errorMessage(error));
    } finally {
      setResetBusy(false);
    }
  }, [resetBusy, resetDemo, pushToast]);

  if (bootError) {
    return (
      <BootScreen
        error={bootError}
        onRetry={() => {
          window.location.reload();
        }}
      />
    );
  }

  if (!board || !viewer) {
    return <BootScreen error={null} onRetry={() => window.location.reload()} />;
  }

  const weekLabel = weekRange(board.weekStart, board.weekEnd);
  const weekNumber = isoWeek(board.weekStart);
  const weekYear = dayParts(board.weekStart).year;
  const startParts = dayParts(board.weekStart);
  const endParts = dayParts(board.weekEnd - 1);

  const guardNote =
    staleOfferCount > 0
      ? `${staleOfferCount} stale ${staleOfferCount === 1 ? "check" : "checks"}`
      : "4 checks / offer";

  return (
    <div className="app">
      <header className="topbar">
        <div className="container topbar-inner">
          <a className="brand" href="#overview" aria-label="ShiftLoom — back to overview">
            <Logo />
            <span className="brand-copy">
              <span className="brand-name">ShiftLoom</span>
              <span className="brand-tag">for Juniper &amp; Co.</span>
            </span>
          </a>

          <nav className="main-nav" aria-label="Page sections">
            {NAV_ITEMS.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className={activeSection === item.id ? "is-active" : undefined}
                aria-current={activeSection === item.id ? "true" : undefined}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="topbar-actions">
            <PersonaMenu
              members={board.members}
              current={viewer}
              onSelect={handleSelectViewer}
            />
            <button
              type="button"
              className="reset-btn"
              onClick={() => setResetOpen(true)}
              aria-label="Reset demo workspace"
              title="Reset demo workspace"
              data-testid="open-reset"
            >
              <RotateCcw size={16} />
              <span className="reset-label">Reset demo</span>
            </button>
          </div>
        </div>
      </header>

      <main>
        <section className="hero" id="overview">
          <div className="container hero-grid">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="pulse-dot" aria-hidden="true" />
                Live demo workspace · {board.org.name}
              </div>
              <h1 className="hero-title">
                Cover found.
                <br />
                Rules checked.
                <br />
                <em>Rota woven.</em>
              </h1>
              <p className="hero-lede">
                ShiftLoom is a live swap board for small teams. Teammates offer to cover, a{" "}
                <strong>Mastra workflow</strong> tests every offer against your hours, rest,
                role and notice policy, and managers approve with one click.
              </p>
              <div className="hero-cta">
                <a className="btn btn-primary btn-lg" href="#swaps">
                  Open the swap desk
                  <ArrowDownRight size={18} />
                </a>
                <a className="btn btn-ghost btn-lg" href="#guard">
                  <ShieldCheck size={17} />
                  See how the guard works
                </a>
              </div>

              <div className="hero-steps" aria-label="How ShiftLoom works">
                <div className="hero-step">
                  <span className="step-num">1</span>
                  <div>
                    <strong>Offer to cover</strong>
                    <span>One click from the swap desk or your rota.</span>
                  </div>
                </div>
                <div className="hero-step">
                  <span className="step-num">2</span>
                  <div>
                    <strong>Policy checked</strong>
                    <span>Mastra runs four rules in about a second.</span>
                  </div>
                </div>
                <div className="hero-step">
                  <span className="step-num">3</span>
                  <div>
                    <strong>Manager approves</strong>
                    <span>The rota updates live for everyone.</span>
                  </div>
                </div>
              </div>

              <p className="hero-note">
                <Info size={14} />
                No sign-in needed for this demo — switch personas from the top right to try
                both sides of a swap.
              </p>
            </div>

            <aside className="pass-card" aria-label="Next week at a glance">
              <div className="weave-band" aria-hidden="true" />
              <div className="pass-body">
                <div className="pass-head">
                  <div>
                    <span className="pass-kicker">Rota pass · next week</span>
                    <h2 className="pass-org">{board.org.name}</h2>
                    <div className="pass-range">
                      <CalendarDays size={15} />
                      <span>{weekLabel}</span>
                    </div>
                  </div>
                  <div className="pass-stamp" aria-hidden="true">
                    <span>WEEK</span>
                    <strong>{weekNumber}</strong>
                    <span>{weekYear}</span>
                  </div>
                </div>

                <div className="pass-perf" aria-hidden="true" />

                <div className="pass-stats">
                  <div className="pass-stat">
                    <span className="stat-label">Scheduled</span>
                    <span className="stat-value">{formatHours(board.totals.hours)}</span>
                    <span className="stat-sub">
                      across {board.totals.shifts} shifts, {startParts.dow}–{endParts.dow}
                    </span>
                  </div>
                  <div className="pass-stat">
                    <span className="stat-label">Open swaps</span>
                    <span className="stat-value">{board.totals.openRequests}</span>
                    <span className="stat-sub">
                      {board.totals.openRequests > 0
                        ? "waiting for cover"
                        : "everyone's covered"}
                    </span>
                  </div>
                  <div className="pass-stat">
                    <span className="stat-label">Overtime watch</span>
                    <span className="stat-value">{board.totals.overtimeRisk}</span>
                    <span className="stat-sub">
                      above {board.org.policy.overtimeThreshold}h threshold
                    </span>
                  </div>
                  <div className="pass-stat">
                    <span className="stat-label">Forecast wages</span>
                    <span className="stat-value">{money(board.totals.laborCost, 0)}</span>
                    <span className="stat-sub">at current hourly rates</span>
                  </div>
                </div>

                <div className="pass-perf pass-perf-bottom" aria-hidden="true" />

                <div className="pass-foot">
                  <span className="live-badge">
                    <span className="live-dot" aria-hidden="true" />
                    Live via Convex
                  </span>
                  <span className="pass-guard">
                    <Sparkles size={13} />
                    Mastra guard armed · {guardNote}
                  </span>
                </div>
              </div>
            </aside>
          </div>
        </section>

        <SwapDesk
          board={board}
          viewer={viewer}
          now={now}
          onOffer={handleOffer}
          onEvaluate={handleEvaluate}
          onWithdraw={handleWithdraw}
          onApprove={handleApprove}
          onDecline={handleDecline}
          onCancel={handleCancel}
        />

        <Rota board={board} viewer={viewer} onRequestSwap={handleCreateRequest} />

        <TeamSection board={board} viewer={viewer} />

        <section className="section closing-section" aria-labelledby="policy-title">
          <div className="container closing-grid">
            <div className="closing-main" id="policy">
              <PolicySection
                org={board.org}
                viewer={viewer}
                now={now}
                staleOfferCount={staleOfferCount}
                onSavePolicy={handleSavePolicy}
                onSwitchManager={() => {
                  const manager = board.members.find((member) => member.manager);
                  if (manager) {
                    setViewerOrder(manager.order);
                    pushToast(
                      "info",
                      `Viewing as ${manager.name}`,
                      "Store Manager privileges are on — you can edit the policy and approve swaps.",
                    );
                  }
                }}
              />
            </div>
            <aside className="closing-rail" aria-label="Automation and live activity">
              <GuardCard viewer={viewer} lastSweep={lastSweep} onRunSweep={handleSweep} />
              <ActivityFeed logs={board.auditLogs} now={now} />
            </aside>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Logo size={32} />
            <div>
              <strong>ShiftLoom</strong>
              <span>Cover found. Rules checked. Rota woven.</span>
            </div>
          </div>
          <p className="footer-note">
            A realtime rota swap board built for <strong>Convex Build Break</strong> with
            Convex, Mastra, React and Vite.
            {sentryEnabled ? " Error monitoring by Sentry." : ""}
          </p>
          <div className="footer-links">
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              GitHub repo <ArrowUpRight size={14} />
            </a>
            <a href={BUILD_LOG_URL} target="_blank" rel="noreferrer">
              Build log <ArrowUpRight size={14} />
            </a>
            <button type="button" className="link-btn" onClick={() => setResetOpen(true)}>
              Reset demo
            </button>
          </div>
        </div>
        <div className="container footer-base">
          <span>Demo workspace · Juniper &amp; Co. Coffee is a fictional café.</span>
          <span>Woven with Convex + Mastra</span>
        </div>
      </footer>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />

      <Modal
        open={resetOpen}
        onClose={() => {
          if (!resetBusy) setResetOpen(false);
        }}
        eyebrow="Fresh start"
        title="Reset the demo workspace?"
        maxWidth={470}
      >
        <p className="modal-text">
          This restores <strong>{board.org.name}</strong> to its original rota, two open swap
          requests, the seeded audit trail and the default swap policy. Offers you&rsquo;ve
          made or approved will be cleared.
        </p>
        <div className="reset-preview">
          <span>
            <strong>7</strong> teammates
          </span>
          <span>
            <strong>27</strong> shifts
          </span>
          <span>
            <strong>2</strong> open swaps
          </span>
          <span>
            <strong>40h</strong> cap
          </span>
        </div>
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setResetOpen(false)}
            disabled={resetBusy}
          >
            Keep my changes
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleReset}
            disabled={resetBusy}
            data-testid="confirm-reset"
          >
            {resetBusy ? (
              <LoaderCircle size={16} className="spin" />
            ) : (
              <RotateCcw size={16} />
            )}
            {resetBusy ? "Resetting…" : "Reset workspace"}
          </button>
        </div>
      </Modal>
    </div>
  );
}

function BootScreen({
  error,
  onRetry,
}: {
  error: string | null;
  onRetry: () => void;
}) {
  return (
    <div className="boot">
      <div className="boot-card">
        <Logo size={46} />
        <span className="boot-kicker">ShiftLoom</span>
        {error ? (
          <>
            <h1 className="boot-title">The loom jammed.</h1>
            <p className="boot-text" role="alert">
              {error}
            </p>
            <button type="button" className="btn btn-primary" onClick={onRetry}>
              <RotateCcw size={16} /> Try again
            </button>
          </>
        ) : (
          <>
            <h1 className="boot-title">Threading next week&rsquo;s rota…</h1>
            <p className="boot-text">
              Connecting to the live Convex workspace and waking the Mastra guard.
            </p>
            <div className="boot-loom" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
