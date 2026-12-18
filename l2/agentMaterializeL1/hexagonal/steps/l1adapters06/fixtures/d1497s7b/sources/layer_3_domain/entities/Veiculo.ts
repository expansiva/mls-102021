/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.ts" enhancement="_blank"/>

export const storage = "mdm" as const;

export type Veiculo = {
  /** writtenBy: system */
  id: string;
  /** writtenBy: system */
  version: number;
  details: {
    identification?: {
      /** writtenBy: module */
      name: string;
      /** writtenBy: module */
      countryCode: string;
    };
    base?: unknown;
    assetVehicle?: {
      /** writtenBy: module */
      plate: string;
      /** writtenBy: module */
      model: string;
      /** writtenBy: module */
      year: number;
    };
    /** writtenBy: organization */
    general?: Record<string, unknown>;
    manutencaoFrota?: {
      /** writtenBy: module; id of Motorista */
      motoristaId?: string;
      /** derived */
      quilometragemAtual?: number;
    };
  };
};
