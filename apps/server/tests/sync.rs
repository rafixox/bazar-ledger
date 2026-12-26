#![allow(clippy::expect_used)]

use axum::body::Body;
use axum::http::{Request, StatusCode};
use bazar_contracts::{PullResponse, PushRequest, PushResponse, SyncEvent};
use bazar_server::{router, MemorySyncStore};
use std::sync::Arc;
use tower::ServiceExt;
use uuid::Uuid;

fn event(revision: i64) -> SyncEvent {
    SyncEvent {
        event_id: Uuid::new_v4(),
        entity_type: "sale".to_string(),
        entity_id: Uuid::nil(),
        market_id: Uuid::new_v4(),
        device_id: Uuid::new_v4(),
        event_type: "sale_posted".to_string(),
        revision,
        payload_version: 1,
        payload: serde_json::json!({"total": "4000.00"}),
        created_at: "2026-12-26T00:00:00Z".to_string(),
        idempotency_key: format!("sale:nil:{revision}"),
    }
}

async fn push(
    app: axum::Router,
    events: Vec<SyncEvent>,
    token: Option<&str>,
) -> (StatusCode, PushResponse) {
    let mut builder = Request::builder()
        .method("POST")
        .uri("/v1/sync/push")
        .header("content-type", "application/json");
    if let Some(token) = token {
        builder = builder.header("authorization", format!("Bearer {token}"));
    }
    let body = serde_json::to_string(&PushRequest {
        device_id: Uuid::new_v4(),
        events,
    })
    .expect("json");
    let response = app
        .oneshot(builder.body(Body::from(body)).expect("request"))
        .await
        .expect("response");
    let status = response.status();
    let bytes = axum::body::to_bytes(response.into_body(), usize::MAX)
        .await
        .expect("body");
    let parsed = serde_json::from_slice(&bytes).unwrap_or(PushResponse {
        accepted: Vec::new(),
        duplicates: Vec::new(),
        conflicts: Vec::new(),
    });
    (status, parsed)
}

#[tokio::test]
async fn push_is_idempotent_and_pull_uses_checkpoint() {
    let app = router(Arc::new(MemorySyncStore::default()), None);
    let first = event(1);
    let (status, response) = push(app.clone(), vec![first.clone()], None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(response.accepted, vec![first.event_id]);
    let (_, replay) = push(app.clone(), vec![first], None).await;
    assert_eq!(replay.duplicates.len(), 1);
    assert!(replay.accepted.is_empty());
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .uri("/v1/sync/pull?since=0")
                .body(Body::empty())
                .expect("request"),
        )
        .await
        .expect("pull");
    let bytes = axum::body::to_bytes(response.into_body(), usize::MAX)
        .await
        .expect("body");
    let pull: PullResponse = serde_json::from_slice(&bytes).expect("pull json");
    assert_eq!(pull.events.len(), 1);
    assert_eq!(pull.checkpoint, 1);
}

#[tokio::test]
async fn stale_revision_conflicts_and_auth_is_enforced() {
    let app = router(
        Arc::new(MemorySyncStore::default()),
        Some("secret-token".to_string()),
    );
    let (status, _) = push(app.clone(), vec![event(2)], None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
    let (_, accepted) = push(app.clone(), vec![event(2)], Some("secret-token")).await;
    assert_eq!(accepted.accepted.len(), 1);
    let mut stale = event(1);
    stale.idempotency_key = "sale:nil:stale".to_string();
    let (_, conflict) = push(app, vec![stale], Some("secret-token")).await;
    assert_eq!(conflict.conflicts.len(), 1);
}
