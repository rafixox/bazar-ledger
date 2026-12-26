# Bazar Ledger - Observability and Progress Visibility

## 1. Purpose

"Observable" has two meanings in this project:

1. **Development observability:** Any AI agent or developer can see exactly what has been completed, what is in progress, what remains, and what is blocked.
2. **Application observability:** The operator can see local database health, sync state, backup state, and useful diagnostics.

This document defines both. The project-management files are the durable source of development progress.

## 2. Development progress observability

### Required files

- `project-management/MASTER_PLAN.md`: phase roadmap.
- `project-management/PROGRESS.md`: live overall status.
- `project-management/TASKS.md`: stable task IDs and checklists.
- `project-management/CURRENT_STATE.md`: verified code/repository state.
- `project-management/NEXT_STEPS.md`: exact continuation instructions.
- `project-management/BLOCKERS.md`: unresolved decisions and blockers.
- `project-management/CHANGE_LOG.md`: meaningful changes.
- `project-management/phase-reports/`: evidence per phase.

### Update frequency

Update progress:
- After every task completion.
- When a task becomes blocked.
- When a task changes scope.
- After a test/build result materially changes status.
- Before ending a session or reaching a token limit.
- Before handing work to another agent.

Do not wait until the end of a phase to update the tracker.

### Task evidence

For each task record:
- Stable task ID.
- Status.
- Objective.
- Dependencies.
- Files/modules changed.
- Acceptance criteria.
- Verification commands.
- Actual test/build output summary.
- Commit hash if applicable.
- Remaining issues.

A task without evidence must not be marked `DONE`.

### Progress reporting

Report counts by status, not only a percentage. If percentages are shown, calculate them from the task registry and label them as estimates. Do not count deferred tasks as completed.

### Handoff quality

A new agent should be able to answer these questions by reading repository files:
- What product are we building?
- What phase are we in?
- What task is active?
- What has been verified?
- What is unfinished?
- What is blocked?
- Which tests ran?
- What exact task should happen next?

If any answer is missing, improve the handoff files before stopping.

## 3. Application observability

### Operator-visible status

Show in the desktop app:
- Local database: healthy / warning / unavailable.
- Internet: online / offline / unknown.
- Sync: idle / syncing / pending / failed.
- Pending event count.
- Failed event count.
- Last successful sync timestamp.
- Last backup timestamp and result.
- App version.
- Database schema version where useful.

Do not make the UI noisy. Use a compact status area and a details screen for diagnostics.

### Logs

Use structured logs with:
- Timestamp.
- Severity.
- Component.
- Event name.
- Correlation ID.
- Safe error code.

Never log secrets, authentication tokens, or unnecessary personal/business data. Avoid logging transaction amounts and phone numbers by default.

### Diagnostics export

Allow an operator to export a support bundle containing:
- App version and OS.
- Schema version.
- Recent safe application errors.
- Sync event IDs and safe error codes.
- Backup status.
- Relevant timestamps.

Clearly warn before exporting. Business records and personal details should be excluded by default.

## 4. Reliability indicators

Track internally:
- Local transaction save failures.
- Database open/migration failures.
- Sync success/failure counts.
- Retry counts.
- Conflict counts.
- Backup failures.
- Restore validation failures.
- Report generation failures.

These indicators should help diagnose problems without requiring internet access.
