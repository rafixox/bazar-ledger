import { formatCount, type MessageKey } from "../i18n/messages";
import { ChevronLeftIcon, ChevronRightIcon } from "./icons";

interface Props {
  t: Record<MessageKey, string>;
  total: number;
  page: number;
  pageSize: number;
  onPage: (page: number) => void;
  onPageSize: (size: number) => void;
}

export const PAGE_SIZES = [10, 25, 50, 100];

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page: number, total: number, pageSize: number): number {
  return Math.min(Math.max(0, page), pageCount(total, pageSize) - 1);
}

function pageWindow(page: number, pages: number): Array<number | "gap"> {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index);
  const wanted = [0, page - 1, page, page + 1, pages - 1].filter(
    (value, index, all) => value >= 0 && value < pages && all.indexOf(value) === index,
  );
  wanted.sort((a, b) => a - b);
  const result: Array<number | "gap"> = [];
  for (const value of wanted) {
    const last = result[result.length - 1];
    if (typeof last === "number" && value - last > 1) result.push("gap");
    result.push(value);
  }
  return result;
}

export function Pagination({ t, total, page, pageSize, onPage, onPageSize }: Props) {
  if (total === 0) return null;
  const pages = pageCount(total, pageSize);
  const current = clampPage(page, total, pageSize);
  const from = current * pageSize + 1;
  const to = Math.min(total, (current + 1) * pageSize);
  const range = (
    <span className="pagination-range" aria-live="polite">
      {formatCount(from)}–{formatCount(to)} {t.of} {formatCount(total)}
    </span>
  );
  if (total <= 10) {
    return (
      <nav className="pagination" aria-label={t.pagination}>
        {range}
      </nav>
    );
  }
  return (
    <nav className="pagination" aria-label={t.pagination}>
      {range}
      <button
        type="button"
        className="ghost page-button"
        aria-label={t.previousPage}
        title={t.previousPage}
        disabled={current === 0}
        onClick={() => onPage(current - 1)}
      >
        <ChevronLeftIcon size={14} />
      </button>
      {pageWindow(current, pages).map((value, index) =>
        value === "gap" ? (
          <span key={`gap-${index}`} className="pagination-gap" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={value}
            type="button"
            className={value === current ? "page-button current" : "ghost page-button"}
            aria-label={`${t.page} ${formatCount(value + 1)}`}
            title={`${t.page} ${formatCount(value + 1)}`}
            aria-current={value === current ? "page" : undefined}
            onClick={() => onPage(value)}
          >
            {formatCount(value + 1)}
          </button>
        ),
      )}
      <button
        type="button"
        className="ghost page-button"
        aria-label={t.nextPage}
        title={t.nextPage}
        disabled={current >= pages - 1}
        onClick={() => onPage(current + 1)}
      >
        <ChevronRightIcon size={14} />
      </button>
      <span className="pagination-size-label">{t.perPage}</span>
      <span className="pagination-size" role="group" aria-label={t.perPage}>
        {PAGE_SIZES.map((size) => (
          <button
            key={size}
            type="button"
            className={size === pageSize ? "page-size-button current" : "ghost page-size-button"}
            aria-pressed={size === pageSize}
            onClick={() => onPageSize(size)}
          >
            {formatCount(size)}
          </button>
        ))}
      </span>
    </nav>
  );
}
