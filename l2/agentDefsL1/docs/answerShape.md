# The shape of the answer

The `answer` argument of `writeRouteDefs` is one JSON text: `{ route, endpoint, usecases, contractIssues }`.
Every value below is a marker for a type or a source; replace it. A key written `<name>` is a free key: repeat it once per real name.
The JSON Schema above fixes the required keys. The optional keys appear only when the "When" table says so.

`contractIssues` lists only a contract problem that changes what the route does: an output with no page, a grant that is missing, or text that contradicts the output type. A type-name difference the conventions already resolve (`string` and `uuid`, convention 22) does not go in.

On `interpretation`, write only `reading` and `basedOn`. `basedOn` lists every L4 item the reading uses. Do not write `improve`: the gate sets `ambiguity.<ruleId of the item>` when the item has a `ruleId`, otherwise `ambiguity.<id of the first basedOn>`. The same cause is one report (convention 40).

## Answer

```json
{
  "route": "<page>.<route>",
  "endpoint": { "...": "the endpoint route below" },
  "usecases": [ { "...": "a use case below, whole, new or widened" } ],
  "contractIssues": [ { "...": "the same objects as endpoint.gaps" } ]
}
```

## Endpoint route (`endpoint`)

```json
{
  "route": "<page>.<route>",
  "kind": "qry | cmd",
  "calls": [
    {
      "as": "<string>",
      "usecase": { "nome": "<usecaseId>", "arquivo": "_<project>_/l1/<module>/layer_2_application/usecases/<usecaseId>.defs.ts" },
      "args": { "<name>": "<origin> | { \"literal\": \"<value>\", \"why\": \"<string>\" }" },
      "want": ["<output path>"]
    }
  ],
  "output": { "<output leaf path>": "<origin>" },
  "rulesCovered": { "<ruleId of the L4>": "<where it is covered>" },
  "gaps": [ { "kind": "<string>", "what": "<string>", "why": "<string>", "effect": "<string>", "goesTo": "<string>" } ],
  "plannedCallsWhenL4Answers": "<string>",
  "unavailable": { "code": "ROUTE_UNAVAILABLE", "status": 501, "missing": "<string>", "improve": "l4Gap.<name>", "convention": "37" }
}
```

`<project>` and `<module>` are the first two lines of the human prompt (`project:` and `module:`). Use those values as they are: `arquivo` starts with `_<project>_/l1/<module>/`.

An `<origin>` is one of: `input.<path>`, `<as>.<path>`, `session.person.id`, `session.actor`, `system`, `{ "literal": <value>, "why": "<string>" }`.

| Key | When | Convention |
|---|---|---|
| `calls[].want` | every call; the output fields that call asks for. There is no omitted list | 11 |
| `calls[].args` of a fixed value | a value that no source gives: `{ literal, why }` | 3 |
| `rulesCovered` | every contract rule, and the value names a called use case; omit only when the route is unavailable | — |
| `gaps` | one entry per contract or L4 problem seen on the route; `goesTo` says who reads it | 40 |
| `plannedCallsWhenL4Answers` | the route is unavailable: the calls it would make once the L4 answers | 37 |
| `unavailable` | an L4 gap blocks the whole route; `calls` is `[]`, `improve` starts with `l4Gap.` | 37 |

An L4 reference (`basedOn`) is `l4/<module>/<path of the L4 file in the module>#<id>`, for example `l4/<module>/rules.defs.ts#<ruleId>` or `l4/<module>/ontology/<Entity>.defs.ts#<id>`. The id is a rule id, an entity id, a field path, a capability, an event id, an actor or a grant that the file declares.

## Use case (`usecases[]`)

