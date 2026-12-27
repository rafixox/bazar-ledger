import { useRef, useState } from "react";
import { api, type AuthStatus } from "../../shared/api/client";
import { errorText, type Locale, type MessageKey } from "../../shared/i18n/messages";
import { TextField } from "../../shared/validation/Field";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { DatePicker } from "../../shared/ui/DatePicker";
import { Checkbox } from "../../shared/ui/Checkbox";
import { LogoMark } from "../../shared/ui/icons";
import type { DateFormatPreference } from "../../shared/date/dateFormat";
import type { ThemePreference } from "../../shared/theme/theme";

type T = Record<MessageKey, string>;

interface Props {
  t: T;
  locale: Locale;
  status: AuthStatus;
  date: string;
  dateFormat: DateFormatPreference;
  theme: ThemePreference;
  onLocaleChange: (locale: Locale) => void;
  onThemeChange: (theme: ThemePreference) => void;
  onDateChange: (date: string) => void;
  onUnlocked: (status: AuthStatus) => void;
}

function strength(password: string): 0 | 1 | 2 {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[0-9]/.test(password) && /[a-zA-Z]/.test(password)) score += 1;
  if (/[^a-zA-Z0-9]/.test(password)) score += 1;
  return score >= 3 ? 2 : score >= 2 ? 1 : 0;
}

