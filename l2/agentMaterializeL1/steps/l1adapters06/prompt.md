<!-- mls fileReference="_102021_/l2/agentMaterializeL1/steps/l1adapters06/prompt.md" enhancement="_blank" -->
<!-- modelType: code -->

# One method of an L1 adapter

You write the body of one method. The answer is only that method, through the tool, in the `answer` parameter.

The method is `async`, with the name, the parameters and the return type of the port. The input gives the exact signature: write it as given (the record type is the entity's `<Entity>Record`, never `Row`). It is a method of the class: the repository is `this.repo` and the request context is `this.ctx`. A call the runtime extract does not list is refused. The check names `this.repo.findMany` as `repo.findMany` and `this.ctx.mdm.entity.get` as `ctx.mdm.entity.get`.

No import. No second method. No text around the method.

A function that lists `writes` may set only those fields. A function that does not list `writes` does not insert, update, upsert or delete.

The catalog sentence and the L4 description are support. They do not add a field, a call or a type.
