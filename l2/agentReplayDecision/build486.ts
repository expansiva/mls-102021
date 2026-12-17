/// <mls fileReference="_102021_/l2/agentReplayDecision/build486.ts" enhancement="_blank"/>

// l1_d1_486 s1a: build replay486.json (R1 and R3) from the needs and groups already exported by build485. The answer key stays out of the request.

import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildReplay485, readFase3FromGit, type CatalogItem, type NeedView } from '/_102021_/l2/agentReplayDecision/build485.js';

const ASK = 'Which available use case is closest to this request?';
const NONE = 'none';
const FICHA_TOUCHES = ['Veiculo', 'PlanoManutencao', 'OrdemManutencao'];

export interface Replay486Question { id: string; instructions: string; options: string[] }
export type Replay486Round = 'R1' | 'R3';
export interface Replay486Pack { round: Replay486Round; pack: number; state: { needs: NeedView[]; catalog: CatalogItem[] }; questions: Replay486Question[] }
export interface Replay486Key { id: string; round: Replay486Round; needKey: string; group: string; accepted: string[] }
export interface Replay486Need { needKey: string; entity: string; touches: string[] }
export interface Replay486Group { members: string[]; partitions: string[][][] }
export interface Replay486File {
  schemaVersion: '486';
  source: string;
  packs: Replay486Pack[];
  key: Replay486Key[];
  needs: Replay486Need[];
  groups: Record<string, Replay486Group>;
}

const CATALOG: CatalogItem[] = [
  { name: 'listVehicles', entity: 'Veiculo', kind: 'business', purpose: 'list vehicles the actor may see, with optional search filters', input: 'search?, plate?', output: 'rows: Vehicle[] (with current mileage)' },
  { name: 'getVehicle', entity: 'Veiculo', kind: 'business', purpose: 'read one vehicle', input: 'id', output: 'vehicle: Vehicle (with current mileage)' },
  { name: 'registerVehicle', entity: 'Veiculo', kind: 'business', purpose: 'create a vehicle and attach its driver', input: 'vehicle fields, driverId?', output: 'vehicle' },
  { name: 'updateVehicle', entity: 'Veiculo', kind: 'business', purpose: 'update a vehicle and its driver', input: 'id, version, vehicle fields, driverId?', output: 'vehicle' },
  { name: 'listDrivers', entity: 'Motorista', kind: 'business', purpose: 'list drivers of the organization', input: '—', output: 'rows: Driver[]' },
  { name: 'getDriver', entity: 'Motorista', kind: 'business', purpose: 'read one driver', input: 'id', output: 'driver' },
  { name: 'createMaintenancePlan', entity: 'PlanoManutencao', kind: 'business', purpose: 'create a maintenance plan', input: 'plan fields, vehicleId', output: 'plan' },
  { name: 'recordRefueling', entity: 'Abastecimento', kind: 'business', purpose: 'record a refueling', input: 'refueling fields, vehicleId', output: 'refueling' },
  { name: 'consultarVeiculosAtribuidos', entity: 'Veiculo', kind: 'scope', purpose: 'keep the vehicles assigned to the driver actor', input: 'records: Vehicle[]', output: 'visible: Vehicle[]' },
  { name: 'registrarAbastecimento', entity: 'Abastecimento', kind: 'scope', purpose: 'keep refuelings of vehicles assigned to the driver actor', input: 'records', output: 'visible' },
  { name: 'quilometragemAtualIgualKmPainelAbastecimentoMaisRecente', entity: 'Veiculo', kind: 'rule', purpose: 'current mileage = dashboard km of the latest refueling', input: 'vehicleId', output: 'quilometragemAtual?' },
];

const R3_ACCEPTED: Record<string, string[]> = {
  VL: ['listVehicles'],
  VR: ['getVehicle'],
  VC: ['registerVehicle'],
  VU: ['updateVehicle'],
  ML: ['listDrivers'],
  MR: ['getDriver'],
  PC: ['createMaintenancePlan'],
  AR: ['recordRefueling'],
  ficha: ['getVehicle', 'listVehicles', NONE],
};

