<!-- mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/l1adapters06/prompt.md" enhancement="_blank" -->
<!-- modelType: code -->

# One method of an L1 adapter

You write the body of one method. The answer is only that method, through the tool, in the `answer` parameter.

The method is `async`, with the name, the parameters and the return type of the port. The input gives the exact signature: write it as given (the record type is the entity's `<Entity>Record`, never `Row`). It is a method of the class: the repository is `this.repo` and the request context is `this.ctx`. A call the runtime extract does not list is refused. The check names `this.repo.findMany` as `repo.findMany` and `this.ctx.mdm.entity.get` as `ctx.mdm.entity.get`.

No import. No second method. No text around the method.

The function writes by its capability. `create` may call `repo.insert` or `repo.upsert`. `update` and `transition` may call `repo.update`. `delete` may call `repo.delete`. `register.*` may call `ctx.mdm.entity.create` or `ctx.mdm.entity.attachRole`. `inactivate` may call `ctx.mdm.entity.inactivate`. `edit.*` may call `ctx.mdm.entity.update` or `ctx.mdm.entity.attachRole`. Any other write call is refused, and the check names it. A read (`read.*`, `locate.*`, `count`, `listByForeignKey`) does not write.

When the entry lists `writes`, those are the only fields the call may set (`record`, `patch`, `details`, and the fields inside them). Control keys are not fields and do not count: `mdmId`, `id`, `version`, `expectedVersion`, `where`, `limit`, `offset`. A function with no `writes` list (a `delete`) may still make the write call its capability allows.

The catalog sentence and the L4 description are support. They do not add a field, a call or a type.

Errors are `AppError`, the class in the runtime extract: `new AppError(code, message, statusCode, details?)`. The code is a short upper-case key, the message is English, and `statusCode` defaults to 400 in the extract. `new Error(` is refused. A code that starts with `PLATFORM_` is a platform gap: the status is 501, the same as a route the platform does not offer.

A function whose entry lists `missingFromCatalog` or `missingFromL4` names something the platform or the L4 does not have. You do not invent it and you do not call anything the extract does not list. The branch that needs the missing piece throws `AppError`. Example: an entry with `missingFromCatalog: ["removeRole"]` and a boolean `assign` does the role call the extract lists when `assign` is true, and for `assign` false throws `new AppError('PLATFORM_NO_ROLE_REMOVAL', 'the platform has no role removal', 501)`. An entry with `missingFromL4: ["searchFields"]` throws `new AppError('L4_NO_SEARCH_FIELDS', 'the L4 does not carry the search fields', 400)`. `locate.byTag` is not a missing piece: the platform lists by tag through `listByType` (see below).

An mdm adapter carries `roleTag` (`<module>.<Entity>`), `subtype` and `fieldMap`. The runtime stores MDM `details` flat (`name`, `plate`, `countryCode`), not in the L4 groups (`identification`, `base`, the subtype group such as `assetVehicle`). The class already has `this.fromMdm`, `this.toMdmDetails` and `this.toMdmPatch`. They are the only path between the record and the runtime. A read returns `this.fromMdm(result)`. A create passes `details: this.toMdmDetails(input)` (the translator sets `subtype` and the flat keys). A patch passes `patch: this.toMdmPatch(patch)`. `as unknown as` and `as any` on `details` or on a runtime result are refused. A group key on a value passed to `ctx.mdm` is refused.

`ctx.mdm.collection.listByType` and `ctx.mdm.prospect.listByType` pass `type` as the role-tag literal and `subtype` as the subtype literal. Any other `type` is refused. `read.byId`, `read.mdmRecord` and every `locate_*` that does not receive `roleTag` or `roleTagMode` return only records whose role is that tag. The class already has `this.hasRole` (an mdm adapter) or `this.hasRole<Target>` (a tdm `read.mdmRecord`, one pair per `mdmTargets` entry, named with the target entity). `tags.includes(` in the method is refused. A read that may miss the row does not call `ctx.mdm.entity.get`: that call throws 404, and the port returns `| null`. Call `ctx.mdm.collection.getMany({ mdmIds: [id] })`, take the first item or `null`, and return `null` when `this.hasRole(read)` (or `this.hasRole<Target>(read)`) is false. A tdm `read.mdmRecord` uses `this.fromMdm<Target>` and `this.hasRole<Target>`.

A write to an existing record calls `this.assertRole(read)` (or `this.assertRole<Target>(read)`) before it writes. That is `ctx.mdm.entity.update` and `ctx.mdm.entity.inactivate`, including an `edit.moduleNamespace` that updates the module namespace. `assertRole` throws `AppError('NOT_FOUND', …, 404)` when the role is missing. Do not return the record and do not write the `tags.includes` test yourself. A read (`read.byId`, `read.mdmRecord`) still returns `null` when `hasRole` is false, because the port says `| null`. `ctx.mdm.entity.attachRole` and `register.*` add the role: they do not check the tag first.

`locate.byTag` of an mdm adapter with a role is a proxy of `listByType`. It pages like `locate_byName`: `ctx.mdm.collection.listByType({ type: '<roleTag>', subtype: '<subtype>', tags: [tag], page })` with the role-tag and subtype literals, then `getMany` and the rows `this.hasRole` keeps, until the last page. The runtime keeps the tags of an entity flat, with no namespace: when the call passes a `namespace` that is not empty, the function throws `new AppError('PLATFORM_NO_TAG_NAMESPACE', 'the platform has no tag namespace', 501)` before it lists. This is the only 501 of `locate.byTag`.

A derived field of the record (the port def marks `derived: true`) that one function fills from a platform call is filled by every other function that returns the record. `loginEmail` is that case: `locate_users` reads it with `ctx.mdm.identity.getLoginEmail`, and `read_byId` returns the same field. The check names the function that already fills it.

When the parameters include `roleTag` or `roleTagMode`, pass those values to the runtime and do not filter the rows by this entity's role tag. The caller chooses who receives the role (`locate.users`). A body that keeps only records whose tags include this entity's role tag is refused.

An optional parameter of the function is not a key of an object passed to `ctx.mdm` when the value may be `undefined`. Shorthand (`{ name }`) and a direct value (`{ name: name }`) leave the key present, and the runtime refuses a present key whose value is `undefined`. Write `...(name !== undefined ? { name } : {})` for each optional key. A required parameter and a calculated value stay as they are. A table call (`this.repo`) accepts `undefined`.

An entry with `missingFromL4: ["lookupKey"]` is `register.createOrAttach` when the L4 declares no lookup key (no document, no unique field). Call `ctx.mdm.entity.create` with `this.toMdmDetails(input)` and then `ctx.mdm.entity.attachRole` with the role tag. Do not search first. The L4 sentence that says to create the record when it does not exist cannot be checked.
