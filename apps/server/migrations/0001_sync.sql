CREATE TABLE IF NOT EXISTS sync_events (
    sequence BIGSERIAL PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    idempotency_key TEXT NOT NULL UNIQUE,
    entity_type TEXT NOT NULL,
    entity_id UUID NOT NULL,
    market_id UUID NOT NULL,
    device_id UUID NOT NULL,
    event_type TEXT NOT NULL,
    revision BIGINT NOT NULL,
    payload_version BIGINT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sync_events_entity ON sync_events(entity_type, entity_id, revision);
CREATE INDEX IF NOT EXISTS idx_sync_events_market_sequence ON sync_events(market_id, sequence);
CREATE TABLE IF NOT EXISTS sync_conflicts (
    id UUID PRIMARY KEY,
    event_id UUID NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID NOT NULL,
    reason TEXT NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
);
