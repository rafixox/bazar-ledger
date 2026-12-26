use axum::{
    extract::{Query, State},
    http::{HeaderMap, StatusCode},
    routing::{get, post},
    Json, Router,
};
use bazar_contracts::{ApiError, Conflict, PullResponse, PushRequest, PushResponse, SyncEvent};
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex};
use tower_http::trace::TraceLayer;
use uuid::Uuid;

#[derive(Clone)]
pub struct AppState {
    store: Arc<dyn SyncStore>,
    token: Option<String>,
}

#[async_trait::async_trait]
pub trait SyncStore: Send + Sync {
    async fn push(&self, events: Vec<SyncEvent>) -> Result<PushResponse, String>;
    async fn pull(&self, since: i64) -> Result<PullResponse, String>;
}

pub fn router(store: Arc<dyn SyncStore>, token: Option<String>) -> Router {
    Router::new()
        .route("/health", get(health))
        .route("/v1/sync/push", post(push))
        .route("/v1/sync/pull", get(pull))
        .layer(TraceLayer::new_for_http())
        .with_state(AppState { store, token })
}

async fn health() -> Json<serde_json::Value> {
    Json(
        serde_json::json!({"status": "ok", "service": "bazar-ledger-sync", "version": env!("CARGO_PKG_VERSION")}),
    )
}

fn authorized(state: &AppState, headers: &HeaderMap) -> Result<(), (StatusCode, Json<ApiError>)> {
    let Some(expected) = &state.token else {
        return Ok(());
    };
    let provided = headers
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|value| value.to_str().ok())
        .and_then(|value| value.strip_prefix("Bearer "));
    if provided == Some(expected.as_str()) {
        Ok(())
    } else {
        Err((
            StatusCode::UNAUTHORIZED,
            Json(ApiError {
                code: "unauthorized".to_string(),
                message: "missing or invalid bearer token".to_string(),
            }),
        ))
    }
}

async fn push(
    State(state): State<AppState>,
    headers: HeaderMap,
    Json(request): Json<PushRequest>,
) -> Result<Json<PushResponse>, (StatusCode, Json<ApiError>)> {
    authorized(&state, &headers)?;
    if request.events.len() > 1000 {
        return Err((
            StatusCode::PAYLOAD_TOO_LARGE,
            Json(ApiError {
                code: "too_many_events".to_string(),
                message: "push accepts at most 1000 events".to_string(),
            }),
        ));
    }
    state
        .store
        .push(request.events)
        .await
        .map(Json)
        .map_err(internal)
}

#[derive(Deserialize)]
struct PullQuery {
    since: Option<i64>,
}

async fn pull(
    State(state): State<AppState>,
    headers: HeaderMap,
    Query(query): Query<PullQuery>,
) -> Result<Json<PullResponse>, (StatusCode, Json<ApiError>)> {
    authorized(&state, &headers)?;
    state
        .store
        .pull(query.since.unwrap_or(0).max(0))
        .await
        .map(Json)
        .map_err(internal)
}

fn internal(message: String) -> (StatusCode, Json<ApiError>) {
    tracing::error!(error = %message, "sync store error");
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(ApiError {
            code: "internal".to_string(),
            message: "sync store unavailable".to_string(),
        }),
    )
}

#[derive(Default)]
struct MemoryInner {
    events: Vec<(i64, SyncEvent)>,
    event_ids: HashSet<Uuid>,
    idempotency_keys: HashSet<String>,
    entity_revisions: HashMap<(String, Uuid), i64>,
    sequence: i64,
}

#[derive(Default)]
pub struct MemorySyncStore {
    inner: Mutex<MemoryInner>,
}

#[async_trait::async_trait]
impl SyncStore for MemorySyncStore {
    async fn push(&self, events: Vec<SyncEvent>) -> Result<PushResponse, String> {
        let mut inner = self.inner.lock().map_err(|_| "lock poisoned".to_string())?;
        let mut response = PushResponse {
            accepted: Vec::new(),
            duplicates: Vec::new(),
            conflicts: Vec::new(),
        };
        for event in events {
            if inner.event_ids.contains(&event.event_id)
                || inner.idempotency_keys.contains(&event.idempotency_key)
            {
                response.duplicates.push(event.event_id);
                continue;
            }
            let key = (event.entity_type.clone(), event.entity_id);
            if let Some(revision) = inner.entity_revisions.get(&key) {
                if event.revision <= *revision {
                    response.conflicts.push(Conflict {
                        event_id: event.event_id,
                        entity_type: event.entity_type.clone(),
                        entity_id: event.entity_id,
                        reason: format!("stale revision {} (known {})", event.revision, revision),
                    });
                    continue;
                }
            }
            inner.sequence += 1;
            let sequence = inner.sequence;
            inner.event_ids.insert(event.event_id);
            inner.idempotency_keys.insert(event.idempotency_key.clone());
            inner.entity_revisions.insert(key, event.revision);
            response.accepted.push(event.event_id);
            inner.events.push((sequence, event));
        }
        Ok(response)
    }

