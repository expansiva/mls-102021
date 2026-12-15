# Conventions (apply to every def)

Decided once and reused. Each def cites a convention by number, without repeating it.

## How an origin is written
- `input.<path>`: the field on the route input (in the endpoint) or on the use-case input (in the use case).
- `<as>.<path>`: the result of an earlier call on the same endpoint.
- `session.person.id`: the MDM id of the signed-in person. For an actor whose L4 `access` sets `personEntity`, that id is the id of that entity.
- `session.actor`: the session actor (the actor name from L4 access).
- `system`: the platform fills the value (`id`, `version`).
- `literal:<value>`: a fixed value, always with the reason next to it.

## Errors (same shape the generated code already uses: `AppError(code, message, status, { ruleId })`)
| situation | code | status |
|---|---|---|
| the record does not exist, or it is outside what the actor may see | `NOT_FOUND` | 404 |
| a value that a rule rejects (the `ruleId` goes with it) | `VALIDATION_ERROR` | 400 |
| the actor tries to act on a record that is not theirs (the `ruleId` goes with it) | `FORBIDDEN` | 403 |
| stale version | `VERSION_CONFLICT` | 409 |

A **visibility** rule rejects with 404, so the response does not reveal that the record exists.

## Where each entity lives (L4, `ontology/*.defs.ts`)
- Some entities are **MDM roles** (`kind: role`): platform data lives under `details.identification` and other platform `details.*` groups; module data lives under `details.<moduleName>`. Read and search only through the capabilities the L4 declares.
- Other entities are **module tables**. Reads use the L4 capabilities (`read.byId`, `listByForeignKey`, `locate.byColumn`, …).

## Page and list
- Pages start at 1. Default `pageSize` is 20 and the maximum is 200 (the platform `resolveListPage`).
- `hasMore` = there is a record after this page.

## Transaction
- It belongs to the **use case that writes**: the write and the event go together.
- The endpoint does not open a transaction.

## Fixed semantics of the def shape (from the first blind read)
This holds for every def. The materializer always applies it the same way, without deciding.

**Shape**
1. **Dotted keys** (`details.amount`) are a nested object. `a[].x ← b[].x` copies item by item, in the same order.
2. **The route input** is the type from the contract named in `contract`. **The use-case input and output** are those of its def, the only place they live.
3. **Fixed value:** `{ "literal": <value>, "why": "<reason>" }`.
4. **Extension:** defs in the repository are `.defs.ts`. The `arquivo` field names the repository path.

**Validation and errors**
5. **Error message:** the i18n key is `<code>.<ruleId>`, and the default text is English. The message is not a business rule.
6. **Input validation**, in the use case, before any read:
   - missing required field: `VALIDATION_ERROR` 400 with `ruleId: "field.required"`;
   - wrong type: `VALIDATION_ERROR` 400 with `field.type`;
   - outside the enum: `VALIDATION_ERROR` 400 with `field.enum`.
7. **Types:**
   - `uuid` compares with exact equality;
   - `date` is `YYYY-MM-DD`, with no extra date bound;
   - `money` is a decimal text with a dot (`"12.50"`), compared as decimal and stored as received; a text that is not decimal yields `field.type`;
   - `integer` and `number` arrive as numbers;
   - nothing else is converted.
8. **Errors:** the endpoint forwards the use-case `AppError` as it came. Each check produces one error.
9. **Actor and permission:** the controller checks two things.
   - **Actors** come from the contract `access`.
   - **Grants** come from the L4: the controller unions the `authority` of the use cases the route calls and checks that the actor has, in the L4 `access.defs.ts`, a grant on each entity read or written, with the required `disclosure` (`aggregateOnly` is enough for an `aggregate`).
   - The contract `grants` list is only a hint; when it omits a grant the calculation uses, that goes to the DefsL1 report (contract).
   - The use case does not check permission.

**Execution**
10. **Order:** input validation first; then reads and checks in `order`. Each read runs just before the first check or compute that uses it; a read that no requested check uses does not run.
11. **`want`:** the list of output fields the call asks for. Every call writes `want`. There is no omitted list. The use case runs only the reads and computes marked `onlyIfWanted` for a requested field, and always returns the full def output. Fields not computed are absent.
12. **Absent:** an optional field with no value is **omitted** (no `null`). A required field missing on the loaded record is copied as it came; that is a data defect, not a rule.
13. **`aggregate` on a read** (for example `max`): the port does the computation, and the rows do not leave it (L4 `aggregateOnly` applies). Rows with an empty field do not enter the computation. With no rows, the result is absent.
14. **Transaction:** every use case writes `transaction` as `single` or `none`. Omitted is not `none`. On a writing use case, validation, reads, checks, write and event stay inside `single`, with no lock.
   - **Accepted, recorded risk:** two commands at the same time may both pass a rule that compares against existing records, such as a value that must never decrease.
   - The event is published after the write, inside the transaction, with the record as it left the write.
   - Audit fields belong to the platform.

