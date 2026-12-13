/// <mls fileReference="_102047_/l4/tarefas/ontology/ChecklistItem.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const tarefasEntityChecklistItem = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "tarefas",
  "entityId": "ChecklistItem",
  "title": "Checklist item",
  "description": "One step of the checklist of a task, with its text and a result (not tested, passed, failed) and a note; a new item is not tested, and the responsible person sets the result while the task is in progress.",
  "displayField": "texto",
  "relationships": {
    "tarefa": {
      "relationshipId": "checklistItemTarefa",
      "to": "Tarefa",
      "via": "ChecklistItem.tarefaId",
      "cardinality": "N:1",
      "title": "Task of the item",
      "description": "Each checklist item belongs to one task.",
      "mode": "fk",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Reads one checklist item by its id when the member opens it to mark its result and note.",
    "listByForeignKey": "Lists the checklist items of a task by its task key, so the task screen, the responsible person and the reviewer see the whole checklist.",
    "locate.byColumn": "Lists the items of a task filtered by result (for example only the failed ones) so the reviewer and the responsible person find what to fix.",
    "count": "Counts the items of a task by result, giving the task screen how many passed, failed and were not tested.",
    "create": "Writes a new checklist item, always as not tested, when the creator writes the steps of the test script on the task.",
    "update": "Changes the result and note of an item, done by the responsible person while the task is in progress, or the text of an item by whoever sees the task.",
    "delete": "Removes a checklist item that the creator wrote by mistake, from the task screen.",
    "transaction": "Writes the task and its first checklist items all or nothing when the member creates a task with its test script."
  },
  "rules": [
    "checklistItemStartsNotTested",
    "checklistResultOnlyInProgress",
    "checklistResultByResponsible"
  ],
  "kind": "entity",
  "class": "supporting",
  "storage": {
    "target": "moduleDatabase",
    "table": "tarefas_checklistitem",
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
      "tarefaId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Tarefa"
        ],
        "title": "Task",
        "description": "The task this checklist item belongs to; the task screen lists its items through this key."
      },
      "texto": {
        "type": "string",
        "required": true,
        "indexed": true,
        "title": "Text",
        "description": "The step of the test script or the item to check, as the creator of the task wrote it.",
        "maxLength": 500
      },
      "resultado": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "notTested",
            "title": "Not tested"
          },
          {
            "value": "passed",
            "title": "Passed"
          },
          {
            "value": "failed",
            "title": "Failed"
          }
        ],
        "title": "Result",
        "description": "Result of the item set by the responsible person while the task is in progress; a new item is not tested. Indexed so the task screen counts how many passed, failed and were not tested."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Details",
        "description": "Everything else about the checklist item.",
        "fields": {
          "nota": {
            "type": "text",
            "title": "Note",
            "description": "Note of the responsible person on the result of this item; the evidence itself is posted as messages in the conversation of the task.",
            "maxLength": 2000
          },
          "ordem": {
            "type": "integer",
            "title": "Order",
            "description": "Position of the step in the checklist, as the creator wrote the test script.",
            "min": 0
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type TarefasEntityChecklistItemType = typeof tarefasEntityChecklistItem;

export default tarefasEntityChecklistItem;
