/// <mls fileReference="_102047_/l2/manutencaoFrota/web/contracts/veiculos_da_frota_selecao.defs.ts" enhancement="_blank"/>

/** Veículo da frota da transportadora, com nome, placa, modelo e ano. */
export interface VeiculoFrota {
  id: string;
  details: {
    identification: {
      name: string;
    };
    assetVehicle: {
      plate: string;
      model: string;
      year: number;
    };
  };
}

export interface Veiculos_da_frota_selecaoContracts {
  /**
   * Finalidade: Lista os veículos da frota da transportadora para o gestor localizar um veículo pela placa e escolhê-lo para conferir seus dados e seguir para a manutenção preventiva ou por defeito.
   * Entrada: details.assetVehicle.plate — texto parcial ou completo da placa para filtrar a lista; vazio lista todos os veículos da frota da organização do gestor. page — número da página solicitada. pageSize — quantidade de veículos por página.
   * Processamento: Alcança os registros que carregam o papel manutencaoFrota.Veiculo no escopo da organização do gestor. Quando details.assetVehicle.plate é informado, mantém apenas os veículos cuja placa contém o texto. Pagina o resultado em page/pageSize e calcula hasMore a partir da existência de veículos na página seguinte. Nenhuma regra de negócio restringe esta leitura para o gestor.
   * Saída: Retorna a página solicitada da lista: items traz id, nome, placa, modelo e ano de cada veículo; o envelope de paginação traz page e pageSize repetindo a página solicitada e hasMore indicando se existe uma próxima página.
   */
  'manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota': {
    kind: 'qry';
    input: { details: { assetVehicle: { plate?: string } }; page: number; pageSize: number };
    output: { items: { items: VeiculoFrota[]; page: number; pageSize: number; hasMore: boolean } };
    rules: [];
    access: { actors: ['gestor']; grants: ['gerirCadastrosFrota']; scope: 'organization' };
  };
}
