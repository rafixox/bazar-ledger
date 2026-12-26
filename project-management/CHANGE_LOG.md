# Change Log

## 2026-12-26 - First full implementation session

All commits pushed to `rafixox/bazar-ledger` on `main`, feature by feature (repo created private, made public 2026-12-26 at owner's request after a secret scan found no sensitive filenames or high-confidence secret patterns):

- `c9d9d5f` docs: add Bazar Ledger project documentation pack (PRD missing recorded as BLK-009)
- `aa2882e` feat: scaffold Tauri 2 React TypeScript and Rust workspace
- `5e324e3` feat: add decimal-safe accounting domain core (7 tests)
- `acda020` feat: add application service layer and sync contracts
- `a698e28` feat: add SQLite persistence backup restore and sync outbox (5 tests)
- `eaf785d` feat: add Axum sync server with PostgreSQL event store (2 tests)
- `c060995` feat: add Tauri commands and dark light counter UI (Bangla/English)
- `bdf462f` ci: add Rust frontend Tauri and PostgreSQL checks

Verification: rustc/cargo 1.101.0; `cargo test --workspace` 14 passed;
clippy `-D warnings` passed; frontend build/lint/test (2) passed.
CI run 51912125785 passed all 4 jobs including tauri-linux and postgres-sync.
