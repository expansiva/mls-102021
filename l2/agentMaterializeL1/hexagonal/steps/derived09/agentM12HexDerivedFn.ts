/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerivedFn.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_HEX_DERIVED_FN_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { m12PromptReady, m12ToolPayload, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { waitingReason } from '/_102021_/l2/helpers/waves/waves.js';
import { scheduleDerivedJoinAgain } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/agentM12HexDerivedJoin.js';
import { ANSWER_SCHEMA, ANSWER_TOOL, acceptDerived, askDerived, countDerivedCall, gateCall, humanFor, loadDerivedDefs } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/derived09/loopDerived.js';
import { storEndpointsIo } from '/_102021_/l2/agentMaterializeL1/hexagonal/steps/endpoints07/storIo.js';

const PROMPT = `<!-- modelType: code -->

# The body of one derived fill

You write the body of ONE function, through the tool \`writeDerived\`: \`body\` (the statements inside the function), \`helpers\` (functions the body calls, or an empty text) and \`unexplained\` (a list, empty when the def accounts for every computed field).

The code writes the head: the type imports and \`fill<Entity>Derived(records, ports)\`. Do not write the signature, an \`import\` or an \`export\`.

The package gives the def. Do what it says and nothing more:
- Call only \`ports.<entity>.<function>(...)\` that the def cites, entity with the first letter in lower case, with the signature the port text shows. No other port, no \`ctx\`, no session, no \`fetch\`, no \`process\`.
- The function receives the whole list. Read with the ports for that list. Do not loop a fill of another entity.
- Set each computed field by assigning its full path on a new record (\`next.<path> = \`). Never assign on \`record\` or \`records\`. A \`platform\` or \`gap\` field is not yours.
- Follow the \`how\` and the \`list\` of the def, and the rule text of the package. Do not invent a formula, a default, a limit or a threshold the def does not give.
- A field the def does not account for goes in \`unexplained\`. Do not make up its value.
`;

export function createAgent(): IAgentAsync {
  return {
    agentName: M12_HEX_DERIVED_FN_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/hexagonal/steps/derived09',
    agentDescription: 'Write the body of one derived fill. Never fails the fan-out and never adds a step.',
    visibility: 'private',
    beforePromptStep,
    afterPromptStep,
  };
}

async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  const name = (args || step.prompt || '').trim();
  if (parsed.kind === 'refusal' || !name) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(parsed.kind === 'refusal' ? parsed.diagnostic : `Skipped ${args || ''}`))];
  try {
    const io = storEndpointsIo(parsed.project);
    if (!(await loadDerivedDefs(io, parsed.module)).defs.has(name)) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `${name} is not a derived def of this module`)];
    const asked = await askDerived(io, parsed.module, name);
    if (asked !== 'ask') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${name}: ${asked === 'waiting' ? waitingReason([name]) : asked}`)];
    const gate = await gateCall(io, parsed.module, context.task?.PK || '');
    if (gate !== 'call') return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `No call for ${name}: ${gate}`)];
    await countDerivedCall(io, parsed.module, name);
    const human = await humanFor(io, parsed.project, parsed.module, name);
    return [m12PromptReady(context, parentStep, { ...step, prompt: name }, hookSequential, {
      system: PROMPT,
      human,
      toolName: ANSWER_TOOL,
      toolDescription: 'Return the body of the derived fill, its helpers and the fields the def does not explain.',
      parameters: ANSWER_SCHEMA as unknown as Record<string, unknown>,
    })];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}

async function afterPromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
  const parsed = parseM12StepInvocation(parentStep.prompt || '', Number(mls.actualProject || 0));
  const name = (step.prompt || '').trim();
  if (parsed.kind === 'refusal' || !name) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', 'No derived def on the answer.')];
  try {
    const rawTrace = (step.interaction as { trace?: unknown } | null)?.trace;
    const trace = Array.isArray(rawTrace) ? rawTrace.filter((item): item is string => typeof item === 'string') : [];
    let payload: unknown = null;
    let unusable = '';
    try { payload = m12ToolPayload(step, ANSWER_TOOL); } catch (error) { unusable = errorText(error); }
    const result = await acceptDerived(storEndpointsIo(parsed.project), parsed.project, parsed.module, name, unusable ? { unusable } : payload, trace);
    const text = result.problems.length ? result.problems.join('\n') : 'accepted';
    const again = await scheduleDerivedJoinAgain(context, parentStep, parsed.project, parsed.module);
    const closed = updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`${name} ${result.outcome} (${result.attempts}): ${text}`), 'input');
    return again ? [again, closed] : [closed];
  } catch (error) {
    return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(errorText(error)))];
  }
}
