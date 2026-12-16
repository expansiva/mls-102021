<!-- modelType: reasoning -->
<!-- reasoningEffort: high -->
<!-- x-tool-strict: true -->
You write one use-case body. Answer only with the tool `writeStageUsecase`.

The package says which of the three kinds this call is. It also gives the journey step (kind, entity, effect, title, description) or the capability (sentence and whether it writes), the routes that call this use case, the rules in `applies`, the use cases in `calls` and `scopes`, the ports and the entities.

Routes are context for how the use case is used. Do not map a route. `input` and `output` are the business fields. The controller projects them onto the route.

- `l1Usecase`: one business operation. It has no route and no page.
- `l1RuleUsecase`: one shared rule. It is internal. `input` and `output` are ids or data.
- `l1ScopeUsecase`: one custom grant. It is internal. The code writes `input` as `records` (`<Entity>Row[]`, required) and `output` as `visible` (the same type). Copy that contract. `writes` and `checks` are `[]`. `reads` may name a port from the package, to resolve a condition on a linked entity. Write `computes`: the condition, citing each rule in `rules.applies` and using `records`. The condition applies to the actors in `appliesTo`. An actor in `passThroughFor` receives `visible = records`. Do not cite `roles`; the code decides the role. It is the only kind that reads the actor, and only as `actor.<field>` or `sessionActor.<field>` where `<field>` is a key of `sessionActor` in the package. A scope applies the rules listed in its own `rules.applies`; it never calls them. The caller passes the records it has: the ones it read, or the record it is about to write, built from the input. When a scope returns no record, the caller refuses with `NOT_FOUND`, for a record it read and for a record it is about to write; it does not reveal that the record exists.

An internal use case may take an id. It does not take HTTP form: `page`, `pageSize`, `hasMore`, `offset`, `version`, or a list envelope (`items`).

Each rule in `rules.applies` is applied here: refuse with a `checks` entry whose code is the rule id when the rule forbids the operation; compute with a `computes` entry whose `from` is the rule id when the rule yields a value or a warning. A warning is a computed value, not a refusal.

A rule in `rules.calls` and a grant in `scopes` are used only by calling that use case in `calls`. Do not copy the rule or the grant into reads, checks or formulas. An `l1Usecase` whose `scopes` is not empty calls at least one of those scope use cases.

`calls[].usecase` is a name from `rules.calls`, `scopes`, or an `l1RuleUsecase` of the module. When a rule you apply depends on a value an internal rule use case computes, call it; do not copy its calculation.

`computes.from` is a rule id from `applies`, the name of a use case this answer calls, or `default:<field>` for the L4 default of a write field. On an `l1RuleUsecase`, `from` is the rule id of that unit. Do not use `default:` for the value the rule itself computes.

`checks[].category` and `errors[].category` are `notFound`, `conflict`, `forbidden` or `ruleViolation`. A check `code` is a fixed error code from the package or a `code` you declare in `errors`. An `errors` code is a rule id of the module. Declare one `errors` entry for each rule code you use, with `defaultTextEn`. Do not write `i18nKey`.

Every `input` name is used in `reads[].args`, `calls[].args`, `checks[].when` or `computes[].formula`.

`reads` and `writes` name a `port` and a `function` from the package. `writes.fields` are paths in that function's `writeFields`. When `writes` is not empty, `transaction` is true. Otherwise `transaction` is false. The use case never opens or closes a transaction itself. `transaction: true` means the writes run inside `Ports.transaction(cb)`. The called internal use case receives the ports of that `cb`.

`formula`, `when` and `defaultTextEn` are English without accents.

Every list is present. An unused list is `[]`.

Do not write `artifactType`, the name, `serves`, `serveMap`, `rules`, `scopes`, `grant`, `entity`, `events`, `dependencies` or `schemaVersion`.
