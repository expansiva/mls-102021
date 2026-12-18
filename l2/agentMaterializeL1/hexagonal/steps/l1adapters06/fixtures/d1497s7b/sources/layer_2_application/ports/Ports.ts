/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.ts" enhancement="_blank"/>

import type { AbastecimentoPort } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/AbastecimentoPort.js';
import type { MotoristaPort } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/MotoristaPort.js';
import type { OrdemManutencaoPort } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/OrdemManutencaoPort.js';
import type { PlanoManutencaoPort } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/PlanoManutencaoPort.js';
import type { VeiculoPort } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/VeiculoPort.js';

export interface SessionActor {
  mdmId: string | null;
  organization: string;
  roles: string[];
}

export interface Ports {
  abastecimento: AbastecimentoPort;
  motorista: MotoristaPort;
  ordemManutencao: OrdemManutencaoPort;
  planoManutencao: PlanoManutencaoPort;
  veiculo: VeiculoPort;
  readonly sessionActor: SessionActor;
  /** Runs the callback inside the transaction recorded on the context, or opens one. */
  transaction<T>(cb: (ports: Ports) => Promise<T>): Promise<T>;
}

export const events = [
  { name: "abastecimentoRegistrado", on: "Abastecimento.create", entity: "Abastecimento" },
  { name: "planoManutencaoCadastrado", on: "PlanoManutencao.create", entity: "PlanoManutencao" },
  { name: "ordemManutencaoAberta", on: "OrdemManutencao.create", entity: "OrdemManutencao" },
] as const;