**MDM**
15. **Role:** the MDM record carries `tags`. A record without the role tag (`roleTag`) is "not found".
16. **Visibility wins:** when the record is outside what the actor may see, the error is **404, with no `ruleId`**, even for a write rule on the same data. That does not reveal that the record exists. 403 is for when the actor can see the record and still must not act on it.
17. **L4 capability → platform method:** a fixed materializer table (`read.byId` → read by id; `locate.byTag` → list by role; `listByForeignKey` → list by foreign key), with no business decision. The def cites the L4 capability.

**Search and list**
18. **Search:**
   - the term is trimmed; empty or whitespace-only = no search;
   - "contains" without case distinction compares in lowercase (`toLowerCase`), without stripping accents;
   - with several fields, one field containing the term is enough (OR);
   - an empty field on the record does not match;
   - empty `campos` uses the def default;
   - `search.fields` is the origin of the list of field names to search: an input of the use case (`input.campos`) that the calling route fills with `{ "literal": [...], "why": "..." }` when the fields are fixed. It is never a path of the record (`<itemAs>.details.<group>.<field>`, `details.<group>.<field>`).
19. **Sort:** text comparison uses locale `pt-BR`. An empty value goes last, and a tie is broken by `id`.
20. **Page:** `page` below 1 becomes 1. `pageSize` stays between 1 and 200. The output returns the resolved values.
21. **Filter by a record field** (for example `ownerId == session.person.id`): a record without the field is left out.

## Complement (second blind read): platform details, the same on every def
22. **Input:**
   - `undefined` is missing (`field.required`);
   - `null` and `""` on a required field yield `field.type`; on an optional field they count as absent;
   - `uuid` is checked by format (`field.type`);
   - `date` must exist on the calendar;
   - `money` follows `^\d+(\.\d{1,2})?$` (no sign) and compares with the platform decimal lib; `"-5.00"` yields `field.type`;
   - `integer` with a fraction yields `field.type`;
   - fields are validated in the order of the def `input`, and the field name goes in the `AppError` `details`;
   - an unknown field is ignored;
   - `min`/`max` declared on `input` are input validation (`field.min`/`field.max`), not a rule check.
23. **Error without `ruleId`:** the i18n key is `<code>` (for example `NOT_FOUND`), and `ruleId` is not passed.
24. **Output:** an object that is empty after omitting optionals is also omitted, if it is optional on the output type; if it is required, it comes out `{}`.
25. **Signature:** `usecase(input, ctx, want?)`. The use-case code lives on the same path as the def, with `.ts` in place of `.defs.ts`, and the exported function has the `usecaseId` name. The route follows the page request file, as today.
26. **Sort:** the `id` tie-break is a plain text comparison; `localeCompare('pt-BR')` uses the default options.
27. **MDM:** `locate.byTag` with `all: true` walks every page of the port. The record has `tags: string[]` and `version` at the root.
28. **A read with `aggregate`** uses the port aggregation method on the same key (for example, max by foreign key). That wins over table 17. On a module table that is `listByForeignKey` with `aggregate`, never `locate.byColumn`.

## Complement (third blind read, remaining pages)
29. **A read with `notFound`** always runs, even with no check that uses it: it is the existence check ("the pointed-to record exists"). A read used only by the output runs when some requested field depends on it.
30. **Origin `in:<as>.<list>`:** a list of values. The port receives the list in one call. With `groupBy`, it returns a key → result map. An empty list = the call is not made.
31. **Types:** `text` is the same as `string`. `boolean` arrives as a boolean. `enum[]` is a list: if it is not a list, `field.type`; an item outside the values, `field.enum`; duplicates are ignored.
32. **Route input:** the controller validates the route input against the contract type **before** calling, with the same rules as 22. A required `page` missing on the contract therefore yields 400 on the route. The use case validates its own input.
33. **`locate.users`** (table 17): lists the people of the organization who have a login, walking every page. Each person brings `id`, `tags`, `details.identification.name` and `loginEmail`. A `where { id }` selects by id in memory.
34. **Permission per route** (completes 9): the controller requires the grants of the reads and writes that **run** for the route `want`. An unrequested `onlyIfWanted` read does not require a grant. Def `authority` is structured: `{ actor, grant, entity, access: read|write, disclosure: fullRecord|aggregateOnly, for }`.
35. **Error variant:** when two checks share the same `ruleId`, each one brings `variant`, and the i18n key is `<code>.<ruleId>.<variant>`.
36. **Filter by role:** `{ "kind": "roleFilter", "roleTag": "..." }`, with no `ruleId`. It is not an L4 rule: it is the entity role. On an MDM `read.byId`, the role goes in `where.roleTag`; `roleFilter` is only for a list (`locate.*`). When the L4 names a group and the capability returns a wider set (for example `locate.users`, every person), the filter that narrows it is a reading of the L4: it carries `interpretation` (39).

