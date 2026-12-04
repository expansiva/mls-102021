# resolve25

## 2026-12-04 (d1_399 s2b)

- A saved receipt stays kept without the calculated-field source units. `callUnitsAnswered` requires only the usecase-call and `ddm` units, and a missing `requestSources:` or `requestValue:` row does not open a worker. Those units are still asked when there is no receipt. A row already on the receipt is kept or asked as before.

## 2026-12-04 (d1_399 s2)

- A calculated field of a stored entity and a qry whose output is a value are asked like a `derivedRead`: `requestSources:<entityId>` and `requestValue:<route>`, one gap per candidate (`source.<candidate>`, the candidate or `none`). The worker shows the field descriptions or the route processing, the candidate title and relationship, and that `none` means the value comes from the record itself. Units that are not these stay as they were.