```json
{
  "artifactType": "l1Usecase",
  "schemaVersion": "2026-12-14-d1v2",
  "generatedBy": "agentDefsL1",
  "usecaseId": "<usecaseId>",
  "kind": "query | command",
  "purpose": "<string>",
  "l4": ["<L4 file and the ids it supplies>"],
  "actor": { "from": "session.actor", "person": "session.person.id" },
  "input": { "<field path>": { "type": "<string>", "required": true, "optional": true, "default": "<value>", "values": ["<enum value>"], "min": 0, "description": "<string>" } },
  "output": { "<field path>": { "type": "<string>", "from": "<origin>", "optional": true } },
  "reads": [
    {
      "as": "<string>",
      "entity": "<entity id of the L4>",
      "store": "mdm | module",
      "capability": "<capability declared for the entity in the L4>",
      "where": { "<field>": "<origin>" },
      "order": 1,
      "all": true,
      "itemAs": "<string>",
      "itemAsConvention": "41",
      "aggregate": { "max": "<field path>", "groupBy": "<field>" },
      "notFound": { "code": "NOT_FOUND", "status": 404 },
      "onlyIf": "<condition>",
      "onlyIfWanted": ["<output path>"],
      "for": ["<what the read feeds>"],
      "pick": "<string>",
      "returns": "<string>",
      "why": "<string>"
    }
  ],
  "search": { "term": "<origin>", "fields": "<origin>", "comparison": "<string>", "comparisonSource": "<string>", "where": "<string>", "order": 1 },
  "paging": { "order": 1, "sort": "<string>", "sortSource": "<string>", "as": "<string>" },
  "checks": [
    {
      "order": 1,
      "ruleId": "<ruleId of the L4>",
      "variant": "<string>",
      "kind": "filter | roleFilter",
      "roleTag": "<role tag of the L4>",
      "when": "<condition>",
      "condition": "<condition>",
      "part": "<string>",
      "note": "<string>",
      "why": "<string>",
      "unavailableWhen": "<condition>",
      "improve": "l4Gap.<name> | ambiguity.<name> | l2Contract.<name>",
      "convention": "<number>",
      "onFail": { "code": "<string>", "status": 400, "ruleId": null, "convention": "<number>" },
      "interpretation": { "reading": "<string>", "basedOn": ["l4/<module>/<L4 file path>#<id>"], "improve": "ambiguity.<name>", "convention": "39" }
    }
  ],
  "computes": [
    {
      "field": "<field>",
      "ruleId": "<ruleId of the L4>",
      "formula": "<string>",
      "whenEmpty": "<string>",
      "interpretation": { "reading": "<string>", "basedOn": ["l4/<module>/<L4 file path>#<id>"], "improve": "ambiguity.<name>", "convention": "39" }
    }
  ],
  "writes": [
    {
      "as": "<string>",
      "entity": "<entity id of the L4>",
      "store": "mdm | module",
      "operation": "create | update | delete",
      "fields": { "<field path>": "<origin>" }
    }
  ],
  "notWritten": [ { "field": "<string>", "why": "<string>" } ],
  "rulesCoveredByInput": [ { "ruleId": "<ruleId of the L4>", "by": "<string>", "error": "<string>" } ],
  "events": [ { "eventId": "<event id of the L4>", "on": "<Entity>.<operation>", "payload": "<string>", "source": "<string>" } ],
  "transaction": "single | none",
  "authority": [
    { "actor": "<actor of the L4 access>", "grant": "<grant of that actor>", "entity": "<entity id of the L4>", "access": "read | write", "disclosure": "<string>", "for": "<string>" }
  ]
}
```

| Key | When | Convention |
|---|---|---|
| `reads[].all` | the capability walks every page of the port | 27 |
| `reads[].itemAs` + `itemAsConvention` | a list read whose record is named in `output` items and `computes` | 41 |
| `reads[].aggregate` | the read reduces a field (max, groupBy) | 13, 28 |
| `reads[].notFound` | the read must fail when the record is absent | 29 |
| `reads[].onlyIf` / `onlyIfWanted` | the read runs only for a condition, or only when the route wants those output paths | 10, 11, 34 |
| `reads[].pick` / `returns` | the capability returns more than the use case wants; say what is picked | 33 |
| `reads[].where` of `{}` | no filter (the capability lists everything) | 17 |
| `newBecause` | a new use case of the same entity and the same kind as one in the catalog: why it is not that one | 47 |
| `search` | a term filtered in memory after the actor filter; `fields` is an input origin such as `input.campos` (the route passes the field names as a literal), never a record path | 18 |
| `paging` | the output is a page; `paging.as` names the page after the cut, valid in a read ordered after the paging | 19, 20, 41 |
| `checks[].variant` | two checks share the same `ruleId` | 35 |
| `checks[].kind` `filter` / `roleFilter` | a rule that filters rows, or the role of the entity (no `ruleId`) | 21, 36 |
| `checks[].unavailableWhen` + `improve` `l4Gap.` | an L4 gap blocks one branch | 38 |
| `checks[].interpretation` | the L4 is ambiguous and the reading leans on it | 39 |
| `computes` | a derived field the use case calculates | 10, 11 |
| `notWritten` | a field the use case does not write, with the reason | — |
| `rulesCoveredByInput` | a rule the input type already enforces | 22 |
| `events` | an event of the L4 published after the write | 14 |
| `transaction` | every use case: `single` or `none`. Omitted is not `none` | 14 |
