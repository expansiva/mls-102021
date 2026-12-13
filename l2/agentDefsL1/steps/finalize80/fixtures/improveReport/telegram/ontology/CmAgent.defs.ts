/// <mls fileReference="_102047_/l4/telegram/ontology/CmAgent.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const telegramEntityCmAgent = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "telegram",
  "entityId": "CmAgent",
  "title": "cm agent",
  "description": "An AI agent of the organization held by the cm, chosen to answer the conversations of a bot. Read from the cm agent list; this module stores only its reference.",
  "displayField": "name",
  "relationships": {
    "bots": {
      "relationshipId": "botAgent",
      "to": "TelegramBot",
      "via": "TelegramBot.agentId",
      "cardinality": "1:N",
      "title": "Bots answered by this agent",
      "description": "The Telegram bots whose conversations this cm agent answers.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "audits": {
      "relationshipId": "auditAgent",
      "to": "MessageAudit",
      "via": "MessageAudit.agentId",
      "cardinality": "1:N",
      "title": "Audited messages answered by this agent",
      "description": "Audit records of messages that passed while this agent was answering.",
      "mode": "fk",
      "direction": "to"
    }
  },
  "capabilities": {},
  "rules": [],
  "kind": "external",
  "connectionId": "cm",
  "record": {
    "fields": {
      "agentId": {
        "type": "string",
        "required": true,
        "title": "Agent reference",
        "description": "The cm's reference for the agent. The bot and the audit keep it, and it is never shown on a screen."
      },
      "name": {
        "type": "string",
        "required": true,
        "title": "Agent name",
        "description": "The agent's name as the cm shows it. The admin sees it when choosing the agent that answers a bot's conversations."
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type TelegramEntityCmAgentType = typeof telegramEntityCmAgent;

export default telegramEntityCmAgent;
