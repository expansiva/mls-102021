/// <mls fileReference="_102021_/l2/agentDefsL1/defsAlias.ts" enhancement="_blank"/>

/** Alias of agentDefsL1. The host reads it from a system item of interaction.input. */
export const DEFS_MODEL_MARKER = '<!-- modelType: reasoning -->';

/** Complex defs fan-out: the alias plus the effort the prompt already declares. */
export const DEFS_FANOUT_CONTENT = `${DEFS_MODEL_MARKER}\n<!-- reasoningEffort: high -->`;

const MODEL_TYPE_AT_START = /^<!-- modelType:\s*\S+\s*-->/u;

export function defsAgentInteraction(trace: readonly string[] = [], content: string = DEFS_MODEL_MARKER): {
  input: Array<{ type: 'system'; content: string }>;
  cost: number;
  trace: string[];
  payload: null;
} {
  return {
    input: [{ type: 'system', content }],
    cost: 0,
    trace: [...trace],
    payload: null,
  };
}

/** prompt_ready fails when the prompt does not already declare the alias. No alias is inserted. */
export function requireDefsSystemPrompt(agentName: string, systemPrompt: string): void {
  if (!MODEL_TYPE_AT_START.test(systemPrompt)) {
    throw new Error(`${agentName}: systemPrompt must start with the modelType marker`);
  }
}
