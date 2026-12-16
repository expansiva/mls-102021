/// <mls fileReference="_102021_/l2/agentReplayDecision/build485.ts" enhancement="_blank"/>

// l1_d1_485 s1: build replay485.json from fase3 needs (accepted routes only). The answer key stays out of the request.
// The alias `decision` needs 2 to 20 options (mls-base/skills/model_decision.md). A question whose real list has one
// option gets `no other option`, and that label is never an accepted answer.

import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE = '382f8d39:l1/manutencaoFrota/pipeline/agentDefsL1/fase3.json';
const CREATE = 'create new';
const ALONE = 'none: alone';
/** The alias rejects a question with one option. Motorista and PlanoManutencao have no internal in R1, and PlanoManutencao and Abastecimento have no sibling in R2. This label is never an accepted answer. */
const FLOOR = 'no other option';

const R1_TEXT = 'Which use case serves this need? An internal use case (scope or rule) is called by a business use case; it does not serve a route.';
const R2_SPLIT = ' The actor, paging or the fields shown are not a reason to split.';
const R2_TEXT = `These needs will get new use cases. Which other need of the same entity should share one use case with this need?${R2_SPLIT}`;
const R2B_TEXT = R2_TEXT.slice(0, -R2_SPLIT.length);
const R3_TEXT = 'Which existing use case serves this need? Choose create new when none fits.';

export interface NeedView {
  key: string;
  entity: string;
  purpose: string;
  params: unknown;
  wants: unknown;
  writes: unknown;
  rules: unknown;
}

export interface CatalogItem {
  name: string;
  entity: string;
  kind: string;
  purpose: string;
  input: string;
  output: string;
}

export interface Replay485Question { id: string; instructions: string; options: string[] }
export type Replay485Round = 'R1' | 'R2' | 'R2b' | 'R3';
export interface Replay485Pack { round: Replay485Round; pack: number; state: { needs: NeedView[]; catalog: CatalogItem[] }; questions: Replay485Question[] }
export interface Replay485Key {
  id: string;
  round: Replay485Round;
  needKey: string;
  group: string;
  /** One accepted index. The scorer of s3 uses `accepted`. */
  goldIndex: number;
  accepted: number[];
}
export interface Replay485File {
  schemaVersion: '485';
  source: string;
  packs: Replay485Pack[];
  key: Replay485Key[];
}

interface RawRoute { status?: string; page?: string; routeId?: string; needs?: Array<Record<string, unknown>> }
interface RawFile { routes?: RawRoute[] }

const GROUPS: Record<string, { entity: string; keys: string[] }> = {
  VL: { entity: 'Veiculo', keys: ['inicio_motorista.listarVeiculosAtribuidos#veiculosAtribuidos', 'manutencao_veiculo.listVeiculo#vehicleOptions', 'meus_veiculos_selecao.listarVeiculosAtribuidos#veiculosAtribuidos', 'veiculo_atribuido.listVeiculo#opcoesVeiculosAtribuidos', 'cadastro_veiculos.listarVeiculosFrota#listarVeiculosFrota', 'inicio_gestor.resumoFrota#veiculosDaFrota', 'veiculos_da_frota_selecao.listarVeiculosFrota#selecaoVeiculosFrota'] },
  VR: { entity: 'Veiculo', keys: ['cadastro_veiculos.obterVeiculo#veiculoSelecionado', 'veiculo_atribuido.carregarVeiculoAtribuido#conferenciaVeiculoAtribuido'] },
  VC: { entity: 'Veiculo', keys: ['cadastro_veiculos.cadastrarVeiculo#cadastroVeiculo'] },
  VU: { entity: 'Veiculo', keys: ['cadastro_veiculos.atualizarVeiculo#atualizacaoVeiculo'] },
  ML: { entity: 'Motorista', keys: ['cadastro_veiculos.listMotorista#motoristasAptosParaAtribuicao', 'inicio_gestor.resumoFrota#motoristasDaFrota'] },
  MR: { entity: 'Motorista', keys: ['motoristas.consultarMotorista#cadastroMotorista'] },
  PC: { entity: 'PlanoManutencao', keys: ['manutencao_veiculo.cadastrarPlano#cadastroPlanoPreventivo'] },
  AR: { entity: 'Abastecimento', keys: ['veiculo_atribuido.salvarAbastecimento#registroAbastecimento'] },
  ficha: { entity: 'Veiculo', keys: ['manutencao_veiculo.getManutencaoVeiculo#fichaManutencaoVeiculo'] },
};

const R3_NAME: Record<string, string> = {
  VL: 'listVehicles', VR: 'getVehicle', VC: 'registerVehicle', VU: 'updateVehicle',
  ML: 'listDrivers', MR: 'getDriver', PC: 'createMaintenancePlan', AR: 'recordRefueling',
};

const BUSINESS: CatalogItem[] = [
  { name: 'listVehicles', entity: 'Veiculo', kind: 'query', purpose: 'list the vehicles the actor may see, with optional search filters', input: '', output: '' },
  { name: 'getVehicle', entity: 'Veiculo', kind: 'query', purpose: 'read one vehicle by id', input: '', output: '' },
  { name: 'registerVehicle', entity: 'Veiculo', kind: 'cmd', purpose: 'create a vehicle, attach its driver', input: '', output: '' },
  { name: 'updateVehicle', entity: 'Veiculo', kind: 'cmd', purpose: 'update a vehicle and its driver', input: '', output: '' },
  { name: 'listDrivers', entity: 'Motorista', kind: 'query', purpose: 'list drivers of the organization', input: '', output: '' },
  { name: 'getDriver', entity: 'Motorista', kind: 'query', purpose: 'read one driver', input: '', output: '' },
  { name: 'createMaintenancePlan', entity: 'PlanoManutencao', kind: 'cmd', purpose: 'create a maintenance plan', input: '', output: '' },
  { name: 'recordRefueling', entity: 'Abastecimento', kind: 'cmd', purpose: 'record a refueling', input: '', output: '' },
];