    async fn pull(&self, since: i64) -> Result<PullResponse, String> {
        let inner = self.inner.lock().map_err(|_| "lock poisoned".to_string())?;
        let events = inner
            .events
            .iter()
            .filter(|(sequence, _)| *sequence > since)
            .map(|(_, event)| event.clone())
            .collect();
        Ok(PullResponse {
            events,
            checkpoint: inner.sequence,
        })
    }
}

pub struct PgSyncStore {
    client: tokio::sync::Mutex<tokio_postgres::Client>,
}

impl PgSyncStore {
    pub async fn connect(database_url: &str) -> Result<Self, String> {
        let (client, connection) = tokio_postgres::connect(database_url, tokio_postgres::NoTls)
            .await
            .map_err(|error| error.to_string())?;
        tokio::spawn(async move {
            if let Err(error) = connection.await {
                tracing::error!(error = %error, "postgres connection closed");
            }
        });
        client
            .batch_execute(include_str!("../migrations/0001_sync.sql"))
            .await
            .map_err(|error| error.to_string())?;
        Ok(Self {
            client: tokio::sync::Mutex::new(client),
        })
    }
}

#[async_trait::async_trait]
impl SyncStore for PgSyncStore {
    async fn push(&self, events: Vec<SyncEvent>) -> Result<PushResponse, String> {
        let client = self.client.lock().await;
        let mut response = PushResponse {
            accepted: Vec::new(),
            duplicates: Vec::new(),
            conflicts: Vec::new(),
        };
        for event in events {
            let existing = client
                .query_opt(
                    "SELECT event_id FROM sync_events WHERE event_id=$1 OR idempotency_key=$2",
                    &[&event.event_id, &event.idempotency_key],
                )
                .await
                .map_err(|error| error.to_string())?;
            if existing.is_some() {
                response.duplicates.push(event.event_id);
                continue;
            }
            let known_row = client
                .query_one(
                    "SELECT MAX(revision) FROM sync_events WHERE entity_type=$1 AND entity_id=$2",
                    &[&event.entity_type, &event.entity_id],
                )
                .await
                .map_err(|error| error.to_string())?;
            let known: Option<i64> = known_row.get(0);
            if let Some(revision) = known {
                if event.revision <= revision {
                    let reason = format!("stale revision {} (known {})", event.revision, revision);
                    let payload =
                        serde_json::to_value(&event).map_err(|error| error.to_string())?;
                    client
                        .execute(
                            "INSERT INTO sync_conflicts(id,event_id,entity_type,entity_id,reason,payload) VALUES($1,$2,$3,$4,$5,$6)",
                            &[
                                &Uuid::new_v4(),
                                &event.event_id,
                                &event.entity_type,
                                &event.entity_id,
                                &reason,
                                &payload,
                            ],
                        )
                        .await
                        .map_err(|error| error.to_string())?;
                    response.conflicts.push(Conflict {
                        event_id: event.event_id,
                        entity_type: event.entity_type.clone(),
                        entity_id: event.entity_id,
                        reason,
                    });
                    continue;
                }
            }
            client
                .execute(
                    "INSERT INTO sync_events(event_id,idempotency_key,entity_type,entity_id,market_id,device_id,event_type,revision,payload_version,payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
                    &[
                        &event.event_id,
                        &event.idempotency_key,
                        &event.entity_type,
                        &event.entity_id,
                        &event.market_id,
                        &event.device_id,
                        &event.event_type,
                        &event.revision,
                        &event.payload_version,
                        &event.payload,
                    ],
                )
                .await
                .map_err(|error| error.to_string())?;
            response.accepted.push(event.event_id);
        }
        Ok(response)
    }

    async fn pull(&self, since: i64) -> Result<PullResponse, String> {
        let client = self.client.lock().await;
        let rows = client
            .query(
                "SELECT sequence,event_id,entity_type,entity_id,market_id,device_id,event_type,revision,payload_version,payload,idempotency_key,created_at FROM sync_events WHERE sequence>$1 ORDER BY sequence LIMIT 1000",
                &[&since],
            )
            .await
            .map_err(|error| error.to_string())?;
        let mut checkpoint = since;
        let mut events = Vec::new();
        for row in rows {
            checkpoint = row.get::<_, i64>("sequence");
            events.push(SyncEvent {
                event_id: row.get("event_id"),
                entity_type: row.get("entity_type"),
                entity_id: row.get("entity_id"),
                market_id: row.get("market_id"),
                device_id: row.get("device_id"),
                event_type: row.get("event_type"),
                revision: row.get("revision"),
                payload_version: row.get("payload_version"),
                payload: row.get("payload"),
                created_at: row
                    .get::<_, chrono::DateTime<chrono::Utc>>("created_at")
                    .to_rfc3339(),
                idempotency_key: row.get("idempotency_key"),
            });
        }
        Ok(PullResponse { events, checkpoint })
    }
}
