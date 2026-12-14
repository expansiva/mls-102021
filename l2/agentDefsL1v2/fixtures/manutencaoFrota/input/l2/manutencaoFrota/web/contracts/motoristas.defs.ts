/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/motoristas.defs.ts" enhancement="_blank"/>

/** Resumo de um motorista da transportadora, com identificação, nome e e-mail de login. */
export interface MotoristaResumo {
  id: string;
  details: {
    identification: {
      name: string;
    };
    manutencaoFrota: {
      readonly loginEmail?: string;
    };
  };
}

/** Registro cadastral do motorista consultado no formulário, com a identificação e o e-mail de login. */
export interface MotoristaCadastro {
  id: string;
  details: {
    manutencaoFrota: {
      readonly loginEmail?: string;
    };
  };
}

export interface MotoristasContracts {
  /**
   * Finalidade: Localiza os motoristas da transportadora pelo nome e devolve o e-mail de login de cada um para a lista da página.
   * Entrada: nome: termo parcial de busca pelo nome do motorista; ausente ou vazio retorna todos. page: número da página, a partir de 1. pageSize: quantidade de registros por página.
   * Processamento: Consulta os registros de Motorista no escopo da organização visíveis à concessão gerirCadastrosFrota. Quando nome é informado, filtra por correspondência parcial e sem diferenciar maiúsculas de minúsculas em Motorista.details.identification.name. O e-mail de login em Motorista.details.manutencaoFrota.loginEmail é campo derivado, lido do índice de login da plataforma e nunca digitado nem armazenado pelo módulo. Pagina o resultado por page e pageSize e calcula hasMore verificando se há registros além da página retornada. Nenhuma regra de negócio adicional altera o processamento desta consulta.
   * Saída: A página de resumos de motoristas: items com id, nome e e-mail de login de cada motorista, além de page, pageSize e hasMore.
   */
  'manutencaoFrota.motoristas.localizarMotoristas': {
    kind: 'qry';
    input: { nome?: string; page: number; pageSize: number };
    output: { items: { items: MotoristaResumo[]; page: number; pageSize: number; hasMore: boolean } };
    rules: [];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota']; scope: 'organization' };
  };
  /**
   * Finalidade: Consulta um motorista pelo id e devolve o e-mail de login para o formulário da página.
   * Entrada: id: identificador do motorista selecionado na lista.
   * Processamento: Lê o registro de Motorista pelo id no escopo da organização visível à concessão gerirCadastrosFrota. O e-mail de login em Motorista.details.manutencaoFrota.loginEmail é campo derivado, lido do índice de login da plataforma. Nenhuma regra de negócio adicional altera o processamento desta consulta.
   * Saída: O registro cadastral do motorista: id e loginEmail no estado atual.
   */
  'manutencaoFrota.motoristas.consultarMotorista': {
    kind: 'qry';
    input: { id: string };
    output: { motorista: MotoristaCadastro };
    rules: [];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota']; scope: 'organization' };
  };
}
