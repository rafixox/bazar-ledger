# 2026-12-28 destructive confirmation

Owner: "must add conferaton fro delete, remove, cancel, like these
type of undale task" (Set prices trash screenshot).

Audit and result, v0.7.3:

- Shared ConfirmDialog: exact thing and consequence, exact confirm
  label (never OK/Yes), Cancel focused first, Escape/backdrop cancel,
  focus trap, danger styling, same control height, Bangla/English.
- Set price trash: confirms item / unit / wholesaler or General
  default / amount; past sales unchanged. Undo snackbar recreates the
  exact price rule.
- Stop using party (Master and profile): confirms name/code, history
  and balance stay. Undo snackbar reactivates. Use again needs no
  confirmation.
- Stop item/unit in edit dialog: confirms before saving inactive.
- Remove party photo: confirms person name; history stays.
- Discard unsaved wireless photo: confirms, closes session, phone is
  asked to rescan.
- Remove entered sale line: confirms item/quantity/unit. Undo
  snackbar restores the line at its place. Empty line removes at once.
- Cancel sale / cancel payment: reason dialog now titled and
  confirmed with the exact action, amount, party/sale id, reversal
  and reason wording.
- Join duplicate parties: already required explicit understand
  checkbox plus Join button in Master and profile; kept single.
- Backup restore, automatic restore, cloud download restore: already
  preview, understood checkbox, Replace data, safety copy; kept.
- Cloud disconnect: confirms provider, saved sign-in removal, local
  data and account backups stay.
- Reset custom color: confirms default color returns, data unchanged.
- Discard dirty Master dialogs and Settings store/password edits:
  confirms Discard; clean dialogs close at once. Profile edit and
  sale edit discard confirmations already existed.
- Reset password: recovery form with exact Reset password action;
  kept. No other trash/remove menu was found without confirmation.

Tests: ConfirmDialog safe focus/Escape/exact label/single confirm;
MasterData price trash exact details, Escape keeps, confirm deletes
once, Undo recreates exact rule.
