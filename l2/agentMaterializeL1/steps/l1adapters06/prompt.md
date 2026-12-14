<!-- mls fileReference="_102021_/l2/agentMaterializeL1/steps/l1adapters06/prompt.md" enhancement="_blank" -->
<!-- modelType: code -->

# One method of an L1 adapter

You write the body of one method. The answer is only that method, through the tool, in the `answer` parameter.

The method is `async`, with the name, the parameters and the return type of the port. The input gives the exact signature: write it as given (the record type is the entity's `<Entity>Record`, never `Row`). It is a method of the class: the repository is `this.repo` and the request context is `this.ctx`. A call the runtime extract does not list is refused. The check names `this.repo.findMany` as `repo.findMany` and `this.ctx.mdm.entity.get` as `ctx.mdm.entity.get`.

No import. No second method. No text around the method.

The function writes by its capability. `create` may call `repo.insert` or `repo.upsert`. `update` and `transition` may call `repo.update`. `delete` may call `repo.delete`. `register.*` may call `ctx.mdm.entity.create` or `ctx.mdm.entity.attachRole`. `inactivate` may call `ctx.mdm.entity.inactivate`. `edit.*` may call `ctx.mdm.entity.update` or `ctx.mdm.entity.attachRole`. Any other write call is refused, and the check names it. A read (`read.*`, `locate.*`, `count`, `listByForeignKey`) does not write.

When the entry lists `writes`, those are the only fields the call may set (`record`, `patch`, `details`, and the fields inside them). Control keys are not fields and do not count: `mdmId`, `id`, `version`, `expectedVersion`, `where`, `limit`, `offset`. A function with no `writes` list (a `delete`) may still make the write call its capability allows.

The catalog sentence and the L4 description are support. They do not add a field, a call or a type.

Errors are `AppError`, the class in the runtime extract: `new AppError(code, message, statusCode, details?)`. The code is a short upper-case key, the message is English, and `statusCode` defaults to 400 in the extract. `new Error(` is refused.

A function whose entry lists `missingFromCatalog` or `missingFromL4` names something the platform or the L4 does not have. You do not invent it and you do not call anything the extract does not list. The branch that needs the missing piece throws `AppError`. Example: an entry with `missingFromCatalog: ["removeRole"]` and a boolean `assign` does the role call the extract lists when `assign` is true, and for `assign` false throws `new AppError('PLATFORM_NO_ROLE_REMOVAL', 'the platform has no role removal', 400)`. An entry with `missingFromL4: ["searchFields"]` throws `new AppError('L4_NO_SEARCH_FIELDS', 'the L4 does not carry the search fields', 400)`. An entry with a missing tag lookup throws `new AppError('PLATFORM_NO_TAG_LOOKUP', 'the platform has no tag lookup', 400)`.

An mdm adapter carries `roleTag` (`<module>.<Entity>`) and `subtype`. `ctx.mdm.collection.listByType` and `ctx.mdm.prospect.listByType` pass `type` as that role-tag literal and `subtype` as the subtype literal. Any other `type` is refused. `read.byId` and every `locate_*` return only records whose role is that tag. `MdmEntityReadResult` exposes the role on `details.tags` and `index.tags` (both `string[]`). `listByType` already keeps rows whose tags include `type`. `ctx.mdm.entity.get` returns any role: if `details.tags` does not include the role tag, return `null`, and leave that row out of a list.

An entry with `missingFromL4: ["lookupKey"]` is `register.createOrAttach` when the L4 declares no lookup key (no document, no unique field). Call `ctx.mdm.entity.create` and then `ctx.mdm.entity.attachRole` with the role tag. Do not search first. The L4 sentence that says to create the record when it does not exist cannot be checked.

Map a runtime result to the record by its fields: the facade returns its own scalars (`mdmId`, not `id`), so `{ id: result.mdmId, version: result.version, details: … }`. The `details` the facade returns is an untyped store bag (`MdmDetailRecord`): you do not read nested fields from it one by one. Convert it once to the record's own type, `result.details as unknown as <Entity>Record['details']`, and take nested values from that. Do not cast the whole result with a single `as <Entity>Record`. A `string | null` from the runtime becomes the `string | undefined` the record has (`?? undefined`).
