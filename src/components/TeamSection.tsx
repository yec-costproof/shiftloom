import { Clock3, ShieldCheck, TrendingUp, Users } from "lucide-react";
import { Avatar, Pill, SectionIntro } from "./ui";
import { cx } from "../lib/ui";
import { formatHours, money } from "../lib/format";
import type { BoardData, MemberSummary } from "../lib/types";

export function TeamSection({
  board,
  viewer,
}: {
  board: BoardData;
  viewer: MemberSummary;
}) {
  const { policy } = board.org;
  const thresholdPct = Math.min(
    100,
    Math.max(0, (policy.overtimeThreshold / policy.maxWeeklyHours) * 100),
  );

  return (
    <section className="section team-section" id="team" aria-labelledby="team-title">
      <div className="container">
        <div className="section-top">
          <SectionIntro
            titleId="team-title"
            eyebrow="The team"
            title="Hours at a glance,"
            italic="before they bite."
            lead="Scheduled hours, overtime band and wage forecast for every teammate. This is the same rota data the policy guard checks against — so hours, rest and pay never drift apart."
          />
          <div className="team-chips">
            <Pill tone="ink" icon={<Users size={13} />}>
              {board.members.length} teammates
            </Pill>
            <Pill tone="forest" icon={<TrendingUp size={13} />}>
              {money(board.totals.laborCost, 0)} forecast wages
            </Pill>
            <Pill
              tone={board.totals.overtimeRisk > 0 ? "amber" : "neutral"}
              icon={<Clock3 size={13} />}
            >
              {board.totals.overtimeRisk} in overtime band
            </Pill>
          </div>
        </div>

        <div className="panel team-panel">
          <div className="team-panel-head">
            <div className="team-panel-title">
              <span className="panel-icon">
                <Users size={17} />
              </span>
              <div>
                <strong>{board.org.name}</strong>
                <span>
                  Next week&rsquo;s rota · {board.totals.shifts} shifts ·{" "}
                  {formatHours(board.totals.hours)} scheduled
                </span>
              </div>
            </div>
            <div className="team-legend">
              <span className="legend-item">
                <span className="legend-dot legend-ok" /> Under threshold
              </span>
              <span className="legend-item">
                <span className="legend-dot legend-overtime" /> Overtime band
              </span>
              <span className="legend-item">
                <span className="legend-dot legend-over" /> Over cap
              </span>
            </div>
          </div>

          <div className="team-table" role="table" aria-label="Team hours and wage forecast">
            <div className="team-row team-row-head" role="row">
              <span role="columnheader">Teammate</span>
              <span role="columnheader">Weekly load</span>
              <span role="columnheader" className="col-right">
                Forecast pay
              </span>
              <span role="columnheader" className="col-right">
                Shifts
              </span>
            </div>

            {board.members.map((member) => {
              const pct = Math.min(
                100,
                Math.max(0, (member.scheduledHours / policy.maxWeeklyHours) * 100),
              );
              const tone =
                member.scheduledHours > policy.maxWeeklyHours + 0.001
                  ? "over"
                  : member.scheduledHours > policy.overtimeThreshold + 0.001
                    ? "overtime"
                    : "ok";
              const isViewer = member._id === viewer._id;
              const overtimeHours = Math.max(
                0,
                member.scheduledHours - policy.overtimeThreshold,
              );

              return (
                <div
                  className={cx("team-row", isViewer && "is-viewer")}
                  role="row"
                  key={member._id}
                  data-testid={`team-row-${member.name.split(" ")[0].toLowerCase()}`}
                >
                  <div className="team-member" role="cell">
                    <Avatar
                      name={member.name}
                      initials={member.initials}
                      color={member.color}
                      size="sm"
                    />
                    <div className="team-member-copy">
                      <strong>
                        {member.name}
                        {isViewer ? <span className="you-tag">you</span> : null}
                        {member.manager ? (
                          <span className="mini-tag mini-tag-amber">
                            <ShieldCheck size={11} /> Manager
                          </span>
                        ) : null}
                      </strong>
                      <span>
                        {member.role} · {money(member.hourlyRate, 2)}/hr
                      </span>
                    </div>
                  </div>

                  <div className="team-load" role="cell">
                    <div className="load-top">
                      <span className="load-hours">
                        {formatHours(member.scheduledHours)}{" "}
                        <em>
                          of {policy.maxWeeklyHours}h cap
                        </em>
                      </span>
                      {tone !== "ok" ? (
                        <span className={cx("load-flag", `load-flag-${tone}`)}>
                          {tone === "over"
                            ? `${formatHours(member.scheduledHours - policy.maxWeeklyHours)} over`
                            : `+${formatHours(overtimeHours)} in overtime band`}
                        </span>
                      ) : null}
                    </div>
                    <div
                      className="load-track"
                      role="img"
                      aria-label={`${member.name} is scheduled for ${member.scheduledHours} of ${policy.maxWeeklyHours} hours`}
                    >
                      <div
                        className={cx("load-fill", `load-fill-${tone}`)}
                        style={{ width: `${pct}%` }}
                      />
                      <div
                        className="load-threshold"
                        style={{ left: `${thresholdPct}%` }}
                        title={`Overtime threshold at ${policy.overtimeThreshold}h`}
                      />
                    </div>
                    <div className="load-foot">
                      <span>{member.shiftCount} shifts</span>
                      <span>
                        Overtime band starts at {policy.overtimeThreshold}h
                      </span>
                    </div>
                  </div>

                  <div className="team-pay" role="cell">
                    <strong>{money(member.scheduledPay, 0)}</strong>
                    <span>{money(member.hourlyRate, 2)}/hr</span>
                  </div>

                  <div className="team-shifts" role="cell">
                    <strong>{member.shiftCount}</strong>
                    <span>shifts</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="team-panel-foot">
            <span>
              <strong>Total forecast:</strong> {money(board.totals.laborCost, 2)} across{" "}
              {board.totals.shifts} shifts and {formatHours(board.totals.hours)}.
            </span>
            <span>
              Policy: max {policy.maxWeeklyHours}h/week · overtime after{" "}
              {policy.overtimeThreshold}h
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
