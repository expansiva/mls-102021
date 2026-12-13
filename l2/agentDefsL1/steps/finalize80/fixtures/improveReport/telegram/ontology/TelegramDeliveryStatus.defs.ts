/// <mls fileReference="_102047_/l4/telegram/ontology/TelegramDeliveryStatus.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const telegramEntityTelegramDeliveryStatus = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "telegram",
  "entityId": "TelegramDeliveryStatus",
  "kind": "external",
  "title": "Telegram delivery status",
  "description": "A read-only entity of the Telegram connection. Telegram owns the delivery status. The company admin reads it on demand for the opened bot; the module does not store it or add it to TelegramBot. The screen sends only the opened bot’s reference, and the module reads the bot’s stored access key on the server to call Telegram.",
  "capabilities": {
  },
  "rules": [
    "deliveryStatusAdminOnly"
  ],
  "record": {
    "fields": {
      "deliveryAddressRegistered": {
        "type": "boolean",
        "required": true,
        "title": "Delivery address registered",
        "description": "Whether Telegram has a delivery address registered for the opened bot. The address itself is not displayed."
      },
      "waitingMessageCount": {
        "type": "integer",
        "required": true,
        "title": "Waiting messages",
        "description": "Number of messages Telegram reports waiting for delivery."
      },
      "lastDeliveryError": {
        "type": "object",
        "title": "Last delivery error",
        "description": "When present, the last delivery error is read live from Telegram and is never stored. The company admin sees the error text exactly as Telegram reports it: it is not cleaned, masked, shortened, or replaced.",
        "fields": {
          "message": {
            "type": "text",
            "required": true,
            "title": "Error"
          },
          "occurredAt": {
            "type": "timestamp",
            "required": true,
            "title": "Error date"
          }
        }
      }
    }
  },
  "connectionId": "telegram",
  "relationships": {},
  "displayField": "deliveryAddressRegistered"
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type TelegramEntityTelegramDeliveryStatusType = typeof telegramEntityTelegramDeliveryStatus;

export default telegramEntityTelegramDeliveryStatus;
