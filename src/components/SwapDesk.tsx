import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  ArrowUpRight,
  BadgeCheck,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock3,
  HandHeart,
  LoaderCircle,
  MoonStar,
  RefreshCw,
  ShieldCheck,
  ShieldX,
  Sparkles,
  Undo2,
  UserRoundCheck,
  X,
  XCircle,
} from "lucide-react";
import { Avatar, Pill, SectionIntro } from "./ui";
import { cx } from "../lib/ui";
import { clockTime, formatHours, timeAgo, weekRange } from "../lib/format";
import type {
  BoardData,
  EvaluationCheck,
  MemberSummary,
  OfferView,
  SwapRequestView,
} from "../lib/types";

type Filter = "all" | "open" | "closed";

type SwapDeskProps = {
  board: BoardData;
  viewer: MemberSummary;
  now: number;
  onOffer: (requestId: SwapRequestView["_id"]) => Promise<void>;
  onEvaluate: (offerId: OfferView["_id"]) => Promise<void>;
  onWithdraw: (offerId: OfferView["_id"]) => Promise<void>;
  onApprove: (offerId: OfferView["_id"]) => Promise<void>;
  onDecline: (offerId: OfferView["_id"]) => Promise<void>;
  onCancel: (requestId: SwapRequestView["_id"]) => Promise<void>;
};

const ACTIVE_OFFER_STATUSES = new Set(["evaluating", "passed", "failed"]);

const checkIcons: Record<string, ReactNode> = {
  weekly_hours: <Clock3 size={15} />,
  rest_window: <MoonStar size={15} />,
  role_match: <UserRoundCheck size={15} />,
  notice_period: <CalendarClock size={15} />,
};

