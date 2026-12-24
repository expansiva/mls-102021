/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeInputSchema.ts" enhancement="_blank"/>

/** d1_548 s1. What a route accepts, by code, from the L2 contract and the L4 ontology. No model. The types mirror `_102034_` `layer_2_controllers/routeInput.ts`. */

import ts from 'typescript';
import { fieldKind, literalText, member, nameOf, readContractRoute, routeEntity, type ContractRoute, type OntologyEntityFacts, type RouteWire } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/routeDescription.js';

export interface ObjectSchema {
  type: 'object';
  properties: Record<string, ValueSchema>;
  required?: string[];
  additionalProperties: boolean;
  nullable?: true;
}
export interface ListSchema { type: 'array'; items: ValueSchema; nullable?: true }
export interface TextSchema { type: 'string'; minLength?: number; pattern?: string; enum?: Array<string | null>; nullable?: true }
export interface NumericSchema { type: 'number' | 'integer'; minimum?: number; nullable?: true }
export interface FlagSchema { type: 'boolean'; nullable?: true }
export type ValueSchema = ObjectSchema | ListSchema | TextSchema | NumericSchema | FlagSchema;
export type RouteInputSchema = ObjectSchema;

const MONEY_PATTERN = '^-?[0-9]+(\\.[0-9]+)?$';

interface Walk {
  routeKey: string;
  contract: ContractRoute;
  entity: OntologyEntityFacts | undefined;
  entities: ReadonlyMap<string, OntologyEntityFacts>;
}

function unsaid(walk: Walk, path: string, what: string): never {
  throw new Error(`the route ${walk.routeKey} has an input the check cannot say: ${path || '(the whole input)'} is ${what}`);
}

const isNull = (node: ts.TypeNode): boolean => ts.isLiteralTypeNode(node) && node.literal.kind === ts.SyntaxKind.NullKeyword;

function scalar(walk: Walk, path: string, wire: RouteWire): ValueSchema {
  if (wire === 'boolean') return { type: 'boolean' };
  const kind = fieldKind(path, wire, walk.entity, walk.entities);
  if (wire === 'number') {
    if (path === 'page' || path === 'pageSize') return { type: 'integer', minimum: 1 };
    return { type: kind.role === 'version' || kind.type === 'integer' ? 'integer' : 'number' };
  }
  if (wire === 'money') return { type: 'string', pattern: MONEY_PATTERN };
  return { type: 'string', ...(kind.role === 'ref' ? { minLength: 1 } : {}) };
}

function objectOf(walk: Walk, members: ts.NodeArray<ts.TypeElement>, path: string, seen: ReadonlySet<string>): ObjectSchema {
  const properties: Record<string, ValueSchema> = {};
  const required: string[] = [];
  for (const item of members) {
    if (!ts.isPropertySignature(item) || !item.type || !nameOf(item.name)) unsaid(walk, path, 'an open object');
    const name = nameOf(item.name);
    properties[name] = schemaOf(walk, item.type, path ? `${path}.${name}` : name, seen);
    if (!item.questionToken) required.push(name);
  }
  return { type: 'object', properties, ...(required.length ? { required } : {}), additionalProperties: false };
}

function unionOf(walk: Walk, node: ts.UnionTypeNode, path: string, seen: ReadonlySet<string>): ValueSchema {
  const defined = node.types.filter(part => part.kind !== ts.SyntaxKind.UndefinedKeyword);
  const parts = defined.filter(part => !isNull(part));
  const nullable = parts.length < defined.length;
  let schema: ValueSchema;
  if (parts.length === 1) schema = schemaOf(walk, parts[0]!, path, seen);
  else {
    const values = parts.map(literalText);
    if (!values.length || !values.every(Boolean)) unsaid(walk, path, parts.some(part => ts.isTypeLiteralNode(part) || ts.isTypeReferenceNode(part)) ? 'a union of objects' : 'a union of types');
    schema = { type: 'string', enum: values };
  }
  if (!nullable) return schema;
  if (schema.type === 'string' && schema.enum) return { ...schema, enum: [...schema.enum.filter(value => value !== null), null], nullable: true };
  return { ...schema, nullable: true };
}

function schemaOf(walk: Walk, node: ts.TypeNode, path: string, seen: ReadonlySet<string>): ValueSchema {
  if (ts.isParenthesizedTypeNode(node)) return schemaOf(walk, node.type, path, seen);
  if (ts.isTypeOperatorNode(node) && node.operator === ts.SyntaxKind.ReadonlyKeyword) return schemaOf(walk, node.type, path, seen);
  if (ts.isArrayTypeNode(node)) return { type: 'array', items: schemaOf(walk, node.elementType, path, seen) };
  if (ts.isUnionTypeNode(node)) return unionOf(walk, node, path, seen);
  if (ts.isTypeReferenceNode(node)) {
    const name = node.typeName.getText(walk.contract.source);
    const [first, second] = node.typeArguments ?? [];
    if (name === 'Money') return scalar(walk, path, 'money');
    if ((name === 'Array' || name === 'ReadonlyArray') && first) return { type: 'array', items: schemaOf(walk, first, path, seen) };
    // `Record<string, never>` is an input with nothing in it.
    if (name === 'Record' && second?.kind === ts.SyntaxKind.NeverKeyword) return { type: 'object', properties: {}, additionalProperties: false };
    const target = walk.contract.types.get(name);
    if (!target || seen.has(name) || walk.contract.partial.has(name)) unsaid(walk, path, `the type ${name}, which the contract does not close`);
    return schemaOf(walk, target, path, new Set([...seen, name]));
  }
  const literal = literalText(node);
  if (literal) return { type: 'string', enum: [literal] };
  if (node.kind === ts.SyntaxKind.StringKeyword) return scalar(walk, path, 'string');
  if (node.kind === ts.SyntaxKind.NumberKeyword) return scalar(walk, path, 'number');
  if (node.kind === ts.SyntaxKind.BooleanKeyword) return scalar(walk, path, 'boolean');
  if (ts.isTypeLiteralNode(node)) return objectOf(walk, node.members, path, seen);
  return unsaid(walk, path, 'an open type');
}

/** The schema of the `input` of one route. A shape it cannot say stops with the route and the path. */
export function routeInputSchema(contractText: string, routeKey: string, entities: ReadonlyMap<string, OntologyEntityFacts>, readEntity: string): RouteInputSchema {
  const contract = readContractRoute(contractText, routeKey);
  const route = contract.found?.type;
  if (!route || !ts.isTypeLiteralNode(route)) throw new Error(`the route ${routeKey} has no type in the contract`);
  const input = member(route, 'input')?.type;
  if (!input) throw new Error(`the route ${routeKey} has no input in the contract`);
  const schema = schemaOf({ routeKey, contract, entity: routeEntity(route, entities, readEntity), entities }, input, '', new Set());
  if (schema.type !== 'object') throw new Error(`the route ${routeKey} has an input the check cannot say: (the whole input) is not an object`);
  return schema;
}
