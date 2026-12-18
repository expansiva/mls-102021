/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/manutencao_veiculo.defs.ts" enhancement="_blank"/>

export type Money = string;

/** Plano de manutenção preventiva de um veículo, com a periodicidade por quilometragem ou por tempo. */
export interface PlanoManutencaoItem {
  id: string;
  veiculoId: string;
  details: {
    periodicidade: {
      tipo: 'km' | 'months';
      intervalo: number;
    };
    kmProximaPreventiva?: number;
  };
}

/** Ordem de manutenção de um veículo, com motivo, oficina, descrição, custo e datas. */
export interface OrdemManutencaoItem {
  id: string;
  veiculoId: string;
  planoManutencaoId?: string;
  motivo: 'preventivaVencida' | 'defeito';
  dataEntrada: string;
  dataSaida?: string;
  details: {
    oficina: string;
    descricao: string;
    custo?: Money;
  };
}

export interface VeiculoOption {
  id: string;
  details: {
    identification: {
      name: string;
    };
  };
}

export interface Manutencao_veiculoContracts {
  /**
   * Finalidade: Carrega a ficha de manutenção do veículo selecionado para o gestor conferir placa, modelo, ano, quilometragem atual, planos e ordens, com o aviso de preventiva já calculado.
   * Entrada: veiculoId: o veículo cuja ficha será carregada, vindo da seleção na frota ou do aviso de preventiva.
   * Processamento: Lê o veículo pelo id. Calcula a quilometragem atual como a quilometragem do painel do abastecimento mais recente do veículo (quilometragemAtualIgualKmPainelAbastecimentoMaisRecente). Lista os planos e as ordens vinculados ao veículo. Calcula avisoPreventiva comparando a quilometragem atual com o km previsto para a próxima preventiva, apenas para planos por quilometragem com km previsto informado (veiculoAlemKmProximaPreventiva).
   * Saída: A ficha do veículo com placa, modelo, ano, quilometragem atual, planos, ordens e o indicador de aviso de preventiva.
   */
  'manutencaoFrota.manutencao_veiculo.getManutencaoVeiculo': {
    kind: 'qry';
    input: { veiculoId: string };
    output: { id: string; plate: string; model: string; year: number; readonly quilometragemAtual?: number; planos: PlanoManutencaoItem[]; ordens: OrdemManutencaoItem[]; readonly avisoPreventiva: boolean };
    rules: ['quilometragemAtualIgualKmPainelAbastecimentoMaisRecente', 'veiculoAlemKmProximaPreventiva'];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota', 'gerirManutencao']; scope: 'organization' };
  };
  /**
   * Finalidade: Cadastra o plano de manutenção preventiva do veículo com periodicidade por quilometragem ou por tempo.
   * Entrada: veiculoId: o veículo para o qual o plano será cadastrado; details.periodicidade.tipo: ’km’ para quilometragem ou ’months’ para tempo; details.periodicidade.intervalo: o valor N na unidade correspondente ao tipo; details.kmProximaPreventiva: a quilometragem prevista para a próxima preventiva, quando a periodicidade é por quilometragem.
   * Processamento: Cria o plano e valida planoPreventivaPeriodicidadePorKmOuMeses: a periodicidade é contada por quilometragem ou por tempo, com o intervalo na unidade correspondente.
   * Saída: O plano criado, com id, veículo, tipo de periodicidade, intervalo e quilometragem prevista para a próxima preventiva.
   */
  'manutencaoFrota.manutencao_veiculo.cadastrarPlano': {
    kind: 'cmd';
    writes: 'PlanoManutencao.create';
    input: { veiculoId: string; details: { periodicidade: { tipo: 'km' | 'months'; intervalo: number }; kmProximaPreventiva?: number } };
    output: { id: string; veiculoId: string; tipo: 'km' | 'months'; intervalo: number; kmProximaPreventiva?: number };
    rules: ['planoPreventivaPeriodicidadePorKmOuMeses'];
    access: { actors: ['gestor']; grants: ['gerirManutencao']; scope: 'organization' };
  };
  /**
   * Finalidade: Abre uma ordem de manutenção para o veículo, por preventiva vencida ou por defeito, com oficina, descrição, custo e datas.
   * Entrada: veiculoId: o veículo da ordem; planoManutencaoId: o plano vencido, obrigatório quando o motivo é preventiva vencida e ausente quando é defeito; motivo: ’preventivaVencida’ ou ’defeito’; dataEntrada: data de entrada na oficina; dataSaida: data de saída, quando já conhecida; details.oficina, details.descricao e details.custo: dados do serviço.
   * Processamento: Cria a ordem e valida dataSaidaAposDataEntrada (a data de saída, quando informada, deve ser posterior à data de entrada) e motivoCoerenteComPlano (preventiva vencida referencia o plano vencido e defeito não referencia plano).
   * Saída: A ordem criada, com id, veículo, plano quando aplicável, motivo, datas, oficina, descrição e custo.
   */
  'manutencaoFrota.manutencao_veiculo.abrirOrdem': {
    kind: 'cmd';
    writes: 'OrdemManutencao.create';
    input: { veiculoId: string; planoManutencaoId?: string; motivo: 'preventivaVencida' | 'defeito'; dataEntrada: string; dataSaida?: string; details: { oficina: string; descricao: string; custo?: Money } };
    output: { id: string; veiculoId: string; planoManutencaoId?: string; motivo: 'preventivaVencida' | 'defeito'; dataEntrada: string; dataSaida?: string; oficina: string; descricao: string; custo?: Money };
    rules: ['dataSaidaAposDataEntrada', 'motivoCoerenteComPlano'];
    access: { actors: ['gestor']; grants: ['gerirManutencao']; scope: 'organization' };
  };
  /**
   * Finalidade: Lists Veiculo so the form can choose one.
   * Entrada: None.
   * Processamento: Reads Veiculo the page actors can see.
   * Saída: Options with the id and the display field of Veiculo.
   */
  'manutencaoFrota.manutencao_veiculo.listVeiculo': {
    kind: 'qry';
    input: {};
    output: { options: VeiculoOption[] };
    rules: [];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota', 'gerirManutencao']; scope: 'organization' };
  };
}
