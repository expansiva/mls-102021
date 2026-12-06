/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/workflows45/operationUsecaseGate.ts" enhancement="_blank"/>

// d1_416 s3: an operation a usecase covers is called inside the process transition. The workflow does not write
// that operation through the entity port. A comment or an import does not count, same as stepCalls.

export interface CoveredOperation {
  operation: string;
  steps: string[];
  /** Names a call of the usecase may use (the unit id and its function name). */
  names: string[];
  /** `create`, `update`, or the transitionRef the port `transition` would receive. */
  portWrite: string;
  /** Arrival upsert of this entity still writes create/update through the port. */
  upsert: boolean;
}

function cleanCode(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//gu, ' ').replace(/(^|[^:\\])\/\/[^\n]*/gu, '$1 ');
}

function callsName(clean: string, name: string): boolean {
  return new RegExp(`(?<![\\w$.])${name}\\s*\\(`, 'u').test(clean);
}

function methodCall(clean: string, name: string): boolean {
  return new RegExp(`\\.${name}\\s*\\(`, 'u').test(clean);
}

/** A `.transition(` whose arguments quote `transitionRef`. */
function transitionWithRef(clean: string, transitionRef: string): boolean {
  const re = /\.transition\s*\(/gu;
  let match: RegExpExecArray | null;
  while ((match = re.exec(clean))) {
    const open = match.index + match[0].length - 1;
    let depth = 0;
    let end = open;
    for (; end < clean.length; end += 1) {
      if (clean[end] === '(') depth += 1;
      else if (clean[end] === ')') { depth -= 1; if (depth === 0) break; }
    }
    if (new RegExp(`['"\`]${transitionRef}['"\`]`, 'u').test(clean.slice(open, end + 1))) return true;
  }
  return false;
}

/**
 * `WORKFLOW_OPERATION_WITHOUT_USECASE_CALL` when a covered operation is never called, and
 * `WORKFLOW_PORT_WRITE_WITH_USECASE` when the file writes that operation through the port.
 * An operation with no usecase is not in `covered`. A port `list`/`get` is not a write.
 * An arrival upsert may still `create`/`update` the entity through the port (`upsert`).
 */
export function operationUsecaseProblems(code: string, covered: readonly CoveredOperation[]): string[] {
  const clean = cleanCode(code);
  const problems: string[] = [];
  for (const row of covered) {
    const steps = row.steps.join(', ');
    const name = row.names[0] ?? '';
    if (name && !row.names.some(item => callsName(clean, item))) {
      problems.push(`WORKFLOW_OPERATION_WITHOUT_USECASE_CALL: operation ${row.operation} (steps ${steps}) is covered by usecase \`${name}\`: the file must call \`${name}(input, ctx)\` inside the transition of the step. Importing the usecase does not count.`);
    }
    const writesPort = row.portWrite === 'create' || row.portWrite === 'update'
      ? !row.upsert && methodCall(clean, row.portWrite)
      : row.portWrite !== '' && transitionWithRef(clean, row.portWrite);
    if (writesPort) {
      const how = row.portWrite === 'create' || row.portWrite === 'update' ? `\`${row.portWrite}\`` : `\`transition\` with \`${row.portWrite}\``;
      problems.push(`WORKFLOW_PORT_WRITE_WITH_USECASE: operation ${row.operation} is covered by usecase \`${name}\`: do not write the entity through its port for this operation (${how}). The rule and the events are in the usecase.`);
    }
  }
  return problems;
}
