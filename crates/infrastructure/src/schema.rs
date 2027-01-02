pub const SCHEMA_VERSION: i64 = 13;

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

/// Arot profit (owner brief 2026-12-30, review branch): kg conversion,
/// farmer commission, wholesaler khajna owed to a named recipient,
/// operator expenses/other income, and khajna payouts. Every rate
/// defaults off/0 and every old sale backfills to 0 kg/0 charge, with
/// farmer net and wholesaler total equal to the old gross total.
/// Dhalta is deliberately absent: no extra-weight deduction exists.
pub const MIGRATION_V11_COLUMNS: &[(&str, &str, &str)] = &[
    ("units", "kg_per_unit", "TEXT"),
    (
        "items",
        "commission_basis",
        "TEXT CHECK (commission_basis IS NULL OR commission_basis IN ('percent','per_kg'))",
    ),
    ("items", "commission_rate", "TEXT"),
    (
        "parties",
        "commission_basis",
        "TEXT CHECK (commission_basis IS NULL OR commission_basis IN ('percent','per_kg'))",
    ),
    ("parties", "commission_rate", "TEXT"),
    ("transactions", "total_kg", "TEXT NOT NULL DEFAULT '0'"),
    (
        "transactions",
        "commission_total",
        "TEXT NOT NULL DEFAULT '0.00'",
    ),
    (
        "transactions",
        "farmer_net_total",
        "TEXT NOT NULL DEFAULT '0.00'",
    ),
    (
        "transactions",
        "khajna_total",
        "TEXT NOT NULL DEFAULT '0.00'",
    ),
    (
        "transactions",
        "wholesaler_total",
        "TEXT NOT NULL DEFAULT '0.00'",
    ),
    ("transactions", "commission_override_amount", "TEXT"),
    ("transactions", "commission_override_reason", "TEXT"),
    ("transactions", "khajna_basis", "TEXT"),
    ("transactions", "khajna_rate", "TEXT"),
    ("transactions", "khajna_recipient_name", "TEXT"),
    ("transactions", "khajna_recipient_kind", "TEXT"),
    ("transaction_lines", "kg_per_unit", "TEXT"),
    ("transaction_lines", "total_kg", "TEXT NOT NULL DEFAULT '0'"),
    (
        "transaction_lines",
        "commission_amount",
        "TEXT NOT NULL DEFAULT '0.00'",
    ),
    ("transaction_lines", "commission_basis", "TEXT"),
    ("transaction_lines", "commission_rate", "TEXT"),
    (
        "transaction_lines",
        "commission_source",
        "TEXT NOT NULL DEFAULT 'none'",
    ),
];

pub const MIGRATION_V11: &str = r#"
CREATE TABLE IF NOT EXISTS item_unit_kg (
    item_id TEXT NOT NULL REFERENCES items(id),
    unit_id TEXT NOT NULL REFERENCES units(id),
    kg_per_unit TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (item_id, unit_id)
);
CREATE TABLE IF NOT EXISTS arot_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    commission_enabled INTEGER NOT NULL DEFAULT 0,
    commission_basis TEXT NOT NULL DEFAULT 'percent' CHECK (commission_basis IN ('percent','per_kg')),
    commission_rate TEXT NOT NULL DEFAULT '0',
    khajna_enabled INTEGER NOT NULL DEFAULT 0,
    khajna_basis TEXT NOT NULL DEFAULT 'percent' CHECK (khajna_basis IN ('percent','per_kg','fixed')),
    khajna_rate TEXT NOT NULL DEFAULT '0',
    khajna_recipient_name TEXT NOT NULL DEFAULT '',
    khajna_recipient_kind TEXT NOT NULL DEFAULT 'samity',
    revision INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO arot_settings(id) VALUES(1);
UPDATE transactions SET farmer_net_total=total, wholesaler_total=total WHERE commission_total='0.00' AND khajna_total='0.00';
CREATE TABLE IF NOT EXISTS operator_entries (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    kind TEXT NOT NULL CHECK (kind IN ('expense','other_income')),
    category TEXT NOT NULL,
    amount TEXT NOT NULL,
    business_date TEXT NOT NULL,
    method TEXT NOT NULL DEFAULT 'cash',
    reference TEXT,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
    void_reason TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    device_id TEXT NOT NULL REFERENCES devices(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_operator_entries_date ON operator_entries(business_date, kind, status);
CREATE TABLE IF NOT EXISTS khajna_payouts (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    recipient_name TEXT NOT NULL,
    recipient_kind TEXT NOT NULL DEFAULT 'samity',
    amount TEXT NOT NULL,
    business_date TEXT NOT NULL,
    method TEXT NOT NULL DEFAULT 'cash',
    reference TEXT,
    note TEXT,
    status TEXT NOT NULL DEFAULT 'posted' CHECK (status IN ('posted','voided')),
    void_reason TEXT,
    revision INTEGER NOT NULL DEFAULT 1,
    device_id TEXT NOT NULL REFERENCES devices(id),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_khajna_payouts_date ON khajna_payouts(business_date, status);
CREATE TABLE IF NOT EXISTS receipt_photos_v11 (
    kind TEXT NOT NULL CHECK (kind IN ('receipt_sale','receipt_payment','operator_entry','khajna_payout')),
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
INSERT OR IGNORE INTO receipt_photos_v11 SELECT * FROM receipt_photos;
DROP TABLE receipt_photos;
ALTER TABLE receipt_photos_v11 RENAME TO receipt_photos;
"#;

/// Commission calculation mode (owner, 2026-12-30): per product or
/// full sale. Existing settings and sales default to per product,
/// which is how v0.8.0 calculated them; historical line snapshots
/// and totals are not rewritten.
pub const MIGRATION_V12_COLUMNS: &[(&str, &str, &str)] = &[
    (
        "arot_settings",
        "commission_mode",
        "TEXT NOT NULL DEFAULT 'per_product' CHECK (commission_mode IN ('per_product','full_sale'))",
    ),
    (
        "transactions",
        "commission_mode",
        "TEXT NOT NULL DEFAULT 'per_product' CHECK (commission_mode IN ('per_product','full_sale'))",
    ),
    ("transactions", "commission_basis", "TEXT"),
    ("transactions", "commission_rate", "TEXT"),
    (
        "transactions",
        "commission_source",
        "TEXT NOT NULL DEFAULT 'per_product'",
    ),
];

/// Sale drafts (owner, 2027-01-02): unfinished counter work kept in
/// the local database across restart and lock. Drafts are separate
/// from transactions and ledger entries, so they never change
/// balances, reports, or profit until the operator saves the sale.
pub const MIGRATION_V13: &str = r#"
CREATE TABLE IF NOT EXISTS sale_drafts (
    id TEXT PRIMARY KEY,
    market_id TEXT NOT NULL REFERENCES markets(id),
    farmer_id TEXT REFERENCES parties(id),
    wholesaler_id TEXT REFERENCES parties(id),
    business_date TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    manual_commission TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sale_drafts_updated
    ON sale_drafts(updated_at DESC);
CREATE TABLE IF NOT EXISTS sale_draft_lines (
    draft_id TEXT NOT NULL REFERENCES sale_drafts(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    item_id TEXT REFERENCES items(id),
    unit_id TEXT REFERENCES units(id),
    quantity TEXT NOT NULL DEFAULT '',
    unit_price TEXT NOT NULL DEFAULT '',
    manual_price INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (draft_id, position)
);
"#;
