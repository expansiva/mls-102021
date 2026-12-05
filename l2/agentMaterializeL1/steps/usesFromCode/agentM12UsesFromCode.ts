/// <mls fileReference="_102021_/l2/agentMaterializeL1/steps/usesFromCode/agentM12UsesFromCode.ts" enhancement="_blank"/>

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_USES_FROM_CODE_AGENT_NAME, clip, errorText, parseM12StepInvocation } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import { readOptional, writeText } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { storEntries } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { ontologyOf } from '/_102021_/l2/agentDefsL1/steps/controllers60/io.js';
import { inputPaths } from '/_102021_/l2/agentDefsL1/steps/input20/contracts.js';
import { parseD1Source } from '/_102021_/l2/agentDefsL1/steps/input20/source.js';
import { usesFromCodeReport, type UsesFromCodeFile, type UsesFromCodeReport } from '/_102021_/l2/agentMaterializeL1/steps/usesFromCode/usesFromCode.js';

/** A report-only step. After the args are accepted, a thrown read or write still completes. */
export async function runUsesFromCode(deps: {
  report: () => Promise<UsesFromCodeReport>;
  write: (text: string) => Promise<unknown>;
}): Promise<{ status: 'completed'; trace: string }> {
  try {
    const report = await deps.report();
    await deps.write(`${JSON.stringify(report, null, 2)}\n`);
    const line = report.unresolved
      ? `usesFromCode: unresolved: ${report.unresolved}`
      : `usesFromCode: ${report.additions.length} addition(s), ${report.handlerGrants.length} new handler grant(s), ${report.refusals.length} refusal(s).`;
    return { status: 'completed', trace: clip([`build ${M12_BUILD}`, line].join('\n'), 3000) };
  } catch (error) {
    const message = errorText(error);
    const trace = clip(`usesFromCode: report failed (report only, nothing else is blocked): ${message}`);
    try {
      await deps.write(`${JSON.stringify({ error: message }, null, 2)}\n`);
    } catch {
      // The trace already carries the message. A failed error file does not fail the step.
    }
    return { status: 'completed', trace };
  }
}

/** Reads the request code and writes the report. No def is rewritten. */
export function createAgent(): IAgentAsync {
  async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
    const parsed = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
    if (parsed.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', parsed.diagnostic)];
    const done = await runUsesFromCode({
      report: () => reportOf(parsed.project, parsed.module),
      write: text => writeText(
        { project: parsed.project, level: 1, folder: `${parsed.module}/pipeline/agentMaterializeL1`, shortName: 'usesFromCode', extension: '.json' },
        text,
      ),
    });
    return [updateM12Status(context, parentStep, step, hookSequential, done.status, done.trace)];
  }
  return {
    agentName: M12_USES_FROM_CODE_AGENT_NAME,
    agentProject: 102021,
    agentFolder: 'agentMaterializeL1/steps/usesFromCode',
    agentDescription: 'Report usecases the materialized request code calls beyond the def',
    visibility: 'private',
    beforePromptStep,
  };
}

async function reportOf(project: number, moduleName: string) {
  const entries = storEntries().filter(item => item.project === project && item.status !== 'deleted' && item.shortName);
  const read = async (level: number, folder: string, shortName: string, extension: string): Promise<UsesFromCodeFile | null> => {
    const text = await readOptional({ project, level, folder, shortName, extension });
    if (text === null) return null;
    const prefix = level === 1 ? `l1/${folder}/${shortName}${extension}` : `l${level}/${folder}/${shortName}${extension}`;
    return { path: prefix, text };
  };
  const requestDefs: UsesFromCodeFile[] = [];
  const requestSources: UsesFromCodeFile[] = [];
  const usecaseDefs: UsesFromCodeFile[] = [];
  const contracts: UsesFromCodeFile[] = [];
  for (const entry of entries) {
    if (entry.level === 1 && entry.folder === `${moduleName}/layer_2_application/requests` && entry.extension === '.defs.ts') {
      const file = await read(1, entry.folder, entry.shortName, '.defs.ts');
      if (file) requestDefs.push(file);
    }
    if (entry.level === 1 && entry.folder === `${moduleName}/layer_2_application/requests` && entry.extension === '.ts') {
      const file = await read(1, entry.folder, entry.shortName, '.ts');
      if (file) requestSources.push(file);
    }
    if (entry.level === 1 && entry.folder === `${moduleName}/layer_2_application/usecases` && entry.extension === '.defs.ts') {
      const file = await read(1, entry.folder, entry.shortName, '.defs.ts');
      if (file) usecaseDefs.push(file);
    }
    if (entry.level === 2 && entry.folder === `${moduleName}/web/contracts` && entry.extension === '.defs.ts') {
      const file = await read(2, entry.folder, entry.shortName, '.defs.ts');
      if (file) contracts.push(file);
    }
  }
  const access = await readOptional({ project, level: 4, folder: moduleName, shortName: 'access', extension: '.defs.ts' });
  const indexText = await readLogical(project, inputPaths(moduleName).ontologyIndex);
  const index = indexText ? parseD1Source(indexText, 'defs') : null;
  const ontology = await ontologyOf(moduleName, index, logical => readLogical(project, logical));
  return usesFromCodeReport({
    moduleName,
    project,
    requestDefs,
    requestSources,
    usecaseDefs,
    contracts,
    accessText: access || '',
    ontology,
  });
}

async function readLogical(project: number, logical: string): Promise<string | null> {
  const match = /^l(\d+)\/(.+)\.defs\.ts$/u.exec(logical);
  if (!match) return null;
  const slash = match[2].lastIndexOf('/');
  if (slash < 0) return null;
  return readOptional({
    project,
    level: Number(match[1]),
    folder: match[2].slice(0, slash),
    shortName: match[2].slice(slash + 1),
    extension: '.defs.ts',
  });
}
