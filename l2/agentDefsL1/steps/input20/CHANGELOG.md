# input20

## 2026-12-04 (d1_407)

- `requestSourcesGaps`: a `role` with a `derived` field under a `details` object of `owner: "module"` is asked, and the description is only those fields. A `derived` field under `owner: "platform"`, `owner: "organization"`, or an object with no `owner` stays out. An `external` stays out. A `moduleDatabase` entity is unchanged.

## 2026-12-04 (d1_405 B)

- `derivedSourcesGaps`: when the caller passes the entities that have a port or a table in the plan (`selectedPorts` / `selectedTables`, before the closure drops an entity no request calls), those are candidates too, together with the entities that already have a selected `list` (a role has no table; its `list` is its only mark). A selected `list` is not required. The answer still selects `list<Fonte>` from the plan and input20 adds it to `uses` of the requests that read the panel, once, before routes are assigned, so the source enters the closure and its port and table stay planned.

## 2026-12-04 (d1_405 C, again)

- `classify` follows an inline relationship only when it resolves with no question: one entity already owns the other fields, the name is one relationship of that entity, and the other side has every field. An output that is still an `entity` gap, an inline that is the whole interface, more than one owner or relationship, a missing field, or a role without the field in the plan stays the gap it already was.

## 2026-12-04 (d1_405 C)

- `classify`: an inline object whose name is one relationship of the entity that owns the other fields is followed. Its fields are read from the other side, as a referenced interface is. More than one relationship with that name, a field the other side does not have, or a role on the other side without that field in the plan, stays an open gap. A name that is not a relationship stays as before.

## 2026-12-04 (d1_405 A)

- `classify`: a flat interface whose members are all `readonly`, and that has no parent, tries `sameDdm` before `computedRule`. One window that owns every readonly field is a list output of that window, with no `computedRule`. No match stays as before.

## 2026-12-04 (d1_402 B)

- `processConsumersOf`: a `usedBy` of the form `<processId>.<taskId>` that names an `alert` task of an L4 process also makes that process the consumer of the call, same as `mechanical` and `llm`. A `human` task and a task with no `usedBy` stay out.

## 2026-12-04 (d1_402 A2)

- `requestSources` leaves out a window-read summary (`read.window` or `aggregate.byWindow`). The source question of a derived field still asks the other stored entities.

## 2026-12-04 (d1_399 s1)

- `requestSources.ts`: a `moduleDatabase` entity with a derived field (not `id`/`version`/`filledBy: system`, not a `ddm`, not a role) and a qry whose output is a value get an open part for resolve25 (`selection.requestSourcesGaps`). The answer of `requestSources:<entityId>` or `requestValue:<route>` (one gap per candidate, `<candidate>` or `none`) is `selection.requestSources`, empty until it comes. Input20 applies the answer on `uses` (`list<Fonte>`, closed by transitivity). Both keys are absent when there is nothing to ask.

## 2026-12-03 (d1_396 s5)

- `ARRIVAL_UPSERT_WITHOUT_KEY`, `CONNECTION_CATALOG_MISSING`, `CONSUMES_DUPLICATE`, `CONSUMES_EFFECT_UNKNOWN`, `CONSUMES_PAGE_COLLISION`, `EXTERNAL_PORT`, `EXTERNAL_ROUTE_CALL_UNRESOLVED`, `EXTERNAL_STEP_WITHOUT_CALL`, `EXTERNAL_TABLE`, `OPERATION_NOT_IN_CATALOG`, `OPERATION_NOT_SERVE` and `SERVE_CONNECTION_PAGE_COLLISION` are reviews, not errors. They stay in the report and no longer stop the step; the line, table or port each one already left out stays left out.

## 2026-12-03 (d1_396 s2)

- `derivedSources.ts`: an entity with `aggregate.byWindow` that has a read usecase (`list`/`get`) and at least one other entity with a selected `list` gets an open part for resolve25: `selection.derivedSourcesGaps` (`entityId`, sorted `candidates`, the L4 `description`). The answer of the unit `derivedRead:<entityId>` (one gap per candidate, `<candidate>` or `none`, path `source.<candidate>`) is `selection.derivedSources[entityId]`, empty until it comes. Both keys are absent when there is no such entity.

## 2026-12-03 (d1_396 s1)

