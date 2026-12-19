/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_2_application/usecases/recordRefueling.ts" enhancement="_blank"/>

import type { Ports, SessionActor } from '/_102047_/l1/manutencaoFrota/layer_2_application/ports/Ports.js';

export interface recordRefuelingInput {
  actor: SessionActor;
  veiculoId: string;
  data: string;
  details: {
    litros: number;
    valor: string;
    kmPainel: number;
  };
}

export interface recordRefuelingOutput {
  id: string;
  version: number;
  veiculoId: string;
  data: string;
  details: {
    litros: number;
    valor: string;
    kmPainel: number;
  };
}

export async function recordRefueling(input: recordRefuelingInput, ports: Ports): Promise<recordRefuelingOutput> {
/**
 * Records a refueling and publishes its registration event; it does not write the vehicle.
 * Applies abastecimentoValoresPositivos, abastecimentoKmMonotono,
 * abastecimentoVeiculoAtribuidoAoMotorista, and
 * quilometragemAtualIgualKmPainelAbastecimentoMaisRecente.
 */
return ports.transaction(async (ports) => {
  if (!(input.details.litros > 0) || !(Number(input.details.valor) > 0)) {
    throw Object.assign(new Error('Liters and value must be greater than zero.'), {
      code: 'abastecimentoValoresPositivos',
    });
  }

  const veiculo = await ports.veiculo.read_byId(input.veiculoId);
  if (
    !veiculo ||
    input.actor.mdmId === null ||
    veiculo.details.manutencaoFrota?.motoristaId !== input.actor.mdmId
  ) {
    throw Object.assign(new Error('Vehicle not found.'), { code: 'NOT_FOUND' });
  }

  const abastecimentos = await ports.abastecimento.listByForeignKey('veiculoId', input.veiculoId);
  if (abastecimentos.some((item) => input.details.kmPainel < item.details.kmPainel)) {
    throw Object.assign(new Error('Panel mileage cannot be less than a previous refueling mileage.'), {
      code: 'abastecimentoKmMonotono',
    });
  }

  const eventPorts = ports as unknown as {
    events?: {
      abastecimentoRegistrado(record: Awaited<ReturnType<typeof ports.abastecimento.create>>): Promise<void>;
    };
  };
  if (!eventPorts.events) {
    throw Object.assign(new Error('Refueling event publisher is unavailable.'), {
      code: 'EVENT_PUBLISHER_UNAVAILABLE',
    });
  }

  const record = await ports.abastecimento.create({
    veiculoId: input.veiculoId,
    data: input.data,
    details: {
      litros: input.details.litros,
      valor: input.details.valor,
      kmPainel: input.details.kmPainel,
    },
  });
  await eventPorts.events.abastecimentoRegistrado(record);
  return {
    id: record.id,
    version: record.version,
    veiculoId: record.veiculoId,
    data: record.data,
    details: {
      litros: record.details.litros,
      valor: record.details.valor,
      kmPainel: record.details.kmPainel,
    },
  };
});
}
