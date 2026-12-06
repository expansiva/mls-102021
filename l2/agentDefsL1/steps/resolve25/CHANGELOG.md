# resolve25

## 2026-12-06 (d1_418 s1)

- New family `processOpener:<processId>`: one unit per process of the L4 whose trigger is an event that is a transition of the module's own ontology (`<Entity>.<transition>`; an arrival from another module is not). Built from the L4 itself (`processOpenerUnits`), not from the input20 selection. One gap, closed: a `functionId` of the process or `none`; the reason carries the process (title, description, tasks, functions with their description) and the transition. A process with no function has no unit.
- It is a new question on any receipt without its row, the old one included; it is not under the old-receipt rule of d1_417 (`callUnitsAnswered` asks for its row, so `receiptStillValid` does not keep a receipt without it) and the rest of the receipt is kept.

## 2026-12-06 (d1_417 s1)

- A calculated-field unit that no worker takes is no failure: its attempt is `parsed` with `RECEIPT_PREDATES_TRACE`, not `operational`, so the barrier does not pause for it (the `/run` of the financeiro paused on `r11` with the receipt from before the 282).
- "A receipt from before the calculated-field units" is measured on the receipt: with no `requestSources:`/`requestValue:` row at all, a missing row opens no worker (as in d1_399 s2b). With any such row the receipt is of the new era, the missing row is a new question and it opens a worker; `receiptStillValid` also asks for the rows (`calculatedFieldRowsPresent`).

## 2026-12-04 (d1_399 s2b)

- A saved receipt stays kept without the calculated-field source units. `callUnitsAnswered` requires only the usecase-call and `ddm` units, and a missing `requestSources:` or `requestValue:` row does not open a worker. Those units are still asked when there is no receipt. A row already on the receipt is kept or asked as before.

## 2026-12-04 (d1_399 s2)

- A calculated field of a stored entity and a qry whose output is a value are asked like a `derivedRead`: `requestSources:<entityId>` and `requestValue:<route>`, one gap per candidate (`source.<candidate>`, the candidate or `none`). The worker shows the field descriptions or the route processing, the candidate title and relationship, and that `none` means the value comes from the record itself. Units that are not these stay as they were.
