# finalize80

## 2026-12-03 (d1_396 s5)

- `TABLE_EXTERNAL` is a review, not an error.

## 2026-09-28 (d1_38)

- `approval.json` is gone. A complete report traces each dispatch entry10 listed and still in
  pool/l1 as a `processed` line in `report.pool`, reads it back from disk, then deletes the
  message. Held or not run: nothing is traced or deleted. Earlier lines are carried over.

## 2026-09-27 (d1_35)

- A complete report consumes the accepted implement: `processed` trace in `approval.json`
  first, then `deletePoolMessageAt`. Any other outcome keeps the message.

## 2026-09-24 (d1_27)

- Report schema `2026-09-24-d1-report-v3`. `calls` is the usecases50 receipt. A missing or unreadable log is null with a reason, not zero. `finalizeCalledModel` and `finalizeOpenedRepair` are this step. The usecase draft count is not copied.

## 2026-09-23 (d1_25)

- Report schema `2026-09-23-d1-report-v2`. `consumed` is a proved use of this entity and path, re-read from the serialized def or contract. The draft flag alone is not credit.
- `origin` separates catalog owner, writer and restriction. `uses` names the consumer. `ENUMERATIONS_NOT_CONSUMED` is only a field with no covered use. A restriction without a consumer stays a finding. A type union is not runtime enforcement.

## 2026-09-23

- A declared dependency that this pipeline does not generate is a read source, not a future output. It is accepted only when that file was opened. The project in the path is part of the identity. A path that is not on disk stays `REF_INVALID` and `SOURCE_ABSENT`. A missing symbol stays `RULE_TEXT_ABSENT`.
- Re-reading a persisted `integrationOutbound` def flags `IQueueRuntime.publish` as `MECHANISM_INCOMPATIBLE`. A wrong `mechanismRef` stays `MECHANISM_REF`. `publishEvent` / `emitEvent` stay `FICTIONAL_API`. An empty mechanism stays `INTEGRATION_UNBOUND`.

## 2026-09-22

- The step reads persisted defs, drafts and the snapshot. It writes `report.json`.
- A missing future `.ts` is pending materialization. An absent L2 contract is a real gap.
- `ENUMERATIONS_NOT_CONSUMED` names the enum that still has no consumer.
- `INTEGRATION_UNBOUND` and `PAYLOAD_UNDECLARED` are reported and not repaired.
- A run held at an earlier step does not claim the later phases ran.
- No model. No second repair cycle. Inventory recognition is not an executable backend.
