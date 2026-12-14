/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/cadastro_veiculos.defs.ts" enhancement="_blank"/>

/** Veículo da frota com identificação, placa, modelo, ano, quilometragem atual e sinalização de preventiva vencida. */
export interface VeiculoFrota {
  id: string;
  details: VeiculoDetails;
  readonly preventivaVencida: boolean;
}

/** Detalhes do veículo na plataforma e no módulo de manutenção de frota. */
export interface VeiculoDetails {
  identification: VeiculoIdentification;
  assetVehicle: VeiculoAssetVehicle;
  manutencaoFrota: VeiculoManutencaoFrota;
}

/** Identificação do veículo na frota. */
export interface VeiculoIdentification {
  name: string;
}

/** Dados de placa, modelo e ano do veículo. */
export interface VeiculoAssetVehicle {
  plate: string;
  model: string;
  year: number;
}

/** Dados do módulo de manutenção de frota do veículo. */
export interface VeiculoManutencaoFrota {
  readonly quilometragemAtual?: number;
}

export interface Cadastro_veiculosContracts {
  /**
   * Finalidade: Lista os veículos da frota para o gestor localizar e selecionar por placa ou modelo, com a quilometragem atual e o aviso de preventiva vencida.
   * Entrada: busca: texto opcional que filtra por placa ou modelo; page e pageSize definem a página da listagem.
   * Processamento: Lê os veículos da transportadora no escopo da organização do gestor. Quando busca é informada, filtra os veículos cuja placa ou modelo contém o texto. Para cada veículo, calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida comparando a quilometragem atual com o km previsto do plano de preventiva por quilometragem (regra veiculoAlemKmProximaPreventiva). Pagina o resultado em page/pageSize.
   * Saída: Página de veículos no formato { items, page, pageSize, hasMore }; cada item traz id, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.quilometragemAtual e preventivaVencida.
   */
  'manutencaoFrota.cadastro_veiculos.listarVeiculosFrota': {
    kind: 'qry';
    input: { busca?: string };
    output: { veiculos: VeiculoFrota };
    rules: ['quilometragemAtualIgualKmPainelAbastecimentoMaisRecente', 'veiculoAlemKmProximaPreventiva'];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota', 'gerirManutencao']; scope: 'organization' };
  };
  /**
   * Finalidade: Lê um veículo pelo id para o formulário conferir e editar nome, placa, modelo, ano e quilometragem atual.
   * Entrada: id: id do veículo selecionado na lista ou recebido do contexto.
   * Processamento: Lê o veículo pelo id no escopo da organização do gestor. Calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida pela regra veiculoAlemKmProximaPreventiva.
   * Saída: O veículo com id, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.quilometragemAtual e preventivaVencida.
   */
  'manutencaoFrota.cadastro_veiculos.obterVeiculo': {
    kind: 'qry';
    input: { id: string };
    output: { veiculo: VeiculoFrota };
    rules: ['quilometragemAtualIgualKmPainelAbastecimentoMaisRecente', 'veiculoAlemKmProximaPreventiva'];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota', 'gerirManutencao']; scope: 'organization' };
  };
}
