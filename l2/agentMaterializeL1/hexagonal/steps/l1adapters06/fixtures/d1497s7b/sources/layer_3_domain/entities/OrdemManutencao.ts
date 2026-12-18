/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/OrdemManutencao.ts" enhancement="_blank"/>

export const storage = "table" as const;

export type OrdemManutencao = {
  /** writtenBy: system */
  id: string;
  /** writtenBy: system */
  version: number;
  /** writtenBy: module; id of Veiculo */
  veiculoId: string;
  /** writtenBy: module; id of PlanoManutencao */
  planoManutencaoId?: string;
  /** writtenBy: module */
  motivo: "preventivaVencida" | "defeito";
  /** writtenBy: module */
  dataEntrada: string;
  /** writtenBy: module */
  dataSaida?: string;
  details: {
    /** writtenBy: module */
    oficina: string;
    /** writtenBy: module */
    descricao: string;
    /** writtenBy: module */
    custo?: string;
  };
};
