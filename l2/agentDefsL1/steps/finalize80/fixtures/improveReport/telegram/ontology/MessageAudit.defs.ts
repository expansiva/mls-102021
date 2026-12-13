/// <mls fileReference="_102047_/l4/telegram/ontology/MessageAudit.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const telegramEntityMessageAudit = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "telegram",
  "entityId": "MessageAudit",
  "title": "Message audit record",
  "description": "One record per message that came in or went out and per refused attempt: when, bot, conversation, direction, author account and name, text, Telegram message identifier, answering agent, cm reference and result (delivered, refused or failed, with the reason). Only added, never changed, erased 90 days after written.",
  "displayField": "writtenAt",
  "relationships": {
    "bot": {
      "relationshipId": "auditBot",
      "to": "TelegramBot",
      "via": "MessageAudit.botId",
      "cardinality": "N:1",
      "title": "Bot of the message",
      "description": "The bot the audited message came in or went out through.",
      "mode": "fk",
      "required": true
    },
    "conversation": {
      "relationshipId": "auditConversation",
      "to": "TelegramConversation",
      "via": "MessageAudit.conversationId",
      "cardinality": "N:1",
      "title": "Conversation of the message",
      "mode": "fk",
      "required": "always, except when a send was refused because there is no conversation"
    },
    "agent": {
      "relationshipId": "auditAgent",
      "to": "CmAgent",
      "via": "MessageAudit.agentId",
      "cardinality": "N:1",
      "title": "Answering agent",
      "description": "The cm agent that was answering when the message passed.",
      "mode": "fk"
    }
  },
  "capabilities": {
    "read.byId": "Opens one audit record so the admin can read when it happened, which bot and conversation, the direction, the author, the text, the answering agent and the result with its reason. Used on the audit screen.",
    "locate.byColumn": "Lists audit records filtered by period, bot, conversation, direction and result, newest first and paged. Used on the admin's audit screen, and by the module to find a Telegram message or cm request it has already recorded.",
    "count": "Counts the audit records that match the admin's filters, such as the refused attempts of a paused bot. Shown in the audit list header.",
    "listByForeignKey": "Lists the audit records of one bot or one conversation. Used when the admin reviews a bot before pausing, resuming or deactivating it, or a conversation before blocking it.",
    "create": "Adds one record for each message that comes in or goes out and for each refused attempt. Written by the module when Telegram delivers a message or the cm asks for a send, with no screen open. Never written by a person.",
    "transaction": "Writes the new conversation and its first audit record together, so a message that comes in is either fully recorded or not recorded at all.",
    "telegram.dedupMessage": "Recognises a Telegram message or a cm send request that arrives a second time, by its Telegram identifier or its cm request reference, so it is recorded and delivered only once. On receive, the module looks for an incoming audit record of the same bot with the same Telegram message identifier, and treats the store refusing a duplicate unique key as the same message arriving again; in both cases the message is acknowledged and not delivered to the cm again. Done by the module on receive and on send.",
    "uniqueKey": "Refuses a second record of the same incoming Telegram message or the same cm send request, by bot, direction, identifier or reference, and written time."
  },
  "rules": [
    "auditAppendOnly",
    "auditRetention90Days",
    "auditAdminOnly",
    "inboundMessageOnce",
    "outboundRequestOnce",
    "refuseWhenBotNotActive",
    "refuseWhenConversationBlocked",
    "refuseNonText",
    "refuseSendWithoutConversation",
    "noTechnicalIdsOnScreen",
    "auditEveryMessage",
    "longTextSentInParts"
  ],
  "writer": "journey",
  "kind": "entity",
  "class": "event",
  "storage": {
    "target": "moduleDatabase",
    "table": "telegram_messageaudit",
    "kind": "timeSeries",
    "retentionDays": 90,
    "timeField": "writtenAt"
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
        "description": "The bot the message came in or went out through."
      },
      "conversationId": {
        "type": "record",
        "indexed": true,
        "to": [
          "TelegramConversation"
        ],
        "title": "Conversation",
        "description": "The Telegram chat of the message. Empty when a send was refused because the conversation does not exist."
      },
      "agentId": {
        "type": "record",
        "indexed": true,
        "to": [
          "CmAgent"
        ],
        "title": "Answering agent",
        "description": "The cm agent that was answering this bot's conversations when the message passed."
      },
      "direction": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "incoming",
            "title": "Incoming"
          },
          {
            "value": "outgoing",
            "title": "Outgoing"
          }
        ],
        "title": "Direction",
        "description": "Whether the message came in from Telegram or went out to Telegram."
      },
      "result": {
        "type": "enum",
        "required": true,
        "indexed": true,
        "values": [
          {
            "value": "delivered",
            "title": "Delivered"
          },
          {
            "value": "refused",
            "title": "Refused"
          },
          {
            "value": "failed",
            "title": "Failed"
          }
        ],
        "title": "Result",
        "description": "What happened to the message. The reason is kept in the details."
      },
      "telegramMessageId": {
        "type": "string",
        "indexed": true,
        "title": "Telegram message identifier",
        "description": "The identifier Telegram gave to the message. Used to find a message Telegram delivers twice, so that it is recorded and delivered only once. Never shown on screens.",
        "maxLength": 64
      },
      "cmRequestReference": {
        "type": "string",
        "indexed": true,
        "title": "cm send request reference",
        "description": "The reference of the cm's request to send a text. Used to find a request that arrives twice, so that it is sent only once. Never shown on screens.",
        "maxLength": 128
      },
      "details": {
        "type": "object",
        "required": true,
        "title": "Details",
        "description": "What was audited about the message.",
        "fields": {
          "author": {
            "type": "object",
            "title": "Author",
            "description": "Who wrote the message on Telegram, as Telegram reports it: the person reported as the sender, or the chat reported as the sender when there is no person. The account is that identifier and the name is the first and last name, then the user name, then the title. Empty when Telegram reports no author. For outgoing messages this is the bot.",
            "fields": {
              "telegramAccount": {
                "type": "string",
                "title": "Telegram account",
                "description": "The Telegram account of the author, as Telegram reports it.",
                "maxLength": 64
              },
              "name": {
                "type": "string",
                "title": "Author name",
                "description": "The name of the author as shown on Telegram.",
                "maxLength": 256
              }
            }
          },
          "text": {
            "type": "text",
            "title": "Text",
            "description": "The text that came in or went out. Empty when the message was not text and was refused."
          },
          "messageKind": {
            "type": "enum",
            "values": [
              {
                "value": "text",
                "title": "Text"
              },
              {
                "value": "other",
                "title": "Not text"
              }
            ],
            "title": "Message kind",
            "description": "Whether Telegram delivered text or something else. Anything that is not text is refused."
          },
          "cmReference": {
            "type": "object",
            "title": "cm reference",
            "description": "What the cm returned for this message. Empty when the cm returned nothing.",
            "fields": {
              "roomRef": {
                "type": "string",
                "title": "cm room",
                "description": "The cm room that matches the conversation.",
                "maxLength": 128
              },
              "messageRef": {
                "type": "string",
                "title": "cm message reference",
                "description": "The cm's reference for the message, kept here in the audit record and not on the conversation.",
                "maxLength": 128
              }
            }
          },
          "reason": {
            "type": "object",
            "title": "Reason",
            "description": "Why the message was refused or why it failed.",
            "fields": {
              "code": {
                "type": "enum",
                "values": [
                  {
                    "value": "botNotActive",
                    "title": "Bot not active"
                  },
                  {
                    "value": "conversationBlocked",
                    "title": "Conversation blocked"
                  },
                  {
                    "value": "notText",
                    "title": "Message is not text"
                  },
                  {
                    "value": "noConversation",
                    "title": "No conversation"
                  },
                  {
                    "value": "telegramError",
                    "title": "Telegram error"
                  },
                  {
                    "value": "cmError",
                    "title": "cm error"
                  }
                ],
                "title": "Reason",
                "description": "The kind of reason for the refusal or failure."
              },
              "message": {
                "type": "text",
                "title": "Reason details",
                "description": "The reason in words, as reported by the module, Telegram or the cm."
              }
            }
          },
          "parts": {
            "type": "object",
            "collection": true,
            "title": "Parts sent",
            "description": "When an outgoing text was too long for one Telegram message, the parts sent in order and the result of each.",
            "fields": {
              "sequence": {
                "type": "integer",
                "required": true,
                "title": "Part",
                "description": "The position of the part in the order it was sent.",
                "min": 1
              },
              "telegramMessageId": {
                "type": "string",
                "title": "Telegram message identifier",
                "description": "The identifier Telegram gave to this part.",
                "maxLength": 64
              },
              "result": {
                "type": "enum",
                "required": true,
                "values": [
                  {
                    "value": "delivered",
                    "title": "Delivered"
                  },
                  {
                    "value": "failed",
                    "title": "Failed"
                  }
                ],
                "title": "Result",
                "description": "Whether this part was sent."
              }
            }
          },
          "expiresOn": {
            "type": "date",
            "derived": true,
            "title": "Erased on",
            "description": "The day the record will be erased: 90 days after it was written."
          },
          "authorDisplay": {
            "type": "string",
            "derived": true,
            "title": "Author shown",
            "description": "The author name as shown on Telegram, or 'Anonymous' when Telegram reported no name."
          }
        }
      },
      "recordedAt": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "derived": true,
        "title": "Recorded at",
        "description": "When the module wrote the record. The system fills it when it writes the record."
      },
      "writtenAt": {
        "type": "timestamp",
        "required": true,
        "indexed": true,
        "title": "Written at",
        "description": "When the message was written: for an incoming message, the time Telegram reports; for an outgoing message, the time the cm reports with its send request; for a refused attempt, the time of the attempt. The audit is filtered and sorted by this time."
      }
    }
  },
  "uniqueKeys": [
    [
      "botId",
      "direction",
      "telegramMessageId",
      "writtenAt"
    ],
    [
      "botId",
      "direction",
      "cmRequestReference",
      "writtenAt"
    ]
  ]
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type TelegramEntityMessageAuditType = typeof telegramEntityMessageAudit;

export default telegramEntityMessageAudit;
