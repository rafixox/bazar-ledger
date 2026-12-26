use bazar_server::{router, MemorySyncStore, PgSyncStore, SyncStore};
use std::sync::Arc;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .json()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| tracing_subscriber::EnvFilter::new("info")),
        )
        .init();
    let store: Arc<dyn SyncStore> = match std::env::var("DATABASE_URL") {
        Ok(url) if !url.is_empty() => Arc::new(PgSyncStore::connect(&url).await?),
        _ => {
            tracing::warn!("DATABASE_URL not set; using in-memory sync store (development only)");
            Arc::new(MemorySyncStore::default())
        }
    };
    let token = std::env::var("SYNC_API_TOKEN")
        .ok()
        .filter(|value| !value.is_empty());
    if token.is_none() {
        tracing::warn!(
            "SYNC_API_TOKEN not set; sync endpoints are unauthenticated (development only)"
        );
    }
    let address = std::env::var("BIND_ADDRESS").unwrap_or_else(|_| "127.0.0.1:8080".to_string());
    let listener = tokio::net::TcpListener::bind(&address).await?;
    tracing::info!(address = %address, "bazar-ledger sync server listening");
    axum::serve(listener, router(store, token))
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}
