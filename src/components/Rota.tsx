import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import {
  ArrowLeftRight,
  BadgeCheck,
  CalendarDays,
  CheckCircle2,
  Clock3,
  HandHeart,
  LoaderCircle,
  MessageSquareText,
  Plus,
} from "lucide-react";
import { Avatar, Modal, Pill, SectionIntro } from "./ui";
import { cx } from "../lib/ui";
import {
  clockTime,
  dayParts,
  formatHours,
  hoursBetween,
  weekRange,
} from "../lib/format";
import type { BoardData, MemberSummary, ShiftView } from "../lib/types";

const DAY_MS = 24 * 60 * 60 * 1000;

type RotaProps = {
  board: BoardData;
  viewer: MemberSummary;
  onRequestSwap: (shiftId: ShiftView["_id"], reason: string) => Promise<boolean>;
};

export function Rota({ board, viewer, onRequestSwap }: RotaProps) {
  const [target, setTarget] = useState<ShiftView | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const days = useMemo(() => {
    return Array.from({ length: 7 }, (_, index) => {
      const startAt = board.weekStart + index * DAY_MS;
      const parts = dayParts(startAt);
      const shifts = board.shifts
        .filter(
          (shift) => shift.startAt >= startAt && shift.startAt < startAt + DAY_MS,
        )
        .slice()
        .sort((a, b) => a.startAt - b.startAt);
      const isToday = board.now >= startAt && board.now < startAt + DAY_MS;
      return { index, startAt, parts, shifts, isToday };
    });
  }, [board]);

  const openModal = (shift: ShiftView) => {
    setTarget(shift);
    setReason("");
  };

  const closeModal = () => {
    if (busy) return;
    setTarget(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!target || busy) return;
    const trimmed = reason.trim();
    if (trimmed.length < 3) return;
    setBusy(true);
    try {
      const ok = await onRequestSwap(target._id, trimmed);
      if (ok) setTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const jumpToSwapDesk = (requestId: string) => {
    const request = board.requests.find((item) => item._id === requestId);
    const first = request?.requester?.name.split(" ")[0].toLowerCase();
    const selector = first ? `[data-testid="request-${first}"]` : "#swaps";
    const card = document.querySelector(selector);
    if (card) {
      card.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
      document.getElementById("swaps")?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const futureCount = board.shifts.filter((shift) => shift.startAt > board.now).length;

  return (
    <section className="section rota-section" id="rota" aria-labelledby="rota-title">
      <div className="container">
        <div className="section-top">
          <SectionIntro
            titleId="rota-title"
            eyebrow="The rota"
            title="Seven days, woven"
            italic="in one view."
            lead="Juniper & Co.'s whole week at a glance. Open swaps and approved covers land here the instant they change — no refresh, no screenshots in the group chat."
          />
          <div className="rota-aside">
            <div className="rota-week-pill">
              <CalendarDays size={15} />
              <span>{weekRange(board.weekStart, board.weekEnd)}</span>
            </div>
            <div className="rota-legend" aria-label="Rota legend">
              <span className="legend-item">
                <span className="legend-dot legend-open" /> Swap open
              </span>
              <span className="legend-item">
                <span className="legend-dot legend-covered" /> Covered by swap
              </span>
              <span className="legend-item">
                <span className="legend-dot legend-you" /> Your shift
              </span>
            </div>
          </div>
        </div>

        <div className="rota-board">
          <div className="rota-board-head">
            <div className="rota-board-title">
              <CalendarDays size={17} />
              <span>Next week&rsquo;s schedule</span>
              <Pill tone="neutral">{board.totals.shifts} shifts</Pill>
              <Pill tone="neutral">{formatHours(board.totals.hours)} scheduled</Pill>
            </div>
            <div className="rota-board-note">
              <MessageSquareText size={15} />
              <span>
                {futureCount > 0
                  ? "On your own shift? Request cover and teammates can raise a hand."
                  : "These demo shifts are in the past — reset the demo for a fresh week."}
              </span>
            </div>
          </div>

          <div className="rota-scroll">
            <div className="rota-days">
              {days.map((day) => (
                <div className="rota-day" key={day.startAt}>
                  <div className={cx("rota-day-head", day.isToday && "is-today")}>
                    <div className="rota-day-date">
                      <span className="rota-dow">{day.parts.dow}</span>
                      <span className="rota-num">{day.parts.day}</span>
                      <span className="rota-mon">{day.parts.month}</span>
                    </div>
                    {day.isToday ? <span className="today-tag">Today</span> : null}
                    <span className="rota-day-count">
                      {day.shifts.length} {day.shifts.length === 1 ? "shift" : "shifts"}
                    </span>
                  </div>

                  <div className="rota-day-shifts">
                    {day.shifts.map((shift) => (
                      <ShiftChip
                        key={shift._id}
                        shift={shift}
                        viewer={viewer}
                        now={board.now}
                        onRequest={() => openModal(shift)}
                        onJump={jumpToSwapDesk}
                      />
                    ))}
                    {day.shifts.length === 0 ? (
                      <div className="rota-empty-day">No shifts scheduled</div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={target !== null}
        onClose={closeModal}
        eyebrow="New swap request"
        title={target ? `Request cover for ${target.title.toLowerCase()}` : "Request cover"}
        maxWidth={520}
      >
        {target ? (
          <form onSubmit={submit} className="swap-form">
            <div className="form-shift-card">
              <div className="form-shift-icon">
                <Clock3 size={18} />
              </div>
              <div>
                <strong>
                  {dayParts(target.startAt).weekday}, {dayParts(target.startAt).day}{" "}
                  {dayParts(target.startAt).month} · {clockTime(target.startAt)} –{" "}
                  {clockTime(target.endAt)}
                </strong>
                <span>
                  {target.title} · {formatHours(hoursBetween(target.startAt, target.endAt))} ·{" "}
                  {target.role}
                </span>
              </div>
            </div>

            <label className="field-label" htmlFor="swap-reason">
              What&rsquo;s up?
            </label>
            <textarea
              id="swap-reason"
              className="field-textarea"
              placeholder="e.g. Family event out of town — need cover for this shift."
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={280}
              rows={3}
              autoFocus
            />
            <div className="field-foot">
              <span>
                {reason.trim().length > 0 && reason.trim().length < 3
                  ? "Add at least 3 characters."
                  : "Teammates will see this note on the swap desk."}
              </span>
              <span className="char-count">{reason.length}/280</span>
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={closeModal} disabled={busy}>
                Never mind
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={busy || reason.trim().length < 3}
              >
                {busy ? (
                  <LoaderCircle size={16} className="spin" />
                ) : (
                  <Plus size={16} />
                )}
                {busy ? "Posting request…" : "Post swap request"}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </section>
  );
}

function ShiftChip({
  shift,
  viewer,
  now,
  onRequest,
  onJump,
}: {
  shift: ShiftView;
  viewer: MemberSummary;
  now: number;
  onRequest: () => void;
  onJump: (requestId: string) => void;
}) {
  const member = shift.assignedMember;
  if (!member) return null;

  const isMine = member._id === viewer._id;
  const covered = Boolean(shift.originalRequester);
  const hasOpenRequest = Boolean(shift.openRequestId);
  const canRequest = isMine && !hasOpenRequest && shift.startAt > now && !covered;
  const hours = (shift.endAt - shift.startAt) / 3_600_000;

  return (
    <div
      className={cx(
        "shift-chip",
        covered && "is-covered",
        hasOpenRequest && "is-open-swap",
        isMine && "is-mine",
      )}
      style={{ "--accent": member.color } as CSSProperties}
      data-testid={`shift-${member.name.split(" ")[0].toLowerCase()}-${shift.title
        .toLowerCase()
        .replace(/\s+/g, "-")}`}
      data-covered={covered ? "true" : "false"}
      data-open-request={hasOpenRequest ? "true" : "false"}
    >
      {covered ? (
        <span className="shift-ribbon ribbon-covered">
          <BadgeCheck size={12} /> Swap approved
        </span>
      ) : hasOpenRequest ? (
        <button
          type="button"
          className="shift-ribbon ribbon-open"
          onClick={() => shift.openRequestId && onJump(shift.openRequestId)}
          title="Open this swap request on the swap desk"
        >
          <ArrowLeftRight size={12} /> Swap open
        </button>
      ) : null}

      <div className="shift-top">
        <span className="shift-time">
          {clockTime(shift.startAt)} – {clockTime(shift.endAt)}
        </span>
        <span className="shift-hours">{Number.isInteger(hours) ? hours : hours.toFixed(1)}h</span>
      </div>
      <div className="shift-title">{shift.title}</div>
      <div className="shift-foot">
        <Avatar
          name={member.name}
          initials={member.initials}
          color={member.color}
          size="xs"
        />
        <span className="shift-name">
          {member.name.split(" ")[0]}
          {isMine ? " (you)" : ""}
        </span>
        {covered && shift.originalRequester ? (
          <span className="shift-was">for {shift.originalRequester.name.split(" ")[0]}</span>
        ) : null}
      </div>

      {canRequest ? (
        <button type="button" className="shift-request-btn" onClick={onRequest}>
          <HandHeart size={12} /> Request cover
        </button>
      ) : isMine && hasOpenRequest ? (
        <span className="shift-mine-note">
          <CheckCircle2 size={12} /> Your request is live
        </span>
      ) : null}
    </div>
  );
}
