/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/inicio_gestor.defs.ts" enhancement="_blank"/>

/** Veículo da frota com a sua quilometragem atual. */
export interface ResumoVeiculo {
  id: string;
  details: {
    manutencaoFrota: {
      readonly quilometragemAtual?: number;
    };
    identification: {
      name: string;
    };
  };
}

/** Motorista da transportadora com o seu e-mail de login. */
export interface ResumoMotorista {
  id: string;
  details: {
    manutencaoFrota: {
      readonly loginEmail?: string;
    };
    identification: {
      name: string;
    };
  };
}

export interface Inicio_gestorContracts {
  /**
   * Finalidade: Carrega o resumo de entrada do gestor com a quilometragem atual de cada veículo da frota e o e-mail de login de cada motorista.
   * Entrada: A consulta não recebe entradas: é executada ao abrir a página e não aplica filtros.
   * Processamento: Lista os veículos da frota da organização. Para cada veículo, calcula a quilometragem atual como a quilometragem do painel do abastecimento mais recente registrado para o veículo, conforme a regra quilometragemAtualIgualKmPainelAbastecimentoMaisRecente; o valor é derivado e nunca é gravado por este endpoint. Lista os motoristas da organização e lê o e-mail de login de cada um do índice de login da plataforma; o e-mail é derivado e nunca é digitado nem armazenado pelo módulo.
   * Saída: O resumo consolidado da frota, com a lista de veículos (id, nome e quilometragem atual) e a lista de motoristas (id, nome e e-mail de login). O nome é o campo de exibição pelo qual a pessoa reconhece o registro.
   */
  'manutencaoFrota.inicio_gestor.resumoFrota': {
    kind: 'qry';
    input: {};
    output: { veiculos: ResumoVeiculo[]; motoristas: ResumoMotorista[] };
    rules: ['quilometragemAtualIgualKmPainelAbastecimentoMaisRecente'];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota']; scope: 'organization' };
  };
}
