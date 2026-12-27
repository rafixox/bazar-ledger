# 2026-12-27 Phase C multi-device sync (v0.6.0)

Design: docs/MULTI_DEVICE_SYNC.md. Schema v9 baseline/conflicts/
state. Device snapshot files in owner's cloud folder, poll merge
three-way, conflict inbox with Keep mine/theirs, duplicate master
data aliasing, financial rows never hard-deleted, idempotent
re-merge. Heavy two-device offline test passes; cargo 70, pnpm 112.
Live two-device test blocked on owner provider account (Phase A/B
setup) and second machine.
