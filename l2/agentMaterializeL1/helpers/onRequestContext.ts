/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/onRequestContext.ts" enhancement="_blank"/>

// d1_384: a field the L4 marks `onRequest` is shown only when the person asks. The read usecase of the entity returns it with the record, for the server only; the request is the one that
// decides which route shows it (the route that reveals it lists it, no other route does). Without this the model leaves the field out of the read because the field description says it is
// omitted from ordinary reads, and the route that reveals it has nothing to return. The paths come from the L4 ontology of the entity the context shows; no module and no field is named here.

import { isRecord } from '/_102021_/l2/helpers/l1Defs/definition.js';
import { markedFields } from '/_102021_/l2/helpers/fieldMark/markedFields.js';

/** The paths (`details.key`) of the fields marked `onRequest` in the `record.fields` of an ontology source (`export const x = {…} as const;`); empty when there is none or it does not parse. */
export function onRequestPathsOf(ontologySource: string | null): string[] {
  const text = ontologySource ? /=\s*(\{[\s\S]*\})\s*as const/u.exec(ontologySource)?.[1] : undefined;
  if (!text) return [];
  let root: unknown;
  try { root = JSON.parse(text); } catch { return []; }
  return markedFields(isRecord(root) && isRecord(root.record) ? root.record.fields : null).filter(field => field.mark === 'onRequest').map(field => field.path);
}

/** The text for a `get` or `list` usecase of an entity with `onRequest` fields; '' for any other operation or when the entity has none (the context stays as it was). */
export function onRequestText(operation: string, paths: readonly string[]): string {
  if ((operation !== 'get' && operation !== 'list') || paths.length === 0) return '';
  return paths.map(path => `The field \`${path}\` of this entity is marked onRequest. The read returns it with the record, as it is stored, for the server only: a request shows it only on the route that reveals it, and no other route lists it. Do not leave it out of the result and do not mask it; never log it or put it in an error message.`).join('\n\n');
}
