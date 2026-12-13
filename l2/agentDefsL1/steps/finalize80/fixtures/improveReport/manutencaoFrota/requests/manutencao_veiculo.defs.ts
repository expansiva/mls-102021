/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/requests/manutencao_veiculo.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "requestService",
  "artifactId": "manutencao_veiculo",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/createOrdemManutencao.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/createPlanoManutencao.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listAbastecimento.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listOrdemManutencao.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listPlanoManutencao.defs.ts",
    "_102047_/l1/manutencaoFrota/layer_2_application/usecases/listVeiculo.defs.ts"
  ],
  "data": {
    "pageId": "manutencao_veiculo",
    "requests": [
      {
        "route": "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo",
        "kind": "qry",
        "uses": [
          "listPlanoManutencao",
          "listOrdemManutencao",
          "listAbastecimento"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "list",
            "path": "planos",
            "entity": "PlanoManutencao",
            "items": "",
            "fields": [
              {
                "field": "id",
                "path": "id"
              },
              {
                "field": "veiculoId",
                "path": "veiculoId"
              },
              {
                "field": "details.periodicidade.tipo",
                "path": "details.periodicidade.tipo"
              },
              {
                "field": "details.periodicidade.intervalo",
                "path": "details.periodicidade.intervalo"
              }
            ]
          },
          {
            "kind": "list",
            "path": "ordens",
            "entity": "OrdemManutencao",
            "items": "",
            "fields": [
              {
                "field": "id",
                "path": "id"
              },
              {
                "field": "veiculoId",
                "path": "veiculoId"
              },
              {
                "field": "planoManutencaoId",
                "path": "planoManutencaoId"
              },
              {
                "field": "motivo",
                "path": "motivo"
              },
              {
                "field": "dataEntrada",
                "path": "dataEntrada"
              },
              {
                "field": "dataSaida",
                "path": "dataSaida"
              },
              {
                "field": "details.oficina",
                "path": "details.oficina"
              },
              {
                "field": "details.descricao",
                "path": "details.descricao"
              },
              {
                "field": "details.custo",
                "path": "details.custo"
              }
            ]
          },
          {
            "kind": "unresolved",
            "path": "id",
            "reason": "Output id is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "plate",
            "reason": "Output plate is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "model",
            "reason": "Output model is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "year",
            "reason": "Output year is a value (number), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "quilometragemAtual",
            "reason": "Output quilometragemAtual is a value (number), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "avisoPreventiva",
            "reason": "Output avisoPreventiva is a value (boolean), not an interface; no entity owns it."
          }
        ],
        "params": [],
        "rules": [
          "quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
          "veiculoAlemKmProximaPreventiva"
        ],
        "doc": {
          "raw": "Finalidade: Carrega a ficha de manutenção do veículo selecionado para o gestor conferir a identificação, a quilometragem atual, os planos e as ordens, com o aviso de preventiva já calculado.\nEntrada: veiculoId: o veículo cuja ficha será carregada, vindo da seleção na frota ou do aviso de preventiva.\nProcessamento: Lê o veículo pelo id. Calcula a quilometragem atual como a quilometragem do painel do abastecimento mais recente do veículo (quilometragemAtualIgualKmPainelAbastecimentoMaisRecente). Lista os planos e as ordens vinculados ao veículo. Calcula avisoPreventiva comparando a quilometragem atual com o km previsto nos planos por quilometragem (veiculoAlemKmProximaPreventiva).\nSaída: A ficha do veículo com plate, model, year, quilometragem atual, planos, ordens e o indicador de aviso de preventiva.",
          "purpose": "Carrega a ficha de manutenção do veículo selecionado para o gestor conferir a identificação, a quilometragem atual, os planos e as ordens, com o aviso de preventiva já calculado.",
          "input": "veiculoId: o veículo cuja ficha será carregada, vindo da seleção na frota ou do aviso de preventiva.",
          "processing": "Lê o veículo pelo id. Calcula a quilometragem atual como a quilometragem do painel do abastecimento mais recente do veículo (quilometragemAtualIgualKmPainelAbastecimentoMaisRecente). Lista os planos e as ordens vinculados ao veículo. Calcula avisoPreventiva comparando a quilometragem atual com o km previsto nos planos por quilometragem (veiculoAlemKmProximaPreventiva).",
          "output": "A ficha do veículo com plate, model, year, quilometragem atual, planos, ordens e o indicador de aviso de preventiva."
        }
      },
      {
        "route": "manutencaoFrota.manutencao_veiculo.cadastrarPlano",
        "kind": "cmd",
        "uses": [
          "createPlanoManutencao"
        ],
        "transaction": "single",
        "output": [
          {
            "kind": "unresolved",
            "path": "id",
            "reason": "Output id is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "veiculoId",
            "reason": "Output veiculoId is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "tipo",
            "reason": "Output tipo is a value ('km' | 'months'), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "intervalo",
            "reason": "Output intervalo is a value (number), not an interface; no entity owns it."
          }
        ],
        "params": [],
        "rules": [
          "planoPreventivaPeriodicidadePorKmOuMeses"
        ],
        "doc": {
          "raw": "Finalidade: Cadastra o plano de manutenção preventiva do veículo com periodicidade por quilometragem ou por tempo.\nEntrada: veiculoId: o veículo para o qual o plano será cadastrado; details.periodicidade.tipo: ’km’ para quilometragem ou ’months’ para tempo; details.periodicidade.intervalo: o valor N na unidade correspondente ao details.periodicidade.tipo.\nProcessamento: Cria o plano e valida planoPreventivaPeriodicidadePorKmOuMeses: a periodicidade é contada por quilometragem ou por tempo, com o intervalo na unidade correspondente.\nSaída: O plano criado, com id, veículo, tipo de periodicidade e intervalo.",
          "purpose": "Cadastra o plano de manutenção preventiva do veículo com periodicidade por quilometragem ou por tempo.",
          "input": "veiculoId: o veículo para o qual o plano será cadastrado; details.periodicidade.tipo: ’km’ para quilometragem ou ’months’ para tempo; details.periodicidade.intervalo: o valor N na unidade correspondente ao details.periodicidade.tipo.",
          "processing": "Cria o plano e valida planoPreventivaPeriodicidadePorKmOuMeses: a periodicidade é contada por quilometragem ou por tempo, com o intervalo na unidade correspondente.",
          "output": "O plano criado, com id, veículo, tipo de periodicidade e intervalo."
        }
      },
      {
        "route": "manutencaoFrota.manutencao_veiculo.abrirOrdem",
        "kind": "cmd",
        "uses": [
          "createOrdemManutencao"
        ],
        "transaction": "single",
        "output": [
          {
            "kind": "unresolved",
            "path": "id",
            "reason": "Output id is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "veiculoId",
            "reason": "Output veiculoId is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "planoManutencaoId",
            "reason": "Output planoManutencaoId is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "motivo",
            "reason": "Output motivo is a value ('preventivaVencida' | 'defeito'), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "dataEntrada",
            "reason": "Output dataEntrada is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "dataSaida",
            "reason": "Output dataSaida is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "oficina",
            "reason": "Output oficina is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "descricao",
            "reason": "Output descricao is a value (string), not an interface; no entity owns it."
          },
          {
            "kind": "unresolved",
            "path": "custo",
            "reason": "Output custo is a value (Money), not an interface; no entity owns it."
          }
        ],
        "params": [
          {
            "name": "planoManutencaoId",
            "target": "",
            "optional": true
          },
          {
            "name": "dataSaida",
            "target": "",
            "optional": true
          }
        ],
        "rules": [
          "dataSaidaAposDataEntrada",
          "motivoCoerenteComPlano"
        ],
        "doc": {
          "raw": "Finalidade: Abre uma ordem de manutenção para o veículo, por preventiva vencida ou por defeito, com oficina, descrição, custo e datas.\nEntrada: veiculoId: o veículo da ordem; planoManutencaoId: o plano vencido, obrigatório quando o motivo é preventiva vencida e ausente quando é defeito; motivo: ’preventivaVencida’ ou ’defeito’; dataEntrada: data de entrada na details.oficina; dataSaida: data de saída, quando já conhecida; details.oficina, details.descricao e details.custo: dados do serviço.\nProcessamento: Cria a ordem e valida dataSaidaAposDataEntrada (a data de saída, quando informada, deve ser posterior à data de entrada) e motivoCoerenteComPlano (preventiva vencida referencia o plano vencido e defeito não referencia plano).\nSaída: A ordem criada, com id, veículo, plano quando aplicável, motivo, datas, oficina, descrição e custo.",
          "purpose": "Abre uma ordem de manutenção para o veículo, por preventiva vencida ou por defeito, com oficina, descrição, custo e datas.",
          "input": "veiculoId: o veículo da ordem; planoManutencaoId: o plano vencido, obrigatório quando o motivo é preventiva vencida e ausente quando é defeito; motivo: ’preventivaVencida’ ou ’defeito’; dataEntrada: data de entrada na details.oficina; dataSaida: data de saída, quando já conhecida; details.oficina, details.descricao e details.custo: dados do serviço.",
          "processing": "Cria a ordem e valida dataSaidaAposDataEntrada (a data de saída, quando informada, deve ser posterior à data de entrada) e motivoCoerenteComPlano (preventiva vencida referencia o plano vencido e defeito não referencia plano).",
          "output": "A ordem criada, com id, veículo, plano quando aplicável, motivo, datas, oficina, descrição e custo."
        }
      },
      {
        "route": "manutencaoFrota.manutencao_veiculo.listVeiculo",
        "kind": "qry",
        "uses": [
          "listVeiculo",
          "listAbastecimento"
        ],
        "transaction": "none",
        "output": [
          {
            "kind": "list",
            "path": "options",
            "entity": "Veiculo",
            "items": "",
            "fields": [
              {
                "field": "id",
                "path": "id"
              },
              {
                "field": "details.identification.name",
                "path": "details.identification.name"
              }
            ]
          }
        ],
        "params": [],
        "rules": [],
        "doc": {
          "raw": "Finalidade: Lists Veiculo so the form can choose one.\nEntrada: None.\nProcessamento: Reads Veiculo the page actors can see.\nSaída: Options with the id and the display field of Veiculo.",
          "purpose": "Lists Veiculo so the form can choose one.",
          "input": "None.",
          "processing": "Reads Veiculo the page actors can see.",
          "output": "Options with the id and the display field of Veiculo."
        }
      }
    ]
  }
} as const;

export default definition;
