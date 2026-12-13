/// <mls fileReference="_102047_/l4/tarefas/ontology/index.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyIndexV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const tarefasOntologyIndex = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "tarefas",
  "businessDomain": "Internal task management for the Collab team: tasks grouped in lists, assigned to organization users, created and reviewed by a person, with checklists used as test scripts and a five-situation review flow.",
  "platformOntology": "/_102034_/l4/ontology/mdm.defs.ts",
  "moduleNamespace": {
    "key": "tarefas",
    "description": "Branch details.tarefas of the master records this module has a role on; only this module writes it."
  },
  "entities": [
    {
      "entityId": "Participante",
      "kind": "role",
      "subtype": "Person"
    },
    {
      "entityId": "Lista",
      "kind": "entity",
      "class": "supporting"
    },
    {
      "entityId": "Tarefa",
      "kind": "entity",
      "class": "core"
    },
    {
      "entityId": "ChecklistItem",
      "kind": "entity",
      "class": "supporting"
    }
  ],
  "relationships": [
    {
      "relationshipId": "tarefaLista",
      "from": "Tarefa",
      "to": "Lista",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Each task belongs to one list that groups it by project or area.",
      "field": "Tarefa.listaId"
    },
    {
      "relationshipId": "tarefaResponsavel",
      "from": "Tarefa",
      "to": "Participante",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "The one participant who accepts tasks and is responsible for the task, chosen by name.",
      "field": "Tarefa.responsavelId"
    },
    {
      "relationshipId": "tarefaCriador",
      "from": "Tarefa",
      "to": "Participante",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "The participant who created the task and reviews it; always a person.",
      "field": "Tarefa.criadorId"
    },
    {
      "relationshipId": "tarefaPai",
      "from": "Tarefa",
      "to": "Tarefa",
      "type": "manyToOne",
      "required": false,
      "mode": "fk",
      "description": "A subtask points at its parent task.",
      "field": "Tarefa.tarefaPaiId"
    },
    {
      "relationshipId": "checklistItemTarefa",
      "from": "ChecklistItem",
      "to": "Tarefa",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Each checklist item belongs to one task.",
      "field": "ChecklistItem.tarefaId"
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyIndexV3>;

export type TarefasOntologyIndexType = typeof tarefasOntologyIndex;

export default tarefasOntologyIndex;