const INTERNALS = CATALOG.filter(item => item.kind === 'scope' || item.kind === 'rule');
const SCOPE_FOR_DRIVER_LISTS = 'consultarVeiculosAtribuidos';

function groupsOf(file: ReturnType<typeof buildReplay485>): Record<string, Replay486Group> {
  const members = new Map<string, string[]>();
  for (const item of file.key) {
    if (item.round !== 'R3') continue;
    const list = members.get(item.group) ?? [];
    list.push(item.needKey);
    members.set(item.group, list);
  }
  const vl = members.get('VL') ?? [];
  const driver = vl.filter(key => key.includes('Atribuidos'));
  const gestor = vl.filter(key => !key.includes('Atribuidos'));
  const vr = members.get('VR') ?? [];
  const groups: Record<string, Replay486Group> = {
    VL: { members: vl, partitions: [[vl], [gestor, driver]] },
    VR: { members: vr, partitions: [[vr], vr.map(key => [key])] },
  };
  for (const [group, list] of members) {
    if (group === 'VL' || group === 'VR') continue;
    groups[group] = { members: list, partitions: [[list]] };
  }
  return groups;
}

export function buildReplay486(file: Parameters<typeof buildReplay485>[0]): Replay486File {
  const prior = buildReplay485(file);
  const needs = prior.packs[0].state.needs;
  const groupOf = new Map(prior.key.filter(item => item.round === 'R3').map(item => [item.needKey, item.group]));
  const groups = groupsOf(prior);
  const packs: Replay486Pack[] = [];
  const key: Replay486Key[] = [];

  const rounds: Array<{ round: Replay486Round; catalog: CatalogItem[]; accepted: (need: NeedView) => string[] }> = [
    {
      round: 'R1',
      catalog: INTERNALS,
      accepted: need => (groupOf.get(need.key) === 'VL' && need.key.includes('Atribuidos') ? [SCOPE_FOR_DRIVER_LISTS] : []),
    },
    {
      round: 'R3',
      catalog: CATALOG,
      accepted: need => {
        const group = groupOf.get(need.key);
        if (!group || !R3_ACCEPTED[group]) throw new Error(`need ${need.key} has no accepted use case`);
        return R3_ACCEPTED[group];
      },
    },
  ];

  rounds.forEach((spec, packIndex) => {
    const options = [...spec.catalog.map(item => item.name), NONE];
    if (options.length < 2 || options.length > 20) throw new Error(`${spec.round} has ${options.length} options`);
    const questions = needs.map((need, index) => ({
      id: `${spec.round.toLowerCase()}_${index}`,
      instructions: `Need ${need.key}. ${ASK}`,
      options,
    }));
    questions.forEach((item, index) => {
      const accepted = spec.accepted(needs[index]);
      const known = spec.round === 'R1' ? spec.catalog.map(entry => entry.name) : item.options;
      if (accepted.some(name => !known.includes(name))) throw new Error(`${item.id} accepted name is not available`);
      key.push({ id: item.id, round: spec.round, needKey: needs[index].key, group: groupOf.get(needs[index].key)!, accepted });
    });
    packs.push({ round: spec.round, pack: packIndex + 1, state: { needs, catalog: spec.catalog }, questions });
  });

  return {
    schemaVersion: '486',
    source: prior.source,
    packs,
    key,
    needs: needs.map(need => ({
      needKey: need.key,
      entity: need.entity,
      touches: groupOf.get(need.key) === 'ficha' ? [...FICHA_TOUCHES] : [need.entity],
    })),
    groups,
  };
}

const HERE = path.dirname(fileURLToPath(import.meta.url));
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const replay = buildReplay486(readFase3FromGit());
  writeFileSync(path.join(HERE, 'replay486.json'), `${JSON.stringify(replay, null, 2)}\n`);
}