## Missing and ambiguous L4
37. **Unavailable route** (an L4 gap that blocks the whole route): the route exists and returns an error. The route def has `"unavailable": { "code": "ROUTE_UNAVAILABLE", "status": 501, "missing": "<what the L4 lacks>", "improve": "<cause>" }` and `"calls": []`. The controller checks the actor (convention 9, from the contract `access`), does not validate input and does not read, and returns `AppError("ROUTE_UNAVAILABLE", …, 501)`. The i18n key is `ROUTE_UNAVAILABLE.<cause>`, default text in English. `plannedCallsWhenL4Answers` only records what the route would call; the materializer does not read it.
38. **Unavailable part** (an L4 gap that blocks one branch of the use case): a check with `"unavailableWhen": "<condition>"`, `"onFail": { "code": "ROUTE_UNAVAILABLE", "status": 501 }` and `"improve": "<cause>"`. When the condition holds, the use case returns the error; the other branches run in full. It replaces `notChecked`.
39. **Interpretation** (the L4 is ambiguous and the reading leans on it): on the item that uses it, `"interpretation": { "reading": "<the reading>", "basedOn": ["<L4 path>#<id>"] }`. Write `reading` and `basedOn` only. `basedOn` lists every L4 item the reading uses. The code writes `improve`: `ambiguity.<ruleId of the item>` when the item has a `ruleId`, otherwise `ambiguity.<id of the first basedOn>`. Without `basedOn` it is not an interpretation: it is a gap (37 or 38).
40. **Report to Improve:** the cause is a stable code (`l4Gap.<name>` for a gap, `ambiguity.<name>` for an interpretation, `l2Contract.<name>` for a route the contract of the L2 and the use case cannot agree on: it goes to the L2, not to the L4); the same cause in several defs is one report. A gap confirmed by code: `moduleGap` + `verified`. An interpretation: `unclassified` + `notMeasured`, with no priority, with the reading in the motivation and the question in the proposed change.

## Names declared in the def
41. **List item and page, with a declared name:** a list read declares `"itemAs": "<name>"`, and `<name>.<path>` is the record at hand, valid only on the leaves of `items[]` of the output and in the `computes` of `items[]`. The `paging` declares `"as": "<name>"`, and `<name>.items[]` is the page after the cut, valid only in a read whose `order` is greater than the `paging` one. No name is deduced (plural, lower-cased entity): without the declaration, the origin is refused.
42. **`want` always explicit:** every call of the endpoint lists the leaves of the output of the use case that the route uses. "Without `want`, all of them" no longer holds (convention 11).
43. **An interpretation does not invent data:** an interpretation chooses between readings of values that the L4 keeps, or that can be computed from L4 fields alone. When a rule cites a value that no field keeps and that no such computation gives (a "planned", "next" or "last" value with no base field), putting another field in its place (a different meaning or unit) is not an interpretation: it is a gap (37 or 38). The test: the reading must hold for every value of the enum involved, and stay right after the first cycle. An interval read as the due value fails both when the interval can be in another unit and when the base moves after the first cycle.
44. **One reading per cause in the module:** the same `ambiguity.*` cause has the same `reading` in every route. The interpretation of an accepted route enters the catalog, and the next routes reuse it exactly. Two readings of one cause would show the user two different values. The report lists a cause that has two different readings.
45. **A written reference exists:** every id of another record that the input carries and the use case writes (a foreign key of the entity, listed as `references` in the package) has a read of that record by id, with `notFound` (29), before the write. A write never stores an id that was not read.
46. **Every required input has an origin:** each call lists in `args` an origin for every required field of the input of the use case it calls (the package shows them as `required input`). The origin is a field of the route input, a literal with its reason, or the output of an earlier call. A required field without an origin is refused: the use case would run without it.
47. **A use case is a domain operation, not a route:** the use case is a verb and an entity. A route calls the catalog use case that does the same operation (the same main entity and the same kind: list, read by id, create, update), and enlarges it (the same id, written in full again) when it needs more. The `want` of each call narrows what the route uses. A new use case of the same entity and the same kind as one in the catalog carries `newBecause` with the reason. The report counts the use cases and gives the reason of each one that serves a single route.
