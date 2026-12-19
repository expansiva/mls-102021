/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/openMaintenanceOrder.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';
import type { PlanoManutencao } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/PlanoManutencao.js';
import type { Veiculo } from '/_102047_/l1/manutencaoFrota/layer_3_domain/entities/Veiculo.js';

export interface openMaintenanceOrderInput {
  actor: SessionActor;
  veiculoId: Veiculo;
  planoManutencaoId?: PlanoManutencao;
  motivo: string;
  dataEntrada: string;
  dataSaida?: string;
  oficina: string;
  descricao: string;
  custo?: string;
}

export interface openMaintenanceOrderOutput {
  id: string;
  veiculoId: Veiculo;
  planoManutencaoId?: PlanoManutencao;
  motivo: string;
  dataEntrada: string;
  dataSaida?: string;
  oficina: string;
  descricao: string;
  custo?: string;
}

export async function openMaintenanceOrder(input: openMaintenanceOrderInput, ports: Ports): Promise<openMaintenanceOrderOutput> {
/**
 * Opens a maintenance order in a transaction; it does not read existing records.
 * Applies dataSaidaAposDataEntrada and motivoCoerenteComPlano.
 */
if (!input.actor.roles.includes("gestor")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}

if (input.dataSaida != null && input.dataSaida <= input.dataEntrada) {
  throw Object.assign(
    new Error("The maintenance order exit date, when provided, must be later than the entry date."),
    { code: "dataSaidaAposDataEntrada" }
  );
}
if (
  (input.motivo === "preventivaVencida" && input.planoManutencaoId == null) ||
  (input.motivo === "defeito" && input.planoManutencaoId != null)
) {
  throw Object.assign(
    new Error("The maintenance order reason must be coherent with the plan: preventive-expiry orders reference the expired plan and defect orders reference no plan."),
    { code: "motivoCoerenteComPlano" }
  );
}

return ports.transaction(async (tx) => {
  const order = await tx.ordemManutencao.create({
    veiculoId: input.veiculoId.id,
    ...(input.planoManutencaoId !== undefined && { planoManutencaoId: input.planoManutencaoId.id }),
    motivo: input.motivo as "preventivaVencida" | "defeito",
    dataEntrada: input.dataEntrada,
    ...(input.dataSaida !== undefined && { dataSaida: input.dataSaida }),
    details: {
      oficina: input.oficina,
      descricao: input.descricao,
      ...(input.custo !== undefined && { custo: input.custo })
    }
  });
  await (tx as typeof tx & { events: { ordemManutencaoAberta(record: typeof order): Promise<void> } }).events.ordemManutencaoAberta(order);
  return {
    id: order.id,
    veiculoId: input.veiculoId,
    ...(input.planoManutencaoId !== undefined && { planoManutencaoId: input.planoManutencaoId }),
    motivo: order.motivo,
    dataEntrada: order.dataEntrada,
    ...(order.dataSaida !== undefined && { dataSaida: order.dataSaida }),
    oficina: order.details.oficina,
    descricao: order.details.descricao,
    ...(order.details.custo !== undefined && { custo: order.details.custo })
  };
});
}
