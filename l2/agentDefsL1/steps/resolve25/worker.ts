/// <mls fileReference="_102021_/l2/agentDefsL1/steps/resolve25/worker.ts" enhancement="_blank"/>

import type { D2ContractV2Definition, D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';
import { D1_RECORD_TARGET_ROUTE_PREFIX, D1_ARRIVAL_NOT_FOUND_ROUTE_PREFIX, D1_ARRIVAL_VALUE_ROUTE_PREFIX, D1_DERIVED_ROUTE_PREFIX, D1_FIELD_ORIGIN_ROUTE_PREFIX, D1_MDM_ARGUMENT_ROUTE_PREFIX, D1_PROCESS_OPENER_ROUTE_PREFIX, D1_REQUEST_SOURCES_ROUTE_PREFIX, D1_REQUEST_VALUE_ROUTE_PREFIX } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import type { D1ResolveUnit } from '/_102021_/l2/agentDefsL1/steps/resolve25/contracts.js';

export const RESOLVE_TOOL_NAME = 'resolveRouteGaps';

/** One property per gap, with its closed candidates as the enum. The model does not write a free name. */
export function resolveTool(unit: D1ResolveUnit): mls.msg.LLMTool {
  const properties: Record<string, unknown> = {};
  for (const gap of unit.gaps) {
    // d1_425: a free text answer is any string; the code checks it against the description of the field before it counts.
    properties[gap.gapId] = gap.free ? { type: 'string', description: `${gap.path} (${gap.kind}); free text, or none` } : { type: 'string', enum: [...gap.candidates], description: `${gap.path} (${gap.kind})` };
  }
  return {
    type: 'function',
    function: {
      name: RESOLVE_TOOL_NAME,
      description: 'One choice per open part of the route, among its candidates. none leaves it open.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        required: ['answers'],
        properties: {
          answers: {
            type: 'object',
            additionalProperties: false,
            required: unit.gaps.map(gap => gap.gapId),
            properties,
          },
        },
      },
    },
  };
}

/** The route JSDoc, its input and output types with the interfaces they name, its rules, and the gaps. */
export function resolveHumanPrompt(input: {
  unit: D1ResolveUnit;
  route: D2ContractV2Route;
  definition: D2ContractV2Definition;
  feedback?: string;
}): string {
  const { unit, route, definition } = input;
  const lines = [`Route ${route.route} (${route.kind}${route.writes ? `, writes ${route.writes}` : ''}).`];
  if (route.jsdoc?.raw) lines.push('', 'JSDoc:', route.jsdoc.raw.trim());
  lines.push('', `Input: ${route.input}`, `Output: ${route.output}`);
  const named = namedInterfaces(definition, `${route.input} ${route.output}`);
  if (named.length) {
    lines.push('', 'Interfaces:');
    for (const item of named) lines.push(`${item.jsdoc ? `/** ${item.jsdoc.trim()} */ ` : ''}interface ${item.name} ${item.body.trim()}`);
  }
  lines.push('', `Rules: ${route.rules.length ? route.rules.join(', ') : '(none)'}`);
  lines.push('', 'Open parts. Answer each id with one of its candidates:');
  for (const gap of unit.gaps) {
    lines.push(`- ${gap.gapId}: ${gap.path} [${gap.kind}] ${gap.reason} ${gap.free ? 'Answer: the text itself, or none.' : `Candidates: ${gap.candidates.join(', ')}.`}`);
  }
  if (input.feedback) lines.push('', `The previous reply was refused: ${input.feedback}`);
  return lines.join('\n');
}

/**
 * d1_269: the unit of a usecase's call. There is no route: the gap `reason` says the usecase, the call, the field and what each candidate is.
 * d1_396 s2: the unit of a `ddm` read is the same, its reason says what the entity is (its L4 description) and which candidate is asked.
 * d1_399 s2: a calculated field and a value output are the same, with their own heading. The reason says the descriptions and that `none` is the record itself.
 */
export function resolveCallHumanPrompt(input: { unit: D1ResolveUnit; feedback?: string }): string {
  const heading = callHeading(input.unit.route);
  const lines = [heading, '', 'Open parts. Answer each id with one of its candidates:'];
  for (const gap of input.unit.gaps) {
    lines.push(`- ${gap.gapId}: ${gap.path} [${gap.kind}] ${gap.reason} ${gap.free ? 'Answer: the text itself, or none.' : `Candidates: ${gap.candidates.join(', ')}.`}`);
  }
  if (input.feedback) lines.push('', `The previous reply was refused: ${input.feedback}`);
  return lines.join('\n');
}

function callHeading(route: string): string {
  if (route.startsWith(D1_DERIVED_ROUTE_PREFIX)) return `Read computed from other entities (${route.slice(D1_DERIVED_ROUTE_PREFIX.length)}).`;
  if (route.startsWith(D1_REQUEST_SOURCES_ROUTE_PREFIX)) return `Calculated fields of ${route.slice(D1_REQUEST_SOURCES_ROUTE_PREFIX.length)}.`;
  if (route.startsWith(D1_REQUEST_VALUE_ROUTE_PREFIX)) return `Value returned by ${route.slice(D1_REQUEST_VALUE_ROUTE_PREFIX.length)}.`;
  if (route.startsWith(D1_RECORD_TARGET_ROUTE_PREFIX)) return `The entity the field ${route.slice(D1_RECORD_TARGET_ROUTE_PREFIX.length)} points at. Answer it only if the L4 says it; none otherwise.`;
  if (route.startsWith(D1_ARRIVAL_NOT_FOUND_ROUTE_PREFIX)) return `What the module does when the person of ${route.slice(D1_ARRIVAL_NOT_FOUND_ROUTE_PREFIX.length)} is not found. Answer it only if the L4 says it; none otherwise.`;
  if (route.startsWith(D1_ARRIVAL_VALUE_ROUTE_PREFIX)) return `The fixed value of ${route.slice(D1_ARRIVAL_VALUE_ROUTE_PREFIX.length)}. Answer it only if the description of the event says it; none otherwise.`;
  if (route.startsWith(D1_FIELD_ORIGIN_ROUTE_PREFIX)) return `Where ${route.slice(D1_FIELD_ORIGIN_ROUTE_PREFIX.length)} gets its value. Choose one candidate; there is no none.`;
  if (route.startsWith(D1_PROCESS_OPENER_ROUTE_PREFIX)) return `Which function opens the process ${route.slice(D1_PROCESS_OPENER_ROUTE_PREFIX.length)}. Choose its functionId, or none when no function does.`;
  if (route.startsWith(D1_MDM_ARGUMENT_ROUTE_PREFIX)) return `Which MDM argument ${route.slice(D1_MDM_ARGUMENT_ROUTE_PREFIX.length)} feeds. Choose by the field description. none when it feeds none.`;
  return `Usecase call (${route.slice('usecase:'.length)}).`;
}

/** Interfaces the text names, and the ones they name in turn. */
function namedInterfaces(definition: D2ContractV2Definition, text: string): D2ContractV2Definition['projections'] {
  const byName = new Map(definition.projections.map(item => [item.name, item]));
  const seen = new Set<string>();
  const queue = [text];
  while (queue.length) {
    const source = queue.shift() || '';
    for (const match of source.matchAll(/\b([A-Z][A-Za-z0-9]*)\b/gu)) {
      const item = byName.get(match[1]);
      if (!item || seen.has(item.name)) continue;
      seen.add(item.name);
      queue.push(item.body);
    }
  }
  return definition.projections.filter(item => seen.has(item.name));
}
