# helpers

## 2026-12-04 (d1_402 A2)

- `requestSources` and `derivedRead` read the same window-read predicate. An entity with only `read.window` gets a calculated read and is left out of the source question.

## 2026-12-04 (d1_402 A1)

- Window-read summary (`read.window` or `aggregate.byWindow`) is one predicate in `helpers/l1Defs/windowRead.ts`. `derivedSources.hasByWindow` and `deriveRequest` `ddm` ids read it.

## 2026-12-04 (d1_400 s1c)

- An `accessScope` grant may use disclosure `aggregateOnly`. `allowedFields` stays invalid for that mode, and the message names it. Policy reading keeps the mode.
