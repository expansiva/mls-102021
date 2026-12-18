/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/meus_veiculos_selecao.defs.ts" enhancement="_blank"/>

/** Veículo atribuído ao motorista, com o identificador e os detalhes de identificação, placa e quilometragem atual. */
export interface VeiculoAtribuido {
  id: string;
  details: VeiculoDetails;
}

/** Detalhes do veículo. */
export interface VeiculoDetails {
  identification: VeiculoIdentification;
  assetVehicle: VeiculoAssetVehicle;
  manutencaoFrota: VeiculoManutencaoFrota;
}

/** Identificação do veículo na frota. */
export interface VeiculoIdentification {
  name: string;
}

/** Dados do ativo do veículo. */
export interface VeiculoAssetVehicle {
  plate: string;
}

/** Campos do módulo de manutenção de frota do veículo. */
export interface VeiculoManutencaoFrota {
  readonly quilometragemAtual?: number;
}

export interface Meus_veiculos_selecaoContracts {
  /**
   * Finalidade: Lista os veículos atribuídos ao motorista autenticado para que ele identifique cada um pela placa e abra a ficha do veículo.
   * Entrada: Nenhum. O motorista é obtido do contexto autenticado da sessão.
   * Processamento: Filtra Veiculo por Veiculo.details.manutencaoFrota.motoristaId igual ao motorista autenticado, aplicando a regra motoristaVeApenasVeiculosAtribuidos (o motorista visualiza somente os veículos atribuídos a ele). Para cada veículo, calcula Veiculo.details.manutencaoFrota.quilometragemAtual como a quilometragem do painel (Abastecimento.details.kmPainel) do abastecimento mais recente do veículo, aplicando a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é derivado e nunca armazenado pelo endpoint.
   * Saída: A lista de veículos atribuídos ao motorista, cada um com id, nome, placa e quilometragem atual.
   */
  'manutencaoFrota.meus_veiculos_selecao.listarVeiculosAtribuidos': {
    kind: 'qry';
    input: {};
    output: { veiculos: VeiculoAtribuido[] };
    rules: ['motoristaVeApenasVeiculosAtribuidos', 'quilometragemAtualIgualKmPainelAbastecimentoMaisRecente'];
    access: { actors: ['motorista']; grants: ['consultarVeiculosAtribuidos']; scope: 'custom' };
  };
}
