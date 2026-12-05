# entry10

## 2026-12-05 (d1_408 s2)

- The stale-plan refusal now answers only when `executeP1Entry` itself refuses (no estimate message in the pool box) and the recorded plan is stale. A new estimate message replans, replaces the old plan, and entry10 records it with no refusal. Before, the check ran first and refused the very redo the new message asked for.

## 2026-12-05 (d1_408)

- When `pool/l2/web/backend.json` has `inventoryPresent: true` and a `done`
  usecase `existing` path is missing from `l1/<mod>`, entry10 refuses with
  "the l1/<module name> changed after the plan; redo the pool" (the name comes from the argument) and up to 5 paths.

## 2026-09-27 (p1_11)

- No l1 wipe: rewrites `pool/l1/pipeline.json`, drops the `pool/l1` draft.
  Filters `mode: estimate`. Resume finishes the deletes of an approved run.

## 2026-09-20 (p1_01)

- Deterministic gate: parse, read `pool/l1` (from l2, artifact `needs.json`),
  refuse, inventory the existing l1, write the l1 `pipeline.json`.
- Hand invocation loads the oldest message and puts `{ moduleName, thread, file }`
  on every planned step so the pool dispatch prompt and the hand path share
  `executeP1Entry`.
- No `prompt.md`: this step does not call a model.
- Always restarts: wipes `l1/<mod>/pipeline/`. Never deletes the pool. Never
  writes l1 `.defs.ts`/`.ts`.
