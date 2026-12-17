/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/stepPrompt.ts" enhancement="_blank"/>

// The prompt of a hexagonal step. The agent runs in the Studio browser, so the text comes from the stor, not from node:fs.

import { createReader } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';

const PROJECT = 102021;
const cache = new Map<string, string>();

export type StepReader = (ref: string) => Promise<string | null>;

/** `_102021_/l2/agentMaterializeL1/hexagonal/steps/<folder>/prompt.md` */
export function stepPromptRef(folder: string): string {
  return `_${PROJECT}_/l2/agentMaterializeL1/hexagonal/steps/${folder}/prompt.md`;
}

/** Reads the prompt through the stor reader and keeps it by folder. A second call returns the cache. */
export async function loadStepPrompt(folder: string, read: StepReader = createReader(PROJECT)): Promise<string> {
  const cached = cache.get(folder);
  if (cached !== undefined) return cached;
  const ref = stepPromptRef(folder);
  const text = await read(ref);
  if (text === null) throw new Error(`M12_PROMPT_MISSING: ${ref}`);
  cache.set(folder, text);
  return text;
}

/** The prompt already loaded for this folder. Synchronous, so `promptFor` and `hashOf` stay synchronous. */
export function stepPrompt(folder: string): string {
  const text = cache.get(folder);
  if (text === undefined) throw new Error(`the prompt of ${folder} was not loaded`);
  return text;
}

/** Puts a prompt in the cache, or removes it when `text` is null. Tests use this. */
export function useStepPrompt(folder: string, text: string | null): void {
  if (text === null) cache.delete(folder);
  else cache.set(folder, text);
}
