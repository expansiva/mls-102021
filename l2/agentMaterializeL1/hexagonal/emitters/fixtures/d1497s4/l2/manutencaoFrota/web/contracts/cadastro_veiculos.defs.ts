/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/cadastro_veiculos.defs.ts" enhancement="_blank"/>

/** Veículo da frota com identificação, placa, modelo, ano, motorista responsável, quilometragem atual e sinalização de preventiva vencida. */
export interface VeiculoFrota {
  id: string;
  version: number;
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
  motoristaId?: string;
  readonly quilometragemAtual?: number;
}

/** Opção de motorista da organização para atribuição ao veículo. */
export interface MotoristaOption {
  id: string;
  details: {
    identification: {
      name: string;
    };
  };
}

export interface Cadastro_veiculosContracts {
  /**
   * Finalidade: Lista os veículos da frota para o gestor localizar e selecionar por placa ou modelo, com a quilometragem atual e o aviso de preventiva vencida.
   * Entrada: busca: texto opcional que filtra por placa ou modelo; page: página a retornar; pageSize: quantidade de itens por página.
   * Processamento: Lê os veículos da transportadora no escopo da organização do gestor. Quando busca é informada, filtra os veículos cuja placa ou modelo contém o texto. Para cada veículo, calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida comparando a quilometragem atual com o km previsto para a próxima preventiva por quilometragem (regra veiculoAlemKmProximaPreventiva). Pagina o resultado em page/pageSize.
   * Saída: Página de veículos no formato { items, page, pageSize, hasMore }; cada item traz id, version, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.motoristaId, details.manutencaoFrota.quilometragemAtual e preventivaVencida.
   */
  'manutencaoFrota.cadastro_veiculos.listarVeiculosFrota': {
    kind: 'qry';
    input: { busca?: string; page: number; pageSize: number };
    output: { veiculos: { items: VeiculoFrota[]; page: number; pageSize: number; hasMore: boolean } };
    rules: ['quilometragemAtualIgualKmPainelAbastecimentoMaisRecente', 'veiculoAlemKmProximaPreventiva'];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota', 'gerirManutencao']; scope: 'organization' };
  };
  /**
   * Finalidade: Lê um veículo pelo id para o formulário conferir e editar nome, placa, modelo, ano, motorista responsável e quilometragem atual.
   * Entrada: id: id do veículo selecionado na lista ou recebido do contexto.
   * Processamento: Lê o veículo pelo id no escopo da organização do gestor. Calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida comparando a quilometragem atual com o km previsto para a próxima preventiva por quilometragem (regra veiculoAlemKmProximaPreventiva).
   * Saída: O veículo com id, version, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.motoristaId, details.manutencaoFrota.quilometragemAtual e preventivaVencida.
   */
  'manutencaoFrota.cadastro_veiculos.obterVeiculo': {
    kind: 'qry';
    input: { id: string };
    output: { veiculo: VeiculoFrota };
    rules: ['quilometragemAtualIgualKmPainelAbastecimentoMaisRecente', 'veiculoAlemKmProximaPreventiva'];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota', 'gerirManutencao']; scope: 'organization' };
  };
  /**
   * Finalidade: Cadastra um novo veículo na frota com nome, placa, modelo, ano e, opcionalmente, o motorista responsável.
   * Entrada: details.identification.name: nome do veículo; details.assetVehicle.plate: placa; details.assetVehicle.model: modelo; details.assetVehicle.year: ano; details.manutencaoFrota.motoristaId: id opcional do motorista responsável ao qual o veículo fica atribuído.
   * Processamento: Cria o veículo no escopo da organização do gestor com os dados informados. O id e a version são gerados pelo sistema. A quilometragemAtual permanece vazia até o primeiro abastecimento (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e, sem plano de preventiva por quilometragem, preventivaVencida é falso (regra veiculoAlemKmProximaPreventiva).
   * Saída: O veículo criado no seu novo estado, com id, version, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.motoristaId, details.manutencaoFrota.quilometragemAtual e preventivaVencida.
   */
  'manutencaoFrota.cadastro_veiculos.cadastrarVeiculo': {
    kind: 'cmd';
    writes: 'Veiculo.create';
    input: { details: { identification: { name: string }; assetVehicle: { plate: string; model: string; year: number }; manutencaoFrota: { motoristaId?: string } } };
    output: { veiculo: VeiculoFrota };
    rules: [];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota']; scope: 'organization' };
  };
  /**
   * Finalidade: Atualiza nome, placa, modelo, ano e motorista responsável de um veículo existente.
   * Entrada: id: id do veículo; version: versão atual para concorrência otimista; details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year e details.manutencaoFrota.motoristaId: novos valores dos campos editáveis.
   * Processamento: Atualiza o veículo no escopo da organização do gestor usando id e version para concorrência otimista. Calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente (regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente) e preventivaVencida comparando a quilometragem atual com o km previsto para a próxima preventiva por quilometragem (regra veiculoAlemKmProximaPreventiva).
   * Saída: O veículo atualizado no seu novo estado, com id, version, details.identification.name, details.assetVehicle.plate, details.assetVehicle.model, details.assetVehicle.year, details.manutencaoFrota.motoristaId, details.manutencaoFrota.quilometragemAtual e preventivaVencida.
   */
  'manutencaoFrota.cadastro_veiculos.atualizarVeiculo': {
    kind: 'cmd';
    writes: 'Veiculo.update';
    input: { id: string; version: number; details: { identification: { name: string }; assetVehicle: { plate: string; model: string; year: number }; manutencaoFrota: { motoristaId?: string | null } } };
    output: { veiculo: VeiculoFrota };
    rules: [];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota']; scope: 'organization' };
  };
  /**
   * Finalidade: Lista os motoristas da organização para o formulário escolher o responsável pelo veículo.
   * Entrada: Nenhum.
   * Processamento: Lê, no escopo da organização do gestor, os usuários com o papel de Motorista e status ativo, pois somente motoristas ativos podem receber veículos. Retorna cada opção com o id e o nome.
   * Saída: Opções de motorista com id e details.identification.name.
   */
  'manutencaoFrota.cadastro_veiculos.listMotorista': {
    kind: 'qry';
    input: {};
    output: { options: MotoristaOption[] };
    rules: [];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota', 'gerirManutencao']; scope: 'organization' };
  };
}
