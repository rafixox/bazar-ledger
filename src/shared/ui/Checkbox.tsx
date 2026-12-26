interface Props {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  indeterminate?: boolean;
}

export function Checkbox({ label, checked, onChange, disabled, indeterminate }: Props) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? "mixed" : checked}
      aria-label={label}
      disabled={disabled}
      className="checkbox-row"
      onClick={() => onChange(!checked)}
      onKeyDown={(event) => {
        if (event.key === " ") {
          event.preventDefault();
          onChange(!checked);
        }
      }}
    >
      <span className={checked || indeterminate ? "checkbox-box checked" : "checkbox-box"} aria-hidden="true">
        {indeterminate ? (
          <svg viewBox="0 0 12 12" width="11" height="11">
            <path d="M2.5 6h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : checked ? (
          <svg viewBox="0 0 12 12" width="11" height="11">
            <path d="M2 6.5l2.6 2.5L10 3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        ) : null}
      </span>
      <span>{label}</span>
    </button>
  );
}
