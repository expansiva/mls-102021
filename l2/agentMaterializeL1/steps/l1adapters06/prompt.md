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

An mdm adapter carries `roleTag` (`<module>.<Entity>`), `subtype` and `fieldMap`. The runtime stores MDM `details` flat (`name`, `plate`, `countryCode`), not in the L4 groups (`identification`, `base`, the subtype group such as `assetVehicle`). The class already has `this.fromMdm`, `this.toMdmDetails` and `this.toMdmPatch`. They are the only path between the record and the runtime. A read returns `this.fromMdm(result)`. A create passes `details: this.toMdmDetails(input)` (the translator sets `subtype` and the flat keys). A patch passes `patch: this.toMdmPatch(patch)`. `as unknown as` and `as any` on `details` or on a runtime result are refused. A group key on a value passed to `ctx.mdm` is refused.

`ctx.mdm.collection.listByType` and `ctx.mdm.prospect.listByType` pass `type` as the role-tag literal and `subtype` as the subtype literal. Any other `type` is refused. `read.byId`, `read.mdmRecord` and every `locate_*` that does not receive `roleTag` or `roleTagMode` return only records whose role is that tag. `MdmEntityReadResult` exposes the role on `details.tags` and `index.tags` (both `string[]`). `listByType` already keeps rows whose tags include `type`. A read that may miss the row does not call `ctx.mdm.entity.get`: that call throws 404, and the port returns `| null`. Call `ctx.mdm.collection.getMany({ mdmIds: [id] })`, take the first item or `null`, and return `null` when the tags do not include the role tag. A tdm `read.mdmRecord` uses `this.fromMdm<Target>` and the target role tag from `mdmTargets`.

A write to an existing record checks the role tag before it writes. That is `ctx.mdm.entity.update` and `ctx.mdm.entity.inactivate`, including an `edit.moduleNamespace` that updates the module namespace. Read the record. When its tags do not include the role tag, throw `new AppError('NOT_FOUND', 'the record does not carry the role tag', 404)`. Do not return the record. A read (`read.byId`, `read.mdmRecord`) still returns `null` in that branch, because the port says `| null`. `ctx.mdm.entity.attachRole` and `register.*` add the role: they do not check the tag first.

When the parameters include `roleTag` or `roleTagMode`, pass those values to the runtime and do not filter the rows by this entity's role tag. The caller chooses who receives the role (`locate.users`). A body that keeps only records whose tags include this entity's role tag is refused.

An entry with `missingFromL4: ["lookupKey"]` is `register.createOrAttach` when the L4 declares no lookup key (no document, no unique field). Call `ctx.mdm.entity.create` with `this.toMdmDetails(input)` and then `ctx.mdm.entity.attachRole` with the role tag. Do not search first. The L4 sentence that says to create the record when it does not exist cannot be checked.