export function SwapDesk(props: SwapDeskProps) {
  const { board } = props;
  const [filter, setFilter] = useState<Filter>("all");

  const counts = {
    all: board.requests.length,
    open: board.requests.filter((request) => request.status === "open").length,
    closed: board.requests.filter((request) => request.status !== "open").length,
  };

  const visible = board.requests
    .filter((request) => {
      if (filter === "open") return request.status === "open";
      if (filter === "closed") return request.status !== "open";
      return true;
    })
    .slice()
    .sort((a, b) => {
      const aOpen = a.status === "open";
      const bOpen = b.status === "open";
      if (aOpen !== bOpen) return aOpen ? -1 : 1;
      if (aOpen) return a.createdAt - b.createdAt;
      return (b.resolvedAt ?? b.createdAt) - (a.resolvedAt ?? a.createdAt);
    });

  const filters: Array<{ id: Filter; label: string; count: number }> = [
    { id: "all", label: "All requests", count: counts.all },
    { id: "open", label: "Open", count: counts.open },
    { id: "closed", label: "Closed", count: counts.closed },
  ];

  return (
    <section className="section swap-desk" id="swaps" aria-labelledby="swaps-title">
      <div className="container">
        <div className="section-top">
          <SectionIntro
            titleId="swaps-title"
            eyebrow="The swap desk"
            title="Offers in, rules checked,"
            italic="cover sorted."
            lead="Every offer is run through the Mastra swap-policy-guard workflow the moment it lands. Cleared offers wait for a manager's yes — blocked ones show exactly which rule stopped them."
          />
          <div className="filter-row" role="tablist" aria-label="Filter swap requests">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className={cx("filter-chip", filter === item.id && "is-active")}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
                <span className="filter-count">{item.count}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="request-list">
          {visible.map((request) => (
            <RequestCard key={request._id} {...props} request={request} />
          ))}
          {visible.length === 0 ? (
            <div className="empty-panel">
              <div className="empty-mark">
                <CheckCircle2 size={22} />
              </div>
              <div>
                <strong>
                  {filter === "open"
                    ? "No open swap requests right now."
                    : "Nothing in this view yet."}
                </strong>
                <span>
                  Switch to the rota below and request cover on one of your own shifts to
                  start a new swap.
                </span>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function RequestCard({
  board,
  viewer,
  now,
  request,
  onOffer,
  onEvaluate,
  onWithdraw,
  onApprove,
  onDecline,
  onCancel,
}: SwapDeskProps & { request: SwapRequestView }) {
  const [busy, setBusy] = useState<string | null>(null);
  const shift = request.shift;
  const requester = request.requester;
  if (!shift || !requester) return null;

  const isOpen = request.status === "open";
  const isRequester = requester._id === viewer._id;
  const myOffer = request.offers.find((offer) => offer.offerer?._id === viewer._id);
  const activeOffers = request.offers
    .filter((offer) => ACTIVE_OFFER_STATUSES.has(offer.status))
    .slice()
    .sort((a, b) => {
      const rank = { passed: 0, evaluating: 1, failed: 2 } as Record<string, number>;
      return (rank[a.status] ?? 9) - (rank[b.status] ?? 9) || b.createdAt - a.createdAt;
    });
  const selectedOffer = request.offers.find((offer) => offer.status === "selected");
  const closedOffers = request.offers.filter(
    (offer) => offer.status === "withdrawn" || offer.status === "declined",
  );
  const passedCount = activeOffers.filter((offer) => offer.status === "passed").length;
  const evaluatingCount = activeOffers.filter((offer) => offer.status === "evaluating").length;

  const run = async (key: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  };

  const day = new Date(shift.startAt);
  const dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day.getUTCDay()];
  const dateNum = String(day.getUTCDate()).padStart(2, "0");
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][
    day.getUTCMonth()
  ];
  const shiftHours = (shift.endAt - shift.startAt) / 3_600_000;

  let statusPill: ReactNode;
  if (request.status === "open") {
    statusPill = (
      <Pill tone="terracotta" icon={<ArrowLeftRight size={13} />}>
        Open request
      </Pill>
    );
  } else if (request.status === "approved") {
    statusPill = (
      <Pill tone="forest" icon={<CheckCircle2 size={13} />}>
        Covered
      </Pill>
    );
  } else {
    statusPill = (
      <Pill tone="muted" icon={<XCircle size={13} />}>
        Cancelled
      </Pill>
    );
  }

  let helper: ReactNode;
  if (!isOpen) {
    if (request.status === "approved" && selectedOffer) {
      helper = (
        <span className="req-helper req-helper-done">
          <BadgeCheck size={16} />
          <span>
            <strong>{selectedOffer.offerer?.name ?? "A teammate"}</strong> is on the rota for this shift
            {" \u00b7 "}
            {timeAgo(request.resolvedAt ?? request.createdAt, now)}
          </span>
        </span>
      );
    } else {
      helper = (
        <span className="req-helper req-helper-muted">
          <Ban size={15} />
          <span>
            Closed {request.resolvedAt ? timeAgo(request.resolvedAt, now) : ""} — no longer
            accepting offers.
          </span>
        </span>
      );
    }
  } else if (passedCount > 0) {
    helper = (
      <span className="req-helper req-helper-done">
        <ShieldCheck size={16} />
        <span>
          <strong>
            {passedCount} {passedCount === 1 ? "offer" : "offers"} cleared
          </strong>{" "}
          by the policy guard — waiting on a manager's yes.
        </span>
      </span>
    );
  } else if (evaluatingCount > 0) {
    helper = (
      <span className="req-helper req-helper-wait">
        <LoaderCircle size={15} className="spin" />
        <span>Mastra is checking an offer against the policy…</span>
      </span>
    );
  } else if (activeOffers.length > 0) {
    helper = (
      <span className="req-helper req-helper-blocked">
        <ShieldX size={16} />
        <span>No cleared offers yet — the checks below show what stopped each one.</span>
      </span>
    );
  } else {
    helper = (
      <span className="req-helper req-helper-muted">
        <Sparkles size={15} />
        <span>No offers yet. Be the first to raise a hand.</span>
      </span>
    );
  }

  const renderOffer = (offer: OfferView, winner = false) => (
    <OfferCard
      key={offer._id}
      offer={offer}
      org={board.org}
      viewer={viewer}
      now={now}
      requestOpen={isOpen}
      winner={winner}
      onEvaluate={onEvaluate}
      onWithdraw={onWithdraw}
      onApprove={onApprove}
      onDecline={onDecline}
    />
  );

  return (
    <article
      className="request-card"
      data-status={request.status}
      data-testid={`request-${request.requester?.name.split(" ")[0].toLowerCase()}`}
    >
      <div className="weave-band weave-band-thin" aria-hidden="true" />
      <div className="req-body">
        <div className="req-top">
          <div className="req-shift">
            <div className="date-tile" aria-hidden="true">
              <span className="date-dow">{dow}</span>
              <span className="date-day">{dateNum}</span>
              <span className="date-mon">{month}</span>
            </div>
            <div className="req-shift-copy">
              <div className="req-badges">
                {statusPill}
                <span className="req-week">
                  {weekRange(board.weekStart, board.weekEnd)} · {formatHours(shiftHours)}
                </span>
              </div>
              <h3 className="req-title">{shift.title}</h3>
              <div className="req-meta">
                <span>
                  {dow} {month} {dateNum} · {clockTime(shift.startAt)} – {clockTime(shift.endAt)}
                </span>
                <span className="meta-dot" aria-hidden="true" />
                <span className="role-tag">{shift.role}</span>
              </div>
            </div>
          </div>

          <div className="req-requester">
            <Avatar
              name={requester.name}
              initials={requester.initials}
              color={requester.color}
              size="md"
            />
            <div className="req-requester-copy">
              <span className="tiny-label">Requested by</span>
              <strong>
                {requester.name}
                {isRequester ? " (you)" : ""}
              </strong>
              <span className="tiny-muted">
                {requester.role} · posted {timeAgo(request.createdAt, now)}
              </span>
            </div>
          </div>
        </div>

        <div className="req-reason-row">
          <span className="req-reason-mark" aria-hidden="true">
            &ldquo;
          </span>
          <p className="req-reason">{request.reason}</p>
        </div>

        <div className="req-actions">
          <div className="req-helper-wrap">{helper}</div>
          <div className="req-buttons">
            {isOpen && (isRequester || viewer.manager) ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy !== null}
                onClick={() => run("cancel", () => onCancel(request._id))}
              >
                {busy === "cancel" ? (
                  <LoaderCircle size={15} className="spin" />
                ) : (
                  <XCircle size={15} />
                )}
                Cancel request
              </button>
            ) : null}

            {isOpen && !isRequester && !viewer.manager ? (
              myOffer ? (
                <>
                  {myOffer.status === "evaluating" ? (
                    <Pill tone="amber" icon={<LoaderCircle size={13} className="spin" />}>
                      Checking your offer…
                    </Pill>
                  ) : myOffer.status === "passed" ? (
                    <Pill tone="forest" icon={<CheckCircle2 size={13} />}>
                      You&rsquo;re cleared
                    </Pill>
                  ) : myOffer.status === "failed" ? (
                    <Pill tone="terracotta" icon={<ShieldX size={13} />}>
                      Your offer was blocked
                    </Pill>
                  ) : (
                    <Pill tone="muted" icon={<Undo2 size={13} />}>
                      {myOffer.status === "declined" ? "Declined" : "Withdrawn"}
                    </Pill>
                  )}
                  {ACTIVE_OFFER_STATUSES.has(myOffer.status) ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busy !== null}
                      onClick={() => run("withdraw", () => onWithdraw(myOffer._id))}
                    >
                      {busy === "withdraw" ? (
                        <LoaderCircle size={15} className="spin" />
                      ) : (
                        <Undo2 size={15} />
                      )}
                      Withdraw offer
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy !== null}
                      onClick={() => run("offer", () => onOffer(request._id))}
                    >
                      {busy === "offer" ? (
                        <LoaderCircle size={15} className="spin" />
                      ) : (
                        <HandHeart size={15} />
                      )}
                      Offer to cover again
                    </button>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy !== null}
                  onClick={() => run("offer", () => onOffer(request._id))}
                >
                  {busy === "offer" ? (
                    <LoaderCircle size={16} className="spin" />
                  ) : (
                    <HandHeart size={16} />
                  )}
                  {busy === "offer" ? "Running policy check…" : "Offer to cover"}
                </button>
              )
            ) : null}
          </div>
        </div>

        {isOpen ? (
          <div className="offers-block">
            <div className="offers-head">
              <div className="offers-title">
                <span className="offers-label">Offers to cover</span>
                <span className="count-badge">{activeOffers.length}</span>
              </div>
              <span className="offers-guard">
                <Sparkles size={13} />
                Checked by Mastra · swap-policy-guard
              </span>
            </div>

            {activeOffers.length > 0 ? (
              <div className="offers-list">{activeOffers.map((offer) => renderOffer(offer))}</div>
            ) : (
              <div className="offers-empty">
                <div className="offers-empty-icon">
                  <HandHeart size={19} />
                </div>
                <div>
                  <strong>No offers yet.</strong>
                  <span>
                    {viewer.manager
                      ? "Waiting for a teammate to raise a hand — their offer will be policy-checked automatically."
                      : isRequester
                        ? "Your request is live. Teammates see it instantly and their offers get checked the moment they land."
                        : "Raise a hand above and the four-point check runs in about a second."}
                  </span>
                </div>
              </div>
            )}

            {closedOffers.length > 0 ? (
              <p className="closed-note">
                {closedOffers.length} earlier {closedOffers.length === 1 ? "offer was" : "offers were"}{" "}
                {closedOffers.every((offer) => offer.status === "withdrawn")
                  ? "withdrawn"
                  : closedOffers.some((offer) => offer.status === "declined")
                    ? "declined or withdrawn"
                    : "closed"}
                .
              </p>
            ) : null}
          </div>
        ) : null}

        {!isOpen && request.status === "approved" ? (
          <div className="offers-block offers-block-closed">
            {selectedOffer ? (
              <div className="offers-list">{renderOffer(selectedOffer, true)}</div>
            ) : null}
            {closedOffers.length > 0 ? (
              <p className="closed-note">
                {closedOffers.length} other {closedOffers.length === 1 ? "offer was" : "offers were"}{" "}
                closed automatically when this swap was approved.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}

function OfferCard({
  offer,
  org,
  viewer,
  now,
  requestOpen,
  winner = false,
  onEvaluate,
  onWithdraw,
  onApprove,
  onDecline,
}: {
  offer: OfferView;
  org: BoardData["org"];
  viewer: MemberSummary;
  now: number;
  requestOpen: boolean;
  winner?: boolean;
  onEvaluate: (offerId: OfferView["_id"]) => Promise<void>;
  onWithdraw: (offerId: OfferView["_id"]) => Promise<void>;
  onApprove: (offerId: OfferView["_id"]) => Promise<void>;
  onDecline: (offerId: OfferView["_id"]) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const offerer = offer.offerer;
  if (!offerer) return null;
  const evaluation = offer.evaluation;
  const evaluating = offer.status === "evaluating" || !evaluation;
  const isMine = offerer._id === viewer._id;
  const isManager = viewer.manager;
  const stale =
    requestOpen &&
    !evaluating &&
    offer.evaluatedAt !== undefined &&
    org.policyUpdatedAt > 0 &&
    offer.evaluatedAt < org.policyUpdatedAt;

  const run = async (key: string, action: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await action();
    } finally {
      setBusy(null);
    }
  };

  const passedChecks = evaluation?.checks.filter((check) => check.passed).length ?? 0;
  const totalChecks = evaluation?.checks.length ?? 4;
  const firstName = offerer.name.split(" ")[0];

  let badge: ReactNode;
  if (evaluating) {
    badge = (
      <Pill tone="amber" icon={<LoaderCircle size={13} className="spin" />}>
        Checking…
      </Pill>
    );
  } else if (winner || offer.status === "selected") {
    badge = (
      <Pill tone="forest-solid" icon={<BadgeCheck size={13} />}>
        Approved · on the rota
      </Pill>
    );
  } else if (stale) {
    badge = (
      <Pill tone="amber-outline" icon={<CircleAlert size={13} />}>
        Policy changed · re-check
      </Pill>
    );
  } else if (offer.status === "passed") {
    badge = (
      <Pill tone="forest" icon={<CheckCircle2 size={13} />}>
        Cleared
      </Pill>
    );
  } else if (offer.status === "failed") {
    badge = (
      <Pill tone="terracotta" icon={<ShieldX size={13} />}>
        Blocked
      </Pill>
    );
  } else if (offer.status === "declined") {
    badge = <Pill tone="muted">Declined</Pill>;
  } else {
    badge = <Pill tone="muted">Withdrawn</Pill>;
  }

  return (
    <article
      className={cx(
        "offer-card",
        `offer-${offer.status}`,
        stale && "is-stale",
        winner && "is-winner",
      )}
      data-testid={`offer-${firstName.toLowerCase()}`}
      data-status={offer.status}
      data-stale={stale ? "true" : "false"}
    >
      <div className="offer-head">
        <div className="offer-who">
          <Avatar
            name={offerer.name}
            initials={offerer.initials}
            color={offerer.color}
            size="sm"
          />
          <div className="offer-who-copy">
            <strong>
              {offerer.name}
              {isMine ? " (you)" : ""}
            </strong>
            <span>
              {offerer.role} · offered {timeAgo(offer.createdAt, now)}
            </span>
          </div>
        </div>
        <div className="offer-verdict">
          {!evaluating ? (
            <span className="fit-chip" title="Checks passed">
              {passedChecks}/{totalChecks} checks
            </span>
          ) : null}
          {badge}
        </div>
      </div>

      {evaluating ? (
        <div className="offer-checking">
          <div className="checking-line">
            <LoaderCircle size={16} className="spin" />
            <span>
              Mastra is running <code>swap-policy-guard</code> — normalizing the offer, then
              checking four rules in parallel…
            </span>
          </div>
          <div className="checking-grid" aria-hidden="true">
            {["Weekly hour cap", "Rest window", "Role match", "Swap notice"].map((label) => (
              <div key={label} className="checking-skeleton">
                <span className="skeleton-dot" />
                <span className="skeleton-label">{label}</span>
                <span className="skeleton-bar" />
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <p className="offer-summary">{evaluation.summary}</p>
          <div className="checks-grid">
            {evaluation.checks.map((check) => (
              <CheckCell key={check.id} check={check} />
            ))}
          </div>
        </>
      )}

      {requestOpen ? (
        <div className="offer-foot">
          <span className="run-meta">
            {!evaluating && offer.workflowRunId ? (
              <>
                <span className="run-dot" aria-hidden="true" />
                Mastra run <code>{offer.workflowRunId.slice(0, 8)}</code>
                {offer.workflowSteps?.length
                  ? ` · ${offer.workflowSteps.length} steps`
                  : ""}
              </>
            ) : (
              <>
                <span className="run-dot run-dot-pulse" aria-hidden="true" />
                workflow run started
              </>
            )}
          </span>
          <div className="offer-buttons">
            {stale ? (
              <span className="stale-note">
                Checked before the latest policy update — run it again before approving.
              </span>
            ) : null}

            {!evaluating && (stale || offer.status === "failed") ? (
              <button
                type="button"
                className="btn btn-soft btn-sm"
                disabled={busy !== null}
                onClick={() => run("eval", () => onEvaluate(offer._id))}
                aria-label={`Re-run check for ${offerer.name}`}
              >
                {busy === "eval" ? (
                  <LoaderCircle size={14} className="spin" />
                ) : (
                  <RefreshCw size={14} />
                )}
                {busy === "eval" ? "Checking…" : "Re-run check"}
              </button>
            ) : null}

            {isMine && ACTIVE_OFFER_STATUSES.has(offer.status) ? (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy !== null}
                onClick={() => run("withdraw", () => onWithdraw(offer._id))}
                aria-label={`Withdraw ${offerer.name}'s offer`}
              >
                {busy === "withdraw" ? (
                  <LoaderCircle size={14} className="spin" />
                ) : (
                  <Undo2 size={14} />
                )}
                Withdraw
              </button>
            ) : null}

            {isManager ? (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={busy !== null}
                  onClick={() => run("decline", () => onDecline(offer._id))}
                  aria-label={`Decline ${offerer.name}'s offer`}
                >
                  {busy === "decline" ? (
                    <LoaderCircle size={14} className="spin" />
                  ) : (
                    <Ban size={14} />
                  )}
                  Decline
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={
                    busy !== null || evaluating || offer.status !== "passed" || stale
                  }
                  title={
                    stale
                      ? "Re-run the check after the policy change first"
                      : evaluating
                        ? "Waiting for the Mastra check to finish"
                        : offer.status !== "passed"
                          ? "Blocked offers cannot be approved"
                          : "Put this teammate on the rota"
                  }
                  onClick={() => run("approve", () => onApprove(offer._id))}
                  aria-label={`Approve ${offerer.name}'s offer`}
                >
                  {busy === "approve" ? (
                    <LoaderCircle size={14} className="spin" />
                  ) : (
                    <Check size={15} />
                  )}
                  {busy === "approve" ? "Approving…" : "Approve swap"}
                </button>
              </>
            ) : null}

            {!isManager && !isMine && offer.status === "passed" && !stale ? (
              <span className="wait-note">
                <Check size={14} /> Cleared — waiting for a manager
              </span>
            ) : null}
          </div>
        </div>
      ) : winner ? (
        <div className="offer-foot offer-foot-winner">
          <span className="run-meta">
            {offer.workflowRunId ? (
              <>
                <span className="run-dot" aria-hidden="true" />
                Mastra run <code>{offer.workflowRunId.slice(0, 8)}</code>
                {" \u00b7 "}
                cleared {timeAgo(offer.evaluatedAt ?? offer.createdAt, now)}
              </>
            ) : null}
          </span>
          <span className="winner-note">
            <ArrowUpRight size={14} /> Rota updated · requester released
          </span>
        </div>
      ) : null}
    </article>
  );
}

function CheckCell({ check }: { check: EvaluationCheck }) {
  return (
    <div className={cx("check-cell", check.passed ? "is-pass" : "is-fail")}>
      <span className="check-mark" aria-hidden="true">
        {check.passed ? <Check size={14} strokeWidth={2.6} /> : <X size={14} strokeWidth={2.6} />}
      </span>
      <div className="check-copy">
        <span className="check-label">
          {checkIcons[check.id] ?? <ShieldCheck size={15} />}
          {check.label}
        </span>
        <span className="check-detail">{check.detail}</span>
      </div>
    </div>
  );
}
