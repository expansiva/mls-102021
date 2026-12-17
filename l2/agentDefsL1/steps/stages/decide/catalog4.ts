/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/decide/catalog4.ts" enhancement="_blank"/>

import type { ModuleInventory } from '/_102021_/l2/agentDefsL1/steps/inventory.js';
import { derivedRulesOf } from '/_102021_/l2/agentDefsL1/steps/stages/endpoints/endpointRequests.js';
import { ruleOwner, scopeContract, type StageUsecaseSourceFile } from '/_102021_/l2/agentDefsL1/steps/stages/usecases/buildStageUsecases.js';

/** A business use case already on disk. Internals are not in this list. */
export interface BusinessUsecase {
  name: string;
  /** Request keys the def serves. */
  origin: string[];
  purpose: string;
  input: string;
  output: string;
  entity: string;
}

/** A scope or a derived rule the code declares as callable. */
export interface CallableInternal {
  kind: 'scope' | 'rule';
  name: string;
  entity: string;
  purpose: string;
  input: string;
  output: string;
}

/** Business use cases in `layer_2_application/usecases/*.defs.ts`. Skips `usecases/scopes/` and rule use cases. */
export function businessCatalog(usecaseFiles: readonly StageUsecaseSourceFile[]): BusinessUsecase[] {
  const out: BusinessUsecase[] = [];
  for (const file of usecaseFiles) {
    if (!isBusinessUsecasePath(file.path)) continue;
    const body = parseDefinition(file.text);
    if (body.artifactType !== 'l1Usecase') continue;
    const name = text(body.usecaseId) || text(body.name);
    if (!name) continue;
    out.push({
      name,
      origin: servesKeys(body.serves),
      purpose: text(body.purpose),
      input: fieldsText(body.input),
      output: fieldsText(body.output),
      entity: entityOf(body),
    });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

/**
 * One callable per custom grant and one per rule a derived def lists (`derivedRulesOf`).
 */
export function internalsOf(
  inventory: ModuleInventory,
  stage1: readonly StageUsecaseSourceFile[],
  stage2: readonly StageUsecaseSourceFile[],
): CallableInternal[] {
  const scopes = inventory.grants
    .filter(grant => grant.scopeMode === 'custom')
    .slice()
    .sort((a, b) => a.grantId.localeCompare(b.grantId, 'en'))
    .map(grant => {
      const entity = grant.entityRefs[0] ?? '';
      const contract = scopeContract(entity);
      return {
        kind: 'scope' as const,
        name: grant.grantId,
        entity,
        purpose: grant.description || grant.scopeDescription,
        input: contract.input.map(field => `${field.name}: ${field.type}`).join(', '),
        output: contract.output.map(field => `${field.name}: ${field.type}`).join(', '),
      };
    });
  const textOf = new Map(inventory.rules.map(rule => [rule.ruleId, rule.text]));
  const ruleIds = derivedCalculationRules(stage1, stage2, textOf);
  const rules = ruleIds
    .filter(ruleId => (textOf.get(ruleId) ?? '') !== '')
    .map(ruleId => ({
      kind: 'rule' as const,
      name: ruleId,
      entity: ruleOwner(ruleId, inventory),
      purpose: textOf.get(ruleId) ?? '',
      input: '',
      output: '',
    }));
  return [...scopes, ...rules];
}

/**
 * Rules that calculate a derived field, as the derived defs of the module list them. A module with no derived def has none here:
 * a rule that two or more use cases apply becomes an internal after the decision, derived or not.
 */
function derivedCalculationRules(
  stage1: readonly StageUsecaseSourceFile[],
  stage2: readonly StageUsecaseSourceFile[],
  textOf: ReadonlyMap<string, string>,
): string[] {
  const listed = [...new Set([...derivedRulesOf(stage1, stage2).values()].flat())];
  return listed.filter(ruleId => (textOf.get(ruleId) ?? '') !== '').sort((a, b) => a.localeCompare(b, 'en'));
}

function isBusinessUsecasePath(filePath: string): boolean {
  const normalized = filePath.split('\\').join('/');
  if (!normalized.includes('layer_2_application/usecases/')) return false;
  if (normalized.includes('/usecases/scopes/')) return false;
  return normalized.endsWith('.defs.ts');
}

function servesKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const keys: string[] = [];
  for (const item of value) {
    const row = record(item);
    const key = text(row.needId);
    if (key && !keys.includes(key)) keys.push(key);
  }
  return keys;
}

function entityOf(body: Record<string, unknown>): string {
  if (typeof body.entity === 'string' && body.entity) return body.entity;
  for (const list of [body.reads, body.writes]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const entity = text(record(item).entity);
      if (entity) return entity;
    }
  }
  return '';
}

function fieldsText(value: unknown): string {
  const row = record(value);
  const names = Object.keys(row);
  if (names.length === 0) return '';
  return names.map(name => {
    const field = record(row[name]);
    const type = text(field.type);
    const optional = field.required === false ? '?' : '';
    return type ? `${name}${optional}: ${type}` : name;
  }).join(', ');
}

function parseDefinition(text: string): Record<string, unknown> {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return {};
  try {
    return record(JSON.parse(text.slice(start, end + 1)) as unknown);
  } catch {
    return {};
  }
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
