import { useEffect, useMemo, useState } from "react";
import {
  api,
  isDesktop,
  type Item,
  type PriceHistory,
  type PriceHistoryPoint,
} from "../../shared/api/client";
import {
  errorText,
  formatCount,
  formatMoney,
  formatQuantity,
  localizeDigits,
  todayIso,
  type Locale,
  type MessageKey,
} from "../../shared/i18n/messages";
import {
  formatDisplayDate,
  type DateFormatPreference,
} from "../../shared/date/dateFormat";
import { addDays, DatePicker, parseIso, toIso } from "../../shared/ui/DatePicker";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { EmptyState } from "../../shared/ui/Section";
import { ArrowDownLeftIcon, ArrowUpRightIcon, ChartIcon } from "../../shared/ui/icons";

interface Props {
  t: Record<MessageKey, string>;
  locale: Locale;
  dateFormat?: DateFormatPreference | undefined;
  items: Item[];
  /** When set, the graph is locked to this item (Master data dialog). */
  fixedItem?: { id: string; name: string } | undefined;
  refreshKey: number;
  notify: (message: string, error?: boolean) => void;
}

type Range = "today" | "last7" | "last30" | "custom";

/** Exact paisa integer from canonical decimal text, for change math. */
export function toPaisa(value: string): number {
  const negative = value.startsWith("-");
  const [whole = "0", fraction = ""] = value.replace("-", "").split(".");
  const paisa = Number(whole) * 100 + Number(fraction.padEnd(2, "0").slice(0, 2));
  return negative ? -paisa : paisa;
}

export interface PriceChange {
  diffPaisa: number;
  percent: number | null;
  direction: "up" | "down" | "same";
}

export function priceChange(latest: string, other: string): PriceChange {
  const diffPaisa = toPaisa(latest) - toPaisa(other);
  const base = toPaisa(other);
  return {
    diffPaisa,
    percent: base !== 0 ? (diffPaisa / Math.abs(base)) * 100 : null,
    direction: diffPaisa > 0 ? "up" : diffPaisa < 0 ? "down" : "same",
  };
}

/** Nice axis ticks covering [min, max] with about `count` lines. */
export function chartTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (max <= min) {
    const pad = Math.max(1, Math.abs(min) * 0.1);
    min -= pad;
    max += pad;
  }
  const rawStep = (max - min) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step =
    [1, 2, 2.5, 5, 10].map((factor) => factor * magnitude).find((candidate) => candidate >= rawStep) ??
    10 * magnitude;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= max + step / 2; value += step) {
    ticks.push(Math.round(value * 100) / 100);
  }
  return ticks;
}

const WIDTH = 720;
const HEIGHT = 300;
const PAD = { left: 84, right: 30, top: 18, bottom: 38 };

function dayNumber(iso: string): number {
  const parsed = parseIso(iso);
  return parsed ? Math.round(parsed.getTime() / 86400000) : 0;
}

