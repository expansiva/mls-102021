/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/secretSource.ts" enhancement="_blank"/>

// d1_351: a request that calls an external usecase whose input carries a `secret` field of an entity the module keeps (`secretFrom` of its row in the def) reads
// that record by the id of the route, on the server, and passes the field. The key is never an input of the route, and it never leaves the function: not in the
// answer, not in an error. The context says it; the gate checks the text of the call (a scan, no TypeScript API: this file runs in the Studio).

import { withoutComments } from '/_102021_/l2/agentMaterializeL1/helpers/codeTokens.js';
import { requestsObjectBodies } from '/_102021_/l2/agentMaterializeL1/helpers/codeScan.js';

export interface SecretSourceRow {
  route: string;
  usecase: string;
  field: string;
  entity: string;
  path: string;
  idFrom: string;
  read: string;
  /** Absent means `secret`. */
  mark?: 'onRequest' | 'never';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** The `secretFrom` of the rows of the request def, with their route. A malformed source is not one (the def validator already refuses it). */
export function secretSourcesOf(rows: readonly unknown[]): SecretSourceRow[] {
  const out: SecretSourceRow[] = [];
  for (const row of rows) {
    if (!isRecord(row) || typeof row.route !== 'string' || !Array.isArray(row.secretFrom)) continue;
    for (const item of row.secretFrom) {
      if (!isRecord(item)) continue;
      const [usecase, field, entity, path, idFrom, read] = ['usecase', 'field', 'entity', 'path', 'idFrom', 'read'].map(key => (typeof item[key] === 'string' ? item[key] : ''));
      const mark = item.mark === 'onRequest' || item.mark === 'never' ? item.mark : undefined;
      if (usecase && field && entity && path && idFrom && read) out.push({ route: row.route, usecase, field, entity, path, idFrom, read, ...(mark ? { mark } : {}) });
    }
  }
  return out;
}

export function secretSourceSection(sources: readonly SecretSourceRow[]): string {
  return sources.map(source => {
    const mark = source.mark ?? 'secret';
    const kept = mark === 'onRequest'
      ? 'Return it only from the route that shows it when the person asks.'
      : 'Never return it or put it in an error message.';
    return `- ${source.route} calls \`${source.usecase}\`, and its input \`${source.field}\` is the \`${mark}\` field \`${source.path}\` of ${source.entity} (marks: secret, onRequest, never). Read the ${source.entity} record that \`input.${source.idFrom}\` names with \`${source.read}\` (on the server) and pass \`${source.field}: <that record>.${source.path}\`. Never log it. The route input has no \`${source.field}\`: never ask the screen for it and never pass \`input.${source.idFrom}\` or any other value in its place. ${kept}`;
  }).join('\n');
}

/** The text of the arguments of the first call of `name(` in `text` (balanced parentheses; strings are not looked into), or null when it is not called. */
function firstCallArguments(text: string, name: string): string | null {
  const call = new RegExp(`(?<![\\w$.])${name}\\s*\\(`, 'u').exec(text);
  if (!call) return null;
  const open = call.index + call[0].length - 1;
  let depth = 0;
  let quote = '';
  for (let at = open; at < text.length; at += 1) {
    const char = text[at];
    if (quote) {
      if (char === '\\') at += 1;
      else if (char === quote) quote = '';
      continue;
    }
    if (char === '\'' || char === '"' || char === '`') quote = char;
    else if (char === '(') depth += 1;
    else if (char === ')') {
      depth -= 1;
      if (depth === 0) return text.slice(open + 1, at);
    }
  }
  return null;
}

/**
 * The call of the external usecase fills `field` from the secret path of the record the owner usecase read (a value that ends in `.<last segment>`), not from the
 * input of the route or a literal; and the secret path is read nowhere else in the body of the route.
 */
export function secretSourceProblems(code: string, sources: readonly SecretSourceRow[]): string[] {
  if (sources.length === 0) return [];
  const bodies = requestsObjectBodies(code);
  const problems: string[] = [];
  for (const source of sources) {
    const body = withoutComments(bodies.get(source.route) ?? '');
    const last = source.path.slice(source.path.lastIndexOf('.') + 1);
    const args = firstCallArguments(body, source.usecase);
    if (args === null) continue; // the call itself is asked by SERVE_ROUTE_WITHOUT_USECASE_CALL
    const value = new RegExp(`(?<![\\w$])${source.field}\\s*:\\s*([^,}\\n]+)`, 'u').exec(args)?.[1]?.trim() ?? new RegExp(`(?<![\\w$.])${source.field}\\s*[,}]`, 'u').exec(args)?.[0] ?? '';
    const fromRecord = new RegExp(`\\.${last}\\b`, 'u').test(value) && !/(^|[^\w$.])input\s*\./u.test(value);
    if (!fromRecord) {
      problems.push(`SECRET_SOURCE_NOT_READ: route ${source.route} calls ${source.usecase} with \`${source.field}\` that is not the field \`${source.path}\` of the ${source.entity} record read by \`${source.read}\`. The key is the stored one, read on the server by \`input.${source.idFrom}\`: pass \`${source.field}: <record>.${source.path}\`, never the input of the route, an id or a literal.`);
      continue;
    }
    // The record may be found by a helper of the file (a `findBot` that pages `list`): the owner usecase is called somewhere in the file.
    if (!new RegExp(`(?<![\\w$.])${source.read}\\s*\\(`, 'u').test(withoutComments(code))) {
      problems.push(`SECRET_SOURCE_NOT_READ: route ${source.route} passes ${source.field} to ${source.usecase}, but the file never reads the ${source.entity} record with \`${source.read}\`.`);
      continue;
    }
    const rest = body.replace(args, '');
    // d1_377: a marked field (`onRequest` or `never`) may be read outside the call. `secret` (no mark) may not.
    if (!source.mark && new RegExp(`\\.${last}\\b`, 'u').test(rest)) {
      problems.push(`SECRET_LEAKS: route ${source.route} reads \`.${last}\` outside the call to ${source.usecase}. The stored key goes into that call and nowhere else: not in the answer, not in an error message, not in a log.`);
    }
  }
  return problems;
}
