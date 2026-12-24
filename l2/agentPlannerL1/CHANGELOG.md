# agentPlannerL1

## 2026-12-24 (d1_557 s1)

- A first round with a `file` revises the backend definition: only the changed, the new, the open and the touched
  actions are asked, with the previous answer and the changes of the L4, under `prompt.md` plus `revise.md`, without
  offers. A revised answer equal to the previous one, offers apart, stays as it was.
- The step takes `candidate`. `round-<n>.json` always has `removed`, with the reason.

## 2026-12-23 (d1_542)

- `steps/answer20/prompt.md`: an action refuses a value the person informs that goes past a limit the L4 states, in the
  field (`min`, `max`) or in a rule. When the L4 limits it on one side only, the model decides the other side and leaves
  a note.

## 2026-12-23 (d1_541 s5)

- `run.ts`, `answer.ts`: each `unanswered` item carries `cause` (`callFailed`, `noAnswer`, `repeated`, `refused`) and,
  when the check refused it, `codes`. The sentence a person reads is written by whoever writes the file.
- The trace of the step that ends the round keeps the detail of each failure, since `pool/` is removed later.
- A doubt whose second answer has an empty `does` keeps only the first reason.

## 2026-12-23 (d1_541 s4)

- `run.ts`: an action is in `answers` or in `unanswered`, never in both. One that changed or had no answer and
  failed loses the old answer and is asked again in the next round; a failed follow-up keeps its answer and is
  only warned.
- `answer.ts`: the note descriptions name the `sourcePrompt` of the module and what a screen asks.

## 2026-12-23 (d1_541 s3)

- `planFiles.ts`: a round writes only under `pool/`, and `round-<n>.json` carries the whole plan (answers,
  tables, unanswered). The screens come from the plan of the round, the actors from the steps, and the answers of
  before from the backend's own `round-<n-1>.json`; a missing file is an error with its path.

## 2026-12-23 (d1_541 s2)

- `package.ts`: a screen action goes with the text of each journey step it cites (a step the L4 does not have is
  an error), with `detail` and `order` as they came and no `act`; screens go with `explain.short`; the plan of the
  screens is no longer read from `tobe_frontend.json`; an order the action already brings is not offered.
- `prompt.md`: what an action of a screen has.

## 2026-12-23 (d1_541 s1)

- `answer.ts`: each answer carries `notes` (an empty list is not stored). A `canIf` condition is only `text`; the code sets `owner` to `screen`. `does` may be empty on every answer.
- `prompt.md`: `basis` cites `uniqueKeys`; what the L4 leaves open is decided and noted, not a condition.

## 2026-12-23 (d1_540 s1)

- `prompt.md`: a transition refuses the record that is not in one of its `from`
  states, even when the screen lists only the right ones; `does` says by what an
  action searches, filters or orders, and `basis` cites the capability.

## 2026-12-23 (d1_534 s9)

- `prompt.md`: two people doing it at the same time leaves the list of what the
  L4 may leave open.
- From the second round on there are no offers: the package goes without
  `unused`, the tool without `offers`, and one that comes anyway is left out
  without refusing the answer. The first round is as before.

## 2026-12-23 (d1_534 s8)

- `answer.ts`: a field address drops the `record` after the entity and each
  `fields` that only contains, in any mix; the check still refuses what does not
  exist.
- `prompt.md`: what the action already fixes is not an offer; whatever creates a
  record accounts for the origin of every required field, not only an arrival.

## 2026-12-23 (d1_534 s6, commit E)

- Package: `unused.order` leaves out `record` fields: ordering by one follows the
  internal id, not the name of the record. `unused.filters` keeps them.
- `prompt.md`: `reads` has the entities whose fields a reading action brings
  along, not every record the one read points at.

## 2026-12-23 (d1_534 s6, commit D)

- `prompt.md`: `reads` has every entity the answer needs, and a reading action
  brings the fields the screen `shows` of a record the one read points at, even
  when another action of the screen reads that entity for something else.

## 2026-12-23 (d1_534 s6, commit C)

- Package: a `see` action that calls a list function gets `unused`, by code:
  the filters, the order and the text search the generated function already
  takes and the action does not ask for. Only stored fields of the record that
  the access shows to the actor.
