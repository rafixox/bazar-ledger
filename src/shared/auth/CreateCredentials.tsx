import { useState } from "react";
import { api, type AuthStatus } from "../api/client";
import { errorText, type MessageKey } from "../i18n/messages";
import { TextField } from "../validation/Field";

interface Props {
  t: Record<MessageKey, string>;
  onCreated: (status: AuthStatus) => void;
  onDone: () => void;
}

/** Create the first login ID/password. Store details are not required
 * here; they stay optional in Settings. */
export function CreateCredentials({ t, onCreated, onDone }: Props) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");

  const passwordField = (label: string, value: string, set: (v: string) => void, field: string) => (
    <TextField
      label={label}
      field={field}
      required
      type={show ? "text" : "password"}
      autoComplete="new-password"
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

  if (recoveryCode) {
    return (
      <div className="create-credentials">
        <h3>{t.recoverySavedTitle}</h3>
        <p className="hint">{t.recoverySavedHint}</p>
        <p className="recovery-code" aria-label={t.recoveryCode}>{recoveryCode}</p>
        <button type="button" className="primary" onClick={onDone}>
          {t.recoverySavedButton}
        </button>
      </div>
    );
  }

  return (
    <form
      className="create-credentials"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const errs: Record<string, string> = {};
        if (!/^[A-Za-z0-9._-]{3,32}$/.test(username.trim())) errs.username = t.valUsername;
        if (password.length < 8) errs.password = t.valPasswordShort;
        else if (password.toLowerCase() === username.trim().toLowerCase()) errs.password = t.valPasswordSameUser;
        if (confirm !== password) errs.confirm = t.valPasswordMatch;
        setErrors(errs);
        if (Object.keys(errs).length > 0) return;
        setBusy(true);
        void api
          .createCredentials(username.trim(), password)
          .then((result) => {
            setRecoveryCode(result.recovery_code);
            onCreated(result.status);
          })
          .catch((error) => setErrors({ form: errorText(error, t) }))
          .finally(() => setBusy(false));
      }}
    >
      <h3>{t.createLoginTitle}</h3>
      <p className="hint">{t.createLoginHint}</p>
      <TextField
        label={t.username}
        field="username"
        required
        autoComplete="username"
        value={username}
        error={errors.username}
        onChange={setUsername}
      />
      {passwordField(t.password, password, setPassword, "password")}
      <p className="hint">{t.passwordHint}</p>
      {passwordField(t.confirmPassword, confirm, setConfirm, "confirm")}
      {errors.form && <p className="notice error" role="alert">{errors.form}</p>}
      <button type="submit" className="primary" disabled={busy}>
        {t.createLogin}
      </button>
    </form>
  );
}
