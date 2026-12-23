/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/integration.ts" enhancement="_blank"/>

/**
 * The other side of the integration of a module, for the `siblings` section of the package: what the
 * publisher of each arrival carries, and what each receiver of its events asks for. Only the modules and
 * fields the integration cites, never the L4 of the other module. Pure.
 */

import {
  integrationEventOf,
  publishedRecordOf,
  type IntegrationFitConsumer,
  type IntegrationFitModule,
  type IntegrationFitProducerRow,
  type IntegrationFitReport,
} from '/_102035_/l2/solution/integrationFit.js';
import { isNs5OntologyEntityV3, type Ns5OntologyFieldsV3 } from '/_102035_/l2/solution/types.js';

type Siblings = Readonly<Record<string, IntegrationFitModule | null>>;

export function p1SiblingsText(report: IntegrationFitReport, siblings: Siblings, module: IntegrationFitModule): string {
  const blocks = [
    // The report has no row for an arrival of a module the project does not have.
    ...(module.integration.inbound || [])
      .filter(item => item.kind === 'event' && !!item.from && !Object.prototype.hasOwnProperty.call(siblings, item.from))
      .map(item => `arrival.${item.id}: ${item.from} is not a module of this project; what it sends is not known.`),
    // A `noSystem` row is a connection the module serves, not an event that arrives.
    ...report.asConsumer
      .filter(row => !row.needs.some(need => need.status === 'noSystem'))
      .map(row => arrivalBlock(row, siblings[row.from])),
    ...report.asProducer
      .filter(row => row.consumers.length)
      .map(row => eventBlock(row, siblings, module)),
  ];
  return blocks.length ? blocks.join('\n\n') : '(none)';
}

function arrivalBlock(row: IntegrationFitConsumer, publisher: IntegrationFitModule | null): string {
  const published = publishedRecordOf(publisher, row.event);
  let carried: string[];
  if (!publisher) {
    carried = [`${row.from} has no L4 yet: what the event carries is not known.`];
  } else if (!published) {
    carried = [`${row.from} does not publish this event.`];
  } else {
    // A group is told by what is under it.
    const leaves = published.paths.filter(path => !published.paths.some(other => other.startsWith(`${path}.`)));
    carried = [`The event carries (${published.entityId}):`, ...leaves.map(path => `- ${described(publisher, path)}`)];
  }
  const needs = row.needs.map(need => {
    const value = need.value === undefined ? '' : `, value ${JSON.stringify(need.value)}`;
    const held = need.published === undefined ? '' : `, published ${need.published}`;
    return `- ${need.field}: ${need.status}, from ${JSON.stringify(need.from)}${value}${held}`;
  });
  return [
    `### arrival.${row.inboundId}: event ${row.event}, published by ${row.from}`,
    ...carried,
    'Fields this arrival needs:',
    ...(needs.length ? needs : ['(none)']),
  ].join('\n');
}

function eventBlock(row: IntegrationFitProducerRow, siblings: Siblings, module: IntegrationFitModule): string {
  const outbound = (module.integration.outbound || []).find(item => item.id === row.outboundId);
  const carried = new Set(outbound ? publishedRecordOf(module, integrationEventOf(outbound))?.paths : []);
  const lines = [`### event.${row.outboundId}`];
  for (const consumer of row.consumers) {
    const inbound = siblings[consumer.moduleName]?.integration.inbound?.find(item => item.id === consumer.inboundId);
    const asked = (inbound?.maps || []).filter(map => (map.from || '').trim());
    lines.push(`Received by ${consumer.moduleName} (its arrival ${consumer.inboundId}), which asks for:`);
    if (!asked.length) lines.push('(no field)');
    for (const map of asked) {
      const from = map.from.trim();
      const absent = carried.has(from) ? '' : ' (not in what this event carries)';
      lines.push(`- ${described(module, from)} -> ${map.field}${absent}`);
    }
  }
  return lines.join('\n');
}

/** `<Entity>.<path>: <type>[, derived]`; the path alone when the ontology v3 of the module does not have it. */
function described(module: IntegrationFitModule, path: string): string {
  const [entityId, ...steps] = path.split('.');
  const entity = module.entities.find(item => item.entityId === entityId);
  let fields: Ns5OntologyFieldsV3 | undefined = entity && isNs5OntologyEntityV3(entity) ? entity.record.fields : undefined;
  let type = '';
  let derived = false;
  for (const step of steps) {
    const field = fields?.[step];
    if (!field) return path;
    type = field.type;
    // What is under a calculated group is calculated too.
    derived = derived || !!field.derived;
    fields = field.fields;
  }
  return type ? `${path}: ${type}${derived ? ', derived' : ''}` : path;
}
