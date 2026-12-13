/// <mls fileReference="_102047_/l4/telegram/ontology/TelegramConversation.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const telegramEntityTelegramConversation = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "telegram",
  "entityId": "TelegramConversation",
  "title": "Conversation",
  "description": "One Telegram chat (a person or a group) with one bot, created when its first message arrives. Keeps the name shown on Telegram, person or group, first and last message dates, situation (open or blocked), the cm room, and the identification told by the cm (empty means Anonymous). Keeps who blocked it, when and why.",
  "displayField": "telegramName",
  "relationships": {
    "bot": {
      "relationshipId": "conversationBot",
      "to": "TelegramBot",
      "via": "TelegramConversation.botId",
      "cardinality": "N:1",
      "title": "Bot of the conversation",
      "description": "Each conversation is a chat with exactly one bot, and messages to it are sent through that bot.",
      "mode": "fk",
      "required": true
    },
    "audits": {
      "relationshipId": "auditConversation",
      "to": "MessageAudit",
      "via": "MessageAudit.conversationId",
      "cardinality": "1:N",
      "title": "Audit records of the conversation",
      "description": "Every message that came in or went out and every refused attempt of this conversation.",
      "mode": "fk",
      "direction": "to"
    }
  },
  "capabilities": {
    "read.byId": "Opens one conversation by its id when the admin picks it in the list, and when the cm names the conversation reference to send a text.",
    "locate.byColumn": "Lists conversations filtered by bot, situation and person or group, ordered by last message date, for the admin's conversations screen.",
    "locate.byText": "Finds conversations whose name on Telegram or identification contains the typed text, for the admin's search box.",
    "count": "Counts the conversations matching the filter, shown on the conversations list header and on a bot's screen.",
    "listByForeignKey": "Lists the conversations of one bot, used when the admin changes the answering agent or deactivates the bot.",
    "create": "Creates the conversation when the first text message of a Telegram chat arrives to a bot, written by the inbound flow.",
    "update": "Updates the name on Telegram on each message, keeps the cm room the first time the cm answers, and applies or clears the identification told by the cm.",
    "transition": "Blocks and unblocks the conversation by the admin, and blocks it on the cm's request, keeping who, when and why.",
    "uniqueKey": "Refuses a second conversation for the same bot and Telegram chat, so a message delivered twice never creates two conversations.",
    "transaction": "Finds or creates the conversation and writes the audit record of the arriving message all or nothing.",
    "telegram.findOrCreateOnInbound": "Finds the conversation by bot and Telegram chat when Telegram delivers a message, creating it when absent, with no screen open.",
    "telegram.applyCmIdentity": "Applies or clears the identification the cm tells for the conversation, used only to show and audit.",
    "telegram.resolveSendTarget": "Resolves the bot and the Telegram chat of the conversation the cm names, so a text is sent to that chat and no other, refusing when there is no such conversation."
  },
  "rules": [
    "conversationUniquePerBotChat",
    "blockedConversationRefusesMessages",
    "inactiveBotRefusesMessages",
    "blockRequiresReason",
    "cmBlockUndoneOnlyByAdmin",
    "identificationNotUsedForDecisions",
    "showAnonymousWhenUnidentified",
    "sendOnlyToConversationChat",
    "noTechnicalIdsOnScreen",
    "adminOnlyScreens"
  ],
  "writer": "inbound",
  "kind": "entity",
  "class": "core",
  "storage": {
    "target": "moduleDatabase",
    "table": "telegram_telegramconversation",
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
      "botId": {
        "type": "record",
        "required": true,
        "indexed": true,
        "to": [
          "TelegramBot"
        ],
        "title": "Bot",
        "description": "The bot this Telegram chat talks with; every message to this conversation is sent through this bot."
      },
      "telegramChatId": {
        "type": "string",
        "required": true,
        "indexed": true,
        "title": "Telegram chat",
        "description": "The identifier of the chat on Telegram. Used only to find the conversation when a message arrives and to send to this chat and no other; never shown on screen.",
        "maxLength": 64
      },
      "telegramName": {
        "type": "string",
        "required": true,
        "indexed": true,
        "title": "Name on Telegram",
        "description": "The name of the person or the group as shown on Telegram, updated from the latest message: the title of the chat; without a title, the first and last name; without them, the user name; without any of them, the chat identifier as text. Used to search the conversations list.",
        "maxLength": 255
      },
      "chatKind": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "person",
            "title": "Person"
          },
          {
            "value": "group",
            "title": "Group"
          }
        ],
        "title": "Person or group",
        "description": "Whether this Telegram chat is with one person or with a group: a private chat is a person, any other chat is a group."
      },
      "status": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "open",
            "title": "Open"
          },
          {
            "value": "blocked",
            "title": "Blocked"
          }
        ],
        "title": "Situation",
        "description": "Open: messages flow. Blocked: nothing is delivered to the cm and nothing is sent to the chat."
      },
      "firstMessageAt": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "derived": true,
        "title": "First message",
        "description": "When the first message of this chat arrived, derived from its messages and never written by a process."
      },
      "lastMessageAt": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "derived": true,
        "title": "Last message",
        "description": "When the latest message came in or went out in this conversation, derived from its messages and never written by a process; the list is ordered by it."
      },
      "cmRoomId": {
        "type": "string",
        "indexed": true,
        "title": "cm room",
        "description": "The room of the cm that corresponds to this conversation, kept the first time the cm answers. The cm reference of each message is kept in its audit record, not here. Never shown on screen.",
        "maxLength": 128
      },
      "identificationName": {
        "type": "string",
        "indexed": true,
        "title": "Identification",
        "description": "The name to show told by the cm when it finds out who the person is; empty means the screen shows 'Anonymous'. Used to search the list.",
        "maxLength": 255
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Details",
        "description": "Everything else about the conversation.",
        "fields": {
          "identification": {
            "type": "object",
            "title": "Identification told by the cm",
            "description": "Who the person is, as told by the cm if and when it finds out; the cm can also clear it. Used only to show and to audit, never to decide anything.",
            "fields": {
              "kind": {
                "type": "enum",
                "required": true,
                "values": [
                  {
                    "value": "employee",
                    "title": "Employee"
                  },
                  {
                    "value": "externalCustomer",
                    "title": "External customer"
                  }
                ],
                "title": "Kind",
                "description": "Whether the cm identified an employee or an external customer."
              },
              "email": {
                "type": "string",
                "title": "E-mail",
                "description": "The e-mail of the employee, as told by the cm, when the person is an employee.",
                "maxLength": 320
              },
              "personMdmId": {
                "type": "uuid",
                "title": "Person record",
                "description": "The person's record in the platform, as told by the cm, when the person is an external customer."
              },
              "identifiedAt": {
                "type": "timestamp",
                "required": true,
                "title": "Identified at",
                "description": "When the cm told this identification."
              }
            }
          },
          "block": {
            "type": "object",
            "title": "Block",
            "description": "Who blocked the conversation, when and why; kept while the conversation is blocked and as the last block after it is reopened.",
            "fields": {
              "blockedBy": {
                "type": "enum",
                "required": true,
                "values": [
                  {
                    "value": "companyAdmin",
                    "title": "Company admin"
                  },
                  {
                    "value": "cm",
                    "title": "cm"
                  }
                ],
                "title": "Blocked by",
                "description": "Whether the company admin or the cm blocked the conversation. What the cm blocked only the admin can undo."
              },
              "blockedAt": {
                "type": "timestamp",
                "required": true,
                "title": "Blocked at",
                "description": "When the conversation was blocked."
              },
              "reason": {
                "type": "text",
                "required": true,
                "title": "Reason",
                "description": "Why the conversation was blocked, as given by the admin or by the cm.",
                "maxLength": 1000
              },
              "unblockedAt": {
                "type": "timestamp",
                "title": "Unblocked at",
                "description": "When the admin reopened the conversation after this block."
              }
            }
          },
          "isAnonymous": {
            "type": "boolean",
            "derived": true,
            "title": "Anonymous",
            "description": "True while the cm has not told who the person is, or after the cm cleared the identification."
          },
          "identificationShown": {
            "type": "string",
            "derived": true,
            "title": "Shown as",
            "description": "The name to show told by the cm, or 'Anonymous' when the conversation has no identification."
          },
          "canSend": {
            "type": "boolean",
            "derived": true,
            "title": "Messages flow",
            "description": "True when the conversation is open and its bot is active; otherwise nothing is delivered to the cm nor sent to the chat."
          }
        }
      }
    }
  },
  "uniqueKeys": [
    [
      "botId",
      "telegramChatId"
    ]
  ],
  "lifecycleStates": [
    {
      "state": "open",
      "reachedBy": "command"
    },
    {
      "state": "blocked",
      "reachedBy": "actor"
    }
  ],
  "initialState": "open",
  "transitions": [
    {
      "transitionId": "block",
      "from": [
        "open"
      ],
      "to": "blocked",
      "by": [
        "companyAdmin"
      ],
      "description": "The admin blocks the conversation, giving the reason; the record keeps that the admin blocked it and when.",
      "payload": [
        "details.block.reason"
      ],
      "ruleRefs": [
        "blockRequiresReason",
        "blockedConversationRefusesMessages"
      ]
    },
    {
      "transitionId": "unblock",
      "from": [
        "blocked"
      ],
      "to": "open",
      "by": [
        "companyAdmin"
      ],
      "description": "The admin reopens the conversation, including one blocked by the cm, so messages flow again.",
      "payload": [],
      "ruleRefs": [
        "cmBlockUndoneOnlyByAdmin"
      ]
    },
    {
      "transitionId": "blockByCm",
      "from": [
        "open"
      ],
      "to": "blocked",
      "by": [],
      "description": "In an extreme case the cm asks to block the conversation, giving the reason; the record keeps that the cm blocked it, when and why.",
      "payload": [
        "details.block.reason"
      ],
      "ruleRefs": [
        "blockRequiresReason",
        "blockedConversationRefusesMessages",
        "cmBlockUndoneOnlyByAdmin"
      ]
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type TelegramEntityTelegramConversationType = typeof telegramEntityTelegramConversation;

export default telegramEntityTelegramConversation;
