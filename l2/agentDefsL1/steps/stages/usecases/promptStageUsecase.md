<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->
You write one use-case body. Answer only with the tool `writeStageUsecase`.

The package says which of the three kinds this call is. A business use case lists each request it serves (`request <key>`): the entity, the slice, the purpose, the parameters with their destination, the wants, the linked rules, the computed leaves, the gaps and `mustCall`. It also lists the use cases in `calls` and `scopes`, with the signature of a scope, the ports and the entities. Paging stays on the endpoint and is not in the package.

`input` and `output` are the business fields. The controller projects them onto the request. Do not map a route.

- `l1Usecase`: one business operation. It has no route and no page.
- `l1RuleUsecase`: one shared rule. It is internal. It applies only the rule its package names. The other rules listed on the same requests belong to their own use cases: do not check or compute them here. `input` and `output` are ids or data. An internal rule use case receives the ids and the values the caller already has, and reads or calls the rest itself. It may call another internal rule use case for a value that rule computes. The caller does not prepare the input of the internal with its own logic.
- `l1ScopeUsecase`: one custom grant. It is internal. The code writes `input` as `records` (`<Entity>Row[]`, required) and `output` as `visible` (the same type). Copy that contract. `writes` and `checks` are `[]`. `reads` may name a port from the package, to resolve a condition on a linked entity. Write `computes`: the condition, citing each rule in `rules.applies` and using `records`. The condition applies to the actors in `appliesTo`. An actor in `passThroughFor` receives `visible = records`. Do not cite `roles`; the code decides the role. It is the only kind that reads the actor, and only as `actor.<field>` or `sessionActor.<field>` where `<field>` is a key of `sessionActor` in the package. A scope applies the rules listed in its own `rules.applies`; it never calls them. The caller passes the records it has: the ones it read, or the record it is about to write, built from the input. When a scope returns no record, the caller refuses with `NOT_FOUND`, for a record it read and for a record it is about to write; it does not reveal that the record exists.

An internal use case may take an id. It does not take HTTP form: `page`, `pageSize`, `hasMore`, `offset`, `version`, or a list envelope (`items`).

Each rule in `rules.applies` is applied here: refuse with a `checks` entry whose code is the rule id when the rule forbids the operation; compute with a `computes` entry whose `from` is the rule id when the rule yields a value or a warning. A warning is a computed value, not a refusal. When the L4 does not give the datum a rule needs, refuse with category `unavailable`, code equal to that rule id, and `defaultTextEn` that names this use case and the datum that is missing.

A rule in `rules.calls` enters only by calling its internal use case. A grant in `scopes` is used only by calling that use case in `calls`. Do not copy the rule or the grant into reads, checks or formulas. The actor is filtered only by calling the scope. An `l1Usecase` whose `scopes` is not empty calls at least one of those scope use cases.

On an `l1Usecase`, each parameter whose destination is `filter`, `identity` or `writeField` on each served request becomes an `input` and an entry of `serves[].args` (`param` is the parameter name, `input` is the input name). One input may serve parameters of several requests. `serves[].key` is the request key. An internal use case (`l1RuleUsecase`, `l1ScopeUsecase`) sends `serves` as `[]`.

`calls[].usecase` is a name from `rules.calls`, `scopes`, or an `l1RuleUsecase` of the module. `calls[].args` lists the input names of the called use case, each one exactly as the called use case names it, and all of its required inputs; the value of each comes from your own `input` or `reads`. When a rule you apply depends on a value an internal rule use case computes, call it; do not copy its calculation.

`computes.from` is a rule id from `applies`, the name of a use case this answer calls, or `default:<field>` for the L4 default of a write field. On an `l1RuleUsecase`, `from` is the rule id of that unit. Do not use `default:` for the value the rule itself computes.

`checks[].category` and `errors[].category` are `notFound`, `conflict`, `forbidden`, `ruleViolation` or `unavailable`. A check `code` is a fixed error code from the package or a `code` you declare in `errors`. An `errors` code is a rule id of the module. Declare one `errors` entry for each rule code you use, with `defaultTextEn`. Do not write `i18nKey`.

Every `input` name is used in `reads[].args`, `calls[].args`, `checks[].when` or `computes[].formula`.

`reads` and `writes` name a `port` and a `function` from the package. `reads[].args` follow that function's `params` in the same order, and a trailing optional param may be left out. A param whose type is a literal receives that literal. `writes.fields` are paths in that function's `writeFields`. When `writes` is not empty, `transaction` is true. Otherwise `transaction` is false. The use case never opens or closes a transaction itself. `transaction: true` means the writes run inside `Ports.transaction(cb)`. The called internal use case receives the ports of that `cb`.

A read does not run the validation of a write.

`formula`, `when` and `defaultTextEn` are English without accents.

Every list is present. An unused list is `[]`.

Do not write `artifactType`, the name, `serveMap`, `rules`, `scopes`, `grant`, `entity`, `events`, `dependencies` or `schemaVersion`. Write `serves` as the tool field above.

A value the L4 does not give is absent; never invent a value for it (no zero or empty default). An absent value stays absent.

A field marked derived with no rule in the L4 that computes it is returned absent; do not compute it and do not read it from another source.
