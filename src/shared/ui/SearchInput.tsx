import { SearchIcon, XIcon } from "./icons";

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function SearchInput({ label, value, onChange, placeholder }: Props) {
  return (
    <div className="search-input">
      <SearchIcon size={15} />
      <input
        type="text"
        aria-label={label}
        placeholder={placeholder ?? label}
        value={value}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onChange("");
          }
        }}
      />
      {value && (
        <button
          type="button"
          className="picker-clear static"
          aria-label={`Clear ${label}`}
          onClick={() => onChange("")}
        >
          <XIcon size={13} />
        </button>
      )}
    </div>
  );
}