- `secretSources.ts` no longer reproves a secret input that has no source, nor an owner the route cannot read by id. It still sets `secretFrom` and the call input when a source is found; with none, the request is left as it is and the module goes on. The result has `gaps` and `callInputs` only.

## 2026-11-28 (d1_354)

- The key a request passes from the record that owns it (`secretFrom`) is also a field of the INPUT of the usecase that makes the call: that usecase's def gets `calls: [{ call, input: [{ field, from: { kind: 'input', field } }] }]` (`applySecretSources` returns `callInputs`, `gate.ts` adds them to `usecase.callInputs`). The usecase never reads the owner; the request does. Before, the def had no input and the usecase could only throw `SOURCE_GAP`.
- An interface nested in the output of an entity that is an object field of the entity itself (`lastDeliveryError`, not only `details`) is that field by prefix (`embeddedPathsOf`), when it has no interface of its own below it: no relationship to the entity it is part of, so no `unresolved`.

## 2026-11-28 (d1_352)

- A step of an entity the module stores that cites several calls is ONE usecase with the calls in the order of the lines of `integration.connections` (`D1SelectedUsecase.calls`), not one usecase per call. A WRITE (`create`, `update`, `transition`) of a stored entity is never divided by call (`activate`: check the bot, register the delivery, then the state); the division by call (d1_269) stays for a read (`list`/`get`) of a stored entity. The `update` of a step (d1_313) is a usecase of the STEP: `changeKey` carries `checkBotIdentity + setMessageDelivery`, `checkBot` keeps its one call, the plain `updateTelegramBot` stays. Steps that cite the same calls share the usecase. An external entity, and a step with one call, divide as before.
- `callInputGaps` asks the entries of every call of the usecase; the route picks, among the usecases that name calls, the ones whose calls the steps of its page all cite, without those whose calls are only part of another one chosen (`chooseNamed`, deriveServe.ts). The route still names the calls it runs in its `writes` key (d1_285): a route that writes `TelegramBot.update` without `+call` runs none.

## 2026-11-28 (d1_351)

- The fields of an external call that carry a secret are the `inputSecrets` of the operation (and a required field named like a stored secret field). Owner: the stored entities' `secret` fields whose last segment is the field; with no name match, every secret field of the stored entities (the name is not the only bridge). One candidate is the source; several are a `callInput` gap for resolve25 (`secret:<Entity>.<path>`; the answer picks the source, `none` sets no source). The id of the record is the route input `id` or `<entity>Id`; with none or two, or no get/list usecase of the owner, no source is set (d1_396: nothing is reproved).
- The request then reads the record by that id: `uses` gains the usecase of the owner (get, else list) and the row carries `secretFrom` (`secretSources.ts`). The materialize reads `secretFrom` (requests50 context, gates `SECRET_SOURCE_NOT_READ` / `SECRET_LEAKS`). `CatalogOperation.inputSecrets` is read from `uses.inputSecrets` of the declaration.

## 2026-10-05 (t1_13 s0)

- List pages, wrappers, named `details`, optionals and relation `items` are classified at any depth, not only at the route-output root. Oracle fixtures with `meta` are unchanged.

## 2026-10-02 (d1_47)

- The v2 contract defines the usecases. A request that needs a `get`/`list`/`create`/`update`/`delete` the plan lacks creates `<operation><Entity>` (`toCreate`, same shape as a planned one) with a `USECASE_FROM_CONTRACT` review. It stays `REQUEST_USECASE_UNPLANNED` for an entity outside the ontology, a transition or custom operation, an id the plan already names, or a removed id.
- With a v2 contract, a planned usecase no request calls is left out of `selection.usecases` and `files` (`USECASE_WITHOUT_REQUEST`, "not generated"). The entity closure and files are computed after the requests.

## 2026-10-01 (d1_43)

- Recipe `2026-10-01-d1-input-v2`. Contract v2 routes (promoted parser) become `selection.requests[]`, joined to the planned pool by entity and operation. v1 route selection stays.

## 2026-09-28 (p4_16)

- The integration outbound def (`l1/<mod>/layer_1_external/adapters/integration/outbound.defs.ts`) is now inventoried whenever there is an outbound event, an inbound item, a process, or a plugin — the same condition support70's `emitEffects`/`laterOf` use to decide whether it writes that def. Before, a module with only an inbound item and no outbound event had support70 write the file while input20's inventory stayed silent about it, so finalize80 refused it as `EXTRA_FILE`.

