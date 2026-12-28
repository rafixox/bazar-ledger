use crate::store::{now, storage, SqliteStore};
use argon2::password_hash::{
    rand_core::{OsRng, RngCore},
    PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
};
use argon2::Argon2;
use bazar_application::{AppError, AuthStatus, LoginResult, SetupInput, SetupResult, StoreProfile};
use rusqlite::{params, Connection, OptionalExtension};
use sha2::{Digest, Sha256};
use uuid::Uuid;

fn clean(value: &str) -> String {
    value.trim().to_string()
}
fn clean_opt(value: Option<String>) -> Option<String> {
    value
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}
fn validate_password(password: &str, username: &str) -> Result<(), AppError> {
    if password.chars().count() < 8 {
        return Err(AppError::Validation(
            "password must be at least 8 characters".into(),
        ));
    }
    if password.chars().count() > 128 {
        return Err(AppError::Validation("password is too long".into()));
    }
    if password.eq_ignore_ascii_case(username) {
        return Err(AppError::Validation(
            "password must not be the same as the username".into(),
        ));
    }
    Ok(())
}
fn validate_username(username: &str) -> Result<String, AppError> {
    let username = clean(username);
    if username.chars().count() < 3
        || username.chars().count() > 32
        || !username
            .chars()
            .all(|c| c.is_alphanumeric() || matches!(c, '.' | '_' | '-'))
    {
        return Err(AppError::Validation(
            "username must be 3 to 32 letters, numbers, dots, dashes or underscores".into(),
        ));
    }
    Ok(username)
}
fn validate_profile(profile: &StoreProfile) -> Result<StoreProfile, AppError> {
    let store_name = clean(&profile.store_name);
    if store_name.chars().count() < 2 || store_name.chars().count() > 80 {
        return Err(AppError::Validation(
            "store name must be 2 to 80 characters".into(),
        ));
    }
    let owner_name = clean(&profile.owner_name);
    if owner_name.chars().count() > 80 {
        return Err(AppError::Validation("owner name is too long".into()));
    }
    let phone = clean_opt(profile.phone.clone());
    if let Some(phone) = &phone {
        let digits = phone.chars().filter(|c| c.is_ascii_digit()).count();
        if !(6..=15).contains(&digits)
            || phone
                .chars()
                .any(|c| !(c.is_ascii_digit() || matches!(c, '+' | '-' | ' ')))
        {
            return Err(AppError::Validation(
                "enter a valid phone number, or leave it blank".into(),
            ));
        }
    }
    let address = clean_opt(profile.address.clone());
    if address.as_deref().map(|v| v.chars().count()).unwrap_or(0) > 160 {
        return Err(AppError::Validation("address is too long".into()));
    }
    Ok(StoreProfile {
        store_name,
        owner_name,
        phone,
        address,
    })
}
fn hash_secret(secret: &str) -> Result<String, AppError> {
    let salt = SaltString::generate(&mut OsRng);
    Argon2::default()
        .hash_password(secret.as_bytes(), &salt)
        .map(|hash| hash.to_string())
        .map_err(|_| AppError::Storage("could not protect the password".into()))
}
fn verify_secret(secret: &str, encoded: &str) -> bool {
    PasswordHash::new(encoded)
        .map(|hash| {
            Argon2::default()
                .verify_password(secret.as_bytes(), &hash)
                .is_ok()
        })
        .unwrap_or(false)
}
fn recovery_code() -> String {
    let raw = format!("{}{}", Uuid::new_v4().simple(), Uuid::new_v4().simple());
    let code: String = raw.chars().take(16).collect::<String>().to_uppercase();
    code.as_bytes()
        .chunks(4)
        .map(|c| String::from_utf8_lossy(c).into_owned())
        .collect::<Vec<_>>()
        .join("-")
}
fn normalize_recovery(code: &str) -> String {
    code.chars()
        .filter(|c| c.is_alphanumeric())
        .collect::<String>()
        .to_uppercase()
}
/// Stay-signed-in sessions last a fixed 7 days from login (not sliding).
pub const SESSION_TTL_SECS: i64 = 7 * 24 * 60 * 60;

