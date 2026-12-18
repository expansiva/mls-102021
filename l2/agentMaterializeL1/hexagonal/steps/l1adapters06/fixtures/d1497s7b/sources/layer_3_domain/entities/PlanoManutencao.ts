/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/PlanoManutencao.ts" enhancement="_blank"/>

export const storage = "table" as const;

export type PlanoManutencao = {
  /** writtenBy: system */
  id: string;
  /** writtenBy: system */
  version: number;
  /** writtenBy: module; id of Veiculo */
  veiculoId: string;
  details: {
    periodicidade: {
      /** writtenBy: module */
      tipo: "km" | "months";
      /** writtenBy: module */
      intervalo: number;
    };
    /** writtenBy: module */
    kmProximaPreventiva?: number;
  };
};
