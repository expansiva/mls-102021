/// <mls fileReference="_102047_/l1/compras/layer_1_external/http_controllers/painel_compras.ts" enhancement="_blank"/>

import { AppError, type BffResponse, type ControllerRoute, type IRequestEnvelope } from '/_102034_/l1/server/layer_2_controllers/contracts.js';
import type { Painel_comprasContracts } from '/_102047_/l2/compras/web/contracts/painel_compras.defs.js';
import { actorOf, authorizeRoute, callRead, callWrite, checkInput, pick, projectOutput } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_1_external/assembly.js';
import { authorizeRequest } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_2_application/usecases/authorizeRequest.js';
import { rejectRequest } from '/_102021_/l2/agentMaterializeL1/fixtures/comprasCopy/l1/compras/layer_2_application/usecases/rejectRequest.js';

const STATUS = {"notFound":404,"conflict":409,"forbidden":403,"ruleViolation":422,"unavailable":501} as const;

export const routes: ControllerRoute[] = [
  { key: 'compras.painel_compras.autorizarSolicitacao', handler: compras_painel_compras_autorizarSolicitacao },
  { key: 'compras.painel_compras.carregarPainel', handler: compras_painel_compras_carregarPainel },
  { key: 'compras.painel_compras.carregarResumo', handler: compras_painel_compras_carregarResumo },
  { key: 'compras.painel_compras.listarSolicitacoesPendentes', handler: compras_painel_compras_listarSolicitacoesPendentes },
  { key: 'compras.painel_compras.rejeitarSolicitacao', handler: compras_painel_compras_rejeitarSolicitacao },
];

export async function compras_painel_compras_autorizarSolicitacao(input: IRequestEnvelope): Promise<BffResponse> {
  const roles = authorizeRoute(input, { actors: ["gerenteCompras"], grants: ["autorizarSolicitacoes","acompanharPainelCompras"] });
  const actor = actorOf(input.ctx, roles);
  const result = await callWrite(input.ctx, authorizeRequest, {
  id: pick(input.request.params, 'id') as string,
  version: pick(input.request.params, 'version') as number,
  opcaoEscolhidaId: pick(input.request.params, 'opcaoEscolhidaId') as string,
  actor,
  });
  const data = projectOutput({ result }, {
  'solicitacao.id': 'result.solicitacao.id',
  'solicitacao.version': 'result.solicitacao.version',
  'solicitacao.numero': 'result.solicitacao.numero',
  'solicitacao.status': 'result.solicitacao.status',
  'solicitacao.opcaoEscolhidaId': 'result.solicitacao.opcaoEscolhidaId',
  'solicitacao.details.motivoRejeicao': 'result.solicitacao.details.motivoRejeicao',
  });
  return { ok: true, data, error: null };
}

export async function compras_painel_compras_carregarPainel(input: IRequestEnvelope): Promise<BffResponse> {
  const roles = authorizeRoute(input, { actors: ["gerenteCompras"], grants: ["autorizarSolicitacoes","acompanharPainelCompras"] });
  const actor = actorOf(input.ctx, roles);
  throw new AppError('NOT_FOUND', 'Dashboard data is unavailable', STATUS.unavailable);
}

export async function compras_painel_compras_carregarResumo(input: IRequestEnvelope): Promise<BffResponse> {
  const roles = authorizeRoute(input, { actors: ["gerenteCompras"], grants: ["autorizarSolicitacoes","acompanharPainelCompras"] });
  const actor = actorOf(input.ctx, roles);
  throw new AppError('NOT_FOUND', 'Resumo de compras indisponível.', STATUS.unavailable);
}

export async function compras_painel_compras_listarSolicitacoesPendentes(input: IRequestEnvelope): Promise<BffResponse> {
  const roles = authorizeRoute(input, { actors: ["gerenteCompras"], grants: ["autorizarSolicitacoes","acompanharPainelCompras"] });
  const actor = actorOf(input.ctx, roles);
  throw new AppError('NOT_FOUND', 'Não é possível calcular a página de solicitações pendentes com os candidatos disponíveis.', STATUS.unavailable);
}

export async function compras_painel_compras_rejeitarSolicitacao(input: IRequestEnvelope): Promise<BffResponse> {
  const roles = authorizeRoute(input, { actors: ["gerenteCompras"], grants: ["autorizarSolicitacoes","acompanharPainelCompras"] });
  const actor = actorOf(input.ctx, roles);
  const result = await callWrite(input.ctx, rejectRequest, {
  id: pick(input.request.params, 'id') as string,
  version: pick(input.request.params, 'version') as number,
  details: {
    motivoRejeicao: pick(input.request.params, 'details.motivoRejeicao') as string,
  },
  actor,
  });
  const data = projectOutput({ result }, {
  'solicitacao.id': 'result.solicitacao.id',
  'solicitacao.version': 'result.solicitacao.version',
  'solicitacao.numero': 'result.solicitacao.numero',
  'solicitacao.status': 'result.solicitacao.status',
  'solicitacao.opcaoEscolhidaId': 'result.solicitacao.opcaoEscolhidaId',
  'solicitacao.details.motivoRejeicao': 'result.solicitacao.details.motivoRejeicao',
  });
  return { ok: true, data, error: null };
}
