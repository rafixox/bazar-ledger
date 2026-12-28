import type { ReactNode } from "react";

export interface TabEntry<T extends string> {
  id: T;
  label: ReactNode;
}

/**
 * Shared tabs (audit 2026-12-28): roving tabindex, Arrow/Home/End keys,
 * tab/panel linkage ids. Panels should use role="tabpanel" with
 * id={tabPanelId(id)} and aria-labelledby={tabId(id)}.
 */
export function tabId(id: string): string {
  return `tab-${id}`;
}

export function tabPanelId(id: string): string {
  return `tabpanel-${id}`;
}

export function Tabs<T extends string>({
  tabs,
  active,
  onChange,
  ariaLabel,
  className = "master-tabs",
  tabClassName = "master-tab",
  activeClassName = "active",
}: {
  tabs: TabEntry<T>[];
  active: T | null;
  onChange: (id: T) => void;
  ariaLabel: string;
  className?: string;
  tabClassName?: string;
  activeClassName?: string;
}) {
  function onKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    const index = tabs.findIndex((entry) => entry.id === active);
    let next: number | null = null;
    if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
    if (event.key === "ArrowLeft") next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    if (next === null) return;
    event.preventDefault();
    const entry = tabs[next];
    if (!entry) return;
    onChange(entry.id);
    requestAnimationFrame(() => {
      document.getElementById(tabId(entry.id))?.focus();
    });
  }
  return (
    <div className={className} role="tablist" aria-label={ariaLabel} onKeyDown={onKeyDown}>
      {tabs.map((entry) => (
        <button
          key={entry.id}
          id={tabId(entry.id)}
          type="button"
          role="tab"
          aria-selected={active === entry.id}
          aria-controls={tabPanelId(entry.id)}
          tabIndex={active === entry.id || (active === null && entry === tabs[0]) ? 0 : -1}
          className={active === entry.id ? `${tabClassName} ${activeClassName}` : tabClassName}
          onClick={() => onChange(entry.id)}
        >
          {entry.label}
        </button>
      ))}
    </div>
  );
}
