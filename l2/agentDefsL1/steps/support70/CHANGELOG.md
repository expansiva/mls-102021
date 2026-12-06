# support70

## 2026-12-06 (d1_418 s2b, decision 122)

- `opens` also carries `input: { id: '<Entity>.id', from: '<Entity>.<state field>' }`, by code: the entity is the occurrence (else the entity of the event) and the state field is the one enum field of its defs that covers every lifecycle state (`stateFieldOf`; none or two candidates is none, never a guess). Without it `opens` has no `input` and the report carries `PROCESS_OPENER_INPUT_UNDERIVED` (review). The def validator checks `input` (`<Entity>.<field>`, `id` and `from`).

## 2026-12-06 (d1_418 s2)

- The `workflowProcess` def gets `opens: { event, function }`, written by code from the resolve25 receipt (`processOpener:<processId>`), in English. `processesOf` reads the answer for each process started by a transition of the module's own ontology; `opens` is set only when the answer is a function of the process. With no row, `none`, or a function the process does not have, there is no `opens` and the report carries `PROCESS_OPENER_UNANSWERED` (review). A process of another trigger has neither. The def validator accepts `opens` (an event `<Entity>.<transition>` and a function of `data.functions`).

## 2026-12-04 (d1_400 s1)

- `aggregateOnly` is a known disclosure mode. With data scope `own` the grant is `DISCLOSURE_MODE` and the message says that pair is not covered. On an entity whose ontology capability id starts with `aggregate.`, the mode is read as `fullRecord`. A scope plan keeps `aggregateOnly`.

## 2026-12-03 (d1_396 s5)

- `CONNECTION_CATALOG_MISSING`, `OPERATION_NOT_IN_CATALOG`, `OPERATION_NOT_CALL` and `EXTERNAL_CALL_WITHOUT_CONSUMER` are reviews, not errors: the call stays out of `integrationOutbound` and the rest is emitted. `SIBLING_DECLARATION_MISSING` stays an error.

## 2026-11-19 (d1_216)

- An outbound event with an empty mechanism takes `publishModuleEvent` and `mechanismRef` `mls-102034/l1/server/layer_1_external/events/publishModuleEvent.ts` (the E2 publisher). It is no longer `INTEGRATION_UNBOUND`. Inbound items and plugins with an empty mechanism stay unbound.
- An event whose `on` no selected usecase runs is `EVENT_WITHOUT_USECASE` (review) and names the event id. It replaces `POOL_ABSENT` for events.
- The publisher ref is not a read source of the def: it is not in `dependsFiles`.

## 2026-09-27 (m1_28)

- `backend.json.testSupport[]` (v1.2) becomes `data.fixture` of the seeds def, the shape of `l2/helpers/l1Defs/fixture.ts`. No rows and no ids.
- The backend bytes are read only when they match the input20 digest. A v1.1 plan leaves the def as before.

## 2026-09-23 (d1_25)

- Seed citation is `entityId` + `stateField` + scenario, not one set of literals.
- Origin, writer and restriction stay separate. A platform owner does not hide a subset.
- `consumed` means a covered consumer of this field. It does not mean runtime enforcement.

## 2026-09-23 (d1_23)

- `IQueueRuntime.publish` remains measured evidence. Naming it on an outbound event is `MECHANISM_INCOMPATIBLE`, not a binding. `effectPlan.executed` stays false and `capability.bound` stays false.
- `publishEvent` / `emitEvent` stay `FICTIONAL_API`. An empty mechanism stays `INTEGRATION_UNBOUND`. The named symbol is not rewritten.

## 2026-09-22 (d1_10)

- Writes `outbound.defs.ts` for declared events, processes, inbound items and plugins.
- Each event names the usecase on `on` as `consumer`. An empty mechanism stays empty (`INTEGRATION_UNBOUND`).
- Does not call publish, and does not write `publishEvent`, `emitEvent`, a scheduler, a broker or an outbox.
- The measured symbol `IQueueRuntime.publish` is copied only when the artifact already names it, with its path.
- A selected event missing from the artifact stops the step (`INTEGRATION_OMITTED`).
- `registrarAtendimento` keeps `PAYLOAD_UNDECLARED`. No payload is invented.
- A process, inbound item or plugin outside the selected usecases stays on the def as `POOL_ABSENT`. It does not become an endpoint.

## 2026-09-22 (d1_09)

- Writes `seeds.defs.ts` as a plan: scenarios, column refs, dependencies and shared datasets.
- Does not write `seeds.ts`, rows, or a database load. MDM roles are not seeded.
- A structured ref without a column relationship, a role tag used as an entity id, a reseed and a reset stop the step.
- Removing one owner keeps a dataset that still has another owner.
- The Consulta status enum is cited by seed states (`ENUMERATIONS_CONSUMED`). Other enums stay `ENUMERATIONS_NOT_CONSUMED`.
- A seed error is `awaitingStep: support70` with `error` as `CODE:count`. The step is not approved.

## 2026-09-22 (d1_08)

- Writes the access scope, the authority map and the repository registry.
- Join helpers stay on the draft. No TypeScript file is written for them.
- A missing grant or an unresolved anchor is a diagnosis, not a public scope.
- Enum values stay on the domain draft (`ENUMERATIONS_NOT_CONSUMED`).
- Does not call a model. Does not write seeds, effects or l5. A second pass with the same bytes writes nothing.
