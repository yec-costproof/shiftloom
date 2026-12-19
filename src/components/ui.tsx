import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  Info,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { cx } from "../lib/ui";
import type { MemberSummary, ToastItem, ToastTone } from "../lib/types";

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      role="img"
      aria-label="ShiftLoom"
    >
      <rect width="32" height="32" rx="9" fill="#241A14" />
      <path
        d="M6.5 10.5h19M6.5 16h19M6.5 21.5h19"
        stroke="#F7F0E3"
        strokeWidth="1.9"
        strokeLinecap="round"
        opacity="0.92"
      />
      <path
        d="M11.5 6.5v19M20.5 6.5v19"
        stroke="#DE6C47"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <circle cx="16" cy="16" r="2.5" fill="#F7F0E3" />
    </svg>
  );
}

export function Avatar({
  name,
  initials,
  color,
  size = "md",
}: {
  name: string;
  initials: string;
  color: string;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  return (
    <span
      className={cx("avatar", `avatar-${size}`)}
      style={{ backgroundColor: color }}
      title={name}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

export function Pill({
  tone = "neutral",
  children,
  icon,
  className,
}: {
  tone?: "neutral" | "terracotta" | "forest" | "forest-solid" | "amber" | "amber-outline" | "plum" | "ink" | "muted";
  children: ReactNode;
  icon?: ReactNode;
  className?: string;
}) {
  return (
    <span className={cx("pill", `pill-${tone}`, className)}>
      {icon}
      {children}
    </span>
  );
}

export function SectionIntro({
  eyebrow,
  title,
  italic,
  lead,
  align = "left",
  titleId,
}: {
  eyebrow: string;
  title: string;
  italic?: string;
  lead?: string;
  align?: "left" | "center";
  titleId?: string;
}) {
  return (
    <div className={cx("section-intro", align === "center" && "is-center")}>
      <div className="eyebrow">
        <span className="eyebrow-thread" aria-hidden="true" />
        {eyebrow}
      </div>
      <h2 className="section-title" id={titleId}>
        {title}
        {italic ? (
          <>
            {" "}
            <em>{italic}</em>
          </>
        ) : null}
      </h2>
      {lead ? <p className="section-lead">{lead}</p> : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  eyebrow,
  children,
  maxWidth = 500,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  eyebrow?: string;
  children: ReactNode;
  maxWidth?: number;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ maxWidth }}
      >
        <div className="weave-band weave-band-modal" aria-hidden="true" />
        <div className="modal-head">
          <div>
            {eyebrow ? <div className="eyebrow eyebrow-plain">{eyebrow}</div> : null}
            <h3 className="modal-title">{title}</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close dialog" type="button">
            <X size={18} />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}

const toastIcon: Record<ToastTone, ReactNode> = {
  success: <CheckCircle2 size={19} />,
  error: <CircleAlert size={19} />,
  info: <Info size={19} />,
  amber: <Sparkles size={19} />,
};

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}) {
  return (
    <div className="toast-stack" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div key={toast.id} className={cx("toast", `toast-${toast.tone}`)} role="status">
          <span className="toast-icon">{toastIcon[toast.tone]}</span>
          <div className="toast-copy">
            <strong>{toast.title}</strong>
            {toast.body ? <span>{toast.body}</span> : null}
          </div>
          <button
            type="button"
            className="toast-close"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(toast.id)}
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}

export function PersonaMenu({
  members,
  current,
  onSelect,
}: {
  members: MemberSummary[];
  current: MemberSummary;
  onSelect: (memberId: MemberSummary["_id"]) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="persona" ref={wrapRef}>
      <button
        type="button"
        className={cx("persona-trigger", open && "is-open")}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        data-testid="persona-trigger"
      >
        <Avatar
          name={current.name}
          initials={current.initials}
          color={current.color}
          size="sm"
        />
        <span className="persona-trigger-copy">
          <span className="persona-trigger-name">{current.name}</span>
          <span className="persona-trigger-role">
            {current.role}
            {current.manager ? " \u00b7 Manager" : ""}
          </span>
        </span>
        <ChevronDown size={16} className="persona-chevron" />
      </button>

      {open ? (
        <div className="persona-menu" role="listbox" aria-label="View the board as">
          <div className="persona-menu-head">
            <span className="eyebrow eyebrow-plain">View the board as</span>
            <p>No sign-in in this demo. Switch personas to try every side of a swap.</p>
          </div>
          <div className="persona-list">
            {members.map((member) => {
              const selected = member._id === current._id;
              return (
                <button
                  key={member._id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={cx("persona-option", selected && "is-selected")}
                  onClick={() => {
                    onSelect(member._id);
                    setOpen(false);
                  }}
                >
                  <Avatar
                    name={member.name}
                    initials={member.initials}
                    color={member.color}
                    size="sm"
                  />
                  <span className="persona-option-copy">
                    <span className="persona-option-name">{member.name}</span>
                    <span className="persona-option-role">
                      {member.role} {"\u00b7"} {member.scheduledHours}h scheduled
                    </span>
                  </span>
                  {member.manager ? (
                    <span className="mini-tag mini-tag-amber">
                      <ShieldCheck size={11} /> Mgr
                    </span>
                  ) : null}
                  {selected ? <Check size={16} className="persona-check" /> : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
