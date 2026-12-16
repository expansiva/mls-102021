/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/d1Core.ts" enhancement="_blank"/>

import { defsAgentInteraction } from '/_102021_/l2/agentDefsL1/defsAlias.js';

const D1_FLOW_ID = 'agentDefsL1' as const;

const D1_FLOW_VERSION = '2026-09-21-d1-flow-v1' as const;

const D1_PIPELINE_SCHEMA = '2026-09-21-d1-pipeline-v1' as const;

const D1_AGENT_NAME = 'agentDefsL1' as const;

const D1_FLOW_STEP_IDS = [
  'entry10',
  'input20',
  'resolve25',
  'domain30',
  'persistence40',
  'usecases50',
  'controllers60',
  'support70',
  'finalize80',
] as const;

export type D1StepId = typeof D1_FLOW_STEP_IDS[number];

const D1_STEP_TITLES: Record<D1StepId, string> = {
  entry10: 'Entry',
  input20: 'Input',
  resolve25: 'Resolve',
  domain30: 'Domain',
  persistence40: 'Persistence',
  usecases50: 'Usecases',
  controllers60: 'Controllers',
  support70: 'Support',
  finalize80: 'Finalize',
};

/** Dependencies are done-anchors. A draft path must never appear here. */
const D1_STEP_DEPENDS_ON: Record<D1StepId, readonly string[]> = {
  entry10: [],
  input20: ['entry10-done'],
  resolve25: ['input20-done'],
  domain30: ['resolve25-done'],
  persistence40: ['domain30-done'],
  usecases50: ['persistence40-done'],
  controllers60: ['usecases50-done'],
  support70: ['controllers60-done'],
  finalize80: ['support70-done'],
};

export interface D1FileInfo {
  project: number;
  level: number;
  folder: string;
  shortName: string;
  extension: string;
}

type D1PipelineStatus = 'inProgress' | 'awaitingStep' | 'complete' | 'failed';

type D1StepStatus = 'running' | 'approved' | 'failed';

interface D1StepState {
  status: D1StepStatus;
  updatedAt: string;
  artifactPaths?: string[];
  error?: string;
}

export interface D1PipelineState {
  schemaVersion: typeof D1_PIPELINE_SCHEMA;
  flowId: typeof D1_FLOW_ID;
  flowVersion: typeof D1_FLOW_VERSION;
  project: number;
  moduleName: string;
  status: D1PipelineStatus;
  awaitingStep?: D1StepId;
  command: 'run' | 'resume';
  steps: Partial<Record<D1StepId, D1StepState>>;
  updatedAt: string;
}

export function assertShortName(shortName: string): void {
  if (shortName.includes('.')) {
    throw new Error(`agentDefsL1 filename out of standard: '${shortName}' — shortName must not contain dots`);
  }
}

/** Project is part of the path so two modules with the same name do not share a file. */
export function displayPath(file: D1FileInfo): string {
  const folder = file.folder ? `${file.folder}/` : '';
  return `_${file.project}_/l${file.level}/${folder}${file.shortName}${file.extension}`;
}

/** `l1/<module>/pipeline/agentDefsL1/input.json` — the final inventory, written by resolve25 with the answers (d1_62). */
export function inputFile(project: number, moduleName: string): D1FileInfo {
  return {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1`,
    shortName: 'input',
    extension: '.json',
  };
}

/** `l1/<module>/pipeline/agentDefsL1/report.json` — the finalize80 receipt. */
export function reportFile(project: number, moduleName: string): D1FileInfo {
  return {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1`,
    shortName: 'report',
    extension: '.json',
  };
}

/** `l1/<module>/pipeline/agentDefsL1/pipeline.json` in one project. */
export function pipelineFile(project: number, moduleName: string): D1FileInfo {
  return {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1`,
    shortName: 'pipeline',
    extension: '.json',
  };
}

interface D1StepPrompt {
  planId: D1StepId;
  moduleName: string;
  project: number;
  command: 'run' | 'resume';
}

export function createEntryPipeline(project: number, moduleName: string, now: Date): D1PipelineState {
  const updatedAt = now.toISOString();
  return {
    schemaVersion: D1_PIPELINE_SCHEMA,
    flowId: D1_FLOW_ID,
    flowVersion: D1_FLOW_VERSION,
    project,
    moduleName,
    status: 'inProgress',
    command: 'run',
    steps: {
      entry10: {
        status: 'approved',
        updatedAt,
        artifactPaths: [displayPath(pipelineFile(project, moduleName))],
      },
    },
    updatedAt,
  };
}

export function createD1AgentStep(
  stepId: D1StepId,
  moduleName: string,
  project: number,
  command: 'run' | 'resume',
): mls.msg.AIAgentStep {
  const dependsOn = [...D1_STEP_DEPENDS_ON[stepId]];
  const prompt: D1StepPrompt = { planId: stepId, moduleName, project, command };
  return {
    type: 'agent',
    stepId: 0,
    interaction: defsAgentInteraction(),
    stepTitle: D1_STEP_TITLES[stepId],
    status: dependsOn.length ? 'waiting_dependency' : 'waiting_human_input',
    nextSteps: [],
    agentName: D1_AGENT_NAME,
    prompt: JSON.stringify(prompt),
    rags: [],
    planning: {
      planId: stepId,
      dependsOn,
      executionMode: 'sequential',
      executionHost: 'client',
    },
  };
}

/**
 * `l1/<module>/pipeline/agentDefsL1/input20.json` — the input20 receipt (d1_62): the derivation with its gaps, its
 * problems and the source key. The final `input.json` is written by resolve25.
 */
export function derivationFile(project: number, moduleName: string): D1FileInfo {
  return {
    project,
    level: 1,
    folder: `${moduleName}/pipeline/agentDefsL1`,
    shortName: 'input20',
    extension: '.json',
  };
}
