/// <mls fileReference="_102047_/l4/manutencaoFrota/ontology/index.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyIndexV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const manutencaoFrotaOntologyIndex = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "manutencaoFrota",
  "businessDomain": "Manutenção preventiva e abastecimento da frota de veículos de uma transportadora",
  "platformOntology": "/_102034_/l4/ontology/mdm.defs.ts",
  "moduleNamespace": {
    "key": "manutencaoFrota",
    "description": "Branch details.manutencaoFrota of the master records this module has a role on; only this module writes it."
  },
  "entities": [
    {
      "entityId": "Motorista",
      "kind": "role",
      "subtype": "Person"
    },
    {
      "entityId": "Veiculo",
      "kind": "role",
      "subtype": "AssetVehicle"
    },
    {
      "entityId": "Abastecimento",
      "kind": "entity",
      "class": "event"
    },
    {
      "entityId": "PlanoManutencao",
      "kind": "entity",
      "class": "core"
    },
    {
      "entityId": "OrdemManutencao",
      "kind": "entity",
      "class": "event"
    }
  ],
  "relationships": [
    {
      "relationshipId": "motoristaVeiculos",
      "from": "Motorista",
      "to": "Veiculo",
      "type": "oneToMany",
      "required": false,
      "mode": "fk",
      "description": "Veículos atribuídos ao motorista; cada veículo aponta para o motorista responsável.",
      "field": "Veiculo.details.manutencaoFrota.motoristaId"
    },
    {
      "relationshipId": "veiculoAbastecimentos",
      "from": "Veiculo",
      "to": "Abastecimento",
      "type": "oneToMany",
      "required": true,
      "mode": "fk",
      "description": "Abastecimentos registrados para o veículo.",
      "field": "Abastecimento.veiculoId"
    },
    {
      "relationshipId": "veiculoPlanos",
      "from": "Veiculo",
      "to": "PlanoManutencao",
      "type": "oneToMany",
      "required": true,
      "mode": "fk",
      "description": "Planos de manutenção preventiva cadastrados para o veículo.",
      "field": "PlanoManutencao.veiculoId"
    },
    {
      "relationshipId": "veiculoOrdens",
      "from": "Veiculo",
      "to": "OrdemManutencao",
      "type": "oneToMany",
      "required": true,
      "mode": "fk",
      "description": "Ordens de manutenção abertas para o veículo.",
      "field": "OrdemManutencao.veiculoId"
    },
    {
      "relationshipId": "planoOrdens",
      "from": "PlanoManutencao",
      "to": "OrdemManutencao",
      "type": "oneToMany",
      "required": false,
      "mode": "fk",
      "description": "Ordens de manutenção preventiva abertas a partir do plano; ordens por defeito não apontam para plano.",
      "field": "OrdemManutencao.planoManutencaoId"
    }
  ]
} as const satisfies Ns5Readonly<Ns5OntologyIndexV3>;

export type ManutencaoFrotaOntologyIndexType = typeof manutencaoFrotaOntologyIndex;

export default manutencaoFrotaOntologyIndex;
