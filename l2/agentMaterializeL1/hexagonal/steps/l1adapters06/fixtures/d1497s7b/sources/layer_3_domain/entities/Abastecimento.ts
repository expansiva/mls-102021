/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Abastecimento.ts" enhancement="_blank"/>

export const storage = "table" as const;

export type Abastecimento = {
  /** writtenBy: system */
  id: string;
  /** writtenBy: system */
  version: number;
  /** writtenBy: module; id of Veiculo */
  veiculoId: string;
  /** writtenBy: module */
  data: string;
  details: {
    /** writtenBy: module */
    litros: number;
    /** writtenBy: module */
    valor: string;
    /** writtenBy: module */
    kmPainel: number;
  };
};
