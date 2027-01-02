import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { XIcon } from "../ui/icons";
import { ConfirmDialog } from "../ui/ConfirmDialog";
import { FieldError } from "../validation/Field";
import { formatCount, formatMoney, type MessageKey } from "../i18n/messages";
import {
  PRESET_COLORS,
  DEFAULT_COLOR, generatePalette,
  hexToHsl,
  hslToHex,
  parseHex,
  type Hsl,
} from "./palette";
import { ActionButton, reportActionResult } from "../ui/ActionButton";

interface Props {
  t: Record<MessageKey, string>;
  customColor: string | null;
  onApply: (hex: string | null) => void;
  modeLabel?: string;
}

function Slider({
  label,
  value,
  min,
  max,
  background,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  background: string;
  onChange: (value: number) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const ratio = (value - min) / (max - min);

  function fromPointer(clientX: number) {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const next = min + ((clientX - rect.left) / rect.width) * (max - min);
    onChange(Math.round(Math.min(max, Math.max(min, next))));
  }

  return (
    <div className="theme-slider-row">
      <span className="theme-slider-label">{label}</span>
      <div
        ref={ref}
        className="theme-slider"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Math.round(value)}
        style={{ background }}
        onPointerDown={(event) => {
          (event.target as HTMLElement).setPointerCapture(event.pointerId);
          fromPointer(event.clientX);
        }}
        onPointerMove={(event) => {
          if (event.buttons === 1) fromPointer(event.clientX);
        }}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 10 : 1;
          if (event.key === "ArrowRight" || event.key === "ArrowUp") {
            event.preventDefault();
            onChange(Math.min(max, Math.round(value) + step));
          } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
            event.preventDefault();
            onChange(Math.max(min, Math.round(value) - step));
          } else if (event.key === "Home") {
            event.preventDefault();
            onChange(min);
          } else if (event.key === "End") {
            event.preventDefault();
            onChange(max);
          }
        }}
      >
        <span className="theme-slider-thumb" style={{ left: `${ratio * 100}%` }} />
      </div>
      <span className="theme-slider-value">{formatCount(Math.round(value))}</span>
    </div>
  );
}