- `prompt.md`: the model looks at each item of `unused` when it offers.

## 2026-12-23 (d1_534 s6, two fixes to commit B)

- `prompt.md`: `owner` is set apart from where the places go, and an arrival
  with no source for a required field is told in plain words, the field in
  `basis`.

## 2026-12-23 (d1_534 s6, commit B)

- `prompt.md`: before answering an action that writes, look for what the L4
  leaves open, decide it and answer `canIf` with owner `l4`. The text of a
  condition is in plain words for the owner of the business; the places go in
  `basis`.

## 2026-12-23 (d1_534 s6, commit A)

- A field address written as the ontology file nests it
  (`ontology.<E>.record.fields.<a>.fields.<b>`) is read as the address of the
  plan, in `basis` and in `offers[].basis`. Any other form is still refused.
- A correction carries, with each reason, the answer that was given, and the
  prompt asks to fix only what was refused.
- Package: a `session` block in `## platform`, with the `SessionActor` shape of
  the port emitter.

## 2026-12-23 (d1_534 s3b)

- `siblings` no longer takes fixed values from the report of the L1: the L4
  alone decides. An arrival of a module the project does not have is said in one
  line. The prompt says what `handled` means.

## 2026-12-22 (d1_534 s3)

- Package: a `siblings` section, after `integration`, with the other side of each
  arrival and event, from `checkIntegrationFit` of `mls-102035`: what the event
  carries, with type and `derived`; where each field the arrival needs comes
  from, and its status; and what each receiver of an event of the module asks
  for. `(none)` when no other module is on the other side.
- `prompt.md`: how to read `siblings`.

## 2026-12-22 (d1_534 s2b)

- `prompt.md`: a rule the L4 states is not a condition; what to answer when two
  places of the L4 disagree, when the access denies what the action expects, and
  when an arrival has no source for a required field; a declared capability
  exists without a signature, and what the marks of the platform section mean.
- Package: a function with no typed signature (`signature`, `mdmFk`) is never
  shown with an empty one.
- A wrong offer is sent back like any refusal; when only the offers are left
  wrong, they fall with `P1_OFFER_DROPPED` and the answer stays.

## 2026-12-22 (d1_534 s4)

- `answer20` is tied to the plan files of the L4: `planFiles.ts` reads the whole
  plan of screens, the previous answers, the L4 and, from the second round on,
  the file the step received; it writes `tobe_backend.json` and, last,
  `pool/l1/answer20/round-<n>.json`. An action left with no answer keeps its
  ready one.
- `agentP1Answer.ts` puts the step on the dispatch table and loads it on first
  use, so the static graph of the agent does not grow. The step refuses a
  prompt without `l4Files: true`. `entry10` and `plan20` are unchanged.

## 2026-12-22 (d1_534 s1b and s2)

- `answer20` answers: tool `submitP1Answers` (`answer.ts`), `prompt.md` and
  `run.ts` (one round: the call, up to two corrections, a second question for
  each `cannot`, doubts, and the rounds after the first). `answer20` is in
  `P1_STEP_IDS`, outside the flow; no step creates it yet. The types come from
  `mls-102035` (`answer20/types.ts` is gone). `ownerStepId` also takes
  `<step>-<round>-done` as a done anchor.
- Package: the signature of a capability is the one of the generated port
  function (catalog one, with a line saying why, when the module does not
  build); process functions without `receives` are actions; the place of a
  process task is `workflows.<processId>.<taskId>`; a file that cannot be read
  says why.

## 2026-12-22 (d1_534 s1)

- New `steps/answer20/package.ts`: the text answer20 hands to the model (the
  whole L4 of the module, what the platform offers, the screens and the actions
  to answer, including arrivals, published events and process tasks), with
  provisional types in `steps/answer20/types.ts`. No step calls it yet;
  `entry10` and `plan20` are unchanged.

## 2026-12-04 (d1_402 A1)

- `plan20` family `ddm` uses the shared window-read predicate (`read.window` or `aggregate.byWindow`).

## 2026-09-27 (p1_12)

