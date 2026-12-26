use crate::store::{now, storage, SqliteStore};
use bazar_application::AppError;
use bazar_contracts::{PullResponse, PushRequest, PushResponse, SyncEvent};
use rusqlite::{params, OptionalExtension};
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ApplyOutcome {
    Applied,
    Duplicate,
    Conflict(String),
}

impl SqliteStore {
    pub fn pending_events(&self, limit: i64) -> Result<Vec<SyncEvent>, AppError> {
        self.with_conn(|conn| {
            let mut stmt = conn
                .prepare("SELECT payload_json FROM sync_outbox WHERE status IN ('pending','failed') ORDER BY created_at LIMIT ?1")
                .map_err(storage)?;
            let rows = stmt
                .query_map(params![limit.clamp(1, 1000)], |row| row.get::<_, String>(0))
                .map_err(storage)?;
            let mut events = Vec::new();
            for row in rows {
                events.push(serde_json::from_str(&row.map_err(storage)?).map_err(storage)?);
            }
            Ok(events)
        })
    }

    pub fn mark_pushed(&self, response: &PushResponse) -> Result<(), AppError> {
        self.with_conn(|conn| {
            let tx = conn.transaction().map_err(storage)?;
            for event_id in response.accepted.iter().chain(response.duplicates.iter()) {
                tx.execute(
                    "UPDATE sync_outbox SET status='sent',acknowledged_at=?1,last_error_code=NULL WHERE event_id=?2",
                    params![now(), event_id.to_string()],
                )
                .map_err(storage)?;
            }
            for conflict in &response.conflicts {
                tx.execute(
                    "UPDATE sync_outbox SET status='conflict',last_error_code='conflict' WHERE event_id=?1",
                    params![conflict.event_id.to_string()],
                )
                .map_err(storage)?;
                tx.execute(
                    "INSERT INTO sync_conflicts(id,event_id,entity_type,entity_id,reason,payload_json,created_at) VALUES(?1,?2,?3,?4,?5,'{}',?6)",
                    params![
                        Uuid::new_v4().to_string(),
                        conflict.event_id.to_string(),
                        conflict.entity_type,
                        conflict.entity_id.to_string(),
                        conflict.reason,
                        now()
                    ],
                )
                .map_err(storage)?;
            }
            tx.execute(
                "UPDATE sync_checkpoints SET last_sync_at=?1 WHERE id=1",
                params![now()],
            )
            .map_err(storage)?;
            tx.commit().map_err(storage)
        })
    }

    pub fn apply_remote_event(&self, event: &SyncEvent) -> Result<ApplyOutcome, AppError> {
        if event.device_id == self.device_id() {
            return Ok(ApplyOutcome::Duplicate);
        }
        self.with_conn(|conn| {
            let seen: Option<String> = conn
                .query_row(
                    "SELECT event_id FROM sync_inbox WHERE event_id=?1",
                    params![event.event_id.to_string()],
                    |row| row.get(0),
                )
                .optional()
                .map_err(storage)?;
            if seen.is_some() {
                return Ok(ApplyOutcome::Duplicate);
            }
            let known_revision: Option<i64> = conn
                .query_row(
                    "SELECT MAX(revision) FROM sync_inbox WHERE entity_type=?1 AND entity_id=?2",
                    params![event.entity_type, event.entity_id.to_string()],
                    |row| row.get(0),
                )
                .map_err(storage)?;
            let tx = conn.transaction().map_err(storage)?;
            if let Some(revision) = known_revision {
                if event.revision <= revision {
                    let reason = format!(
                        "stale revision {} for {} {} (known {})",
                        event.revision, event.entity_type, event.entity_id, revision
                    );
                    tx.execute(
                        "INSERT INTO sync_conflicts(id,event_id,entity_type,entity_id,reason,payload_json,created_at) VALUES(?1,?2,?3,?4,?5,?6,?7)",
                        params![
                            Uuid::new_v4().to_string(),
                            event.event_id.to_string(),
                            event.entity_type,
                            event.entity_id.to_string(),
                            reason,
                            serde_json::to_string(event).map_err(storage)?,
                            now()
                        ],
                    )
                    .map_err(storage)?;
                    tx.commit().map_err(storage)?;
                    return Ok(ApplyOutcome::Conflict(reason));
                }
            }
            tx.execute(
                "INSERT INTO sync_inbox(event_id,entity_type,entity_id,revision,applied_at) VALUES(?1,?2,?3,?4,?5)",
                params![
                    event.event_id.to_string(),
                    event.entity_type,
                    event.entity_id.to_string(),
                    event.revision,
                    now()
                ],
            )
            .map_err(storage)?;
            tx.commit().map_err(storage)?;
            Ok(ApplyOutcome::Applied)
        })
    }

