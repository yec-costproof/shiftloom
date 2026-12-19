import { useState } from "react";
import {
  ArrowLeftRight,
  BadgeCheck,
  Ban,
  BellRing,
  CalendarClock,
  CalendarPlus,
  CircleAlert,
  CircleDot,
  FileCheck2,
  HandHeart,
  LoaderCircle,
  MoonStar,
  Play,
  Repeat2,
  ShieldCheck,
  ShieldX,
  SlidersHorizontal,
  TimerOff,
  Undo2,
  UserRoundCheck,
  Workflow,
  XCircle,
  Clock3,
  type LucideIcon,
} from "lucide-react";
import { cx } from "../lib/ui";
import { timeAgo } from "../lib/format";
import type { AuditLogView, MemberSummary } from "../lib/types";

type SweepResult = { checked: number; reminders: number; cancelled: number };
type FeedTone = "neutral" | "terracotta" | "forest" | "amber" | "plum" | "ink" | "muted";

export function GuardCard({
  viewer,
  lastSweep,
  onRunSweep,
}: {
  viewer: MemberSummary;
  lastSweep: SweepResult | null;
  onRunSweep: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onRunSweep();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="guard-card" id="guard">
      <div className="weave-band weave-band-thin" aria-hidden="true" />
      <div className="guard-inner">
        <div className="guard-eyebrow">
          <Workflow size={14} />
          Under the hood · Mastra workflow
        </div>
        <h3 className="guard-title">
          Four checks, one <em>swap-policy-guard</em>.
        </h3>
        <p className="guard-lead">
          Every offer triggers a Mastra workflow inside a Convex Node action. No offer is
          approved on a hunch — the verdict is written back to the board in realtime.
        </p>

        <div className="guard-pipeline">
          <div className="guard-stage">
            <span className="stage-num">01</span>
            <div className="stage-copy">
              <strong>normalize-offer</strong>
              <span>Collects the offerer&rsquo;s shifts and the Monday&ndash;Sunday week window.</span>
            </div>
          </div>
          <div className="guard-fanout" aria-hidden="true">
            <span />
            fan out · parallel
            <span />
          </div>
          <div className="guard-stage">
            <span className="stage-num">02</span>
            <div className="stage-copy">
              <strong>Four blocking checks</strong>
              <div className="stage-chips">
                <span>
                  <Clock3 size={12} /> weekly-hours
                </span>
                <span>
                  <MoonStar size={12} /> rest-window
                </span>
                <span>
                  <UserRoundCheck size={12} /> role-match
                </span>
                <span>
                  <CalendarClock size={12} /> notice-period
                </span>
              </div>
            </div>
          </div>
          <div className="guard-fanout" aria-hidden="true">
            <span />
            fan in · verdict
            <span />
          </div>
          <div className="guard-stage">
            <span className="stage-num">03</span>
            <div className="stage-copy">
              <strong>verdict</strong>
              <span>
                Writes eligible or blocked, a fit score and a plain-English reason onto the
                offer.
              </span>
            </div>
          </div>
        </div>

        <div className="guard-auto">
          <div className="guard-auto-head">
            <Repeat2 size={16} />
            <strong>Always-on sweep</strong>
            <span className="guard-tag">Convex cron · every 6h</span>
          </div>
          <p>
            A scheduled job sweeps open swaps: it closes requests whose shift has already
            started and logs a reminder when a swap starts within 72h with no cleared offer.
          </p>
          {viewer.manager ? (
            <button
              type="button"
              className="btn btn-guard btn-sm"
              onClick={run}
              disabled={busy}
              data-testid="run-sweep"
            >
              {busy ? <LoaderCircle size={14} className="spin" /> : <Play size={14} />}
              {busy ? "Sweeping…" : "Run sweep now"}
            </button>
          ) : (
            <span className="guard-auto-note">
              Managers can also trigger the sweep on demand from here.
            </span>
          )}
          {lastSweep ? (
            <div className="sweep-result" role="status">
              Last sweep: checked {lastSweep.checked} open{" "}
              {lastSweep.checked === 1 ? "request" : "requests"} · {lastSweep.cancelled}{" "}
              auto-closed · {lastSweep.reminders} reminders logged.
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

const ACTION_META: Record<
  string,
  { label: string; icon: LucideIcon; tone: FeedTone }
> = {
  schedule_published: { label: "Schedule published", icon: CalendarPlus, tone: "neutral" },
  swap_requested: { label: "Swap requested", icon: ArrowLeftRight, tone: "terracotta" },
  offer_submitted: { label: "Offer submitted", icon: HandHeart, tone: "plum" },
  policy_check_passed: { label: "Policy check passed", icon: ShieldCheck, tone: "forest" },
  policy_check_blocked: { label: "Policy check blocked", icon: ShieldX, tone: "terracotta" },
  policy_check_error: { label: "Policy check error", icon: CircleAlert, tone: "amber" },
  swap_approved: { label: "Swap approved", icon: BadgeCheck, tone: "forest" },
  offer_declined: { label: "Offer declined", icon: Ban, tone: "muted" },
  offer_withdrawn: { label: "Offer withdrawn", icon: Undo2, tone: "muted" },
  swap_cancelled: { label: "Swap cancelled", icon: XCircle, tone: "muted" },
  policy_updated: { label: "Policy updated", icon: SlidersHorizontal, tone: "plum" },
  policy_guard_online: { label: "Policy guard online", icon: ShieldCheck, tone: "ink" },
  auto_cancelled: { label: "Swap auto-closed", icon: TimerOff, tone: "amber" },
  swap_reminder: { label: "Reminder logged", icon: BellRing, tone: "amber" },
  approval_digest: { label: "Approval digest", icon: FileCheck2, tone: "forest" },
};

export function ActivityFeed({ logs, now }: { logs: AuditLogView[]; now: number }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? logs : logs.slice(0, 8);

  return (
    <div className="panel activity-panel">
      <div className="panel-head">
        <div>
          <div className="eyebrow eyebrow-plain">Live activity</div>
          <h3 className="panel-title">What just happened.</h3>
        </div>
        <span className="live-badge">
          <span className="live-dot" aria-hidden="true" />
          Realtime
        </span>
      </div>
      <p className="panel-lead">
        Every request, offer, policy check and approval lands in the audit trail the moment it
        happens.
      </p>

      {visible.length === 0 ? (
        <div className="feed-empty">Nothing has happened yet — make the first move above.</div>
      ) : (
        <ol className="feed-list">
          {visible.map((log) => {
            const meta = ACTION_META[log.action] ?? {
              label: log.action.replaceAll("_", " "),
              icon: CircleDot,
              tone: "muted" as FeedTone,
            };
            const Icon = meta.icon;
            return (
              <li className="feed-item" key={log._id} data-action={log.action}>
                <span className={cx("feed-icon", `feed-icon-${meta.tone}`)}>
                  <Icon size={15} />
                </span>
                <div className="feed-copy">
                  <div className="feed-top">
                    <span className="feed-actor">
                      {log.actorLabel}
                      {log.automated ? <span className="auto-tag">auto</span> : null}
                    </span>
                    <span className="feed-time">{timeAgo(log.createdAt, now)}</span>
                  </div>
                  <span className="feed-action">{meta.label}</span>
                  <p className="feed-detail">{log.detail}</p>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {logs.length > 8 ? (
        <button
          type="button"
          className="feed-more"
          onClick={() => setShowAll((value) => !value)}
        >
          {showAll ? "Show recent only" : `Show all ${logs.length} entries`}
        </button>
      ) : null}
    </div>
  );
}