- `backend.json` v1.2 adds `testSupport[]`: units of test preparation (identity,
  module data, related MDM) derived from needs, `access.defs.ts` actors
  (`personEntity`) and the ontology (own fk, lifecycle `from`). Every item is
  `toCreate` with empty `executorRef`/`cleanupRef` and a named `gap` until an owner
  references a verified capability. Other fields unchanged.

## 2026-09-27 (p1_11)

- Estimate only, pool only (27/09 contract). Pipeline and draft move to
  `l4/<mod>/pool/l1/`; the `l1/<mod>/pipeline/` wipe is gone. `implement` is
  ignored. Consumed messages are traced `processed` and deleted after the plan
  is delivered; duplicates listed in `supersededMessages`. agentDefsL1 reads
  the planner at the new path.

## 2026-09-21 (p1_09)

- `kind: rule` in `changes[]` falls back to the ontology entity whose
  `rules[]` contains the `ruleId` (exact match, inventory `rulesApplied`
  still wins). A rule with no owner stays `noTable: none`.

## 2026-09-21 (p1_08)

- `/candidate` tests fingerprint the whole host tree (`hostSnapshot`, same
  `rel` / `status\0content` as L2), not only canonical l4. Markers in l1, l2
  and l4; the after-run diff may only change under the candidate root. A
  hand-delete of a canonical file is asserted to show up. Production code
  unchanged.

## 2026-09-20 (p1_07)

- `l4diff` items whose `kind` is not in `P1_CHANGE_KINDS` are kept in
  `backend.json` `meta.unmappedChanges` (always present, empty when
  none) instead of vanishing. No semantic mapping. Gate does not fail.

## 2026-09-20 (p1_06)

- `entry10` honors `/candidate`. The step prompt reads `candidate` (L4 already
  writes it) and the hand invocation accepts `@@agentPlannerL1 <mod> /candidate
  [<rel>]`. Both call `setModuleRoot` before any l4/pool/pipeline read. Empty or
  absent resets to the canonical folder so a later task does not inherit. `..`
  in the path is refused in English. Without the flag the canonical l4 is
  byte-identical; pipeline and `pool/l2` writes follow `moduleFolder`.

## 2026-09-20 (p1_05)

- `backend.json` v1.1 groups every item by table (`tableRefs` / `noTable`) and
  carries `changes[]` from `l4diff.json` when L4 has written one. No l4diff
  (first generation) leaves `changes: []`. L2 effort40 keeps reading the same
  fields; nothing was renamed or removed.

## 2026-09-20 (p1_04)

- Transition usecase id is the l4 `transitionId` (`cancelarMatricula`), not
  concatenated with the entity. Same `transitionId` on two entities in the
  module suffixes the entity on every colliding side. Route follows the name.

## 2026-09-20 (p1_02)

- `plan20`: candidates from `needs.json`, match against the l1 inventory,
  one reasoning call only for aliases/merges the name match cannot resolve.
  Writes `pool/l2/web/backend.json` + `l1→l2` message. Closes the pipeline.
  No inventory (102047) ⇒ everything `toCreate`, `llmCalled: false`.

## 2026-09-20 (p1_01)

- Skeleton in the NS5/L2 pattern: `createAgent` (`agentProject: 102021`,
  `visibility: public`), `helpers/p1Core.ts` + `p1Dispatch.ts` + `l1Inventory.ts`,
  `docs/flow.json` as the contract, one folder per step.
- `entry10` is deterministic: two entries (hand `@@agentPlannerL1 <lowerCamel>`
  and a step prompt `{ moduleName, thread, file }`) share `executeP1Entry`.
  Writes `l1/<mod>/pipeline/pipeline.json` with `thread`, `round`, `needsFile`
  and `inventory`.
- Refusals in English, testable without an ExecutionContext: missing module, not
  lowerCamel, l4 not complete, `nothing pending for <mod> in pool/l1`,
  `needs.json is missing`, unknown schema.
- `readL1Inventory(project, module)` is pure over `mls.stor`. Fixture of
  `controleChamados` (102039) for the done/toUpdate/toRemove branches of p1_02.
  Empty l1 (102047 `mensalidadesAcademia`) ⇒ `present: false`.
- `plan20` declared `waiting`. No LLM in this spec.