const INTERNALS: CatalogItem[] = [
  { name: 'consultarVeiculosAtribuidos', entity: 'Veiculo', kind: 'scope', purpose: 'escopo do grant custom', input: '', output: '' },
  { name: 'quilometragemAtualIgualKmPainelAbastecimentoMaisRecente', entity: 'Veiculo', kind: 'rule', purpose: 'a regra do derived', input: '', output: '' },
  { name: 'registrarAbastecimento', entity: 'Abastecimento', kind: 'scope', purpose: 'escopo', input: '', output: '' },
];

const GROUP_OF = new Map<string, string>();
for (const [group, row] of Object.entries(GROUPS)) for (const key of row.keys) GROUP_OF.set(key, group);

function needKey(route: RawRoute, needId: string): string {
  const routeName = String(route.routeId ?? '').split('.').pop();
  return `${route.page}.${routeName}#${needId}`;
}

export function needsFromFase3(file: RawFile): NeedView[] {
  const out: NeedView[] = [];
  for (const route of file.routes ?? []) {
    if (route.status !== 'accepted') continue;
    for (const need of route.needs ?? []) {
      const key = needKey(route, String(need.needId ?? ''));
      const group = GROUP_OF.get(key);
      if (!group) throw new Error(`need ${key} is not in the gabarito`);
      out.push({
        key,
        entity: GROUPS[group].entity,
        purpose: need.purpose as string,
        params: need.params,
        wants: need.wants,
        writes: need.writes,
        rules: need.rules,
      });
    }
  }
  if (out.length !== 17) throw new Error(`expected 17 accepted needs, got ${out.length}`);
  return out;
}

function sameEntity(needs: NeedView[], entity: string): string[] {
  return needs.filter(item => item.entity === entity).map(item => item.key);
}

function withFloor(options: string[]): string[] {
  return options.length >= 2 ? options : [...options, FLOOR];
}

function question(round: Replay485Round, index: number, key: string, text: string, options: string[]): Replay485Question {
  if (options.length < 2 || options.length > 20) throw new Error(`${round} ${key} has ${options.length} options`);
  return { id: `${round.toLowerCase()}_${index}`, instructions: `Need ${key}. ${text}`, options };
}

function pointing(options: string[], names: string[]): number[] {
  const accepted = names.map(name => options.indexOf(name));
  if (accepted.some(index => index < 0)) throw new Error(`accepted name missing from ${options.join(' | ')}`);
  return accepted;
}

export function buildReplay485(file: RawFile): Replay485File {
  const needs = needsFromFase3(file);
  const packs: Replay485Pack[] = [];
  const key: Replay485Key[] = [];
  const shareOptions = (need: NeedView): string[] => {
    const others = sameEntity(needs, need.entity).filter(item => item !== need.key);
    return withFloor([...others, ALONE]);
  };
  const shareAccepted = (need: NeedView, options: string[]): string[] => {
    const group = GROUP_OF.get(need.key)!;
    if (group === 'ficha') return [ALONE, ...GROUPS.VR.keys].filter(name => options.includes(name));
    const siblings = GROUPS[group].keys.filter(item => item !== need.key);
    return siblings.length === 0 ? [ALONE] : siblings;
  };

  const rounds: Array<{ round: Replay485Round; text: string; catalog: CatalogItem[]; options: (need: NeedView) => string[]; accepted: (need: NeedView, options: string[]) => string[] }> = [
    {
      round: 'R1',
      text: R1_TEXT,
      catalog: INTERNALS,
      options: need => withFloor([...INTERNALS.filter(item => item.entity === need.entity).map(item => item.name), CREATE]),
      accepted: () => [CREATE],
    },
    { round: 'R2', text: R2_TEXT, catalog: [], options: shareOptions, accepted: shareAccepted },
    { round: 'R2b', text: R2B_TEXT, catalog: [], options: shareOptions, accepted: shareAccepted },
    {
      round: 'R3',
      text: R3_TEXT,
      catalog: [...BUSINESS, ...INTERNALS],
      options: need => {
        const names = [...BUSINESS, ...INTERNALS].filter(item => item.entity === need.entity).map(item => item.name);
        return [...names, CREATE];
      },
      accepted: need => {
        const group = GROUP_OF.get(need.key)!;
        if (group === 'ficha') return ['getVehicle', CREATE];
        return [R3_NAME[group]];
      },
    },
  ];

  rounds.forEach((spec, packIndex) => {
    const questions = needs.map((need, index) => question(spec.round, index, need.key, spec.text, spec.options(need)));
    questions.forEach((item, index) => {
      const accepted = pointing(item.options, spec.accepted(needs[index], item.options));
      key.push({ id: item.id, round: spec.round, needKey: needs[index].key, group: GROUP_OF.get(needs[index].key)!, goldIndex: accepted[0], accepted });
    });
    packs.push({ round: spec.round, pack: packIndex + 1, state: { needs, catalog: spec.catalog }, questions });
  });

  return { schemaVersion: '485', source: `mls-102047@${SOURCE}`, packs, key };
}

export function readFase3FromGit(repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../mls-102047')): RawFile {
  const text = execFileSync('git', ['show', SOURCE], { cwd: repo, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  return JSON.parse(text) as RawFile;
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const replay = buildReplay485(readFase3FromGit());
  writeFileSync(path.join(HERE, 'replay485.json'), `${JSON.stringify(replay, null, 2)}\n`);
}
