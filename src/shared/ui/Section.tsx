import type { ReactNode } from "react";
import { ActionButton } from "./ActionButton";

/** One section header pattern for every workspace panel. */
export function SectionHeader({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <div className="section-head-text">
        <h2 className="with-icon">
          {icon}
          {title}
        </h2>
        {description && <p className="section-description">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** Empty states teach the next step, with a button when one exists. */
export function EmptyState({
  icon,
  title,
  text,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
  compact = false,
}: {
  icon?: ReactNode;
  title?: string;
  text: string;
  actionLabel?: string | undefined;
  onAction?: (() => void) | undefined;
  secondaryLabel?: string | undefined;
  onSecondary?: (() => void) | undefined;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "empty-state compact" : "empty-state"}>
      {icon && <span className="empty-state-icon" aria-hidden="true">{icon}</span>}
      {title && <strong className="empty-state-title">{title}</strong>}
      <p>{text}</p>
      {(actionLabel || secondaryLabel) && (
        <span className="empty-state-actions">
          {actionLabel && onAction && (
            <ActionButton feedback={false} type="button" className="primary" onClick={onAction}>
              {actionLabel}
            </ActionButton>
          )}
          {secondaryLabel && onSecondary && (
            <button type="button" className="ghost" onClick={onSecondary}>
              {secondaryLabel}
            </button>
          )}
        </span>
      )}
    </div>
  );
}
