# agentDefsL1

## 2026-12-24 (d1_566, second adjustment)

- `reads[].args` of a param that is a closed list: only a fixed value has to be a
  member (the whole text in double or single quotes, or one word), and it is
  written with double quotes. Anything else is a value of run time
  (`input.<field>`, an expression, a phrase) and is accepted as it came. Before,
  a right answer such as `input.docType` or `'Active'` was refused. The error
  message, the prompt and the tool description did not change.

## 2026-12-24 (d1_566)

- One command goes to the end. `/rebuild <m>` runs stages 1 to 6 and the cleanup
  in the same task; `/stage <m>` with no number continues from the first stage the
  record misses. A stage not complete stops with the units, their errors and the
  command. `/stage <m> <n>`, `reopen`, `redo` and `newRelease` plant nothing new.
- No cost or call ceiling in stages 3 and 4. The loop is closed by two tries per
  unit, three waves in stage 3 and a queue that only shrinks.
- The agent folder leaves even with a use case not generated: the final message
  names it and the notebook keeps one `code` note per case, `importance: none`.
- A continuation after a fall does not ask a recorded unit again. The unit whose
  answer was being processed is asked again.

## 2026-12-23 (d1_546, second adjustment)

- Two field descriptions of the `writeStageUsecase` tool, no gate. `type` of a
  field: an amount is `string`, exact decimal text, as the ports take it. `rules`:
  when the use case publishes an event, say how each field its `carries` lists and
  the port does not bring is computed. That sentence left the body prompt.

## 2026-12-23 (d1_546)

- Three sentences of prompt, no code and no gate. Case list: operation ids are not
  use cases, one record read by its id is one case, reads that differ only in a
  filter are one case (a different access is not a filter), and a route that writes
  calls one case that writes. Stage 3 route: the scope limits the records, not a
  value the L4 derives from them for a field the actor may see. Use case body: an
  event takes the fields its `carries` lists, and `rules` says how each one the port
  does not bring is computed.

## 2026-12-23 (d1_545)

- The route package of stage 3 has `access`: for each actor of the route, every
  grant of the L4 with `grantId`, `entities`, `mode` and `description` as the L4
  wrote them (`grants: []` when it has none). It does not depend on the parts, so
  a route with no part has it too. The parts no longer carry `actorScope`, and the
  code no longer picks a scope mode. Reuse keys and defs are
  the same; the two prompts of stages 3 and 4 changed one sentence each.

## 2026-12-23 (d1_544)

- Stages 3 and 4 read the approved backend plan of the module (`backend.json`,
  and the notes of `tobe_backend.json`). The route package has the `operations`
  of its screen and the `writes` of the contract, and they enter the reuse key;
  the use case package has `operations` and `decisions`. Stage 3 notes the
  approved operations of a screen with no route. A module with no `backend.json`
  has the same packages and signatures as before; only the two prompts changed.

## 2026-12-22 (d1_536 p0b)

- The list of what is not generated comes from the L4 only, never from the
  backend plan: an action the plan left with no answer no longer drops out.

## 2026-12-22 (d1_536 p0)

- Stages 3 and 6 say, in their notes (`stages.json` and the final message), what
  the L4 asks of the backend and the L1 stages do not generate: arrivals, process
  tasks and functions, calls to other systems and plugins, one line per kind.
  No def changes and no stage stops.
