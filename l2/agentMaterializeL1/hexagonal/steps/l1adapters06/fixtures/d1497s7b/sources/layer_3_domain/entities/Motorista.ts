/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/entities/Motorista.ts" enhancement="_blank"/>

export const storage = "mdm" as const;

export type Motorista = {
  /** writtenBy: system */
  id: string;
  /** writtenBy: system */
  version: number;
  details: {
    identification?: {
      /** writtenBy: system */
      subtype: "Person";
      /** writtenBy: module */
      name: string;
      /** writtenBy: system */
      status: "Active" | "Inactive" | "Merged" | "Blocked";
    };
    base?: unknown;
    person?: unknown;
    /** writtenBy: organization */
    general?: Record<string, unknown>;
    manutencaoFrota?: {
      /** derived */
      loginEmail?: string;
    };
  };
};
