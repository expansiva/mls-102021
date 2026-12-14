/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/inicio_motorista.defs.ts" enhancement="_blank"/>

/** Veículo da frota atribuído ao motorista, com placa e quilometragem atual. */
export interface VeiculoAtribuido {
  id: string;
  details: {
    assetVehicle: {
      plate: string;
    };
    manutencaoFrota: {
      readonly quilometragemAtual?: number;
    };
  };
}

export interface Inicio_motoristaContracts {
  /**
   * Finalidade: Lista os veículos atribuídos ao motorista autenticado, com a placa e a quilometragem atual de cada um, para a consulta rápida na tela inicial.
   * Entrada: Não recebe parâmetros: o motorista é identificado pela sessão autenticada.
   * Processamento: Filtra os veículos pela regra motoristaVeApenasVeiculosAtribuidos, retornando somente os veículos cujo details.manutencaoFrota.motoristaId corresponde ao motorista autenticado. Para cada veículo, calcula details.manutencaoFrota.quilometragemAtual conforme a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente: é a quilometragem do painel do abastecimento mais recente registrado para o veículo (campo derivado, nunca gravado).
   * Saída: Retorna a lista de veículos atribuídos, cada um com id, placa e quilometragem atual.
   */
  'manutencaoFrota.inicio_motorista.listarVeiculosAtribuidos': {
    kind: 'qry';
    input: {};
    output: { veiculos: VeiculoAtribuido[] };
    rules: ['motoristaVeApenasVeiculosAtribuidos', 'quilometragemAtualIgualKmPainelAbastecimentoMaisRecente'];
    access: { actors: ['motorista']; grants: ['consultarVeiculosAtribuidos']; scope: 'custom' };
  };
}
