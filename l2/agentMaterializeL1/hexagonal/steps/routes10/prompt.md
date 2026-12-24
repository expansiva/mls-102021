<!-- modelType: code -->
<!-- mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/routes10/prompt.md" enhancement="_blank" -->

# The body of one route

You write the body of ONE route, through the tool `writeRoute`. Nothing else is yours.

The code already wrote the file of the page: the imports, the status map, and the signature `async function <function>(input: IRequestEnvelope): Promise<BffResponse>`. It also already wrote, before your statements:

```
const roles = authorizeRoute(input, { actors, grants });
const actor = actorOf(input.ctx, roles);
```

Do not write the signature, an `import`, an `export`, `authorizeRoute`, `actorOf`, or `roles`. `actor` and `roles` are already in scope. You may read them. You may read `input`. When the `.d.ts` of a use case the route calls declares `actor` on `Input`, pass the `actor` already in scope in the arguments (`callRead`/`callWrite(input.ctx, <name>, { ..., actor })`). Do not build an actor. Do not read `sessionContext`.

The package gives the needs of the route (prose), the L2 contract of the route, the `.d.ts` of each candidate use case (with its JSDoc and `kind: read` or `kind: write`), the map from an error category to an HTTP status, and the authority map.

The needs are a hint, not a contract: a candidate whose output already holds what a need asks satisfies that need, even when the need describes other steps.

Rules, refusals and checks belong to the use case: each candidate comes with its `Rules` and its `Refusals`, and all of that happens inside it, even when the `.d.ts` does not show it. The route calls it, passes the input and gives back the output. Do not check any of it again. When a rule of the candidate narrows what it returns, that is decided: its refusal is the answer of the route.

- Call a candidate that only reads with `callRead(input.ctx, <name>, <args>)`. Call a candidate that writes with `callWrite(input.ctx, <name>, <args>)`. `<name>` is the function in that candidate's `.d.ts`. Pass the arguments that signature asks for. Call no other use case.
- Read a parameter with `pick(input.request.params, '<path>')`. Shape a result with `projectOutput` when the contract asks for it. When a target path steps inside a list of the contract output, write `[]` on that list in the target and in the source (`items[].id` from `rows[].id`); copying the list as one value stays without `[]`. The helpers of `assembly.ts` are in the package, each with its JSDoc and signature.
- Do not call a port, a repository, or a rule. Do not mention `ports`, `rules`, or `sessionContext`.
- End with `return { ok: true, data, error: null }`.
- Map a business error to a status with `STATUS.<category>` (the map in the package). Do not write a numeric status.

Only when no candidate gives a field the contract requires, or none makes the write of the route: do not invent it. Fill `note`, and make the body throw `new AppError` with a code from the module errors and `STATUS.unavailable`. The route is still written.
