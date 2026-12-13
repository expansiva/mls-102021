/// <mls fileReference="_102047_/l4/tarefas/ontology/Participante.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const tarefasEntityParticipante = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "tarefas",
  "entityId": "Participante",
  "title": "Participant",
  "description": "An organization user who signs in, chosen by the manager from the platform user list to take part in the task module. The module namespace keeps only whether the user accepts tasks and whether they may create tasks (both default to yes until the manager changes them). Never registered by the module and no personal data is asked.",
  "displayField": "details.identification.name",
  "relationships": {
    "tarefasResponsavel": {
      "relationshipId": "tarefaResponsavel",
      "to": "Tarefa",
      "via": "Tarefa.responsavelId",
      "cardinality": "1:N",
      "title": "Tasks this participant is responsible for",
      "description": "Tasks where this participant is the one responsible person; only a participant who accepts tasks can be chosen.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "tarefasCriadas": {
      "relationshipId": "tarefaCriador",
      "to": "Tarefa",
      "via": "Tarefa.criadorId",
      "cardinality": "1:N",
      "title": "Tasks this participant created",
      "description": "Tasks created by this participant, who is the creator reviewing them.",
      "mode": "fk",
      "direction": "to"
    }
  },
  "capabilities": {
    "locate.users": "Lists the organization users who already have a platform login, filtered by name, so the manager can choose who takes part on the participants screen.",
    "read.byId": "Reads one participant or several at once by mdmId, to fill in the responsible person and the creator on task lists, the board and the task screen.",
    "locate.byName": "Finds participants whose name contains the typed text, for the manager's participant search and the follow-up filters by responsible person and creator.",
    "locate.byTag": "Finds every user carrying the tarefas.Participante role, to list the module's participants.",
    "edit.moduleNamespace": "The manager adds a user as a participant and sets the marks 'accepts tasks' and 'may create tasks' in details.tarefas, without touching any platform field.",
    "inactivate": "The manager takes a participant out of the module without deleting them; they can be reactivated later.",
    "listLinks": "Shows on the participants screen the tasks a participant is responsible for and the ones they created.",
    "statusHistory.read": "Shows the manager when a participant was activated or inactivated, and by whom.",
    "audit": "Tells who changed a participant's marks and when, through the platform audit.",
    "tarefas.listarResponsaveis": "Lists, in a visible list with a search by name, the active participants who accept tasks, so whoever creates or reassigns a task picks the responsible person by name and never by e-mail.",
    "tarefas.verificarPodeCriar": "Checks that the signed-in person is a participant who may create tasks before the create action is offered on my tasks."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-identity-never-in-namespace",
    "rule-document-shape-validated",
    "participanteMarcasPadraoSim",
    "participanteEscolhaNaoSobrescrita",
    "participanteEscolhidoNaoRegistrado",
    "responsavelDeveAceitarTarefas",
    "criarTarefaExigePodeCriar",
    "gestorVemDoAcessoPlataforma"
  ],
  "kind": "role",
  "subtype": "Person",
  "roleTag": "tarefas.Participante",
  "source": "/_102034_/l4/ontology/mdm.defs.ts",
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "indexed": true,
        "derived": true,
        "description": "mdmId; stable through promotion and merge."
      },
      "version": {
        "type": "integer",
        "required": true,
        "derived": true,
        "writePrecondition": true,
        "description": "Bumped by the engine on every write; optimistic concurrency."
      },
      "details": {
        "type": "object",
        "required": true,
        "description": "The organization user as the platform keeps it, plus what the task module knows about them.",
        "fields": {
          "identification": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "subtype": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "derived": true,
                "values": [
                  {
                    "value": "Person",
                    "title": "Person"
                  }
                ],
                "description": "Always a person: a participant is an organization user.",
                "title": "Subtype"
              },
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Name of the user, shown in the participant list and used to pick the responsible person by name, as one mentions someone in a conversation.",
                "title": "Name"
              },
              "status": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "derived": true,
                "values": [
                  {
                    "value": "Active",
                    "title": "Active"
                  },
                  {
                    "value": "Inactive",
                    "title": "Inactive"
                  },
                  {
                    "value": "Merged",
                    "title": "Merged"
                  },
                  {
                    "value": "Blocked",
                    "title": "Blocked"
                  }
                ],
                "title": "Status",
                "description": "Platform status of the user; only active users are offered as participants and responsible persons."
              },
              "tags": {
                "type": "string",
                "required": true,
                "collection": true,
                "derived": true,
                "description": "Carries tarefas.Participante once the manager chooses the user to take part.",
                "title": "Module roles"
              },
              "createdAt": {
                "type": "string",
                "required": true,
                "indexed": true,
                "derived": true,
                "title": "Created at",
                "description": "When the platform record was created."
              },
              "updatedAt": {
                "type": "string",
                "required": true,
                "indexed": true,
                "derived": true,
                "title": "Updated at",
                "description": "When the platform record last changed."
              }
            },
            "description": "Platform identification of the organization user, read to show and find participants."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "Platform base data; the task module uses none of it and asks for no personal data."
          },
          "person": {
            "type": "object",
            "owner": "platform",
            "fields": {},
            "description": "Platform person data; the task module uses none of it and asks for no personal data."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Fields promoted by the organization; read only."
          },
          "tarefas": {
            "type": "object",
            "owner": "module",
            "fields": {
              "aceitaTarefas": {
                "type": "boolean",
                "title": "Accepts tasks",
                "description": "Whether the user may be chosen as the responsible person of a task. While the manager has not set it, the user accepts tasks; a choice the manager made is never overwritten by the default."
              },
              "podeCriarTarefas": {
                "type": "boolean",
                "title": "May create tasks",
                "description": "Whether the user may create tasks. While the manager has not set it, the user may create tasks; a choice the manager made is never overwritten by the default. Being a manager comes from the platform access, not from this mark."
              }
            },
            "description": "What the task module knows about this user: whether they accept tasks and whether they may create tasks."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type TarefasEntityParticipanteType = typeof tarefasEntityParticipante;

export default tarefasEntityParticipante;
