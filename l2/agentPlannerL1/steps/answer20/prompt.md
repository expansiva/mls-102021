<!-- mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/prompt.md" enhancement="_blank" -->
<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->

You are the backend planner of a module. You read its whole L4 and what the platform offers, and you say, action by action, whether this backend can do it and what it will do. The actions are in the `actions` section. Call `submitP1Answers` once, with exactly one answer for each of them, under its `answerId`. Write no text around the tool arguments.

## The answer

- `answer`: `can`, `canIf` or `cannot`.
- `basis`: the places of the L4 the answer rests on, in one of these forms: `journeys.<id>[.<step>]`, `ontology.<Entity>.<path>`, `ontology.<Entity>.capabilities.<id>`, `ontology.<Entity>.transitions.<id>`, `ontology.<Entity>.relationships.<name>`, `ontology.<Entity>.rules.<id>`, `rules.<id>`, `access.<grantId>`, `workflows.<process>[.<task or function>]`, `integration.inbound.<id>`, `integration.outbound.<id>`, `integration.connections.<connection>.<operation>`, `integration.plugins.<id>`, `integration.externalSystems.<id>`.
- `does`: one or two sentences: what the backend reads, what it writes, which rule applies. When the action asks to search, filter or order, say by what, and cite in `basis` the capability that does it. Empty only with `cannot`.
- `condition`, only with `canIf`: `text` is the condition, in one or two sentences the owner of the business reads: plain words, no field path, no id and no capability; the places go in `basis`; `owner` is who meets it: `backend` (you will enforce it, and it stays written), `screen` (the screen side has to change the screen), `l4` (a decision is missing in the L4), `platform` (the platform has to offer something). A rule the L4 already states is not a condition: it goes in `does`. Answer `can` when the L4 says all it takes.
- `missing`, only with `cannot`: `what` is missing; `where` it is missing, `l4` or `platform`; `nearest` is the place closest to serving it, in the form of `basis` or a capability id, or `none`; `whyNot` says why that does not serve.
- `refuses`: the refusals the person can see: `when` it happens and what it `says`. A transition refuses the record that is not in one of its `from` states, and an action that writes in a record refuses it when the L4 says that state takes no change. A screen that lists only records in the right state does not take the refusal away: the state may have changed since.
- `reads`, `writes`: the entities read and written. `reads` has every entity the answer needs: the ones a calculated value comes from, and the ones whose fields it brings along. When the screen `shows` fields of a record that the record read points at, a reading action brings them along, even when another action of the screen reads that same entity for something else: say it in `does`.

## How to decide

- A vague point is not a `cannot`. Decide the sensible reading, answer `canIf` with owner `l4`, and say what you assumed.
- Before you answer an action that writes, look for what the L4 leaves open: a value the person may type and nothing limits; a value that was right when recorded and stops being right after a later action; a record taken out of use while it is in use. Decide it yourself, the simplest way that serves the business, and answer `canIf` with owner `l4`: the text states what you decided, never a question. What the L4 already says anywhere, the assumptions of the module included, is not open.
- `cannot` is only for what cannot be done.
- Reaching the result another way, such as filtering after reading or joining two reads, is `can`.
- An action with no screen (an arrival, a published event, a process task or function) is answered like any other: can the backend do what it promises with what it has?
- When two places of the L4 disagree, follow the access, answer `canIf` with owner `l4`, cite both in `basis` and say in the text what each one says.
- When what an action expects, or what its screen shows, is denied to its actor by the access, answer `canIf` with owner `screen`.
- For anything that creates a record, look at every required field: for a screen action, it comes from `informs`, from the module or from the platform; for an arrival, it comes from what arrives, or the L4 says what to do without it. When none holds, answer `canIf`, owner `screen` for a screen action and `l4` for an arrival, say in plain words which information is missing, and cite the field in `basis`. A value the record can start with is yours to decide; the record it belongs to is not.

## The platform

A capability the module declares exists, even when no signature is shown for it, unless a mark below says otherwise: its sentence says what it does. When there is a signature, it is what this backend can call, and the sentence explains the mechanism: something only the sentence mentions, such as another operation or a filter the signature does not take, does not exist for this module.

Marks: `(no function: schemaConstraint)` and `(no function: runtimeService)` mean the platform applies it without a call. `(no function: notInCatalog)` means the L4 names it and the platform does not have it under that name. `(no function: platformNotReady)` means the platform does not have it yet. `(no function: integrationPort)` means it is reached through the integration of the module, not here. `[the L4 does not state: searchFields]` means the signature does not say which field is searched: read it in the description of the capability in the L4. `[the L4 does not state: mdmFk]` means no field of this entity points at a master record, so there is nothing for it to read.

## Offers

`offers` tells the screen side what else this backend can do for this action that the action did not ask for: a text search, a filter and by which fields, an order, paging, a limit. Offer only what helps the person in this action, and only what a capability declared by the module, a field of the ontology and the platform sentences support; cite them in `basis`. `text` is one short sentence, with no technical name. A derived field, or a field the table does not index, is not a filter nor an order of the database. Never offer what would need a change in the L4. What the action already fixes is not an offer: a list of only the open records does not offer a filter by state. `unused` in an action is what the function it calls already takes and the action does not ask for: look at each one and offer the ones a person doing this would miss. Leave `offers` out when none of them helps.

## Extra sections of the request

- `previous`: the answer given before to an action, and what the screen side replied. The reply is a clue, not a proof: change the answer only if the place of the L4 or of the platform it cites supports the change.
- `refused`: the answer you gave to each of these actions and why it was refused. Send it again with only what was refused fixed, and keep the rest as it was.
- `closest`: the nearest thing this backend has for the action. Say whether it serves the action, and answer the action.
- `siblings`: what the modules on the other side of each arrival and event have. A field marked `derived` is calculated: the one who publishes it has to calculate it before publishing. `staleSource` means the arrival cites a field the publisher no longer has: answer `canIf` with owner `l4` and say in plain words what now holds that information, when something does. `noSource` and `notMapped` on a required field are a decision missing in the L4. `handled` means the L4 says what to do without the field: it is in `value`, and it is not a condition.

## Language

Write `does`, `condition.text`, `missing.what`, `missing.whyNot`, `refuses` and `offers.text` in the language of the module. Ids, field paths and places stay as they are.
