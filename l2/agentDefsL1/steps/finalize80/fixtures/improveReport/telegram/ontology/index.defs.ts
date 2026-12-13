/// <mls fileReference="_102047_/l4/telegram/ontology/index.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyIndexV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const telegramOntologyIndex = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "telegram",
  "businessDomain": "Telegram channel of the company: carries text messages between people on Telegram and the cm (collab-messages) agents, and audits everything that passed.",
  "platformOntology": "/_102034_/l4/ontology/mdm.defs.ts",
  "moduleNamespace": {
    "key": "telegram",
    "description": "Branch details.telegram of the master records this module has a role on; only this module writes it."
  },
  "entities": [
    {
      "entityId": "TelegramBot",
      "kind": "entity",
      "class": "core"
    },
    {
      "entityId": "TelegramConversation",
      "kind": "entity",
      "class": "core"
    },
    {
      "entityId": "MessageAudit",
      "kind": "entity",
      "class": "event"
    },
    {
      "entityId": "CmAgent",
      "kind": "external"
    },
    {
      "entityId": "TelegramDeliveryStatus",
      "kind": "external"
    }
  ],
  "relationships": [
    {
      "relationshipId": "conversationBot",
      "from": "TelegramConversation",
      "to": "TelegramBot",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "Each conversation is a Telegram chat with exactly one bot, and messages to it are sent through that bot.",
      "field": "TelegramConversation.botId"
    },
    {
      "relationshipId": "botAgent",
      "from": "TelegramBot",
      "to": "CmAgent",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "The cm agent that answers the conversations of the bot.",
      "field": "TelegramBot.agentId"
    },
    {
      "relationshipId": "auditBot",
      "from": "MessageAudit",
      "to": "TelegramBot",
      "type": "manyToOne",
      "required": true,
      "mode": "fk",
      "description": "The bot through which the audited message came in or went out.",
      "field": "MessageAudit.botId"
    },
    {
      "relationshipId": "auditConversation",
      "from": "MessageAudit",
      "to": "TelegramConversation",
      "type": "manyToOne",
      "required": false,
      "mode": "fk",
      "description": "The conversation of the audited message; empty when a send was refused because there is no conversation.",
      "field": "MessageAudit.conversationId"
    },
    {
      "relationshipId": "auditAgent",
      "from": "MessageAudit",
      "to": "CmAgent",
      "type": "manyToOne",
      "required": false,
      "mode": "fk",
      "description": "The cm agent that was answering when the message passed.",
      "field": "MessageAudit.agentId"
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyIndexV3>;

export type TelegramOntologyIndexType = typeof telegramOntologyIndex;

export default telegramOntologyIndex;
