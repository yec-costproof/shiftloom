import { useEffect, useMemo, useState, type CSSProperties } from "react";
import {
  ArrowUp,
  LoaderCircle,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { SectionIntro, Avatar } from "./ui";
import { cx } from "../lib/ui";
import { describePolicyText, timeAgo } from "../lib/format";
import type { MemberSummary, OrgView, Policy } from "../lib/types";

const DEFAULT_POLICY: Policy = {
  maxWeeklyHours: 40,
  overtimeThreshold: 38,
  minRestHours: 11,
  swapNoticeHours: 12,
  requireRoleMatch: true,
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizePolicy(next: Policy): Policy {
  const maxWeeklyHours = clamp(Math.round(next.maxWeeklyHours), 20, 60);
  const overtimeThreshold = clamp(Math.round(next.overtimeThreshold), 0, maxWeeklyHours);
  const minRestHours = clamp(Math.round(next.minRestHours), 0, 24);
  const swapNoticeHours = clamp(Math.round(next.swapNoticeHours), 0, 168);
  return {
    maxWeeklyHours,
    overtimeThreshold,
    minRestHours,
    swapNoticeHours,
    requireRoleMatch: next.requireRoleMatch,
  };
}

function samePolicy(a: Policy, b: Policy): boolean {
  return (
    a.maxWeeklyHours === b.maxWeeklyHours &&
    a.overtimeThreshold === b.overtimeThreshold &&
    a.minRestHours === b.minRestHours &&
    a.swapNoticeHours === b.swapNoticeHours &&
    a.requireRoleMatch === b.requireRoleMatch
  );
}

type PolicySectionProps = {
  org: OrgView;
  viewer: MemberSummary;
  now: number;
  staleOfferCount: number;
  onSavePolicy: (policy: Policy) => Promise<boolean>;
  onSwitchManager: () => void;
};

export function PolicySection({
  org,
  viewer,
  now,
  staleOfferCount,
  onSavePolicy,
  onSwitchManager,
}: PolicySectionProps) {
  const [draft, setDraft] = useState<Policy>(org.policy);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(org.policy);
    // Only reload the draft when the saved policy actually changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [org._id, org.policyUpdatedAt]);

  const canEdit = viewer.manager;
  const clean = useMemo(() => normalizePolicy(draft), [draft]);
  const dirty = !samePolicy(clean, org.policy);
  const valid = samePolicy(clean, draft);

  const patch = (changes: Partial<Policy>) => {
    if (!canEdit) return;
    setDraft((previous) => normalizePolicy({ ...previous, ...changes }));
  };

  const save = async () => {
    if (!canEdit || saving || !dirty) return;
    setSaving(true);
    try {
      await onSavePolicy(clean);
    } finally {
      setSaving(false);
    }
  };

  const restoreDefaults = () => {
    if (!canEdit) return;
    setDraft(DEFAULT_POLICY);
  };

  const updatedLabel =
    org.policyUpdatedAt > 0
      ? `Updated ${timeAgo(org.policyUpdatedAt, now)} by Elena Rossi`
      : "Seeded demo policy";

  return (
    <>
      <SectionIntro
        titleId="policy-title"
        eyebrow="The policy"
        title="The rules behind"
        italic="every check."
        lead="ShiftLoom tests each offer against these five settings. Change one as a manager and any earlier check is flagged stale until it is re-run on the swap desk."
      />

      <div className="panel policy-panel" data-testid="policy-panel">
        <div className="policy-panel-head">
          <div className="policy-panel-title">
            <span className="panel-icon">
              <SlidersHorizontal size={17} />
            </span>
            <div>
              <strong>Swap policy</strong>
              <span>
                Juniper &amp; Co. Coffee · {viewer.manager ? "manager editing" : "read-only"}
              </span>
            </div>
          </div>
          <span className="policy-updated">{updatedLabel}</span>
        </div>

        {!viewer.manager ? (
          <div className="lock-banner">
            <span className="lock-icon">
              <Lock size={16} />
            </span>
            <div className="lock-copy">
              <strong>Only a manager can change the swap policy.</strong>
              <span>
                You&rsquo;re viewing as {viewer.name} ({viewer.role}). Switch to Elena Rossi to
                edit these rules.
              </span>
            </div>
            <button type="button" className="btn btn-soft btn-sm" onClick={onSwitchManager}>
              <Avatar
                name="Elena Rossi"
                initials="ER"
                color="#8C4B3F"
                size="xs"
              />
              Switch to Elena
            </button>
          </div>
        ) : (
          <div className="edit-banner">
            <span className="edit-icon">
              <ShieldCheck size={16} />
            </span>
            <div className="lock-copy">
              <strong>Manager mode is on.</strong>
              <span>
                Saving a change marks every offer checked under the old rules as stale, so
                nothing gets approved against an out-of-date verdict.
              </span>
            </div>
          </div>
        )}

        <div className="policy-list">
          <PolicySlider
            id="max-hours"
            label="Max weekly hours"
            description="The hard ceiling. An offer that would push a teammate past this is blocked."
            value={clean.maxWeeklyHours}
            display={`${clean.maxWeeklyHours}h`}
            min={20}
            max={60}
            step={1}
            disabled={!canEdit}
            onChange={(value) => patch({ maxWeeklyHours: value })}
          />
          <PolicySlider
            id="overtime-threshold"
            label="Overtime threshold"
            description="Hours past this line show as overtime on the team view — still allowed under the weekly cap."
            value={clean.overtimeThreshold}
            display={`${clean.overtimeThreshold}h`}
            min={0}
            max={clean.maxWeeklyHours}
            step={1}
            disabled={!canEdit}
            onChange={(value) => patch({ overtimeThreshold: value })}
            footnote={`Overtime starts after ${clean.overtimeThreshold}h; the cap stays at ${clean.maxWeeklyHours}h.`}
          />
          <PolicySlider
            id="rest-hours"
            label="Minimum rest between shifts"
            description="The smallest gap allowed before or after the swapped shift. Catches clopens like a late close before a Sunday open."
            value={clean.minRestHours}
            display={`${clean.minRestHours}h`}
            min={0}
            max={24}
            step={1}
            disabled={!canEdit}
            onChange={(value) => patch({ minRestHours: value })}
            footnote={
              clean.minRestHours === 11
                ? "11h is the classic clopen guard: close at 11 PM, open no earlier than 10 AM."
                : undefined
            }
          />
          <PolicySlider
            id="notice-hours"
            label="Swap notice"
            description="How far ahead a shift must start before an offer counts as planned cover."
            value={clean.swapNoticeHours}
            display={`${clean.swapNoticeHours}h`}
            min={0}
            max={168}
            step={1}
            disabled={!canEdit}
            onChange={(value) => patch({ swapNoticeHours: value })}
            footnote={
              clean.swapNoticeHours === 168
                ? "168h = a full week of notice."
                : `${clean.swapNoticeHours}h = ${(clean.swapNoticeHours / 24).toFixed(1)} days of notice.`
            }
          />

          <div className={cx("policy-row policy-toggle-row", !canEdit && "is-readonly")}>
            <div className="policy-copy">
              <span className="policy-label">Require same-role cover</span>
              <span className="policy-desc">
                A Barista can only cover a Barista shift. Turn this off and the role match
                check clears cross-role cover, like a Shift Lead picking up a bar shift in a
                pinch.
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={clean.requireRoleMatch}
              aria-label="Require same-role cover"
              className={cx("switch", clean.requireRoleMatch && "is-on")}
              disabled={!canEdit}
              onClick={() => patch({ requireRoleMatch: !clean.requireRoleMatch })}
              data-testid="role-toggle"
            >
              <span className="switch-thumb" />
              <span className="switch-text">{clean.requireRoleMatch ? "On" : "Off"}</span>
            </button>
          </div>
        </div>

        <div className="policy-footer">
          <div className="policy-preview">
            <div className="policy-preview-head">
              <Sparkles size={15} />
              <span>Guard will enforce</span>
            </div>
            <p>{describePolicyText(clean)}</p>
            {staleOfferCount > 0 ? (
              <button
                type="button"
                className="stale-jump"
                onClick={() =>
                  document.getElementById("swaps")?.scrollIntoView({ behavior: "smooth" })
                }
              >
                {staleOfferCount} {staleOfferCount === 1 ? "offer needs" : "offers need"} a
                re-check under the new policy <ArrowUp size={13} />
              </button>
            ) : null}
          </div>

          <div className="policy-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={!canEdit || saving || samePolicy(clean, DEFAULT_POLICY)}
              onClick={restoreDefaults}
            >
              <RotateCcw size={14} />
              Restore defaults
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!canEdit || saving || !dirty || !valid}
              onClick={save}
              data-testid="save-policy"
            >
              {saving ? (
                <LoaderCircle size={16} className="spin" />
              ) : (
                <Save size={16} />
              )}
              {saving ? "Saving policy…" : !canEdit ? "Manager only" : dirty ? "Save policy" : "Policy saved"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function PolicySlider({
  id,
  label,
  description,
  value,
  display,
  min,
  max,
  step,
  disabled,
  footnote,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step: number;
  disabled: boolean;
  footnote?: string;
  onChange: (value: number) => void;
}) {
  const inputId = `policy-${id}`;
  return (
    <div className={cx("policy-row", disabled && "is-readonly")}>
      <div className="policy-row-top">
        <div className="policy-copy">
          <label className="policy-label" htmlFor={inputId}>
            {label}
          </label>
          <span className="policy-desc">{description}</span>
        </div>
        <div className="policy-stepper">
          <button
            type="button"
            className="stepper-btn"
            disabled={disabled || value <= min}
            onClick={() => onChange(clamp(value - step, min, max))}
            aria-label={`Decrease ${label}`}
          >
            <Minus size={14} />
          </button>
          <span className="policy-value" aria-live="polite">
            {display}
          </span>
          <button
            type="button"
            className="stepper-btn"
            disabled={disabled || value >= max}
            onClick={() => onChange(clamp(value + step, min, max))}
            aria-label={`Increase ${label}`}
          >
            <Plus size={14} />
          </button>
        </div>
      </div>
      <div className="policy-range-wrap">
        <input
          id={inputId}
          type="range"
          className="policy-range"
          min={min}
          max={max}
          step={step}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value))}
          style={
            {
              "--fill": `${max === min ? 0 : ((value - min) / (max - min)) * 100}%`,
            } as CSSProperties
          }
        />
        <div className="policy-range-ends" aria-hidden="true">
          <span>{min}h</span>
          <span>{max}h</span>
        </div>
      </div>
      {footnote ? <p className="policy-footnote">{footnote}</p> : null}
    </div>
  );
}