fn token_hash(token: &str) -> String {
    Sha256::digest(token.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

/// Issue a random 256-bit session token. Only its SHA-256 hash is stored;
/// the raw token is returned once for the desktop shell's secure storage.
fn issue_session(conn: &Connection, user_id: &str) -> Result<String, AppError> {
    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    let token: String = bytes.iter().map(|b| format!("{b:02x}")).collect();
    let now_secs = chrono::Utc::now().timestamp();
    conn.execute(
        "INSERT INTO auth_sessions(id,user_id,token_hash,created_at,expires_at,last_used_at) VALUES(?1,?2,?3,?4,?5,?4)",
        params![
            Uuid::new_v4().to_string(),
            user_id,
            token_hash(&token),
            now_secs,
            now_secs + SESSION_TTL_SECS
        ],
    )
    .map_err(storage)?;
    Ok(token)
}

fn revoke_user_sessions(conn: &Connection, user_id: &str) -> Result<(), AppError> {
    conn.execute(
        "DELETE FROM auth_sessions WHERE user_id=?1",
        params![user_id],
    )
    .map_err(storage)?;
    Ok(())
}

fn profile_from(conn: &Connection) -> Result<Option<StoreProfile>, AppError> {
    conn.query_row(
        "SELECT store_name,owner_name,phone,address FROM store_profile WHERE id=1",
        [],
        |row| {
            Ok(StoreProfile {
                store_name: row.get(0)?,
                owner_name: row.get(1)?,
                phone: row.get(2)?,
                address: row.get(3)?,
            })
        },
    )
    .optional()
    .map_err(storage)
}
fn status_from(conn: &Connection) -> Result<AuthStatus, AppError> {
    let store = profile_from(conn)?;
    let username: Option<String> = conn
        .query_row(
            "SELECT username FROM app_users ORDER BY created_at LIMIT 1",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(storage)?;
    let auto_lock_minutes: i64 = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key='auto_lock_minutes'",
            [],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(storage)?
        .and_then(|v| v.parse().ok())
        .unwrap_or(0);
    let now_secs = chrono::Utc::now().timestamp();
    let session_expires_at: Option<i64> = conn
        .query_row(
            "SELECT MAX(expires_at) FROM auth_sessions WHERE expires_at > ?1",
            params![now_secs],
            |row| row.get(0),
        )
        .optional()
        .map_err(storage)?
        .flatten();
    Ok(AuthStatus {
        setup_complete: store.is_some() && username.is_some(),
        has_credentials: username.is_some(),
        store,
        username,
        auto_lock_minutes,
        session_expires_at,
        session_expired: false,
        unlocked: false,
    })
}
struct UserRow {
    id: String,
    username: String,
    password_hash: String,
    recovery_hash: Option<String>,
    failed: i64,
    locked_until: i64,
}
fn user_by_name(conn: &Connection, normalized: &str) -> Result<Option<UserRow>, AppError> {
    conn.query_row(
        "SELECT id,username,password_hash,recovery_hash,failed_attempts,locked_until FROM app_users WHERE username_normalized=?1",
        params![normalized],
        |row| Ok(UserRow { id: row.get(0)?, username: row.get(1)?, password_hash: row.get(2)?, recovery_hash: row.get(3)?, failed: row.get(4)?, locked_until: row.get(5)? }),
    ).optional().map_err(storage)
}
fn first_user(conn: &Connection) -> Result<Option<UserRow>, AppError> {
    conn.query_row(
        "SELECT id,username,password_hash,recovery_hash,failed_attempts,locked_until FROM app_users ORDER BY created_at LIMIT 1",
        [],
        |row| Ok(UserRow { id: row.get(0)?, username: row.get(1)?, password_hash: row.get(2)?, recovery_hash: row.get(3)?, failed: row.get(4)?, locked_until: row.get(5)? }),
    ).optional().map_err(storage)
}
fn check_locked(user: &UserRow) -> Result<(), AppError> {
    let now_secs = chrono::Utc::now().timestamp();
    if user.locked_until > now_secs {
        return Err(AppError::Validation(format!(
            "too many wrong tries; wait {} seconds and try again",
            user.locked_until - now_secs
        )));
    }
    Ok(())
}
fn record_failure(conn: &Connection, user: &UserRow) -> Result<(), AppError> {
    let failed = user.failed + 1;
    let lock_secs = if failed >= 5 {
        (30_i64 << (failed - 5).min(3)).min(300)
    } else {
        0
    };
    let locked_until = if lock_secs > 0 {
        chrono::Utc::now().timestamp() + lock_secs
    } else {
        0
    };
    conn.execute(
        "UPDATE app_users SET failed_attempts=?1,locked_until=?2,updated_at=?3 WHERE id=?4",
        params![failed, locked_until, now(), user.id],
    )
    .map_err(storage)?;
    Ok(())
}
fn record_success(conn: &Connection, user: &UserRow) -> Result<(), AppError> {
    conn.execute(
        "UPDATE app_users SET failed_attempts=0,locked_until=0,updated_at=?1 WHERE id=?2",
        params![now(), user.id],
    )
    .map_err(storage)?;
    Ok(())
}

impl SqliteStore {
    pub fn store_profile(&self) -> Result<Option<StoreProfile>, AppError> {
        self.with_conn(|conn| profile_from(conn))
    }
    pub(crate) fn auth_status_impl(&self) -> Result<AuthStatus, AppError> {
        self.with_conn(|conn| status_from(conn))
    }
    pub(crate) fn complete_setup_impl(&self, input: SetupInput) -> Result<SetupResult, AppError> {
        let profile = validate_profile(&StoreProfile {
            store_name: input.store_name,
            owner_name: input.owner_name,
            phone: input.phone,
            address: input.address,
        })?;
        let username = validate_username(&input.username)?;
        validate_password(&input.password, &username)?;
        let password_hash = hash_secret(&input.password)?;
        let code = recovery_code();
        let recovery_hash = hash_secret(&normalize_recovery(&code))?;
        self.with_conn(|conn| {
            if status_from(conn)?.has_credentials {
                return Err(AppError::Conflict("setup is already complete; log in instead".into()));
            }
            let tx = conn.transaction().map_err(storage)?;
            let ts = now();
            tx.execute(
                "INSERT INTO store_profile(id,store_name,owner_name,phone,address,created_at,updated_at) VALUES(1,?1,?2,?3,?4,?5,?5) ON CONFLICT(id) DO UPDATE SET store_name=excluded.store_name,owner_name=excluded.owner_name,phone=excluded.phone,address=excluded.address,updated_at=excluded.updated_at",
                params![profile.store_name, profile.owner_name, profile.phone, profile.address, ts],
            ).map_err(storage)?;
            tx.execute("UPDATE markets SET name=?1", params![profile.store_name]).map_err(storage)?;
            let user_id = Uuid::new_v4().to_string();
            tx.execute(
                "INSERT INTO app_users(id,username,username_normalized,display_name,password_hash,recovery_hash,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?7)",
                params![user_id, username, username.to_lowercase(), profile.owner_name, password_hash, recovery_hash, ts],
            ).map_err(storage)?;
            // Setup counts as a login: stay signed in for 7 days.
            let session_token = issue_session(&tx, &user_id)?;
            tx.commit().map_err(storage)?;
            Ok(SetupResult {
                status: status_from(conn)?,
                recovery_code: code,
                session_token: Some(session_token),
            })
        })
    }
    /// Create the login ID/password without requiring store setup.
    /// Store profile stays optional and can be added later in Settings.
    pub(crate) fn create_credentials_impl(
        &self,
        username: &str,
        password: &str,
    ) -> Result<SetupResult, AppError> {
        let username = validate_username(username)?;
        validate_password(password, &username)?;
        let password_hash = hash_secret(password)?;
        let code = recovery_code();
        let recovery_hash = hash_secret(&normalize_recovery(&code))?;
        self.with_conn(|conn| {
            if status_from(conn)?.has_credentials {
                return Err(AppError::Conflict(
                    "a login already exists; log in instead".into(),
                ));
            }
            let tx = conn.transaction().map_err(storage)?;
            let user_id = Uuid::new_v4().to_string();
            let display_name = profile_from(&tx)?
                .map(|profile| profile.owner_name)
                .unwrap_or_default();
            tx.execute(
                "INSERT INTO app_users(id,username,username_normalized,display_name,password_hash,recovery_hash,created_at,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?7)",
                params![user_id, username, username.to_lowercase(), display_name, password_hash, recovery_hash, now()],
            ).map_err(storage)?;
            let session_token = Some(issue_session(&tx, &user_id)?);
            tx.commit().map_err(storage)?;
            Ok(SetupResult {
                status: status_from(conn)?,
                recovery_code: code,
                session_token,
            })
        })
    }
    pub(crate) fn login_impl(
        &self,
        username: &str,
        password: &str,
        stay_signed_in: bool,
    ) -> Result<LoginResult, AppError> {
        let normalized = clean(username).to_lowercase();
        self.with_conn(|conn| {
            let Some(user) = user_by_name(conn, &normalized)? else {
                return Err(AppError::Validation("username or password is wrong".into()));
            };
            check_locked(&user)?;
            if !verify_secret(password, &user.password_hash) {
                record_failure(conn, &user)?;
                return Err(AppError::Validation("username or password is wrong".into()));
            }
            record_success(conn, &user)?;
            let session_token = if stay_signed_in {
                Some(issue_session(conn, &user.id)?)
            } else {
                None
            };
            Ok(LoginResult {
                status: status_from(conn)?,
                session_token,
            })
        })
    }
    /// Validate a stored stay-signed-in token at app start. Expired or
    /// tampered tokens are deleted and return None (password required).
    pub(crate) fn resume_session_impl(&self, token: &str) -> Result<Option<AuthStatus>, AppError> {
        if token.trim().is_empty() {
            return Ok(None);
        }
        self.with_conn(|conn| {
            let row: Option<(String, i64, i64)> = conn
                .query_row(
                    "SELECT id,created_at,expires_at FROM auth_sessions WHERE token_hash=?1",
                    params![token_hash(token.trim())],
                    |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?)),
                )
                .optional()
                .map_err(storage)?;
            let Some((id, created_at, expires_at)) = row else {
                return Ok(None);
            };
            let now_secs = chrono::Utc::now().timestamp();
            // Absolute expiry; a clock set far before issue time is not trusted.
            if expires_at <= now_secs || created_at > now_secs + 300 {
                conn.execute("DELETE FROM auth_sessions WHERE id=?1", params![id])
                    .map_err(storage)?;
                return Ok(None);
            }
            conn.execute(
                "UPDATE auth_sessions SET last_used_at=?1 WHERE id=?2",
                params![now_secs, id],
            )
            .map_err(storage)?;
            Ok(Some(status_from(conn)?))
        })
    }
    pub(crate) fn revoke_session_impl(&self, token: &str) -> Result<(), AppError> {
        self.with_conn(|conn| {
            conn.execute(
                "DELETE FROM auth_sessions WHERE token_hash=?1",
                params![token_hash(token.trim())],
            )
            .map_err(storage)?;
            Ok(())
        })
    }
    pub(crate) fn revoke_all_sessions_impl(&self) -> Result<(), AppError> {
        self.with_conn(|conn| {
            conn.execute("DELETE FROM auth_sessions", [])
                .map_err(storage)?;
            Ok(())
        })
    }
    pub(crate) fn reset_password_impl(
        &self,
        username: &str,
        code: &str,
        new_password: &str,
    ) -> Result<SetupResult, AppError> {
        let normalized = clean(username).to_lowercase();
        validate_password(new_password, username)?;
        let new_hash = hash_secret(new_password)?;
        let new_code = recovery_code();
        let new_recovery_hash = hash_secret(&normalize_recovery(&new_code))?;
        self.with_conn(|conn| {
            let Some(user) = user_by_name(conn, &normalized)? else {
                return Err(AppError::Validation("username or recovery code is wrong".into()));
            };
            check_locked(&user)?;
            let ok = user.recovery_hash.as_deref().map(|h| verify_secret(&normalize_recovery(code), h)).unwrap_or(false);
            if !ok {
                record_failure(conn, &user)?;
                return Err(AppError::Validation("username or recovery code is wrong".into()));
            }
            conn.execute(
                "UPDATE app_users SET password_hash=?1,recovery_hash=?2,failed_attempts=0,locked_until=0,updated_at=?3 WHERE id=?4",
                params![new_hash, new_recovery_hash, now(), user.id],
            ).map_err(storage)?;
            revoke_user_sessions(conn, &user.id)?;
            Ok(SetupResult {
                status: status_from(conn)?,
                recovery_code: new_code,
                session_token: None,
            })
        })
    }
    pub(crate) fn change_password_impl(&self, current: &str, new: &str) -> Result<(), AppError> {
        self.with_conn(|conn| {
            let Some(user) = first_user(conn)? else {
                return Err(AppError::Validation("finish setup first".into()));
            };
            validate_password(new, &user.username)?;
            if !verify_secret(current, &user.password_hash) {
                return Err(AppError::Validation("current password is wrong".into()));
            }
            let hash = hash_secret(new)?;
            conn.execute(
                "UPDATE app_users SET password_hash=?1,updated_at=?2 WHERE id=?3",
                params![hash, now(), user.id],
            )
            .map_err(storage)?;
            revoke_user_sessions(conn, &user.id)?;
            Ok(())
        })
    }
    pub(crate) fn update_store_profile_impl(
        &self,
        profile: StoreProfile,
    ) -> Result<AuthStatus, AppError> {
        let profile = validate_profile(&profile)?;
        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO store_profile(id,store_name,owner_name,phone,address,created_at,updated_at) VALUES(1,?1,?2,?3,?4,?5,?5) ON CONFLICT(id) DO UPDATE SET store_name=excluded.store_name,owner_name=excluded.owner_name,phone=excluded.phone,address=excluded.address,updated_at=excluded.updated_at",
                params![profile.store_name, profile.owner_name, profile.phone, profile.address, now()],
            ).map_err(storage)?;
            conn.execute("UPDATE markets SET name=?1", params![profile.store_name]).map_err(storage)?;
            status_from(conn)
        })
    }
    pub(crate) fn set_auto_lock_impl(&self, minutes: i64) -> Result<AuthStatus, AppError> {
        if ![0, 5, 15, 30].contains(&minutes) {
            return Err(AppError::Validation(
                "auto lock must be off, 5, 15 or 30 minutes".into(),
            ));
        }
        self.with_conn(|conn| {
            conn.execute(
                "INSERT INTO app_settings(key,value) VALUES('auto_lock_minutes',?1) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
                params![minutes.to_string()],
            ).map_err(storage)?;
            status_from(conn)
        })
    }
}
