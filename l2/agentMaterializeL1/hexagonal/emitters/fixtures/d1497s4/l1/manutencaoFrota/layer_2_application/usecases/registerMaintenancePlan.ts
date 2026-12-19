/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/registerMaintenancePlan.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';

export interface registerMaintenancePlanInput {
  actor: SessionActor;
  veiculoId: string;
  tipo: string;
  intervalo: number;
  kmProximaPreventiva?: number;
}

export interface registerMaintenancePlanOutput {
  id: string;
  veiculoId: string;
  tipo: string;
  intervalo: number;
  kmProximaPreventiva?: number;
}

export async function registerMaintenancePlan(input: registerMaintenancePlanInput, ports: Ports): Promise<registerMaintenancePlanOutput> {
/**
 * Registers a preventive maintenance plan and publishes its creation event; it does not read existing records.
 * Applies planoPreventivaPeriodicidadePorKmOuMeses, with intervals in km or months according to the type.
 */
if (!input.actor.roles.includes("gestor")) {
  throw Object.assign(new Error("The actor is not allowed."), { code: "FORBIDDEN_ACTOR" });
}
if (input.tipo !== "km" && input.tipo !== "months") {
  throw Object.assign(new Error("The periodicity type must be km or months."), { code: "INVALID_PERIODICITY" });
}
const tipo = input.tipo;
return ports.transaction(async (tx) => {
  const plan = await tx.planoManutencao.create({
    veiculoId: input.veiculoId,
    details: {
      periodicidade: { tipo, intervalo: input.intervalo },
      ...(input.kmProximaPreventiva !== undefined ? { kmProximaPreventiva: input.kmProximaPreventiva } : {})
    }
  });
  await (tx as Ports & { events: { planoManutencaoCadastrado(record: typeof plan): Promise<void> } }).events.planoManutencaoCadastrado(plan);
  return {
    id: plan.id,
    veiculoId: plan.veiculoId,
    tipo: plan.details.periodicidade.tipo,
    intervalo: plan.details.periodicidade.intervalo,
    ...(plan.details.kmProximaPreventiva !== undefined ? { kmProximaPreventiva: plan.details.kmProximaPreventiva } : {})
  };
});
}
