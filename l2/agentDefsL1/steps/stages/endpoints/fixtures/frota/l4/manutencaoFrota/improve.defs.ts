/// <mls fileReference="_102047_/l4/manutencaoFrota/improve.defs.ts" enhancement="_blank"/>

import type { ImproveArtifact } from '/_102035_/l2/solution/improve/types.js';
import type { Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const improve = {
  "schemaVersion": "2026-12-10-improve-artifact-v1",
  "moduleName": "manutencaoFrota",
  "reports": [
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-1",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-1",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/1",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Incluir em PlanoManutencao.details os campos ultimaPreventivaKm e ultimaPreventivaData, informados no cadastro, e os derivados kmProximaPreventiva e dataProximaPreventiva, calculados a partir da periodicidade. Incluir também a regra de que, quando uma OrdemManutencao com motivo preventivaVencida recebe dataSaida, o plano referenciado em planoManutencaoId passa a ter como última preventiva essa data e o km da ordem. Assim a regra veiculoAlemKmProximaPreventiva passa a comparar a quilometragemAtual com kmProximaPreventiva."
        }
      ],
      "title": "Base da última preventiva e próximo vencimento no plano",
      "motivation": "O aviso de preventiva passa a ter um km e uma data previstos para comparar, sem os quais ele não funciona.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-2",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-2",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/2",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Incluir em PlanoManutencao o campo derivado e indexado situacao (emDia, proxima, vencida), que considera o km e a data, além de uma margem de antecedência. A jornada tratarAvisoPreventiva passa a começar por locate:PlanoManutencao: filtrado por situacao, antes de inspect:Veiculo:."
        }
      ],
      "title": "Situação do plano e lista de preventivas vencidas",
      "motivation": "O gestor vê de uma só vez quais veículos estão com a preventiva vencida ou perto de vencer, sem precisar abrir veículo por veículo.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-3",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-3",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/3",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Criar a jornada concluirOrdemManutencao para o gestor, com os passos locate:OrdemManutencao:, inspect:OrdemManutencao: e act:OrdemManutencao:update, em que ele informa dataSaida e custo."
        }
      ],
      "title": "Jornada para concluir a ordem de manutenção",
      "motivation": "O gestor registra a saída da oficina e o custo final, e com isso o plano preventivo é reiniciado.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-4",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-4",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/4",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Incluir em OrdemManutencao.details o campo kmEntrada (inteiro, mínimo 0), preenchido de início com a quilometragemAtual do veículo. Incluir a regra de que kmEntrada não pode ser menor que o km do último abastecimento anterior à dataEntrada."
        }
      ],
      "title": "KM de entrada na ordem de manutenção",
      "motivation": "Fica registrado em que quilometragem o serviço foi feito, e esse valor é a base para reiniciar o plano por km.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-5",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-5",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/5",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Incluir para o gestor um grant sobre Abastecimento com dataScope organization e disclosure fullRecord, com leitura e correção, no lugar de ter apenas gestorEstatisticaAbastecimento como aggregateOnly. Acrescentar a capacidade update em Abastecimento."
        }
      ],
      "title": "Gestor consulta e corrige abastecimentos",
      "motivation": "O gestor confere o histórico de abastecimentos de cada veículo e corrige lançamentos errados de km do painel.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-6",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-6",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/6",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Incluir a regra abastecimentoDataNaoFutura: Abastecimento.data não pode ser posterior à data atual."
        }
      ],
      "title": "Data do abastecimento não pode ser futura",
      "motivation": "Evita lançamentos com data errada, que distorcem qual abastecimento é o mais recente e, com isso, a quilometragem atual.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-7",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-7",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/7",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Criar a entidade RelatoDefeito (veiculoId, data, descricao, situacao), com um grant para o motorista restrito aos veículos atribuídos a ele e a jornada relatarDefeito. Incluir também o campo opcional relatoDefeitoId em OrdemManutencao."
        }
      ],
      "title": "Motorista relata defeito",
      "motivation": "O gestor fica sabendo do defeito logo que ele acontece e pode abrir a ordem a partir do relato.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-8",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-8",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/8",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Incluir em OrdemManutencao o campo situacao (aberta, concluida, cancelada) e o campo motivoCancelamento. Incluir a regra de que uma ordem concluída ou cancelada não pode mais ser alterada."
        }
      ],
      "title": "Cancelamento e bloqueio da ordem concluída",
      "motivation": "O histórico de manutenção fica confiável, porque uma ordem concluída não muda depois e uma ordem cancelada mostra o motivo.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-9",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-9",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/9",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Incluir em Abastecimento.details o campo derivado kmPorLitro, calculado em relação ao abastecimento anterior do mesmo veículo. Incluir também uma agregação de custo por km do Veiculo, somando abastecimentos e ordens."
        }
      ],
      "title": "Consumo e custo por km",
      "motivation": "O gestor identifica os veículos com consumo ou custo fora do padrão.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131544281001:observation-10",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131544281001",
      "cause": "observation-10",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131544281001/10",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
          ],
          "proposedChange": "Incluir uma entrada inbound para leituras de odômetro e transações de cartão combustível que crie registros de Abastecimento. Fica adiada, porque o pedido prevê o lançamento manual feito pelo motorista."
        }
      ],
      "title": "Integração com telemetria e cartão combustível",
      "motivation": "A quilometragem e os abastecimentos chegariam automaticamente, sem digitação.",
      "firstSeenAt": "20261213154428.1000",
      "lastSeenAt": "20261213154428.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131544281001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-1",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-1",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/1",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Incluir em PlanoManutencao.details os campos ultimaPreventivaKm e ultimaPreventivaData, informados no cadastro, e os campos derivados kmProximaPreventiva e dataProximaPreventiva, calculados a partir de periodicidade.tipo e periodicidade.intervalo. A regra veiculoAlemKmProximaPreventiva passa a comparar Veiculo.details.manutencaoFrota.quilometragemAtual com kmProximaPreventiva."
        }
      ],
      "title": "Última preventiva e próximo vencimento no plano",
      "motivation": "O aviso de preventiva passa a ter um km e uma data previstos para comparar com a quilometragem atual e com a data de hoje.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-2",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-2",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/2",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Criar a jornada concluirOrdemManutencao do gestor, com os passos locate:OrdemManutencao:, inspect:OrdemManutencao: e act:OrdemManutencao:update, em que ele informa dataSaida e custo. Incluir a regra de que, quando uma OrdemManutencao com motivo preventivaVencida recebe dataSaida, o PlanoManutencao indicado em planoManutencaoId passa a ter ultimaPreventivaData e ultimaPreventivaKm iguais aos dessa ordem."
        }
      ],
      "title": "Concluir a ordem e reiniciar o plano",
      "motivation": "O gestor registra a saída da oficina e o custo final, e o plano preventivo volta a contar a partir desse serviço.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-3",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-3",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/3",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Incluir em PlanoManutencao o campo derivado e indexado situacao (emDia, proxima, vencida), que considera o km e a data, com uma margem de antecedência. A jornada tratarAvisoPreventiva passa a começar com locate:PlanoManutencao: filtrado por situacao."
        }
      ],
      "title": "Situação do plano e lista de preventivas vencidas",
      "motivation": "O gestor vê de uma vez quais veículos estão com a preventiva vencida ou perto de vencer.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-4",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-4",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/4",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Incluir em OrdemManutencao.details o campo kmEntrada (inteiro, mínimo 0), que começa preenchido com a quilometragemAtual do veículo, e a regra de que kmEntrada não pode ser menor que o kmPainel do último Abastecimento anterior a dataEntrada."
        }
      ],
      "title": "KM de entrada na ordem de manutenção",
      "motivation": "Fica registrado em que quilometragem o serviço foi feito, e esse valor serve de base para reiniciar o plano por km.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-5",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-5",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/5",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Incluir para o gestor um grant sobre Abastecimento com dataScope organization e disclosure fullRecord, no lugar de ter só o grant gestorEstatisticaAbastecimento com aggregateOnly, e acrescentar a capacidade update em Abastecimento."
        }
      ],
      "title": "Gestor consulta e corrige abastecimentos",
      "motivation": "O gestor confere o histórico de abastecimentos de cada veículo e corrige um km do painel lançado errado.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-6",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-6",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/6",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Incluir em OrdemManutencao o campo indexado situacao (aberta, concluida, cancelada) e o campo motivoCancelamento, com a regra de que uma ordem concluída ou cancelada não pode mais ser alterada."
        }
      ],
      "title": "Situação e cancelamento da ordem",
      "motivation": "O histórico de manutenção fica confiável: uma ordem concluída não muda depois, e uma ordem cancelada mostra o motivo.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-7",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-7",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/7",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Incluir a regra abastecimentoDataNaoFutura: Abastecimento.data não pode ser posterior à data atual."
        }
      ],
      "title": "Data do abastecimento não pode ser futura",
      "motivation": "Evita datas erradas que mudariam qual abastecimento conta como o mais recente.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-8",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-8",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/8",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Criar a entidade RelatoDefeito (veiculoId, data, descricao, situacao), com um grant para o motorista limitado aos veículos atribuídos a ele, a jornada relatarDefeito e o campo opcional relatoDefeitoId em OrdemManutencao."
        }
      ],
      "title": "Motorista relata defeito",
      "motivation": "O gestor fica sabendo do defeito logo que ele aparece e abre a ordem a partir do relato.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-9",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-9",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/9",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Incluir em Abastecimento.details o campo derivado kmPorLitro, calculado em relação ao abastecimento anterior do mesmo veículo, e uma agregação de custo por km do Veiculo que some abastecimentos e ordens."
        }
      ],
      "title": "Consumo e custo por km",
      "motivation": "O gestor identifica os veículos com consumo ou custo fora do padrão.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612131945081001:observation-10",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612131945081001",
      "cause": "observation-10",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612131945081001/10",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
          ],
          "proposedChange": "Incluir uma entrada inbound para leituras de odômetro e transações de cartão combustível que crie registros de Abastecimento. Fica adiada, porque o pedido prevê o lançamento manual feito pelo motorista."
        }
      ],
      "title": "Integração com telemetria e cartão combustível",
      "motivation": "A quilometragem e os abastecimentos chegariam sozinhos, sem digitação.",
      "firstSeenAt": "20261213194508.1000",
      "lastSeenAt": "20261213194508.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612131945081001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-1",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-1",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/1",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Em PlanoManutencao, registre o serviço e a data e o km de referência (última execução ou início do ciclo), derive os limites aplicáveis e marque o plano como vencido ao atingir qualquer limite configurado. Na regra veiculoAlemKmProximaPreventiva, reavalie o plano ao mudar a quilometragem e na virada da data, emita um aviso por ciclo ao ultrapassar o limite e use tratarAvisoPreventiva para abrir a ordem vinculada ao plano."
        }
      ],
      "title": "Calcular o vencimento e emitir o aviso de preventiva",
      "motivation": "Recebe um aviso acionável que identifica o veículo, o serviço e o limite ultrapassado.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-2",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-2",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/2",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Adicione à OrdemManutencao os estados aberta, em andamento, concluída e cancelada, exigindo data de saída, custo final e km do serviço na conclusão e motivo no cancelamento; permita entrada e saída no mesmo dia. Na jornada concluirOrdemManutencao, atualize a referência do PlanoManutencao junto com a conclusão da preventiva vinculada, sem reiniciar o ciclo em cancelamentos nem permitir duas ordens abertas para o mesmo ciclo."
        }
      ],
      "title": "Concluir a ordem e reiniciar a preventiva",
      "motivation": "Fecha o serviço com os dados reais e inicia o próximo ciclo sem perder o histórico.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-3",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-3",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/3",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Substitua quilometragemAtualIgualKmPainelAbastecimentoMaisRecente por uma regra que derive Veiculo.details.manutencaoFrota.quilometragemAtual da leitura válida mais recente por data e hora da ocorrência, incluindo leitura inicial, Abastecimento e leituras de OrdemManutencao. Em inclusões e correções, rejeite datas futuras e leituras incompatíveis com as vizinhas cronológicas, e retenha saltos acima da tolerância configurada até revisão do gestor."
        }
      ],
      "title": "Unificar e validar as leituras de odômetro",
      "motivation": "Consultam uma quilometragem atual confiável, mesmo antes do primeiro abastecimento ou após lançamentos atrasados.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-4",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-4",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/4",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Crie AtribuicaoVeiculo com vínculo a Motorista e Veiculo e início e fim de vigência, preservando as atribuições encerradas. Ajuste consultarVeiculosAtribuidos e registrarAbastecimento para validar no servidor a atribuição vigente, persistir o motorista da sessão no lançamento e restringir a consulta do motorista aos próprios registros de veículos ainda atribuídos a ele."
        }
      ],
      "title": "Histórico de atribuições e acesso aos próprios lançamentos",
      "motivation": "Identificam quem estava autorizado a usar o veículo sem expor lançamentos de outros motoristas.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-5",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-5",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/5",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Substitua gestorEstatisticaAbastecimento por um grant organizacional de leitura detalhada, revisão e correção de Abastecimento. Registre autoria, datas e histórico das alterações, bloqueie a edição pelo motorista após a revisão e recalcule a quilometragem e os indicadores afetados quando uma correção for aceita."
        }
      ],
      "title": "Revisão e correção auditada de abastecimentos",
      "motivation": "Confere lançamentos individuais e corrige erros sem apagar a trilha de alterações.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-6",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-6",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/6",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Crie RelatoDefeito com veículo, motorista, data, descrição e situação, e a jornada relatarDefeito para veículos atribuídos, com consulta restrita aos relatos do próprio motorista nesses veículos. Permita ao gestor consultar os relatos da organização, descartá-los com justificativa ou vinculá-los a uma OrdemManutencao corretiva do mesmo veículo."
        }
      ],
      "title": "Relato de defeito vinculado à ordem corretiva",
      "motivation": "Acompanham o defeito desde o relato até a decisão de manutenção, sem redigitar a ocorrência.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-7",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-7",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/7",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Em PlanoManutencao, permita intervalo positivo em km, em meses ou em ambos e use o primeiro limite atingido. Inclua margens configuráveis em km e dias e permita filtrar os planos por situação em dia, próxima, no limite ou vencida."
        }
      ],
      "title": "Planejar preventivas pelo primeiro limite atingido",
      "motivation": "Planeja a manutenção tanto para veículos de uso intenso quanto para os que rodam pouco.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-8",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-8",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/8",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Adicione a Abastecimento os campos tanqueCheio, tipoCombustivel, posto, comprovante e preço por litro derivado de valor e litros. Entre dois tanques cheios consecutivos, divida a distância pelos litros acumulados, excluindo o primeiro abastecimento e incluindo o último; use o custo desse mesmo conjunto para calcular R$/km e sinalize desvios para revisão quando houver distância positiva e dados suficientes."
        }
      ],
      "title": "Consumo e custo por km entre tanques cheios",
      "motivation": "Compara o desempenho dos veículos sem tratar um abastecimento parcial como se fosse um tanque cheio.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-9",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-9",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/9",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Derive a situação operacional de Veiculo como ativo, em manutenção ou inativo, preservando a inativação do cadastro e marcando a indisponibilidade a partir da entrada registrada em uma OrdemManutencao ainda não encerrada. Exponha a situação no grant consultarVeiculosAtribuidos e permita ao gestor filtrar a frota por ela."
        }
      ],
      "title": "Disponibilidade do veículo durante a manutenção",
      "motivation": "Sabem se o veículo pode operar sem confundir uma parada temporária com a retirada definitiva da frota.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612132222211001:observation-10",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612132222211001",
      "cause": "observation-10",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612132222211001/10",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
          ],
          "proposedChange": "Crie Oficina como cadastro reutilizável vinculado a OrdemManutencao e inclua custos de peças e mão de obra, número da nota fiscal e anexos. Adicione uma jornada de consulta do gestor com histórico de serviços, totais de abastecimento pela data da ocorrência, totais de manutenção pela data da conclusão e filtros por veículo, período, motorista, situação, tipo e oficina, conforme o registro."
        }
      ],
      "title": "Histórico de serviços e custos por veículo",
      "motivation": "Compara gastos de combustível e manutenção por período e consulta a origem de cada valor.",
      "firstSeenAt": "20261213222221.1000",
      "lastSeenAt": "20261213222221.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612132222211001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.abastecimentoKmMonotono:ambiguity.abastecimentoKmMonotono:ambiguity.abastecimentoKmMonotono",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.abastecimentoKmMonotono",
      "target": "ambiguity.abastecimentoKmMonotono",
      "cause": "ambiguity.abastecimentoKmMonotono",
      "source": [
        {
          "producer": "agentDefsL1v2",
          "layer": "L1",
          "code": "ambiguity.abastecimentoKmMonotono",
          "authorId": "agentDefsL1v2",
          "evidenceRefs": [
            "manutencaoFrota.veiculo_atribuido.salvarAbastecimento"
          ]
        }
      ],
      "title": "ambiguity.abastecimentoKmMonotono",
      "motivation": "Anterior é o último na sequência de gravação, não na ordem da data de realização. A validação usa o maior kmPainel já registrado, que equivale ao km do último registro se o histórico é monotônico. A data retroativa não altera o comparador nem exige verificar vizinhos pela data; uma leitura igual ao máximo é permitida.",
      "firstSeenAt": "2026-12-14T15:46:33.201Z",
      "lastSeenAt": "2026-12-14T17:44:58.078Z",
      "baseRevision": "",
      "evidenceRefs": [
        "manutencaoFrota.veiculo_atribuido.salvarAbastecimento"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.abastecimentoVeiculoAtribuidoAoMotorista:ambiguity.abastecimentoVeiculoAtribuidoAoMotorista:ambiguity.abastecimentoVeiculoAtribuidoAoMotorista",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.abastecimentoVeiculoAtribuidoAoMotorista",
      "target": "ambiguity.abastecimentoVeiculoAtribuidoAoMotorista",
      "cause": "ambiguity.abastecimentoVeiculoAtribuidoAoMotorista",
      "source": [
        {
          "producer": "agentDefsL1v2",
          "layer": "L1",
          "code": "ambiguity.abastecimentoVeiculoAtribuidoAoMotorista",
          "authorId": "agentDefsL1v2",
          "evidenceRefs": [
            "manutencaoFrota.veiculo_atribuido.salvarAbastecimento"
          ]
        }
      ],
      "title": "ambiguity.abastecimentoVeiculoAtribuidoAoMotorista",
      "motivation": "A atribuição exigida é a vigente na leitura do veículo durante o comando. input.data informa quando houve o abastecimento e não é usada para verificar atribuição histórica. Se o veículo está atribuído ao motorista no comando, uma data fora do período de sua atribuição não impede, por si só, o registro; se não está, uma atribuição passada não o autoriza.",
      "firstSeenAt": "2026-12-14T15:46:33.201Z",
      "lastSeenAt": "2026-12-14T17:44:58.078Z",
      "baseRevision": "",
      "evidenceRefs": [
        "manutencaoFrota.veiculo_atribuido.salvarAbastecimento"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.motivoCoerenteComPlano:ambiguity.motivoCoerenteComPlano:ambiguity.motivoCoerenteComPlano",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.motivoCoerenteComPlano",
      "target": "ambiguity.motivoCoerenteComPlano",
      "cause": "ambiguity.motivoCoerenteComPlano",
      "source": [
        {
          "producer": "agentDefsL1v2",
          "layer": "L1",
          "code": "ambiguity.motivoCoerenteComPlano",
          "authorId": "agentDefsL1v2",
          "evidenceRefs": [
            "manutencaoFrota.manutencao_veiculo.abrirOrdem"
          ]
        },
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.motivoCoerenteComPlano",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.manutencao_veiculo.abrirOrdem"
          ]
        }
      ],
      "title": "ambiguity.motivoCoerenteComPlano",
      "motivation": "Na abertura por preventiva vencida, o plano referenciado deve pertencer ao mesmo veículo da ordem.",
      "firstSeenAt": "2026-12-14T15:46:33.201Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.manutencao_veiculo.abrirOrdem"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.motoristaVeApenasVeiculosAtribuidos:ambiguity.motoristaVeApenasVeiculosAtribuidos:ambiguity.motoristaVeApenasVeiculosAtribuidos",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.motoristaVeApenasVeiculosAtribuidos",
      "target": "ambiguity.motoristaVeApenasVeiculosAtribuidos",
      "cause": "ambiguity.motoristaVeApenasVeiculosAtribuidos",
      "source": [
        {
          "producer": "agentDefsL1v2",
          "layer": "L1",
          "code": "ambiguity.motoristaVeApenasVeiculosAtribuidos",
          "authorId": "agentDefsL1v2",
          "evidenceRefs": [
            "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
            "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
            "manutencaoFrota.veiculo_atribuido.listVeiculo"
          ]
        }
      ],
      "title": "ambiguity.motoristaVeApenasVeiculosAtribuidos",
      "motivation": "A atribuição atual é a referência presente em Veiculo.details.manutencaoFrota.motoristaId ao MDM id da pessoa autenticada. O L4 não define status nem vigência do vínculo; não se acrescenta filtro temporal ou de status à listagem. A exigência de motorista ativo diz respeito a receber a atribuição, não a um estado da atribuição já gravada.",
      "firstSeenAt": "2026-12-14T15:46:33.201Z",
      "lastSeenAt": "2026-12-14T17:44:58.078Z",
      "baseRevision": "",
      "evidenceRefs": [
        "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
        "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
        "manutencaoFrota.veiculo_atribuido.listVeiculo"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente:ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente:ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "target": "ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "cause": "ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "source": [
        {
          "producer": "agentDefsL1v2",
          "layer": "L1",
          "code": "ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
          "authorId": "agentDefsL1v2",
          "evidenceRefs": [
            "manutencaoFrota.cadastro_veiculos.obterVeiculo",
            "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
            "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo",
            "manutencaoFrota.manutencao_veiculo.listVeiculo",
            "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
            "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
            "manutencaoFrota.veiculo_atribuido.listVeiculo",
            "manutencaoFrota.veiculo_atribuido.salvarAbastecimento",
            "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota",
            "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
            "manutencaoFrota.inicio_gestor.resumoFrota"
          ]
        },
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.inicio_gestor.resumoFrota",
            "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos"
          ]
        }
      ],
      "title": "ambiguity.quilometragemAtualIgualKmPainelAbastecimentoMaisRecente",
      "motivation": "Consumir a quilometragem derivada já presente no registro do veículo. O L4 não define se a recência é dada pela data do abastecimento ou pela ordem de registro, nem como desempatar; a consulta não impõe um critério próprio. Considerar mais recente o abastecimento com a maior data. Em caso de empate, selecionar o maior id em ordem lexicográfica para obter um resultado determinístico, sem tratá-lo como indicação da ordem de registro.",
      "firstSeenAt": "2026-12-14T15:46:33.201Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.cadastro_veiculos.obterVeiculo",
        "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
        "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo",
        "manutencaoFrota.manutencao_veiculo.listVeiculo",
        "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
        "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
        "manutencaoFrota.veiculo_atribuido.listVeiculo",
        "manutencaoFrota.veiculo_atribuido.salvarAbastecimento",
        "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota",
        "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
        "manutencaoFrota.inicio_gestor.resumoFrota"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.veiculoAlemKmProximaPreventiva:ambiguity.veiculoAlemKmProximaPreventiva:ambiguity.veiculoAlemKmProximaPreventiva",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.veiculoAlemKmProximaPreventiva",
      "target": "ambiguity.veiculoAlemKmProximaPreventiva",
      "cause": "ambiguity.veiculoAlemKmProximaPreventiva",
      "source": [
        {
          "producer": "agentDefsL1v2",
          "layer": "L1",
          "code": "ambiguity.veiculoAlemKmProximaPreventiva",
          "authorId": "agentDefsL1v2",
          "evidenceRefs": [
            "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
            "manutencaoFrota.cadastro_veiculos.obterVeiculo",
            "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
            "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo",
            "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
            "manutencaoFrota.inicio_gestor.resumoFrota",
            "manutencaoFrota.manutencao_veiculo.listVeiculo",
            "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
            "manutencaoFrota.veiculo_atribuido.listVeiculo"
          ]
        }
      ],
      "title": "ambiguity.veiculoAlemKmProximaPreventiva",
      "motivation": "O booleano sinaliza apenas uma ultrapassagem constatada por quilometragem. Sem leitura de odômetro ou sem plano por quilometragem, não há aviso por km; false não atesta a situação de planos por tempo.",
      "firstSeenAt": "2026-12-14T15:46:33.201Z",
      "lastSeenAt": "2026-12-14T17:44:58.078Z",
      "baseRevision": "",
      "evidenceRefs": [
        "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
        "manutencaoFrota.cadastro_veiculos.obterVeiculo",
        "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
        "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo",
        "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido",
        "manutencaoFrota.inicio_gestor.resumoFrota",
        "manutencaoFrota.manutencao_veiculo.listVeiculo",
        "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
        "manutencaoFrota.veiculo_atribuido.listVeiculo"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.listByForeignKey:ambiguity.listByForeignKey:ambiguity.listByForeignKey",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.listByForeignKey",
      "target": "ambiguity.listByForeignKey",
      "cause": "ambiguity.listByForeignKey",
      "source": [
        {
          "producer": "agentDefsL1v2",
          "layer": "L1",
          "code": "ambiguity.listByForeignKey",
          "authorId": "agentDefsL1v2",
          "evidenceRefs": [
            "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo"
          ]
        }
      ],
      "title": "ambiguity.listByForeignKey",
      "motivation": "A listagem por veículo não prescreve ordem de exibição dos planos. Ordenar pelo id crescente para manter uma ordem estável sem priorizar planos por tipo ou intervalo. A listagem por veículo não prescreve ordem de exibição das ordens. Exibir primeiro as entradas mais recentes, por dataEntrada decrescente, com desempate por id crescente.",
      "firstSeenAt": "2026-12-14T17:44:58.078Z",
      "lastSeenAt": "2026-12-14T17:44:58.078Z",
      "baseRevision": "",
      "evidenceRefs": [
        "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.locate.users:ambiguity.locate.users:ambiguity.locate.users",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.locate.users",
      "target": "ambiguity.locate.users",
      "cause": "ambiguity.locate.users",
      "source": [
        {
          "producer": "agentDefsL1v2",
          "layer": "L1",
          "code": "ambiguity.locate.users",
          "authorId": "agentDefsL1v2",
          "evidenceRefs": [
            "manutencaoFrota.inicio_gestor.resumoFrota",
            "manutencaoFrota.motoristas.localizarMotoristas"
          ]
        }
      ],
      "title": "ambiguity.locate.users",
      "motivation": "A chamada sem argumentos percorre integralmente os usuários com login da organização e retém somente os registros com a tag manutencaoFrota.Motorista. O papel é atribuído a um usuário escolhido, e o e-mail vem do índice de login da plataforma, não do namespace persistido pelo módulo.",
      "firstSeenAt": "2026-12-14T17:44:58.078Z",
      "lastSeenAt": "2026-12-14T17:44:58.078Z",
      "baseRevision": "",
      "evidenceRefs": [
        "manutencaoFrota.inicio_gestor.resumoFrota",
        "manutencaoFrota.motoristas.localizarMotoristas"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:l4Gap.veiculoAlemKmProximaPreventiva:l4Gap.veiculoAlemKmProximaPreventiva:l4Gap.veiculoAlemKmProximaPreventiva",
      "moduleName": "manutencaoFrota",
      "requirement": "l4Gap.veiculoAlemKmProximaPreventiva",
      "target": "l4Gap.veiculoAlemKmProximaPreventiva",
      "cause": "l4Gap.veiculoAlemKmProximaPreventiva",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "l4Gap.veiculoAlemKmProximaPreventiva",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
            "manutencaoFrota.cadastro_veiculos.obterVeiculo",
            "manutencaoFrota.manutencao_veiculo.abrirOrdem",
            "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo"
          ]
        }
      ],
      "title": "l4Gap.veiculoAlemKmProximaPreventiva",
      "motivation": "Não é possível determinar o aviso de preventiva vencida: o plano informa o intervalo em km, mas não o km previsto para a próxima preventiva nem um marco de quilometragem a partir do qual calculá-lo. O intervalo, por si só, não é o limite a comparar com a quilometragem atual. O L4 não fornece o indicador preventivaVencida nem o km previsto para a próxima preventiva. O plano informa o intervalo em km, mas não fornece uma quilometragem de referência para calcular o próximo vencimento e compará-lo com a quilometragem atual. Falta o quilômetro previsto para a próxima preventiva de cada plano por quilometragem, ou um marco em km a partir do qual calculá-lo. O plano informa apenas o intervalo entre manutenções, e a ordem não registra quilometragem. Sem esse dado, não é possível calcular avisoPreventiva de forma confiável; o intervalo não é o limiar absoluto. Falta uma referência para comprovar o vencimento do plano: o intervalo em km ou meses, sozinho, não informa o km ou a data da próxima preventiva. O L4 não fornece esses marcos nem uma base inicial para calculá-los quando ainda não há histórico.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
        "manutencaoFrota.cadastro_veiculos.obterVeiculo",
        "manutencaoFrota.manutencao_veiculo.abrirOrdem",
        "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo"
      ],
      "verificationStatus": "verified",
      "classification": "moduleGap"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.Abastecimento.data:ambiguity.Abastecimento.data:ambiguity.Abastecimento.data",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.Abastecimento.data",
      "target": "ambiguity.Abastecimento.data",
      "cause": "ambiguity.Abastecimento.data",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.Abastecimento.data",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.veiculo_atribuido.salvarAbastecimento"
          ]
        }
      ],
      "title": "ambiguity.Abastecimento.data",
      "motivation": "Considerar mais recente o abastecimento com a maior data de realização. Na mesma data, ordenar pelo km do painel; se também for igual, a escolha entre os registros não altera a quilometragem atual. Admitir lançamento retroativo desde que seu km não seja inferior ao do predecessor nem superior ao do sucessor, quando existirem.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.veiculo_atribuido.salvarAbastecimento"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.consultarVeiculosAtribuidos:ambiguity.consultarVeiculosAtribuidos:ambiguity.consultarVeiculosAtribuidos",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.consultarVeiculosAtribuidos",
      "target": "ambiguity.consultarVeiculosAtribuidos",
      "cause": "ambiguity.consultarVeiculosAtribuidos",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.consultarVeiculosAtribuidos",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.veiculo_atribuido.listVeiculo"
          ]
        }
      ],
      "title": "ambiguity.consultarVeiculosAtribuidos",
      "motivation": "A leitura das opções de veículo usa consultarVeiculosAtribuidos; registrarAbastecimento não amplia o conjunto de veículos que o motorista pode consultar.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.veiculo_atribuido.listVeiculo"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.details.manutencaoFrota.motoristaId:ambiguity.details.manutencaoFrota.motoristaId:ambiguity.details.manutencaoFrota.motoristaId",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.details.manutencaoFrota.motoristaId",
      "target": "ambiguity.details.manutencaoFrota.motoristaId",
      "cause": "ambiguity.details.manutencaoFrota.motoristaId",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.details.manutencaoFrota.motoristaId",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.veiculo_atribuido.listVeiculo"
          ]
        }
      ],
      "title": "ambiguity.details.manutencaoFrota.motoristaId",
      "motivation": "O identificador MDM da pessoa autenticada é a referência usada para verificar a atribuição do veículo ao motorista.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.veiculo_atribuido.listVeiculo"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.details.manutencaoFrota.quilometragemAtual:ambiguity.details.manutencaoFrota.quilometragemAtual:ambiguity.details.manutencaoFrota.quilometragemAtual",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.details.manutencaoFrota.quilometragemAtual",
      "target": "ambiguity.details.manutencaoFrota.quilometragemAtual",
      "cause": "ambiguity.details.manutencaoFrota.quilometragemAtual",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.details.manutencaoFrota.quilometragemAtual",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
            "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo"
          ]
        }
      ],
      "title": "ambiguity.details.manutencaoFrota.quilometragemAtual",
      "motivation": "Se o veículo não tiver abastecimentos, manter o veículo na lista e omitir a quilometragem atual, sem substituí-la por zero. Usar a quilometragem derivada do registro do veículo sem consultar registros individuais de abastecimento. Se o valor estiver ausente, omitir quilometragemAtual em vez de assumir zero.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos",
        "manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.Motorista.details.identification.name:ambiguity.Motorista.details.identification.name:ambiguity.Motorista.details.identification.name",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.Motorista.details.identification.name",
      "target": "ambiguity.Motorista.details.identification.name",
      "cause": "ambiguity.Motorista.details.identification.name",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.Motorista.details.identification.name",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.motoristas.localizarMotoristas"
          ]
        }
      ],
      "title": "ambiguity.Motorista.details.identification.name",
      "motivation": "Como o porto pagina por cursor e não explicita a semântica do filtro por nome, o critério de correspondência parcial sem distinção de caixa deve ser garantido antes do recorte da página numérica. Na ausência de ordenação definida, usar uma ordem estável por id e calcular hasMore pela existência de pelo menos um resultado correspondente após o fim da página.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.motoristas.localizarMotoristas"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.Motorista.details.identification.status:ambiguity.Motorista.details.identification.status:ambiguity.Motorista.details.identification.status",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.Motorista.details.identification.status",
      "target": "ambiguity.Motorista.details.identification.status",
      "cause": "ambiguity.Motorista.details.identification.status",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.Motorista.details.identification.status",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.inicio_gestor.resumoFrota",
            "manutencaoFrota.motoristas.localizarMotoristas"
          ]
        }
      ],
      "title": "ambiguity.Motorista.details.identification.status",
      "motivation": "Usar o papel de Motorista para distinguir os motoristas dos demais usuários da organização, sem filtro de nome ou status. A paginação interna não limita a lista devolvida e, se o e-mail não estiver disponível em um registro de motorista, o campo é omitido. Restringir a listagem ao papel de Motorista com roleTagMode \"with\" e usar status \"all\", sem aplicar o filtro de motorista ativo que se destina à atribuição de veículos.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.inicio_gestor.resumoFrota",
        "manutencaoFrota.motoristas.localizarMotoristas"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.Veiculo.details.assetVehicle.plate:ambiguity.Veiculo.details.assetVehicle.plate:ambiguity.Veiculo.details.assetVehicle.plate",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.Veiculo.details.assetVehicle.plate",
      "target": "ambiguity.Veiculo.details.assetVehicle.plate",
      "cause": "ambiguity.Veiculo.details.assetVehicle.plate",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.Veiculo.details.assetVehicle.plate",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
            "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota"
          ]
        }
      ],
      "title": "ambiguity.Veiculo.details.assetVehicle.plate",
      "motivation": "Filtrar por trecho da placa ou do modelo antes de paginar. Interpretar a busca sem distinção entre maiúsculas e minúsculas e tratar texto vazio após aparar espaços como ausência de filtro. Para obter páginas determinísticas, ordenar por placa crescente e usar o id como desempate. Interpretar page como iniciado em 1 e marcar hasMore quando houver mais veículos filtrados após a página solicitada. Aplicar a busca por trecho literal da placa, sem normalizar maiúsculas, espaços ou pontuação.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
        "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.Veiculo.details.identification.name:ambiguity.Veiculo.details.identification.name:ambiguity.Veiculo.details.identification.name",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.Veiculo.details.identification.name",
      "target": "ambiguity.Veiculo.details.identification.name",
      "cause": "ambiguity.Veiculo.details.identification.name",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.Veiculo.details.identification.name",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.manutencao_veiculo.listVeiculo"
          ]
        }
      ],
      "title": "ambiguity.Veiculo.details.identification.name",
      "motivation": "A seleção usa os registros com a tag de Veiculo no escopo da organização, sem busca por texto ou filtro adicional por status. O rótulo da opção é o nome de identificação do veículo, não a placa.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.manutencao_veiculo.listVeiculo"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.Veiculo.details.manutencaoFrota.quilometragemAtual:ambiguity.Veiculo.details.manutencaoFrota.quilometragemAtual:ambiguity.Veiculo.details.manutencaoFrota.quilometragemAtual",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.Veiculo.details.manutencaoFrota.quilometragemAtual",
      "target": "ambiguity.Veiculo.details.manutencaoFrota.quilometragemAtual",
      "cause": "ambiguity.Veiculo.details.manutencaoFrota.quilometragemAtual",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.Veiculo.details.manutencaoFrota.quilometragemAtual",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
            "manutencaoFrota.cadastro_veiculos.obterVeiculo",
            "manutencaoFrota.inicio_gestor.resumoFrota",
            "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
            "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido"
          ]
        }
      ],
      "title": "ambiguity.Veiculo.details.manutencaoFrota.quilometragemAtual",
      "motivation": "Usar a quilometragem atual derivada já presente no registro do veículo, sem ler registros individuais de abastecimento. Se a quilometragem não estiver disponível, omitir o campo opcional em vez de retornar zero. Usar a quilometragem derivada já fornecida no registro do veículo, sem ler registros de abastecimento. Se ainda não houver abastecimento, omitir a quilometragem em vez de assumir zero. Quando não houver abastecimento, manter o veículo na lista e omitir a quilometragem atual, sem assumir zero. Omitir a quilometragem atual quando o veículo não tiver abastecimentos, sem substituir a ausência por zero. Usar a quilometragem atual derivada que o registro do veículo já fornece, sem impor uma ordenação ou um desempate próprio nesta consulta. Se não houver abastecimento, omitir o campo opcional em vez de assumir zero.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.cadastro_veiculos.listarVeiculosFrota",
        "manutencaoFrota.cadastro_veiculos.obterVeiculo",
        "manutencaoFrota.inicio_gestor.resumoFrota",
        "manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos",
        "manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:ambiguity.Veiculo.id:ambiguity.Veiculo.id:ambiguity.Veiculo.id",
      "moduleName": "manutencaoFrota",
      "requirement": "ambiguity.Veiculo.id",
      "target": "ambiguity.Veiculo.id",
      "cause": "ambiguity.Veiculo.id",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "ambiguity.Veiculo.id",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota"
          ]
        }
      ],
      "title": "ambiguity.Veiculo.id",
      "motivation": "Adotar páginas numeradas a partir de 1 e ordenar o conjunto filtrado por id crescente antes de paginar, para que a ordem não dependa da sequência devolvida pelo port.",
      "firstSeenAt": "2026-12-15T11:59:28.113Z",
      "lastSeenAt": "2026-12-15T11:59:28.113Z",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-1",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-1",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/1",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Incluir em PlanoManutencao.details os campos ultimaPreventivaKm e ultimaPreventivaData, informados no cadastro, e os campos derivados kmProximaPreventiva e dataProximaPreventiva, calculados a partir de periodicidade.tipo e periodicidade.intervalo. A regra veiculoAlemKmProximaPreventiva passa a comparar Veiculo.details.manutencaoFrota.quilometragemAtual com kmProximaPreventiva."
        }
      ],
      "title": "Km e data da próxima preventiva no plano",
      "motivation": "O aviso de preventiva passa a ter um km previsto para comparar, sem o qual ele não pode ser calculado.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-2",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-2",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/2",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Criar a jornada concluirOrdemManutencao do gestor (locate:OrdemManutencao:, inspect:OrdemManutencao:, act:OrdemManutencao:update), em que ele informa dataSaida e custo, e incluir em OrdemManutencao.details o campo kmEntrada (inteiro, mínimo 0). Incluir a regra de que, quando uma OrdemManutencao com motivo preventivaVencida recebe dataSaida, o PlanoManutencao de planoManutencaoId passa a ter ultimaPreventivaData e ultimaPreventivaKm iguais aos da ordem."
        }
      ],
      "title": "Concluir a ordem e reiniciar o plano",
      "motivation": "O plano preventivo volta a contar a partir do serviço feito, e o aviso some depois da manutenção.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-3",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-3",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/3",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Incluir em PlanoManutencao o campo derivado e indexado situacao (emDia, proxima, vencida), considerando km e data com margem de antecedência. A jornada tratarAvisoPreventiva passa a começar por locate:PlanoManutencao: filtrado por situacao."
        }
      ],
      "title": "Lista de planos vencidos ou próximos do vencimento",
      "motivation": "O gestor vê de uma vez quais veículos precisam de preventiva, sem abrir veículo por veículo.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-4",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-4",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/4",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Incluir em PlanoManutencao.details o campo obrigatório servico (texto), e passar o displayField de PlanoManutencao para esse campo."
        }
      ],
      "title": "Serviço descrito no plano",
      "motivation": "O gestor distingue os vários planos do mesmo veículo.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-5",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-5",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/5",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Incluir para o gestor um grant sobre Abastecimento com dataScope organization e disclosure fullRecord, no lugar de ter só gestorEstatisticaAbastecimento como aggregateOnly, e acrescentar a capacidade update em Abastecimento."
        }
      ],
      "title": "Gestor consulta e corrige abastecimentos",
      "motivation": "O gestor corrige um km do painel digitado errado, que distorceria a quilometragem atual e o aviso.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-6",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-6",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/6",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Incluir em OrdemManutencao o campo indexado situacao (aberta, concluida, cancelada) e o campo motivoCancelamento, com a regra de que uma ordem concluída ou cancelada não pode mais ser alterada."
        }
      ],
      "title": "Situação e cancelamento da ordem",
      "motivation": "O histórico de manutenção fica confiável e as ordens abertas ficam fáceis de acompanhar.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-7",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-7",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/7",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Criar a entidade RelatoDefeito (veiculoId, data, descricao, situacao), com grant para o motorista restrito aos veículos atribuídos, a jornada relatarDefeito e o campo opcional relatoDefeitoId em OrdemManutencao."
        }
      ],
      "title": "Motorista relata defeito",
      "motivation": "O gestor fica sabendo do defeito logo e abre a ordem a partir do relato.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-8",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-8",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/8",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Incluir a regra abastecimentoDataNaoFutura: Abastecimento.data não pode ser posterior à data atual."
        }
      ],
      "title": "Data do abastecimento não pode ser futura",
      "motivation": "Evita que uma data errada mude qual abastecimento conta como o mais recente.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-9",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-9",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/9",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Incluir em Abastecimento.details o campo derivado kmPorLitro, calculado em relação ao abastecimento anterior do mesmo veículo."
        }
      ],
      "title": "Consumo por abastecimento",
      "motivation": "O gestor identifica veículos com consumo fora do padrão.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:improve-analysis:r202612151208371001:observation-10",
      "moduleName": "manutencaoFrota",
      "requirement": "improve-analysis",
      "target": "r202612151208371001",
      "cause": "observation-10",
      "source": [
        {
          "producer": "moscow30",
          "layer": "L4",
          "code": "r202612151208371001/10",
          "authorId": "agentImproveSolution",
          "evidenceRefs": [
            "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
          ],
          "proposedChange": "Incluir uma entrada inbound para leituras de odômetro e transações de cartão combustível que crie registros de Abastecimento; fica adiada porque o pedido prevê lançamento manual pelo motorista."
        }
      ],
      "title": "Integração com telemetria e cartão combustível",
      "motivation": "A quilometragem e os abastecimentos chegariam sem digitação.",
      "firstSeenAt": "20261215120837.1000",
      "lastSeenAt": "20261215120837.1000",
      "baseRevision": "base-5646bccacae58db1",
      "evidenceRefs": [
        "l4/manutencaoFrota/pipeline/improve/r202612151208371001.json"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    },
    {
      "id": "occ:manutencaoFrota:capacity.readByManyIds:capacity.readByManyIds:capacity.readByManyIds",
      "moduleName": "manutencaoFrota",
      "requirement": "capacity.readByManyIds",
      "target": "capacity.readByManyIds",
      "cause": "capacity.readByManyIds",
      "source": [
        {
          "producer": "agentDefsL1",
          "layer": "L1",
          "code": "capacity.readByManyIds",
          "authorId": "agentDefsL1",
          "evidenceRefs": [
            "Veiculo"
          ]
        }
      ],
      "title": "capacity.readByManyIds",
      "motivation": "A list that shows a derived field reads the data it is worked out from once per row: no port reads several ids at once (Veiculo).",
      "firstSeenAt": "2026-12-15T19:41:03.834Z",
      "lastSeenAt": "2026-12-15T19:41:03.834Z",
      "baseRevision": "base-209861e6d8bcf36a",
      "evidenceRefs": [
        "Veiculo"
      ],
      "verificationStatus": "notMeasured",
      "classification": "unclassified"
    }
  ],
  "suggestions": [
    {
      "id": "sug:occ:manutencaoFrota:l4Gap.veiculoAlemKmProximaPreventiva:l4Gap.veiculoAlemKmProximaPreventiva:l4Gap.veiculoAlemKmProximaPreventiva",
      "reportIds": [
        "occ:manutencaoFrota:l4Gap.veiculoAlemKmProximaPreventiva:l4Gap.veiculoAlemKmProximaPreventiva:l4Gap.veiculoAlemKmProximaPreventiva"
      ],
      "priority": "must",
      "title": "l4Gap.veiculoAlemKmProximaPreventiva",
      "motivation": "Não é possível determinar o aviso de preventiva vencida: o plano informa o intervalo em km, mas não o km previsto para a próxima preventiva nem um marco de quilometragem a partir do qual calculá-lo. O intervalo, por si só, não é o limite a comparar com a quilometragem atual. O L4 não fornece o indicador preventivaVencida nem o km previsto para a próxima preventiva. O plano informa o intervalo em km, mas não fornece uma quilometragem de referência para calcular o próximo vencimento e compará-lo com a quilometragem atual. Falta o quilômetro previsto para a próxima preventiva de cada plano por quilometragem, ou um marco em km a partir do qual calculá-lo. O plano informa apenas o intervalo entre manutenções, e a ordem não registra quilometragem. Sem esse dado, não é possível calcular avisoPreventiva de forma confiável; o intervalo não é o limiar absoluto. Falta uma referência para comprovar o vencimento do plano: o intervalo em km ou meses, sozinho, não informa o km ou a data da próxima preventiva. O L4 não fornece esses marcos nem uma base inicial para calculá-los quando ainda não há histórico.",
      "proposedChange": "Change the module definition so that it states everything veiculoAlemKmProximaPreventiva needs to be applied. What is missing today: Não é possível determinar o aviso de preventiva vencida: o plano informa o intervalo em km, mas não o km previsto para a próxima preventiva nem um marco de quilometragem a partir do qual calculá-lo. O intervalo, por si só, não é o limite a comparar com a quilometragem atual. O L4 não fornece o indicador preventivaVencida nem o km previsto para a próxima preventiva. O plano informa o intervalo em km, mas não fornece uma quilometragem de referência para calcular o próximo vencimento e compará-lo com a quilometragem atual. Falta o quilômetro previsto para a próxima preventiva de cada plano por quilometragem, ou um marco em km a partir do qual calculá-lo. O plano informa apenas o intervalo entre manutenções, e a ordem não registra quilometragem. Sem esse dado, não é possível calcular avisoPreventiva de forma confiável; o intervalo não é o limiar absoluto. Falta uma referência para comprovar o vencimento do plano: o intervalo em km ou meses, sozinho, não informa o km ou a data da próxima preventiva. O L4 não fornece esses marcos nem uma base inicial para calculá-los quando ainda não há histórico.",
      "status": "proposed",
      "baseRevision": "base-5646bccacae58db1"
    }
  ],
  "history": []
} as const satisfies Ns5Readonly<ImproveArtifact>;

export type ImproveType = typeof improve;

export default improve;