## 2026-09-28 (d1_40)

- `regenerateCurrent` also runs agentDefsL2 input20 (`buildD2InputSnapshot`) and contracts30 (`generateD2Contracts`) over the regenerated needs/backend/effort, so the seed page contracts come from the same plan revision. They are outputs, not copies of the bench; `regenHead.test` compares them byte for byte and checks that every backend route has one binding, a declared input and one input symbol in its page contract.
- `CURRENT_SEED_MDM_BINDING_SKIP` is gone: the contracts copied from the bench were older than the plan (six routes had no binding).

## 2026-09-28 (d1_39)

- The backend plan is accepted only as v1.2 (`2026-09-21-p1-backend-v1.2`). `D1_BACKEND_SCHEMAS` is gone. Another version is `SCHEMA_DIVERGENT` on its path, and the message says to regenerate it with its producer. Nothing is converted.
- `backend.testSupport[]` is checked when both plans are current: the array is required (empty is valid); each item has the nine fields, a unique id, status `toCreate|toUpdate|toRemove|done`, owner `L1|runtime`, needs actors and ontology entities as refs, and a gap when an executor or cleanup ref is empty; `done` needs both refs. Code `TEST_SUPPORT_INVALID` on the backend path. D1 does not fill any field.
- `effort.testSupport[]` must be the copy of the backend array and `effort.meta.sourceVersion` the backend schema; otherwise `DIVERGENT_SOURCE` on the effort path.
- New seed `fixtures/current`: inputs copied from mls-102047, needs/backend/effort/planner pipeline written by the producers (`regenHead.ts` `regenerateCurrent`, byte-for-byte test). `fixtures/head` stays as the v1.1 refusal proof.

## 2026-09-28 (d1_37)

- The effort plan is accepted only as v1.2 (`2026-09-21-p2-effort-v1.2`), the version the L2 producer writes. A v1.1 effort is `SCHEMA_DIVERGENT` on its path and holds consumer phases. No v1.1 reader. The mirrored `testSupport[]` and `meta.sourceVersion` are not read by D1.
- The frozen fixtures still carry effort v1.1 and are not converted; the tests that replay them now prove the refusal.

## 2026-09-27 (m1_28)

- The backend plan is accepted as v1.1 or v1.2 (`D1_BACKEND_SCHEMAS`). A v1.1 plan gives the same snapshot (pinned in gate.test).

## 2026-09-23 (d1_20)

- A present `toCreate` def is accepted when the progress file of the step that wrote it has that `defPath`, `status: done` and a `desiredHash` equal to the bytes on disk. The steps read are `domain30`, `persistence40`, `usecases50`, `controllers60` and `support70` (`traces/<step><step>.json`, schema `2026-09-22-d1-progress-v1`).
- That match does not retarget the plan. The action stays `create` and `contentHash` stays empty, so the snapshot hash stays the run id recorded on the receipt.
- A def with no such row, a hash that differs, or two receipts that disagree is still `EXISTS_WITHOUT_RECEIPT`. A missing def is planned again.
- `usecases50` already commits that progress file. `traces/usecases50-<usecaseId>.json` is a worker trace and is not read as a receipt.

## 2026-09-22 (d1_13a)

- L2 contracts are read with `readContractAst`. `parseD1Source` stays for `.json` and object-literal `.defs.ts`.
- `CONTRACT_ABSENT` is only a missing file. A file that exists and does not parse is `CONTRACT_UNPARSED`. Both name the path.

## 2026-09-22 (d1_07c)

- When consumer phases are not released, the checkpoint sets `awaitingStep` to `input20` and `steps.input20` to `failed` with the blocking codes and counts (`CONTRACT_ABSENT:6`). The problem list stays in `input.json`.
- The task step is completed and the waiting steps are stopped, so the run ends. The checkpoint does not say `input20` was approved, and `input20-done` is not minted.
- A second pass does not rewrite that checkpoint.

## 2026-09-21 (d1_02)

- Reads the fixed snapshot (backend v1.1, effort v1.1, needs, menu, L4 indexes) and writes `input.json`.
- Selects by backend and effort. Ports come from backend. `existing` keeps the id.
- Expands the file closure with `ownerRefs`. One controller per page, one file per usecase.
- Missing or divergent sources are problems that name the path. Nothing is dropped quietly.
- Does not write L4, L2, l5, the planner checkpoint or `.defs.ts`.
