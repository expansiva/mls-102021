/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_1_external/http_controllers/veiculos_da_frota_selecao.ts" enhancement="_blank"/>

import { AppError, type BffResponse, type ControllerRoute, type IRequestEnvelope } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { Veiculos_da_frota_selecaoContracts } from '/_102047_/l2/manutencaoFrota/web/contracts/veiculos_da_frota_selecao.defs.js';
import { actorOf, authorizeRoute, callRead, callWrite, checkInput, pick, projectOutput } from '/_102047_/l1/manutencaoFrota/layer_1_external/assembly.js';
import { listFleetVehicles } from '/_102047_/l1/manutencaoFrota/layer_2_application/usecases/listFleetVehicles.js';
import { registerMaintenancePlan } from '/_102047_/l1/manutencaoFrota/layer_2_application/usecases/registerMaintenancePlan.js';

const STATUS = {"notFound":404,"conflict":409,"forbidden":403,"ruleViolation":422,"unavailable":501} as const;

export const routes: ControllerRoute[] = [
  { key: 'manutencaoFrota.veiculos_da_frota_selecao.listarVeiculosFrota', handler: manutencaoFrota_veiculos_da_frota_selecao_listarVeiculosFrota },
  { key: 'manutencaoFrota.veiculos_da_frota_selecao.cadastrarPlano', handler: manutencaoFrota_veiculos_da_frota_selecao_cadastrarPlano },
];

export async function manutencaoFrota_veiculos_da_frota_selecao_listarVeiculosFrota(input: IRequestEnvelope): Promise<BffResponse> {
  const roles = authorizeRoute(input, { actors: ["gestor"], grants: ["gerirCadastrosFrota"] });
  const actor = actorOf(input.ctx, roles);
  const data = await callRead(input.ctx, listFleetVehicles, {});
  return { ok: true, data, error: null };
}

export async function manutencaoFrota_veiculos_da_frota_selecao_cadastrarPlano(input: IRequestEnvelope): Promise<BffResponse> {
  const roles = authorizeRoute(input, { actors: ["gestor"], grants: ["gerirManutencao"] });
  const actor = actorOf(input.ctx, roles);
  const data = await callWrite(input.ctx, registerMaintenancePlan, { veiculoId: '', tipo: 'km', intervalo: 1, actor });
  return { ok: true, data, error: null };
}
