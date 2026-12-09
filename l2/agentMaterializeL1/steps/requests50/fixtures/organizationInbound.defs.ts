/// <mls fileReference="_102099_/l4/receiver/integration.defs.ts" enhancement="_blank"/>

export const receiverIntegration = {
  "inbound": [
    {
      "id": "produtoCriado",
      "kind": "event",
      "from": "organization",
      "event": "mdmCreated",
      "description": "Quando o catálogo da organização cria um produto, o módulo cria o registro de Produto correspondente.",
      "entityRefs": [],
      "entityEffects": [{ "entityId": "Produto", "effects": ["create"] }]
    }
  ]
} as const;
