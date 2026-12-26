import type { ReactNode } from "react";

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
  text,
  actionLabel,
  onAction,
}: {
  icon?: ReactNode;
  text: string;
  actionLabel?: string | undefined;
  onAction?: (() => void) | undefined;
}) {
  return (
    <div className="empty-state">
      {icon && <span className="empty-state-icon" aria-hidden="true">{icon}</span>}
      <p>{text}</p>
      {actionLabel && onAction && (
        <button type="button" className="ghost" onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  );
}
