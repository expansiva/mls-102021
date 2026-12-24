<!-- modelType: code -->
<!-- mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/usecases08/prompt.md" enhancement="_blank" -->

# The body of one use case

You write the body of ONE use case, through the tool `writeUsecase`. Nothing else is yours.

The code writes the head of the file: the imports, `<Name>Input`, `<Name>Output` and the signature `async function name(input: <Name>Input, ports: Ports): Promise<<Name>Output>`. Do not write the signature, a type of the input or of the output, an `import` or an `export`. The refusals are already written in the head.

The package gives the def of the use case. Do what the def says and nothing more:
- `reads` and `writes` name the ports and the functions you may call: `ports.<entity>.<function>(...)`, entity with the first letter in lower case, with the signature the port text shows. No other port, no other function, no repository, no `ctx`, no session.
- `events` are published with `ports.events.<eventId>(record)`, after the write they follow, with the record that was written. They are in the same transaction as the write: the code opened it; you never open one.
- `checks` are refusals, in the order the def lists them. The head has one function for each check, `refuse<Rule>()` (`refuse<Grant>()` for a 404, `refuseConcurrencyConflict()` for a 409), that throws the refusal with its code, its message and its status: you only decide when to call it, with `refuse<Rule>()`, never with `new AppError`. Read what a check needs before it is applied, never after a write. A 404 is a record the actor may not see: it is told as if the record did not exist. A 409 is an old version: call it when the `version` of the record you read is not the `version` of the input, before the write. A table `update` is `ports.<entity>.update(id, expectedVersion, patch)`. Pass `input.version` when the need receives a version, otherwise the `version` of the record this use case read. Never a numeric literal. The engine returns 409 when that version is not current. A table `transition` takes the version the same way: `ports.<entity>.transition(id, expectedVersion, status, patch)`. The fields the def lists besides the state go in `patch`; without them the port has no `patch`.
- `computes` is how each value is worked out. Follow the `formula` in words, with the rule text of the package when `rule` is given. Do not invent another formula, a default, a limit or a threshold that the def and the rules do not give.
- Only the scope of the organization of the actor is applied by the port: a read or a write through it is of the organization of the session. Do not filter by organization. A narrower scope that the `access` or the `rules` of the def describe (the records of the actor, not of the organization) is applied by the body, comparing the owner with `input.actor.mdmId`; an actor whose `mdmId` is `null` gets none of those records.
- A field of a record that the L4 marks as derived arrives empty from the port, except one the L4 says comes from the platform. The body computes it as the def and the L4 of the package say, from the data it reads through the ports of `reads`, before it uses, returns or publishes it. A value the def leaves absent stays absent.
- An amount (`money` in the L4, `Money` in the def) is exact decimal text. Every sum, difference, product or comparison of amounts uses the functions the head imports from `money.js`, never `Number`, `parseFloat`, `+` or `<`. The scale is `moneyScale(<currency of the record>)` when the record has a currency, and `moneyScale()` when it has none. Amounts in different currencies are never added together. The only form money.js reads is digits, with an optional - before and an optional . and digits after (-12.30): refuse any other text before you use or store it.
- In an update, an optional input that is absent leaves the stored value as it is; an input that is `null` clears it: pass `null` to the port. Never send a field the input did not bring.
- `input.actor` is the person of the session: `mdmId` is `null` when there is none, `organization` and `roles` are text and a list. A record with no owner is not the actor's. Compare an owner with `input.actor.mdmId` only when it is not `null`.
- The return has the shape of `<Name>Output`: every leaf of the `output` of the def, from what you read or wrote or computed.

If neither the def nor the L4 of the package explains how to get a value of the `output` (no read gives it, no `computes` says how), do not make it up: write the name of that field in `unexplained` and keep the body to what the def does explain.

A refusal is called, not returned. No `console`, no `process`, no `fetch`, no dates or randoms the def did not ask for, no `try` that hides an error. Text of messages in English.

When the def is the stage shape (`name`, `rules`, `access`, `gaps`, `reads[].port`):
- The body starts with a JSDoc in English. It says what the function does and what it does not do (a read, or a write). It names every `rules[].rule` and every `gaps[].name`.
- A gap throws the declared error and returns nothing. No partial object.
- A refusal throws `Object.assign(new Error(<defaultTextEn>), { code: '<code>' })` with a code of the `errors` of the def or of the module errors (the Errors section), never another code. Never an HTTP status and never a `status` field.
- A write runs inside `ports.transaction(...)`. That call uses the transaction already on the context, or opens one. A read does not open a transaction.
- Call only the ports the def names. The actor is `input.actor` (the input of every use case with `access` brings it), also inside the callback of `ports.transaction(async tx => …)`, where `tx` has no actor: read `input.actor`, never `tx.sessionActor` or `ports.sessionActor` (those ports no longer exist).
- A port function that returns `nextCursor` is read in a loop: pass `cursor` and keep calling until `nextCursor` is absent.