    pub fn pull_checkpoint(&self) -> Result<i64, AppError> {
        self.with_conn(|conn| {
            conn.query_row(
                "SELECT pull_checkpoint FROM sync_checkpoints WHERE id=1",
                [],
                |row| row.get(0),
            )
            .map_err(storage)
        })
    }

    pub fn set_pull_checkpoint(&self, checkpoint: i64) -> Result<(), AppError> {
        self.with_conn(|conn| {
            conn.execute(
                "UPDATE sync_checkpoints SET pull_checkpoint=?1,last_sync_at=?2 WHERE id=1",
                params![checkpoint, now()],
            )
            .map_err(storage)?;
            Ok(())
        })
    }

    pub fn push_to_server(
        &self,
        base_url: &str,
        token: Option<&str>,
    ) -> Result<PushResponse, AppError> {
        let events = self.pending_events(500)?;
        if events.is_empty() {
            return Ok(PushResponse {
                accepted: Vec::new(),
                duplicates: Vec::new(),
                conflicts: Vec::new(),
            });
        }
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(storage)?;
        let mut request = client
            .post(format!("{}/v1/sync/push", base_url.trim_end_matches('/')))
            .json(&PushRequest {
                device_id: self.device_id(),
                events,
            });
        if let Some(token) = token.filter(|value| !value.is_empty()) {
            request = request.bearer_auth(token);
        }
        let response = request.send().map_err(|error| {
            self.mark_failed("network");
            storage(error)
        })?;
        if !response.status().is_success() {
            self.mark_failed("http_error");
            return Err(AppError::Storage(format!(
                "sync push failed with HTTP {}",
                response.status()
            )));
        }
        let parsed: PushResponse = response.json().map_err(storage)?;
        self.mark_pushed(&parsed)?;
        Ok(parsed)
    }

    pub fn pull_from_server(
        &self,
        base_url: &str,
        token: Option<&str>,
    ) -> Result<PullResponse, AppError> {
        let checkpoint = self.pull_checkpoint()?;
        let client = reqwest::blocking::Client::builder()
            .timeout(std::time::Duration::from_secs(30))
            .build()
            .map_err(storage)?;
        let mut request = client.get(format!(
            "{}/v1/sync/pull?since={checkpoint}",
            base_url.trim_end_matches('/')
        ));
        if let Some(token) = token.filter(|value| !value.is_empty()) {
            request = request.bearer_auth(token);
        }
        let response = request.send().map_err(storage)?;
        if !response.status().is_success() {
            return Err(AppError::Storage(format!(
                "sync pull failed with HTTP {}",
                response.status()
            )));
        }
        let parsed: PullResponse = response.json().map_err(storage)?;
        for event in &parsed.events {
            self.apply_remote_event(event)?;
        }
        self.set_pull_checkpoint(parsed.checkpoint)?;
        Ok(parsed)
    }

    fn mark_failed(&self, code: &str) {
        let _ = self.with_conn(|conn| {
            conn.execute(
                "UPDATE sync_outbox SET status='failed',retry_count=retry_count+1,last_error_code=?1 WHERE status='pending'",
                params![code],
            )
            .map_err(storage)?;
            Ok(())
        });
    }
}
