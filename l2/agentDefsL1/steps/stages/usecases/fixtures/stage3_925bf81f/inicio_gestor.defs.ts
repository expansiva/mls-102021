/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/inicio_gestor.defs.ts" enhancement="_blank"/>

export const definition = {
  "artifactType": "l1Endpoint",
  "schemaVersion": "2026-12-15-d1v3",
  "generatedBy": "agentDefsL1",
  "page": "inicio_gestor",
  "contract": "_102047_/l2/manutencaoFrota/web/contracts/inicio_gestor.defs.ts",
  "routes": [
    {
      "route": "manutencaoFrota.inicio_gestor.resumoFrota",
      "kind": "qry",
      "status": "needs",
      "actors": [
        "gestor"
      ],
      "needs": [
        {
          "candidateRules": [
            "motoristaVeApenasVeiculosAtribuidos",
            "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
            "veiculoAlemKmProximaPreventiva"
          ],
          "entity": "Veiculo",
          "filters": [],
          "interpretations": [
            {
              "basedOn": [
                "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
                "Abastecimento.data",
                "Abastecimento.version"
              ],
              "cause": "ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
              "reading": "The most recent Abastecimento is the one with the greatest data; when two share the same data, the one with the greatest version wins."
            }
          ],
          "mustCall": [],
          "needId": "inicio_gestor.resumoFrota#list:Veiculo",
          "paging": null,
          "params": [],
          "purpose": "Lists every vehicle in the organization with its name and current mileage for the fleet summary.",
          "refusals": {
            "conflict": 409,
            "forbidden": 403,
            "notFound": 404,
            "ruleViolation": 422,
            "unavailable": 501
          },
          "rules": [
            "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
          ],
          "slice": "list",
          "wants": [
            "veiculos[].id",
            "veiculos[].details.manutencaoFrota.quilometragemAtual",
            "veiculos[].details.identification.name"
          ],
          "writes": false
        },
        {
          "candidateRules": [
            "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente"
          ],
          "computed": [
            {
              "from": [
                "motoristas[].id"
              ],
              "how": "Reads the driver's platform login e-mail from the MDM identity getLoginEmail using the driver's id.",
              "leaf": "motoristas[].details.manutencaoFrota.loginEmail",
              "rules": []
            }
          ],
          "entity": "Motorista",
          "filters": [],
          "interpretations": [],
          "mustCall": [],
          "needId": "inicio_gestor.resumoFrota#list:Motorista",
          "paging": null,
          "params": [],
          "purpose": "Lists every driver with their name and platform login e-mail for the fleet summary.",
          "refusals": {
            "conflict": 409,
            "forbidden": 403,
            "notFound": 404,
            "ruleViolation": 422,
            "unavailable": 501
          },
          "rules": [],
          "slice": "list",
          "wants": [
            "motoristas[].id",
            "motoristas[].details.manutencaoFrota.loginEmail",
            "motoristas[].details.identification.name"
          ],
          "writes": false
        }
      ],
      "calls": [],
      "authority": [],
      "gaps": []
    }
  ]
} as const;
