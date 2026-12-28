import { useRef, useState } from "react";
import { api, type AuthStatus, type BackupPreview } from "../../shared/api/client";
import { errorText, type Locale, type MessageKey } from "../../shared/i18n/messages";
import { TextField } from "../../shared/validation/Field";
import { Checkbox } from "../../shared/ui/Checkbox";
import { LogoMark, UploadIcon } from "../../shared/ui/icons";
import { BackupPreviewCard } from "../../shared/backup/BackupPreviewCard";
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
  onAuthStatusChange?: ((status: AuthStatus) => void) | undefined;
}

export function AuthGate(props: Props) {
  const { t, status } = props;
  const [mode, setMode] = useState<"login" | "recovery" | "code">("login");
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
  const [restorePreview, setRestorePreview] = useState<BackupPreview | null>(null);
  const [restoreUnderstood, setRestoreUnderstood] = useState(false);
  const [restoreMessage, setRestoreMessage] = useState("");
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
  const passwordErrors = (withConfirm: boolean) => {
    const errs: Record<string, string> = {};
    if (!/^[A-Za-z0-9._-]{3,32}$/.test(username.trim())) errs.username = t.valUsername;
    if (password.length < 8) errs.password = t.valPasswordShort;
    else if (password.toLowerCase() === username.trim().toLowerCase())
      errs.password = t.valPasswordSameUser;
    if (withConfirm && confirm !== password) errs.confirm = t.valPasswordMatch;
    return errs;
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
        }}
      >
        <div className="auth-brand">
          <LogoMark size={40} />
          <div>
            <h1>{status.store?.store_name || t.appName}</h1>
            <p>{t.standaloneNote}</p>
          </div>
        </div>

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
              {mode === "login" ? t.loginButton : t.resetPassword}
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
        {(mode === "login" || mode === "recovery") && (
          <div className="auth-restore">
            <h3>{t.backupRestore}</h3>
            <p className="hint">{t.restoreFromSignInHint}</p>
            <p className="hint">{t.exportNeedsSignIn}</p>
            {restoreMessage && <p className="hint" role="status">{restoreMessage}</p>}
            {!restorePreview && (
              <button
                type="button"
                className="ghost"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void api
                    .previewImportFile()
                    .then((preview) => {
                      setRestorePreview(preview);
                      setRestoreUnderstood(false);
                    })
                    .catch((error) => setErrors({ form: errorText(error, t) }))
                    .finally(() => setBusy(false));
                }}
              >
                <UploadIcon size={14} /> {t.restoreBackup}
              </button>
            )}
            {restorePreview && (
              <BackupPreviewCard
                t={t}
                locale={props.locale}
                dateFormat={props.dateFormat}
                title={t.importPreview}
                preview={restorePreview}
                understood={restoreUnderstood}
                onUnderstood={setRestoreUnderstood}
                busy={busy}
                showCurrent={false}
                onCancel={() => {
                  setRestorePreview(null);
                  setRestoreUnderstood(false);
                }}
                onConfirm={() => {
                  setBusy(true);
                  void api
                    .importBackupFile(restorePreview.path, restorePreview.file_sha256)
                    .then(async (result) => {
                      const next = await api.authStatus();
                      setRestorePreview(null);
                      setRestoreUnderstood(false);
                      if (next.has_credentials) {
                        setUsername(next.username ?? "");
                        setPassword("");
                        setMode("login");
                        setRestoreMessage(`${t.signInAfterRestore} ${t.safetyCopy}: ${result.safety_backup_path}`);
                        props.onAuthStatusChange?.(next);
                      } else {
                        props.onUnlocked(next);
                      }
                    })
                    .catch((error) => setErrors({ form: errorText(error, t) }))
                    .finally(() => setBusy(false));
                }}
              />
            )}
          </div>
        )}
      </form>
    </div>
  );
}
