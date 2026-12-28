pub const SCHEMA_VERSION: i64 = 10;

pub const MIGRATION_V1: &str = r#"
CREATE TABLE IF NOT EXISTS markets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    currency TEXT NOT NULL DEFAULT 'BDT',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    name TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS parties (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    kind TEXT NOT NULL CHECK (kind IN ('farmer','wholesaler')),
    name TEXT NOT NULL,
    phone TEXT,
    address TEXT,
    active INTEGER NOT NULL DEFAULT 1,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_parties_kind_name ON parties(kind, name);
CREATE TABLE IF NOT EXISTS items (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    name TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS units (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    name TEXT NOT NULL,
    symbol TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(market_id, name)
);
CREATE TABLE IF NOT EXISTS item_units (
    item_id TEXT NOT NULL REFERENCES items(id),
    unit_id TEXT NOT NULL REFERENCES units(id),
    PRIMARY KEY (item_id, unit_id)
);
CREATE TABLE IF NOT EXISTS price_rules (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    item_id TEXT NOT NULL REFERENCES items(id),
    unit_id TEXT NOT NULL REFERENCES units(id),
    wholesaler_id TEXT REFERENCES parties(id),
    price TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_price_rule_scope
    ON price_rules(item_id, unit_id, IFNULL(wholesaler_id, ''));
CREATE TABLE IF NOT EXISTS transactions (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    business_date TEXT NOT NULL,
    farmer_id TEXT NOT NULL REFERENCES parties(id),
    wholesaler_id TEXT NOT NULL REFERENCES parties(id),
    total TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('posted','voided')),
    note TEXT,
    void_reason TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    device_id TEXT NOT NULL REFERENCES devices(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tx_date ON transactions(business_date, created_at);
CREATE INDEX IF NOT EXISTS idx_tx_farmer ON transactions(farmer_id, business_date);
CREATE INDEX IF NOT EXISTS idx_tx_wholesaler ON transactions(wholesaler_id, business_date);
CREATE TABLE IF NOT EXISTS transaction_lines (
    id TEXT PRIMARY KEY,
    transaction_id TEXT NOT NULL REFERENCES transactions(id),
    item_id TEXT NOT NULL REFERENCES items(id),
    item_name_snapshot TEXT NOT NULL,
    unit_id TEXT NOT NULL REFERENCES units(id),
    unit_name_snapshot TEXT NOT NULL,
    quantity TEXT NOT NULL,
    unit_price TEXT NOT NULL,
    line_total TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_lines_item ON transaction_lines(item_id);
CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    party_kind TEXT NOT NULL CHECK (party_kind IN ('farmer','wholesaler')),
    party_id TEXT NOT NULL REFERENCES parties(id),
    direction TEXT NOT NULL CHECK (direction IN ('paid_to_farmer','received_from_wholesaler')),
    amount TEXT NOT NULL,
    method TEXT NOT NULL DEFAULT 'cash',
    reference TEXT,
    business_date TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('posted','voided')),
    void_reason TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    device_id TEXT NOT NULL REFERENCES devices(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_party_date ON payments(party_id, business_date);
CREATE TABLE IF NOT EXISTS opening_balances (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    party_kind TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id),
    amount TEXT NOT NULL,
    business_date TEXT NOT NULL,
    reference TEXT NOT NULL DEFAULT '',
    revision INTEGER NOT NULL DEFAULT 1,
    device_id TEXT NOT NULL REFERENCES devices(id),
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ledger_entries (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    party_kind TEXT NOT NULL,
    party_id TEXT NOT NULL REFERENCES parties(id),
    source_type TEXT NOT NULL,
    source_id TEXT NOT NULL,
    movement_type TEXT NOT NULL,
    amount TEXT NOT NULL,
    business_date TEXT NOT NULL,
    reversal_of TEXT REFERENCES ledger_entries(id),
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ledger_party ON ledger_entries(party_id, created_at);
CREATE INDEX IF NOT EXISTS idx_ledger_source ON ledger_entries(source_type, source_id);
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    before_json TEXT,
    after_json TEXT,
    reason TEXT,
    device_id TEXT,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_outbox (
    event_id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    market_id TEXT NOT NULL,
    device_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    revision INTEGER NOT NULL,
    payload_version INTEGER NOT NULL,
    payload_json TEXT NOT NULL,
    idempotency_key TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed','conflict')),
    retry_count INTEGER NOT NULL DEFAULT 0,
    last_error_code TEXT,
    created_at TEXT NOT NULL,
    acknowledged_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_outbox_status ON sync_outbox(status, created_at);
CREATE TABLE IF NOT EXISTS sync_inbox (
    event_id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    revision INTEGER NOT NULL,
    applied_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sync_conflicts (
    id TEXT PRIMARY KEY,
    event_id TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    payload_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    resolved_at TEXT
);
CREATE TABLE IF NOT EXISTS sync_checkpoints (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    pull_checkpoint INTEGER NOT NULL DEFAULT 0,
    last_sync_at TEXT
);
CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
);
"#;

pub const MIGRATION_V2: &str = r#"
CREATE TABLE IF NOT EXISTS sync_id_aliases (
    remote_id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    local_id TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"#;

pub const MIGRATION_V3: &str = r#"
DROP TABLE IF EXISTS sync_outbox;
DROP TABLE IF EXISTS sync_inbox;
DROP TABLE IF EXISTS sync_conflicts;
DROP TABLE IF EXISTS sync_checkpoints;
DROP TABLE IF EXISTS sync_id_aliases;
"#;

pub const MIGRATION_V4: &str = r#"
ALTER TABLE parties ADD COLUMN code TEXT;
ALTER TABLE parties ADD COLUMN normalized_name TEXT NOT NULL DEFAULT '';
ALTER TABLE parties ADD COLUMN normalized_phone TEXT NOT NULL DEFAULT '';
ALTER TABLE parties ADD COLUMN merged_into_id TEXT REFERENCES parties(id);
CREATE INDEX IF NOT EXISTS idx_parties_normalized
    ON parties(kind, normalized_name, normalized_phone);
"#;

pub const MIGRATION_V5: &str = r#"
CREATE INDEX IF NOT EXISTS idx_payments_date_status
    ON payments(business_date, status, direction);
CREATE INDEX IF NOT EXISTS idx_ledger_kind ON ledger_entries(party_kind);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_opening_party_date
    ON opening_balances(party_id, business_date);
CREATE INDEX IF NOT EXISTS idx_items_lower_name ON items(lower(name));
CREATE INDEX IF NOT EXISTS idx_units_lower_name ON units(lower(name));
"#;

pub const MIGRATION_V6: &str = r#"
CREATE TABLE IF NOT EXISTS party_photos (
    party_id TEXT PRIMARY KEY REFERENCES parties(id),
    mime TEXT NOT NULL CHECK (mime = 'image/jpeg'),
    width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 256),
    height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 256),
    byte_size INTEGER NOT NULL CHECK (byte_size BETWEEN 1 AND 30720),
    sha256 TEXT NOT NULL,
    data BLOB NOT NULL,
    updated_at TEXT NOT NULL
);
"#;

pub const MIGRATION_V7: &str = r#"
CREATE TABLE IF NOT EXISTS store_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    store_name TEXT NOT NULL,
    owner_name TEXT NOT NULL DEFAULT '',
    phone TEXT,
    address TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    username_normalized TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL,
    recovery_hash TEXT,
    failed_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"#;

pub const MIGRATION_V8: &str = r#"
CREATE TABLE IF NOT EXISTS auth_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES app_users(id),
    token_hash TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    last_used_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
"#;

pub const MIGRATION_V9: &str = r#"
CREATE TABLE IF NOT EXISTS device_sync_baseline (
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    hash TEXT NOT NULL,
    PRIMARY KEY (entity_type, entity_id)
);
CREATE TABLE IF NOT EXISTS device_sync_conflicts (
    id TEXT PRIMARY KEY,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    local_json TEXT NOT NULL,
    remote_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    resolved_at TEXT
);
CREATE TABLE IF NOT EXISTS device_sync_state (
    device_id TEXT PRIMARY KEY,
    revision INTEGER NOT NULL DEFAULT 0,
    last_poll_at TEXT
);
"#;

pub const MIGRATION_V10: &str = r#"
CREATE TABLE IF NOT EXISTS receipt_photos (
    kind TEXT NOT NULL CHECK (kind IN ('receipt_sale','receipt_payment')),
    target_id TEXT NOT NULL,
    mime TEXT NOT NULL CHECK (mime = 'image/jpeg'),
    width INTEGER NOT NULL CHECK (width BETWEEN 1 AND 1200),
    height INTEGER NOT NULL CHECK (height BETWEEN 1 AND 1200),
    byte_size INTEGER NOT NULL CHECK (byte_size BETWEEN 1 AND 256000),
    sha256 TEXT NOT NULL,
    data BLOB NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (kind, target_id)
);
"#;
