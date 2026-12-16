/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/m12Alias.ts" enhancement="_blank"/>

/** Alias of agentMaterializeL1. The host reads it from a system item of interaction.input. */
export const M12_MODEL_MARKER = '<!-- modelType: code -->';

const MODEL_TYPE_AT_START = /^<!-- modelType:\s*\S+\s*-->/u;

export function m12AgentInteraction(trace: readonly string[] = []): {
  input: Array<{ type: 'system'; content: string }>;
  cost: number;
  trace: string[];
  payload: null;
} {
  return {
    input: [{ type: 'system', content: M12_MODEL_MARKER }],
    cost: 0,
    trace: [...trace],
    payload: null,
  };
}

/** prompt_ready fails when the prompt does not already declare the alias. No alias is inserted. */
export function requireM12SystemPrompt(agentName: string, systemPrompt: string): void {
  if (!MODEL_TYPE_AT_START.test(systemPrompt)) {
    throw new Error(`${agentName}: systemPrompt must start with the modelType marker`);
  }
}
