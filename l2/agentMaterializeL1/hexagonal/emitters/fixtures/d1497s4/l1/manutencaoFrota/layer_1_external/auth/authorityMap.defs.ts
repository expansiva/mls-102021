/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/auth/authorityMap.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "authorityMap",
  "artifactId": "authorityMap",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [],
  "data": {
    "mapId": "authorityMap",
    "entries": [
      {
        "grantId": "consultarVeiculosAtribuidos",
        "actorRef": "motorista"
      },
      {
        "grantId": "gerirCadastrosFrota",
        "actorRef": "gestor"
      },
      {
        "grantId": "gerirManutencao",
        "actorRef": "gestor"
      },
      {
        "grantId": "gestorEstatisticaAbastecimento",
        "actorRef": "gestor"
      },
      {
        "grantId": "registrarAbastecimento",
        "actorRef": "motorista"
      }
    ]
  }
} as const;

export default definition;
