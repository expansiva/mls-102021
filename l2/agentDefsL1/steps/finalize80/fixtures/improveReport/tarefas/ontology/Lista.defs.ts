/// <mls fileReference="_102047_/l4/tarefas/ontology/Lista.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const tarefasEntityLista = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "tarefas",
  "entityId": "Lista",
  "title": "List",
  "description": "A simple register kept by the manager that groups tasks by project or area.",
  "displayField": "nome",
  "relationships": {
    "tarefas": {
      "relationshipId": "tarefaLista",
      "to": "Tarefa",
      "via": "Tarefa.listaId",
      "cardinality": "1:N",
      "title": "Tasks of this list",
      "description": "The tasks grouped by this list; each task belongs to exactly one list.",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Reads one list by its id when the manager opens it to edit, and when a task screen shows the list it belongs to.",
    "locate.byColumn": "Lists the lists ordered by name, paged, on the manager's lists screen and as the options of the list filter and of the list field of a task.",
    "locate.byText": "Finds lists whose name contains the typed text, for the search box of the lists screen and the list picker of a task.",
    "count": "Counts the lists for the header of the lists screen, so an empty register is shown apart from an error.",
    "create": "Writes a new list with its name and description when the manager registers a project or area.",
    "update": "Changes the name or description of an existing list when the manager edits it.",
    "uniqueKey": "Refuses a second list with the same name, so the manager does not register the same project or area twice.",
    "listByForeignKey": "Lists the tasks that point at a list, so the manager's follow-up can be filtered by list."
  },
  "rules": [
    "listaNomeUnico",
    "listaMantidaPeloGestor"
  ],
  "kind": "entity",
  "class": "supporting",
  "storage": {
    "target": "moduleDatabase",
    "table": "tarefas_lista",
    "kind": "relational"
  },
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "derived": true,
        "indexed": true,
        "title": "Id"
      },
      "version": {
        "type": "integer",
        "required": true,
        "derived": true
      },
      "nome": {
        "type": "string",
        "required": true,
        "indexed": true,
        "title": "Name",
        "description": "Name of the list, the project or area that groups tasks. Used to sort, search and filter the follow-up.",
        "maxLength": 120
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Details",
        "description": "Everything else about the list.",
        "fields": {
          "descricao": {
            "type": "text",
            "title": "Description",
            "description": "Free text saying which project or area the list covers."
          }
        }
      }
    }
  },
  "uniqueKeys": [
    [
      "nome"
    ]
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type TarefasEntityListaType = typeof tarefasEntityLista;

export default tarefasEntityLista;