export function AuthGate(props: Props) {
  const { t, status } = props;
  const [mode, setMode] = useState<"setup" | "login" | "recovery" | "code">(
    status.setup_complete ? "login" : "setup",
  );
  const [step, setStep] = useState(0);
  const [storeName, setStoreName] = useState(status.store?.store_name ?? "");
  const [ownerName, setOwnerName] = useState(status.store?.owner_name ?? "");
  const [phone, setPhone] = useState(status.store?.phone ?? "");
  const [address, setAddress] = useState(status.store?.address ?? "");
  const [username, setUsername] = useState(status.username ?? "");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [savedCode, setSavedCode] = useState("");
  const [pendingStatus, setPendingStatus] = useState<AuthStatus | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [staySignedIn, setStaySignedIn] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);

  const focusFirst = (errs: Record<string, string>) => {
    const first = Object.keys(errs)[0];
    if (first) {
      formRef.current
        ?.querySelector<HTMLElement>(`[data-field="${first}"] input`)
        ?.focus();
    }
  };
  const fail = (errs: Record<string, string>) => {
    setErrors(errs);
    focusFirst(errs);
    return Object.keys(errs).length === 0;
  };
  const phoneError = () => {
    const digits = phone.replace(/\D/g, "").length;
    return phone.trim() && (digits < 6 || digits > 15) ? t.valPhone : undefined;
  };
  const passwordErrors = (withConfirm: boolean) => {
    const errs: Record<string, string> = {};
    if (!/^[A-Za-z0-9._-]{3,32}$/.test(username.trim())) errs.username = t.valUsername;
    if (password.length < 8) errs.password = t.valPasswordShort;
    else if (password.toLowerCase() === username.trim().toLowerCase())
      errs.password = t.valPasswordSameUser;
    if (withConfirm && confirm !== password) errs.confirm = t.valPasswordMatch;
    return errs;
  };

  const nextStep = () => {
    if (step === 0) {
      const errs: Record<string, string> = {};
      if (storeName.trim().length < 2) errs.storeName = t.valStoreName;
      const phoneErr = phoneError();
      if (phoneErr) errs.phone = phoneErr;
      if (!fail(errs)) return;
    } else if (step === 1) {
      if (!fail(passwordErrors(true))) return;
    }
    setErrors({});
    setStep(step + 1);
  };

  const finishSetup = async () => {
    setBusy(true);
    try {
      const result = await api.completeSetup({
        store_name: storeName.trim(),
        owner_name: ownerName.trim(),
        phone: phone.trim() || null,
        address: address.trim() || null,
        username: username.trim(),
        password,
      });
      setPendingStatus(result.status);
      setSavedCode(result.recovery_code);
      setMode("code");
    } catch (error) {
      setErrors({ form: errorText(error, t) });
    } finally {
      setBusy(false);
    }
  };

  const doLogin = async () => {
    const errs: Record<string, string> = {};
    if (!username.trim()) errs.username = t.valUsername;
    if (!password) errs.password = t.valPasswordShort;
    if (!fail(errs)) return;
    setBusy(true);
    try {
      props.onUnlocked(await api.login(username.trim(), password, staySignedIn));
    } catch (error) {
      setErrors({ form: errorText(error, t) });
      setPassword("");
    } finally {
      setBusy(false);
    }
  };

  const doRecovery = async () => {
    const errs = passwordErrors(true);
    if (!recoveryCode.trim()) errs.recoveryCode = t.recoveryCode;
    if (!fail(errs)) return;
    setBusy(true);
    try {
      const result = await api.resetPasswordWithRecovery(
        username.trim(),
        recoveryCode.trim(),
        password,
      );
      setPendingStatus(null);
      setSavedCode(result.recovery_code);
      setMode("code");
    } catch (error) {
      setErrors({ form: errorText(error, t) });
    } finally {
      setBusy(false);
    }
  };

  const passwordField = (label: string, value: string, set: (v: string) => void, field: string) => (
    <TextField
      label={label}
      field={field}
      required
      type={show ? "text" : "password"}
      autoComplete={mode === "login" ? "current-password" : "new-password"}
      value={value}
      error={errors[field]}
      onChange={(v) => {
        set(v);
        setErrors((current) => ({ ...current, [field]: "" }));
      }}
      trailing={
        <button
          type="button"
          className="ghost password-toggle"
          aria-pressed={show}
          onClick={() => setShow(!show)}
        >
          {show ? t.hidePassword : t.showPassword}
        </button>
      }
    />
  );

  const steps = [t.setupStepStore, t.setupStepLogin, t.setupStepLook];

  return (
    <div className="auth-shell">
      <form
        ref={formRef}
        className="auth-card"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (mode === "login") void doLogin();
          else if (mode === "recovery") void doRecovery();
          else if (mode === "setup" && step < 2) nextStep();
          else if (mode === "setup") void finishSetup();
        }}
      >
        <div className="auth-brand">
          <LogoMark size={40} />
          <div>
            <h1>{status.store?.store_name || t.appName}</h1>
            <p>{mode === "setup" ? t.setupWelcomeHint : t.standaloneNote}</p>
          </div>
        </div>

        {mode === "setup" && (
          <>
            <h2>{t.setupWelcome}</h2>
            <ol className="auth-steps" aria-label={t.setupWelcome}>
              {steps.map((label, index) => (
                <li key={label} className={index === step ? "current" : index < step ? "done" : ""} aria-current={index === step ? "step" : undefined}>
                  {index + 1}. {label}
                </li>
              ))}
            </ol>
            {step === 0 && (
              <>
                <TextField label={t.storeName} field="storeName" required autoFocus value={storeName} error={errors.storeName} onChange={setStoreName} />
                <TextField label={t.ownerName} field="ownerName" value={ownerName} onChange={setOwnerName} />
                <TextField label={t.storePhone} field="phone" inputMode="tel" value={phone} error={errors.phone} onChange={setPhone} />
                <TextField label={t.storeAddress} field="address" value={address} onChange={setAddress} />
              </>
            )}
            {step === 1 && (
              <>
                <TextField label={t.username} field="username" required autoFocus autoComplete="username" value={username} error={errors.username} onChange={setUsername} />
                {passwordField(t.password, password, setPassword, "password")}
                <p className="hint">
                  {t.passwordHint}{" "}
                  {password && (
                    <strong>{[t.passwordWeak, t.passwordOkay, t.passwordStrong][strength(password)]}</strong>
                  )}
                </p>
                {passwordField(t.confirmPassword, confirm, setConfirm, "confirm")}
              </>
            )}
            {step === 2 && (
              <>
                <SearchableSelect
                  label={t.language}
                  value={props.locale}
                  searchable={false}
                  options={[{ value: "en", label: "English" }, { value: "bn", label: "বাংলা" }]}
                  onChange={(value) => props.onLocaleChange(value as Locale)}
                />
                <SearchableSelect
                  label={t.theme}
                  value={props.theme}
                  searchable={false}
                  options={[
                    { value: "system", label: t.system },
                    { value: "light", label: t.light },
                    { value: "dark", label: t.dark },
                  ]}
                  onChange={(value) => props.onThemeChange(value as ThemePreference)}
                />
                <DatePicker
                  label={t.date}
                  value={props.date}
                  onChange={props.onDateChange}
                  locale={props.locale}
                  dateFormat={props.dateFormat}
                  todayLabel={t.today}
                  previousMonthLabel={t.previousMonth}
                  nextMonthLabel={t.nextMonth}
                  previousYearLabel={t.previousYear}
                  nextYearLabel={t.nextYear}
                />
              </>
            )}
          </>
        )}

        {mode === "login" && (
          <>
            <h2>{t.loginTitle}</h2>
            {status.session_expired && (
              <p className="hint" role="status">{t.sessionExpired}</p>
            )}
            <TextField label={t.username} field="username" required autoFocus autoComplete="username" value={username} error={errors.username} onChange={setUsername} />
            {passwordField(t.password, password, setPassword, "password")}
            <Checkbox label={t.staySignedIn} checked={staySignedIn} onChange={setStaySignedIn} />
          </>
        )}

        {mode === "recovery" && (
          <>
            <h2>{t.recoveryTitle}</h2>
            <p className="hint">{t.recoveryHint}</p>
            <TextField label={t.username} field="username" required autoFocus autoComplete="username" value={username} error={errors.username} onChange={setUsername} />
            <TextField label={t.recoveryCode} field="recoveryCode" required value={recoveryCode} error={errors.recoveryCode} onChange={setRecoveryCode} />
            {passwordField(t.newPassword, password, setPassword, "password")}
            {passwordField(t.confirmPassword, confirm, setConfirm, "confirm")}
          </>
        )}

        {mode === "code" && (
          <>
            <h2>{t.recoverySavedTitle}</h2>
            <p className="hint">{t.recoverySavedHint}</p>
            <p className="recovery-code" aria-label={t.recoveryCode}>{savedCode}</p>
          </>
        )}

        {errors.form && (
          <p className="notice error" role="alert">{errors.form}</p>
        )}

        <div className="auth-actions">
          {mode === "setup" && step > 0 && (
            <button type="button" className="ghost" onClick={() => setStep(step - 1)}>
              {t.back}
            </button>
          )}
          {mode === "recovery" && (
            <button type="button" className="ghost" onClick={() => { setMode("login"); setErrors({}); }}>
              {t.back}
            </button>
          )}
          {mode === "code" ? (
            <button
              type="button"
              className="primary auth-primary"
              onClick={() => {
                if (pendingStatus) props.onUnlocked(pendingStatus);
                else { setMode("login"); setPassword(""); setConfirm(""); setRecoveryCode(""); }
              }}
            >
              {t.recoverySavedButton}
            </button>
          ) : (
            <button type="submit" className="primary auth-primary" disabled={busy}>
              {mode === "login"
                ? t.loginButton
                : mode === "recovery"
                  ? t.resetPassword
                  : step < 2
                    ? t.continueLabel
                    : t.finishSetup}
            </button>
          )}
        </div>

        {mode === "login" && (
          <button
            type="button"
            className="ghost auth-forgot"
            onClick={() => { setMode("recovery"); setErrors({}); setPassword(""); }}
          >
            {t.forgotPassword}
          </button>
        )}
      </form>
    </div>
  );
}
