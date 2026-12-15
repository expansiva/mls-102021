## Use cases in the hexagonal architecture
- A use case is an application service: one business operation. It decides what happens (validations, state transitions, orchestration) and applies the business rules.
- The transaction boundary is the use case: everything one operation writes, across tables or the MDM, goes in one transaction. Never one transaction per entity.
- Ports: one repository per entity; the MDM through the platform port; an external system after the commit (or through an event); events are published in the same transaction.
- The domain is pure: the entity with its children, its invariants and its transitions, with no outside dependency.
- The endpoint is a thin input adapter: it validates the shape, checks the actor, calls the use cases and builds the output. It holds no business rule and no repository.
- Authority: the endpoint checks what does not depend on data (the route's actors and the entity grants the called use cases declare). The use case checks what depends on data (is this record visible to this actor: 404; may this actor act on it: 403). `actor` is the authenticated person the endpoint passes (`actor.mdmId`, `actor.organization`, `actor.roles`); compare a record's owner with `actor.mdmId`; never map a parameter to `actor`.
- Share: reuse the use case that already does the operation. Create only what is missing, with a business name.
- Two use cases may serve the same purpose and differ only in their parameters. Whether to keep one with parameters or two is a decision to state with its reason, never a silent choice.