export function PriceHistoryPanel({ t, locale, dateFormat, items, fixedItem, refreshKey, notify }: Props) {
  const activeItems = useMemo(() => items.filter((item) => item.active), [items]);
  const [itemId, setItemId] = useState(fixedItem?.id ?? "");
  const [range, setRange] = useState<Range>("last30");
  const [customFrom, setCustomFrom] = useState(() => toIso(addDays(parseIso(todayIso()) ?? new Date(), -29)));
  const [customTo, setCustomTo] = useState(todayIso());
  const [history, setHistory] = useState<PriceHistory | null>(null);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!fixedItem && !itemId && activeItems.length > 0) {
      setItemId(activeItems[0]?.id ?? "");
    }
  }, [fixedItem, itemId, activeItems]);

  const today = todayIso();
  const from =
    range === "today" ? today
    : range === "last7" ? toIso(addDays(parseIso(today) ?? new Date(), -6))
    : range === "last30" ? toIso(addDays(parseIso(today) ?? new Date(), -29))
    : customFrom;
  const to = range === "custom" ? customTo : today;

  useEffect(() => {
    if (!itemId || !isDesktop() || from > to) return;
    let cancelled = false;
    api
      .priceHistory(itemId, from, to)
      .then((result) => {
        if (cancelled) return;
        setHistory(result);
        setActiveIndex(null);
      })
      .catch((error: unknown) => {
        if (!cancelled) notify(errorText(error, t), true);
      });
    return () => {
      cancelled = true;
    };
  }, [itemId, from, to, refreshKey, notify, t]);

  const points = history?.points ?? [];
  const basisLabel =
    history?.basis === "per_unit"
      ? t.perUnitName.replace("{unit}", history.unit_name ?? "")
      : t.perKg;

  const chart = useMemo(() => {
    if (points.length === 0) return null;
    const lows = points.map((point) => Number(point.lowest_price));
    const highs = points.map((point) => Number(point.highest_price));
    const ticks = chartTicks(Math.min(...lows), Math.max(...highs));
    const yMin = ticks[0] ?? 0;
    const yMax = ticks[ticks.length - 1] ?? 1;
    let xMin = dayNumber(from);
    let xMax = dayNumber(to);
    if (xMax <= xMin) {
      xMin -= 1;
      xMax += 1;
    }
    const x = (iso: string) =>
      PAD.left + ((dayNumber(iso) - xMin) / (xMax - xMin)) * (WIDTH - PAD.left - PAD.right);
    const y = (value: number) =>
      PAD.top + (1 - (value - yMin) / (yMax - yMin)) * (HEIGHT - PAD.top - PAD.bottom);
    const coords = points.map((point) => ({
      point,
      x: x(point.date),
      yAvg: y(Number(point.average_price)),
      yLow: y(Number(point.lowest_price)),
      yHigh: y(Number(point.highest_price)),
    }));
    const step = Math.max(1, Math.ceil((points.length - 1) / 4));
    const labelIndices = new Set<number>();
    for (let index = 0; index < points.length; index += step) labelIndices.add(index);
    const lastIndex = points.length - 1;
    if (!labelIndices.has(lastIndex)) {
      // Keep the final date readable without crowding its neighbour.
      const nearest = Math.max(...labelIndices);
      if (lastIndex - nearest < step / 2) labelIndices.delete(nearest);
      labelIndices.add(lastIndex);
    }
    return { ticks, y, coords, labelIndices };
  }, [points, from, to]);

  const latest = points[points.length - 1];
  const previous = points[points.length - 2];
  const first = points[0];
  const highestDay = points.reduce<PriceHistoryPoint | null>(
    (best, point) => (!best || toPaisa(point.average_price) > toPaisa(best.average_price) ? point : best),
    null,
  );
  const lowestDay = points.reduce<PriceHistoryPoint | null>(
    (best, point) => (!best || toPaisa(point.average_price) < toPaisa(best.average_price) ? point : best),
    null,
  );

  function changeText(change: PriceChange): string {
    const diff = formatMoney(String(Math.abs(change.diffPaisa) / 100));
    const signed = change.direction === "same" ? diff : `${change.direction === "up" ? "+" : "−"}${diff}`;
    const percent =
      change.percent === null
        ? ""
        : ` (${localizeDigits(Math.abs(change.percent).toFixed(1))}%)`;
    const word =
      change.direction === "up" ? t.priceUp : change.direction === "down" ? t.priceDown : t.priceSame;
    return `${signed}${percent} ${word}`;
  }

  function pointLabel(point: PriceHistoryPoint): string {
    const kg =
      history?.basis === "per_kg" || Number(point.total_kg) > 0
        ? `, ${formatQuantity(point.total_kg)} ${t.kg}`
        : "";
    return `${formatDisplayDate(point.date, locale, dateFormat)}: ${t.averagePrice} ${formatMoney(point.average_price)} ${basisLabel}, ${t.lowestPrice} ${formatMoney(point.lowest_price)}, ${t.highestPrice} ${formatMoney(point.highest_price)}, ${formatCount(point.sale_count)} ${t.sales}${kg}`;
  }

  const active = activeIndex !== null ? chart?.coords[activeIndex] : undefined;

  return (
    <div className="price-history">
      <div className="price-toolbar">
        {!fixedItem && (
          <SearchableSelect
            label={t.item}
            emptyText={t.noItemsPicker}
            noMatchText={t.noMatch}
            value={itemId}
            placeholder={t.search}
            options={activeItems.map((item) => ({ value: item.id, label: item.name }))}
            onChange={setItemId}
          />
        )}
        <div className="segmented" role="group" aria-label={t.priceChanges}>
          {(
            [
              ["today", t.today],
              ["last7", t.last7Days],
              ["last30", t.last30Days],
              ["custom", t.custom],
            ] as Array<[Range, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={range === id ? "segmented-active" : ""}
              aria-pressed={range === id}
              onClick={() => setRange(id)}
            >
              {label}
            </button>
          ))}
        </div>
        {range === "custom" && (
          <div className="date-range price-custom-range">
            <DatePicker label={t.from} value={customFrom} onChange={setCustomFrom} locale={locale} dateFormat={dateFormat} todayLabel={t.today} max={customTo} field="from" error={customFrom > customTo ? t.valDateRange : undefined} previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
            <DatePicker label={t.to} value={customTo} onChange={setCustomTo} locale={locale} dateFormat={dateFormat} todayLabel={t.today} min={customFrom} field="to" previousMonthLabel={t.previousMonth} nextMonthLabel={t.nextMonth} previousYearLabel={t.previousYear} nextYearLabel={t.nextYear} />
          </div>
        )}
      </div>

      {!itemId && (
        <EmptyState compact icon={<ChartIcon size={18} />} title={t.priceChanges} text={activeItems.length === 0 && !fixedItem ? t.noItemsPicker : t.pickItemPrice} />
      )}
      {itemId && history && points.length === 0 && (
        <EmptyState compact icon={<ChartIcon size={18} />} title={history.item_name} text={t.noPriceHistory} />
      )}

      {history && points.length > 0 && chart && latest && (
        <>
          <p className="hint price-basis-note">
            {history.basis === "per_kg"
              ? t.pricePerKgNote
              : t.pricePerUnitNote.replace("{unit}", history.unit_name ?? "")}
            {history.excluded_line_count > 0 &&
              ` ${t.priceExcludedNote.replace("{count}", formatCount(history.excluded_line_count))}`}
            {history.current_conversion_line_count > 0 && ` ${t.priceCurrentKgNote}`}
            {points.length === 1 && ` ${t.singleDayPrice}`}
          </p>
          <div className="price-layout">
            <div className="price-chart-wrap">
              <svg
                className="price-chart"
                viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
                role="img"
                aria-label={`${history.item_name} ${t.priceChanges}, ${basisLabel}`}
                onMouseLeave={() => setActiveIndex(null)}
              >
                {chart.ticks.map((tick) => (
                  <g key={tick}>
                    <line
                      x1={PAD.left}
                      x2={WIDTH - PAD.right}
                      y1={chart.y(tick)}
                      y2={chart.y(tick)}
                      className="price-gridline"
                    />
                    <text x={PAD.left - 8} y={chart.y(tick)} textAnchor="end" dominantBaseline="middle" className="price-axis-label">
                      {formatMoney(String(tick))}
                    </text>
                  </g>
                ))}
                {chart.coords.length > 1 && (
                  <polygon
                    className="price-band"
                    points={[
                      ...chart.coords.map((coord) => `${coord.x},${coord.yHigh}`),
                      ...[...chart.coords].reverse().map((coord) => `${coord.x},${coord.yLow}`),
                    ].join(" ")}
                  />
                )}
                {chart.coords.length > 1 && (
                  <polyline
                    className="price-line"
                    points={chart.coords.map((coord) => `${coord.x},${coord.yAvg}`).join(" ")}
                  />
                )}
                {chart.coords.map((coord, index) => (
                  <g key={coord.point.date}>
                    {chart.labelIndices.has(index) && (
                      <text
                        x={coord.x}
                        y={HEIGHT - 12}
                        textAnchor={index === 0 ? "start" : index === chart.coords.length - 1 ? "end" : "middle"}
                        className="price-axis-label"
                      >
                        {formatDisplayDate(coord.point.date, locale, dateFormat)}
                      </text>
                    )}
                    <circle
                      cx={coord.x}
                      cy={coord.yAvg}
                      r={activeIndex === index ? 6 : 4}
                      className="price-point"
                      tabIndex={0}
                      role="button"
                      aria-label={pointLabel(coord.point)}
                      onMouseEnter={() => setActiveIndex(index)}
                      onFocus={() => setActiveIndex(index)}
                      onBlur={() => setActiveIndex(null)}
                    />
                  </g>
                ))}
              </svg>
              {active && (
                <div
                  className="price-tooltip"
                  role="status"
                  style={{
                    left: `${Math.min(88, Math.max(12, (active.x / WIDTH) * 100))}%`,
                    top: `${(active.yAvg / HEIGHT) * 100}%`,
                  }}
                >
                  <strong>{formatDisplayDate(active.point.date, locale, dateFormat)}</strong>
                  <span>{t.averagePrice}: {formatMoney(active.point.average_price)} {basisLabel}</span>
                  <span>{t.lowestPrice} {formatMoney(active.point.lowest_price)} · {t.highestPrice} {formatMoney(active.point.highest_price)}</span>
                  <span>
                    {formatCount(active.point.sale_count)} {t.sales}
                    {(history.basis === "per_kg" || Number(active.point.total_kg) > 0) &&
                      ` · ${formatQuantity(active.point.total_kg)} ${t.kg}`}
                  </span>
                </div>
              )}
            </div>
            <dl className="stats price-summary">
              <div>
                <dt>{t.latestPrice} ({basisLabel})</dt>
                <dd>
                  {formatMoney(latest.average_price)}
                  <small> {formatDisplayDate(latest.date, locale, dateFormat)}</small>
                </dd>
              </div>
              {previous && (
                <div>
                  <dt>{t.vsPreviousDay}</dt>
                  <dd className={`price-change price-change-${priceChange(latest.average_price, previous.average_price).direction}`}>
                    {priceChange(latest.average_price, previous.average_price).direction === "up" && <ArrowUpRightIcon size={14} />}
                    {priceChange(latest.average_price, previous.average_price).direction === "down" && <ArrowDownLeftIcon size={14} />}
                    {changeText(priceChange(latest.average_price, previous.average_price))}
                  </dd>
                </div>
              )}
              {first && points.length > 1 && (
                <div>
                  <dt>{t.vsRangeStart}</dt>
                  <dd className={`price-change price-change-${priceChange(latest.average_price, first.average_price).direction}`}>
                    {priceChange(latest.average_price, first.average_price).direction === "up" && <ArrowUpRightIcon size={14} />}
                    {priceChange(latest.average_price, first.average_price).direction === "down" && <ArrowDownLeftIcon size={14} />}
                    {changeText(priceChange(latest.average_price, first.average_price))}
                  </dd>
                </div>
              )}
              {highestDay && (
                <div>
                  <dt>{t.highestDay}</dt>
                  <dd>{formatMoney(highestDay.average_price)}<small> {formatDisplayDate(highestDay.date, locale, dateFormat)}</small></dd>
                </div>
              )}
              {lowestDay && (
                <div>
                  <dt>{t.lowestDay}</dt>
                  <dd>{formatMoney(lowestDay.average_price)}<small> {formatDisplayDate(lowestDay.date, locale, dateFormat)}</small></dd>
                </div>
              )}
            </dl>
          </div>
          <div className="price-table-wrap">
            <table className="price-table">
              <thead>
                <tr>
                  <th>{t.date}</th>
                  <th className="num">{t.averagePrice} ({basisLabel})</th>
                  <th className="num">{t.lowestPrice}</th>
                  <th className="num">{t.highestPrice}</th>
                  <th className="num">{t.sales}</th>
                  <th className="num">{history.basis === "per_kg" ? t.totalKg : t.quantity}</th>
                </tr>
              </thead>
              <tbody>
                {[...points].reverse().map((point) => (
                  <tr key={point.date}>
                    <td>{formatDisplayDate(point.date, locale, dateFormat)}</td>
                    <td className="num"><strong>{formatMoney(point.average_price)}</strong></td>
                    <td className="num">{formatMoney(point.lowest_price)}</td>
                    <td className="num">{formatMoney(point.highest_price)}</td>
                    <td className="num">{formatCount(point.sale_count)}</td>
                    <td className="num">
                      {history.basis === "per_kg"
                        ? `${formatQuantity(point.total_kg)} ${t.kg}`
                        : `${formatQuantity(point.quantity)} ${localizeDigits(history.unit_name ?? "")}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
