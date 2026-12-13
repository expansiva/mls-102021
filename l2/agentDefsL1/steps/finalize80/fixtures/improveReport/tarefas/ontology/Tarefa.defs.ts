/// <mls fileReference="_102047_/l4/tarefas/ontology/Tarefa.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const tarefasEntityTarefa = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "tarefas",
  "entityId": "Tarefa",
  "title": "Task",
  "description": "A task with title, description, priority (low, medium, high), due date, list, labels, one responsible person, its creator (always a participant), an optional parent task, the last return reason and its situation (to do, in progress, in review, done, cancelled). Each task is one occurrence of the platform task process, with its own conversation in the cm; checklist counts (passed, failed, not tested) and who acts now are derived when read.",
  "displayField": "titulo",
  "relationships": {
    "lista": {
      "relationshipId": "tarefaLista",
      "to": "Lista",
      "via": "Tarefa.listaId",
      "cardinality": "N:1",
      "title": "List of the task",
      "mode": "fk",
      "required": true
    },
    "responsavel": {
      "relationshipId": "tarefaResponsavel",
      "to": "Participante",
      "via": "Tarefa.responsavelId",
      "cardinality": "N:1",
      "title": "Responsible person",
      "mode": "fk",
      "required": true
    },
    "criador": {
      "relationshipId": "tarefaCriador",
      "to": "Participante",
      "via": "Tarefa.criadorId",
      "cardinality": "N:1",
      "title": "Creator",
      "mode": "fk",
      "required": true
    },
    "tarefaPai": {
      "relationshipId": "tarefaPai",
      "to": "Tarefa",
      "via": "Tarefa.tarefaPaiId",
      "cardinality": "N:1",
      "title": "Parent task",
      "mode": "fk"
    },
    "itensChecklist": {
      "relationshipId": "checklistItemTarefa",
      "to": "ChecklistItem",
      "via": "ChecklistItem.tarefaId",
      "cardinality": "1:N",
      "title": "Checklist items",
      "mode": "fk",
      "direction": "to",
      "required": true
    }
  },
  "capabilities": {
    "read.byId": "Opens one task by its id from any list or notification, with its fields, situation, return reason and checklist counts; used by members, the manager and the task screen.",
    "locate.byColumn": "Lists tasks filtered by list, responsible person, creator, priority, due date and situation, paged; feeds my tasks, the follow-up list and the board by situation, and the 8:00 notice of tasks due today or late.",
    "locate.byText": "Finds tasks whose title contains the typed text, in the search box of my tasks and of the follow-up.",
    "count": "Counts the tasks a filter matches, for the column totals of the board by situation and the headers of my tasks.",
    "listByForeignKey": "Lists the subtasks of a parent task and the tasks of one list or one responsible person, shown on the task screen and in the follow-up.",
    "create": "Writes a new task in to do, by a member allowed to create tasks, who is its creator, with its responsible person chosen by name among users who accept tasks; when the platform assistant creates a task for someone, it is created in that person's name with that person as creator. The task may be created with its checklist items in the same action, each item starting as not tested.",
    "update": "Changes title, description, priority, due date, list and labels without touching the situation, by whoever sees the task; reassigns the responsible person only for the creator or the manager.",
    "transition": "Moves the task between to do, in progress, in review, done and cancelled through start, send to review, accept, return and cancel, each guarded by who may do it.",
    "transaction": "Writes the new task and its checklist items, each starting as not tested, all or nothing when a member creates a task with its test script in one action.",
    "read.mdmRecord": "Reads the names of the responsible person and the creator behind the task columns, hydrating a whole list at once for my tasks and the follow-up.",
    "tarefas.processoTarefa": "Runs each task as one occurrence of the platform task process with its own cm conversation: tells the responsible person on creation, tells whoever acts now at each change of situation and on reassignment.",
    "tarefas.avisoDiario": "Every day at 8:00 sends each responsible person their open tasks due today or late, one notice per person, where a notice not finished for one person neither starts another for that person nor blocks the others."
  },
  "rules": [
    "criadorPodeCriarTarefas",
    "responsavelAceitaTarefas",
    "criadorPessoaOuAgente",
    "somenteResponsavelExecuta",
    "somenteRevisorDecide",
    "devolucaoExigeMotivo",
    "edicaoNaoMudaSituacao",
    "reatribuicaoSoCriadorOuGestor",
    "cancelamentoSoCriadorOuGestor",
    "checklistSoEmAndamento",
    "avisoDiarioPorPessoa",
    "membroVeResponsavelOuCriadas",
    "contagemChecklist",
    "quemAgeAgoraCalculado",
    "tarefaVencidaOuHoje",
    "avisoAquemAgeAgora",
    "cincoSituacoes",
    "prioridadeValores",
    "assistenteCriaEmNomeDaPessoa",
    "tarefaCriadaComChecklist"
  ],
  "kind": "entity",
  "class": "core",
  "storage": {
    "target": "moduleDatabase",
    "table": "tarefas_tarefa",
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
      "titulo": {
        "type": "string",
        "required": true,
        "indexed": true,
        "title": "Title",
        "description": "Short title of the task, shown in every list and on the board, and searched by text.",
        "maxLength": 200
      },
      "status": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "aFazer",
            "title": "To do"
          },
          {
            "value": "emAndamento",
            "title": "In progress"
          },
          {
            "value": "emRevisao",
            "title": "In review"
          },
          {
            "value": "concluida",
            "title": "Done"
          },
          {
            "value": "cancelada",
            "title": "Cancelled"
          }
        ],
        "title": "Situation",
        "description": "Situation of the task; moved only by its transitions, never by editing the fields."
      },
      "prioridade": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "low",
            "title": "Low"
          },
          {
            "value": "medium",
            "title": "Medium"
          },
          {
            "value": "high",
            "title": "High"
          }
        ],
        "title": "Priority",
        "description": "Priority of the task, filtered and sorted in the follow-up."
      },
      "dataVencimento": {
        "type": "date",
        "required": true,
        "indexed": true,
        "title": "Due date",
        "description": "Day the task is due; filtered in the follow-up and read by the 8:00 daily notice of tasks due today or late."
      },
      "listaId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Lista"
        ],
        "title": "List",
        "description": "The list (project or area) that groups the task."
      },
      "responsavelId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "Participante"
        ],
        "title": "Responsible person",
        "description": "The one participant who accepts tasks and is responsible for this task, chosen by name; changed only by reassigning."
      },
      "criadorId": {
        "type": "record",
        "indexed": true,
        "to": [
          "Participante"
        ],
        "title": "Creator",
        "description": "The participant who created the task, always a person; when the platform assistant creates a task for someone, that person is the creator. The creator reviews the task.",
        "required": true
      },
      "tarefaPaiId": {
        "type": "record",
        "indexed": true,
        "to": [
          "Tarefa"
        ],
        "title": "Parent task",
        "description": "The parent task when this task is a subtask; the parent lists its subtasks through it."
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Task details",
        "description": "Everything else about the task.",
        "fields": {
          "descricao": {
            "type": "text",
            "title": "Description",
            "description": "Free description of what is to be done."
          },
          "etiquetas": {
            "type": "string",
            "collection": true,
            "title": "Labels",
            "description": "Free labels the creator or whoever sees the task puts on it.",
            "maxLength": 40
          },
          "motivoDevolucao": {
            "type": "text",
            "title": "Return reason",
            "description": "Reason given by the creator the last time the task was returned to in progress; the responsible person reads it to work on the task again."
          },
          "itensAprovados": {
            "type": "integer",
            "derived": true,
            "title": "Items passed",
            "description": "How many checklist items of this task are marked as passed."
          },
          "itensReprovados": {
            "type": "integer",
            "derived": true,
            "title": "Items failed",
            "description": "How many checklist items of this task are marked as failed."
          },
          "itensNaoTestados": {
            "type": "integer",
            "derived": true,
            "title": "Items not tested",
            "description": "How many checklist items of this task are still not tested."
          },
          "quemAgeAgora": {
            "type": "record",
            "derived": true,
            "title": "Who acts now",
            "description": "The person the task depends on now: the responsible person while it is to do or in progress; the creator while it is in review; nobody when done or cancelled."
          },
          "vencidaOuHoje": {
            "type": "boolean",
            "derived": true,
            "title": "Due today or late",
            "description": "Open (to do, in progress or in review) and with the due date today or before today."
          }
        }
      }
    }
  },
  "lifecycleStates": [
    {
      "state": "aFazer",
      "reachedBy": "actor"
    },
    {
      "state": "emAndamento",
      "reachedBy": "actor"
    },
    {
      "state": "emRevisao",
      "reachedBy": "actor"
    },
    {
      "state": "concluida",
      "reachedBy": "actor"
    },
    {
      "state": "cancelada",
      "reachedBy": "actor"
    }
  ],
  "transitions": [
    {
      "transitionId": "iniciar",
      "from": [
        "aFazer"
      ],
      "to": "emAndamento",
      "by": [
        "membroEquipe"
      ],
      "description": "The responsible person starts the task.",
      "payload": [],
      "ruleRefs": [
        "somenteResponsavelExecuta"
      ]
    },
    {
      "transitionId": "enviarRevisao",
      "from": [
        "emAndamento"
      ],
      "to": "emRevisao",
      "by": [
        "membroEquipe"
      ],
      "description": "The responsible person sends the task to review; the creator is told.",
      "payload": [],
      "ruleRefs": [
        "somenteResponsavelExecuta"
      ]
    },
    {
      "transitionId": "aceitar",
      "from": [
        "emRevisao"
      ],
      "to": "concluida",
      "by": [
        "membroEquipe",
        "gestor"
      ],
      "description": "The creator, reviewing the task in review, accepts it and it becomes done.",
      "payload": [],
      "ruleRefs": [
        "somenteRevisorDecide"
      ]
    },
    {
      "transitionId": "devolver",
      "from": [
        "emRevisao"
      ],
      "to": "emAndamento",
      "by": [
        "membroEquipe",
        "gestor"
      ],
      "description": "The creator, reviewing the task in review, returns it with the reason; it goes back to in progress and the responsible person is told.",
      "payload": [
        "details.motivoDevolucao"
      ],
      "ruleRefs": [
        "somenteRevisorDecide",
        "devolucaoExigeMotivo"
      ]
    },
    {
      "transitionId": "cancelar",
      "from": [
        "aFazer",
        "emAndamento",
        "emRevisao"
      ],
      "to": "cancelada",
      "by": [
        "membroEquipe",
        "gestor"
      ],
      "description": "The creator or the manager cancels the task and the responsible person is told.",
      "payload": [],
      "ruleRefs": [
        "cancelamentoSoCriadorOuGestor"
      ]
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type TarefasEntityTarefaType = typeof tarefasEntityTarefa;

export default tarefasEntityTarefa;