export function CustomTheme({ t, customColor, onApply, modeLabel }: Props) {
  const [open, setOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [draft, setDraft] = useState<Hsl>(() => hexToHsl(customColor ?? DEFAULT_COLOR));
  const [hexText, setHexText] = useState(customColor ?? DEFAULT_COLOR);
  const [hexError, setHexError] = useState(false);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const draftHex = hslToHex(draft);
  const lightPalette = useMemo(() => generatePalette(draftHex, "light"), [draftHex]);
  const darkPalette = useMemo(() => generatePalette(draftHex, "dark"), [draftHex]);

  function setDraftColor(hex: string) {
    setDraft(hexToHsl(hex));
    setHexText(hex);
    setHexError(false);
  }

  function updateHsl(next: Hsl) {
    setDraft(next);
    setHexText(hslToHex(next));
    setHexError(false);
  }

  function closeDialog() {
    setOpen(false);
    openButtonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    panel?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDialog();
      } else if (event.key === "Tab" && panel) {
        const focusable = Array.from(
          panel.querySelectorAll<HTMLElement>(
            'button:not(:disabled), input:not(:disabled), [tabindex="0"]',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const preview = (palette: ReturnType<typeof generatePalette>, label: string) => (
    <div className="theme-preview" aria-label={label} style={palette.vars as React.CSSProperties}>
      <div className="theme-preview-drawer">
        <span className="theme-preview-nav active">{t.counter}</span>
        <span className="theme-preview-nav">{t.payments}</span>
      </div>
      <div className="theme-preview-main">
        <span className="theme-preview-mode">{label}</span>
        <button type="button" className="primary theme-preview-button" tabIndex={-1}>
          {t.save}
        </button>
        <div className="theme-preview-row">
          <span>Rahim Uddin</span>
          <strong>{formatMoney("6600")}</strong>
          <small className="stamp">{t.posted}</small>
        </div>
        <div className="theme-preview-balances">
          <span className="farmer-amount">{t.farmerPayable}</span>
          <span className="wholesaler-amount">{t.wholesalerOutstanding}</span>
        </div>
        <div className="theme-preview-swatches" aria-hidden="true">
          <span style={{ background: palette.primary }} />
          <span style={{ background: palette.secondary }} />
          <span style={{ background: palette.tertiary }} />
        </div>
      </div>
    </div>
  );

  return (
    <div className="custom-theme">
      <span className="field-label">{t.customColor}</span>
      <div className="theme-drawer-row">
        <span
          className="theme-current-swatch"
          style={{ background: customColor ?? DEFAULT_COLOR }}
          aria-hidden="true"
        />
        <span className="theme-current-label">
          {customColor ?? t.defaultColor}
          {modeLabel ? <small>{modeLabel}</small> : null}
        </span>
        <button
          ref={openButtonRef}
          type="button"
          className="ghost theme-change-button"
          aria-haspopup="dialog"
          onClick={() => {
            setDraftColor(customColor ?? DEFAULT_COLOR);
            setOpen(true);
          }}
        >
          {t.changeColor}
        </button>
      </div>
      {customColor && (
        <button type="button" className="ghost theme-reset" onClick={() => setConfirmReset(true)}>
          {t.resetDefaultColor}
        </button>
      )}
      {confirmReset && (
        <ConfirmDialog
          t={t}
          title={t.resetDefaultColor}
          body={t.resetColorBody}
          confirmLabel={t.resetDefaultColor}
          onCancel={() => setConfirmReset(false)}
          onConfirm={() => {
            setConfirmReset(false);
            onApply(null);
            setOpen(false);
          }}
        />
      )}
      {open &&
        createPortal(
        <div className="modal-backdrop" role="presentation" onClick={closeDialog}>
          <div
            ref={panelRef}
            className="modal-panel theme-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t.customColor}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="panel-head">
              <h2>{t.customColor}</h2>
              <button
                type="button"
                className="ghost icon-action"
                aria-label={t.cancel}
                title={t.cancel}
                onClick={closeDialog}
              >
                <XIcon />
              </button>
            </div>
            <div className="theme-dialog-body">
              <div className="theme-swatches" role="group" aria-label={t.customColor}>
                {PRESET_COLORS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    data-autofocus={preset.hex === draftHex ? true : undefined}
                    className={draftHex === preset.hex ? "theme-swatch selected" : "theme-swatch"}
                    style={{ background: preset.hex }}
                    aria-label={preset.name}
                    title={preset.name}
                    aria-pressed={draftHex === preset.hex}
                    onClick={() => setDraftColor(preset.hex)}
                  />
                ))}
              </div>
              <Slider
                label={t.hue}
                value={draft.h}
                min={0}
                max={360}
                background="linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)"
                onChange={(h) => updateHsl({ ...draft, h })}
              />
              <Slider
                label={t.saturation}
                value={draft.s}
                min={0}
                max={100}
                background={`linear-gradient(to right, ${hslToHex({ ...draft, s: 0 })}, ${hslToHex({ ...draft, s: 100 })})`}
                onChange={(s) => updateHsl({ ...draft, s })}
              />
              <Slider
                label={t.lightness}
                value={draft.l}
                min={0}
                max={100}
                background={`linear-gradient(to right, #000, ${hslToHex({ ...draft, l: 50 })}, #fff)`}
                onChange={(l) => updateHsl({ ...draft, l })}
              />
              <label className={hexError ? "theme-hex field-invalid" : "theme-hex"} data-field="hex">
                {t.hexColor}
                <span className="theme-hex-row">
                  <span className="theme-hex-chip" style={{ background: draftHex }} aria-hidden="true" />
                  <input
                    value={hexText}
                    aria-invalid={hexError || undefined}
                    aria-describedby={hexError ? "theme-hex-error" : undefined}
                    spellCheck={false}
                    onChange={(event) => {
                      setHexText(event.target.value);
                      const parsed = parseHex(event.target.value);
                      if (parsed) {
                        setDraft(hexToHsl(parsed));
                        setHexError(false);
                      } else {
                        setHexError(true);
                      }
                    }}
                  />
                </span>
                {hexError && <FieldError id="theme-hex-error" message={t.invalidHex} />}
              </label>
              <div className="theme-previews">
                {preview(lightPalette, t.light)}
                {preview(darkPalette, t.dark)}
              </div>
              {(lightPalette.adjusted || darkPalette.adjusted) && (
                <p className="hint theme-adjusted">{t.colorAdjusted}</p>
              )}
            </div>
            <div className="theme-editor-actions">
              <ActionButton
                type="button"
                className="primary"
                disabled={hexError}
                onClick={() => {
                  onApply(draftHex);
                  reportActionResult("success");
                  closeDialog();
                }}
              >
                {t.apply}
              </ActionButton>
              <button type="button" className="ghost" onClick={closeDialog}>
                {t.cancel}
              </button>
              <button
                type="button"
                className="ghost"
                onClick={() => setConfirmReset(true)}
              >
                {t.resetDefaultColor}
              </button>
            </div>
          </div>
        </div>,
        document.body,
        )}
    </div>
  );
}
