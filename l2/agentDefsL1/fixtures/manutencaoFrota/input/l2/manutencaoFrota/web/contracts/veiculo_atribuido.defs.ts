/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/veiculo_atribuido.defs.ts" enhancement="_blank"/>

export type Money = string;

/** Veículo atribuído ao motorista, com placa, modelo, ano e quilometragem atual. */
export interface VeiculoAtribuido {
  details: VeiculoAtribuidoDetails;
}

/** Detalhes do veículo atribuído. */
export interface VeiculoAtribuidoDetails {
  assetVehicle: VeiculoAtribuidoAssetVehicle;
  manutencaoFrota: VeiculoAtribuidoManutencaoFrota;
}

/** Dados do ativo do veículo: placa, modelo e ano. */
export interface VeiculoAtribuidoAssetVehicle {
  plate: string;
  model: string;
  year: number;
}

/** Dados do módulo de manutenção de frota do veículo: quilometragem atual. */
export interface VeiculoAtribuidoManutencaoFrota {
  readonly quilometragemAtual?: number;
}

/** Registro de abastecimento de um veículo, com data, litros, valor e quilometragem do painel. */
export interface Abastecimento {
  id: string;
  version: number;
  veiculoId: string;
  data: string;
  details: AbastecimentoDetails;
}

/** Detalhes do abastecimento: litros, valor e quilometragem do painel. */
export interface AbastecimentoDetails {
  litros: number;
  valor: Money;
  kmPainel: number;
}

export interface VeiculoOption {
  id: string;
  details: {
    identification: {
      name: string;
    };
  };
}

export interface Veiculo_atribuidoContracts {
  /**
   * Finalidade: Carrega o veículo atribuído ao motorista para que ele confira placa, modelo, ano e quilometragem atual antes de registrar o abastecimento.
   * Entrada: veiculoId é o identificador do veículo atribuído, vindo da URL ou da seleção feita na página anterior.
   * Processamento: Lê o veículo pelo id. Aplica a regra motoristaVeApenasVeiculosAtribuidos e devolve o veículo somente se ele estiver atribuído ao motorista autenticado. Calcula quilometragemAtual como a quilometragem do painel do abastecimento mais recente do veículo, conforme quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é derivado e nunca é gravado por esta consulta.
   * Saída: O veículo atribuído, com placa, modelo, ano e quilometragem atual.
   */
  'manutencaoFrota.veiculo_atribuido.carregarVeiculoAtribuido': {
    kind: 'qry';
    input: { veiculoId: string };
    output: { veiculo: VeiculoAtribuido };
    rules: ['motoristaVeApenasVeiculosAtribuidos', 'quilometragemAtualIgualKmPainelAbastecimentoMaisRecente'];
    access: { actors: ['motorista']; grants: ['consultarVeiculosAtribuidos', 'registrarAbastecimento']; scope: 'custom' };
  };
  /**
   * Finalidade: Registra um abastecimento para o veículo atribuído, com data, litros, valor e quilometragem do painel, e atualiza a quilometragem atual do veículo.
   * Entrada: veiculoId é o veículo atribuído ao motorista; data é a data em que o abastecimento foi realizado; details.litros é a quantidade de litros; details.valor é o valor pago; details.kmPainel é a quilometragem lida no painel no momento do abastecimento.
   * Processamento: Antes de criar, valida abastecimentoValoresPositivos (litros e valor maiores que zero), abastecimentoKmMonotono (kmPainel não pode ser menor que a do abastecimento anterior do mesmo veículo) e abastecimentoVeiculoAtribuidoAoMotorista (o veículo deve estar atribuído ao motorista). Cria o abastecimento e, conforme quilometragemAtualIgualKmPainelAbastecimentoMaisRecente, a quilometragem atual do veículo passa a ser o kmPainel registrado quando este é o abastecimento mais recente.
   * Saída: O abastecimento criado no novo estado, com id, version, veiculoId, data e details (litros, valor e kmPainel).
   */
  'manutencaoFrota.veiculo_atribuido.salvarAbastecimento': {
    kind: 'cmd';
    writes: 'Abastecimento.create';
    input: { veiculoId: string; data: string; details: AbastecimentoDetails };
    output: { abastecimento: Abastecimento };
    rules: ['abastecimentoValoresPositivos', 'abastecimentoKmMonotono', 'abastecimentoVeiculoAtribuidoAoMotorista', 'quilometragemAtualIgualKmPainelAbastecimentoMaisRecente'];
    access: { actors: ['motorista']; grants: ['registrarAbastecimento']; scope: 'custom' };
  };
  /**
   * Finalidade: Lists Veiculo so the form can choose one.
   * Entrada: None.
   * Processamento: Reads Veiculo the page actors can see.
   * Saída: Options with the id and the display field of Veiculo.
   */
  'manutencaoFrota.veiculo_atribuido.listVeiculo': {
    kind: 'qry';
    input: {};
    output: { options: VeiculoOption[] };
    rules: [];
    access: { actors: ['motorista']; grants: ['consultarVeiculosAtribuidos', 'registrarAbastecimento']; scope: 'custom' };
  };
}
