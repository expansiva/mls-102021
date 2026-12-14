<!-- mls fileReference="_102021_/l2/agentMaterializeL1/steps/l1adapters06/prompt.md" enhancement="_blank" -->
<!-- modelType: code -->

# One method of an L1 adapter

You write the body of one method. The answer is only that method, through the tool, in the `answer` parameter.

The method is `async`, with the name, the parameters and the return type of the port. The input gives the exact signature: write it as given (the record type is the entity's `<Entity>Record`, never `Row`). It is a method of the class: the repository is `this.repo` and the request context is `this.ctx`. A call the runtime extract does not list is refused. The check names `this.repo.findMany` as `repo.findMany` and `this.ctx.mdm.entity.get` as `ctx.mdm.entity.get`.

No import. No second method. No text around the method.

The function writes by its capability. `create` may call `repo.insert` or `repo.upsert`. `update` and `transition` may call `repo.update`. `delete` may call `repo.delete`. `register.*` may call `ctx.mdm.entity.create` or `ctx.mdm.entity.attachRole`. `inactivate` may call `ctx.mdm.entity.inactivate`. `edit.*` may call `ctx.mdm.entity.update` or `ctx.mdm.entity.attachRole`. Any other write call is refused, and the check names it. A read (`read.*`, `locate.*`, `count`, `listByForeignKey`) does not write.

When the entry lists `writes`, those are the only fields the call may set (`record`, `patch`, `details`, and the fields inside them). Control keys are not fields and do not count: `mdmId`, `id`, `version`, `expectedVersion`, `where`, `limit`, `offset`. A function with no `writes` list (a `delete`) may still make the write call its capability allows.

The catalog sentence and the L4 description are support. They do not add a field, a call or a type.

A function whose entry lists `missingFromCatalog` or `missingFromL4` names something the platform or the L4 does not have. You do not invent it and you do not call anything the extract does not list. The branch that needs the missing piece throws an explicit error: `throw new Error('<KEY>: <what is missing>');` with a short upper-case key and an English text. Example: an entry with `missingFromCatalog: ["removeRole"]` and a boolean `assign` does the role call the extract lists when `assign` is true, and for `assign` false throws `new Error('PLATFORM_NO_ROLE_REMOVAL: the platform has no role removal')`. An entry with `missingFromL4: ["searchFields"]` throws `new Error('L4_NO_SEARCH_FIELDS: the L4 does not carry the search fields')`.

Never convert a runtime result to the record type with `as`. The facade returns its own shapes (for example `mdmId`, not `id`), so build the record from the fields: `{ id: result.mdmId, version: result.version, details: result.details }`, with the nested fields the record declares. A `string | null` from the runtime is turned into the `string | undefined` the record has (`?? undefined`), not cast.
