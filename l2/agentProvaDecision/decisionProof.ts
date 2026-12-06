/// <mls fileReference="_102021_/l2/agentProvaDecision/decisionProof.ts" enhancement="_blank"/>

// l1_d1_419 s1: the proof of the alias `decision` through an agent. The system message is `prompt.md` (it carries `<!-- modelType: decision -->`) and the last user
// message is exactly the JSON below (`{ state, questions }`, the proof of llm_52). Nothing of the cm, of collab-msg or of the organization id is touched.

export const DECISION_MARKER = '<!-- modelType: decision -->';

/** The last user message of the proof, byte for byte. */
export const DECISION_PROOF_MESSAGE = '{"state":{"text":"preciso remarcar a consulta de amanhã"},"questions":[{"id":"intent","instructions":"What does the user want?","options":["book","reschedule","cancel","other"]}]}';

/** The index the proof expects for the question `intent` (`reschedule`). */
export const DECISION_PROOF_EXPECTED_INDEX = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** The system message: `prompt.md` as it is, which must start with the marker. */
export function decisionSystemMessage(promptFile: string): string {
  const text = promptFile.replace(/^﻿/u, '');
  if (text.split('\n')[0].trim() !== DECISION_MARKER) throw new Error(`prompt.md of agentProvaDecision must start with ${DECISION_MARKER}.`);
  return text.trimEnd();
}

/** The two messages the agent sends: the system and the human, in this order. */
export function decisionInput(promptFile: string): Array<{ type: 'system' | 'human'; content: string }> {
  return [
    { type: 'system', content: decisionSystemMessage(promptFile) },
    { type: 'human', content: DECISION_PROOF_MESSAGE },
  ];
}

/**
 * The `{ answers: [...] }` of the reply, wherever the orchestrator put it: the payload itself, its `result`, or a JSON text of either.
 * `null` when no `answers` list is found; the raw reply is kept by the caller either way.
 */
export function decisionAnswers(payload: unknown): Array<Record<string, unknown>> | null {
  if (typeof payload === 'string') {
    try { return decisionAnswers(JSON.parse(payload) as unknown); } catch { return null; }
  }
  if (!isRecord(payload)) return null;
  if (Array.isArray(payload.answers)) return payload.answers.filter(isRecord);
  if (payload.result !== undefined) return decisionAnswers(payload.result);
  if (payload.content !== undefined) return decisionAnswers(payload.content);
  return null;
}

/** One line for the summary of the task: the index of the first answer, or why there is none. */
export function decisionSummary(payload: unknown): string {
  const answers = decisionAnswers(payload);
  if (!answers || answers.length === 0) return 'agentProvaDecision: the reply carries no answers list.';
  const first = answers[0];
  const index = first.index === null || first.index === undefined ? 'null' : String(first.index);
  const extra = typeof first.error === 'string' ? ` error=${first.error}` : '';
  const verdict = first.index === DECISION_PROOF_EXPECTED_INDEX ? 'as expected (reschedule)' : `expected ${DECISION_PROOF_EXPECTED_INDEX}`;
  return `agentProvaDecision: answers[0].index=${index} id=${String(first.id)}${extra}; ${verdict}.`;
}
