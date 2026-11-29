/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/m12ModelUnits.ts" enhancement="_blank"/>

// The layers the model writes (usecases40, requests50): one dispatcher that sends every selected unit of the
// layer to a worker, and one worker shape. A layer brings only its prompt context and its gate.

import type { IAgentAsync, IAgentMeta } from '/_102027_/l2/aiAgentBase.js';
import { M12_BUILD, M12_PROMPT_LIMIT, clip, errorText, parseM12StepInvocation, type M12Layer } from '/_102021_/l2/agentMaterializeL1/helpers/m12Core.js';
import { addM12Step, m12PromptReady, m12ToolPayload, updateM12Status } from '/_102021_/l2/agentMaterializeL1/helpers/m12Intents.js';
import type { M12UnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { readDraft, readOptional, readUnitStatus, removeStorFile, reuseDecision, sha256Text, writeDraft, writeSource, writeText, writeUnitStatus } from '/_102021_/l2/agentMaterializeL1/helpers/m12Io.js';
import { compileDiagnostics, compileM12Files, isUnavailable, releaseCompileModels } from '/_102021_/l2/agentMaterializeL1/helpers/m12Compile.js';
import { importSpecifiers } from '/_102021_/l2/agentMaterializeL1/helpers/m12Gates.js';
import { fileRef, infoOfRef } from '/_102021_/l2/agentMaterializeL1/helpers/m12Names.js';
import { blockingDependencies, layerUnits, rulesNotEmitted, unitInputHash, unitInputParts, writeAndProve, type M12Context, type M12RuleNotApplicable } from '/_102021_/l2/agentMaterializeL1/helpers/m12Materialize.js';
import { loadRun } from '/_102021_/l2/agentMaterializeL1/helpers/m12Phase.js';
import { emitterTargetLayer, orderWithinLayer, type M12Unit } from '/_102021_/l2/agentMaterializeL1/helpers/m12Units.js';
import { canRepair, parseM12WorkerArgs, recordM12ArgsRefusal, repairOrGiveUp, workerStep, type M12WorkerArgs } from '/_102021_/l2/agentMaterializeL1/helpers/m12Worker.js';

/** The tool every model unit answers with: the whole file, and the rules it declares not applicable. */
export const M12_CODE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  additionalProperties: false,
  required: ['code', 'notApplicable'],
  properties: {
    code: { type: 'string', description: 'The whole TypeScript file, header line first.' },
    notApplicable: {
      type: 'array',
      description: 'Rules listed for this unit that do not apply to it (empty when every rule applies), each with why.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['ruleId', 'reason'],
        properties: {
          ruleId: { type: 'string' },
          reason: { type: 'string', description: 'At least 10 characters, why this rule does not govern this operation.' },
        },
      },
    },
  },
};

/** d1_354 s2: the answer of a usecase also carries `sourceGaps` (what the source does not give and the code needs), as the workflow file does (d1_288). */
export const M12_CODE_WITH_GAPS_SCHEMA: Record<string, unknown> = {
  ...M12_CODE_SCHEMA,
  required: ['code', 'notApplicable', 'sourceGaps'],
  properties: {
    ...(M12_CODE_SCHEMA.properties as Record<string, unknown>),
    sourceGaps: {
      type: 'array',
      description: 'What the source (the l4, the definition, the catalog) does not give and the code needs. Empty when the source gives everything. Never write code that refuses at run time in its place.',
      items: { type: 'object', additionalProperties: false, required: ['needs', 'why'], properties: { needs: { type: 'string' }, why: { type: 'string' } } },
    },
  },
};

/** d1_288: a thing the source does not give and the code needs, as the model lists it in `sourceGaps`. */
export interface M12SourceGap {
  needs: string;
  why: string;
}

/** The `sourceGaps` of an answer: a list the unit stops on, never repairs. Absent or empty: no gap. An item that is not `{ needs, why }` still counts, as text. */
export function readSourceGaps(value: unknown): M12SourceGap[] {
  if (!Array.isArray(value)) return [];
  return value.map(item => {
    const row = typeof item === 'object' && item !== null ? item as { needs?: unknown; why?: unknown } : {};
    const needs = typeof row.needs === 'string' ? row.needs.trim() : typeof item === 'string' ? item.trim() : '';
    const why = typeof row.why === 'string' ? row.why.trim() : '';
    return { needs: needs || 'unnamed', why };
  });
}

export interface M12Repair {
  problems: string[];
  previous: string | null;
}

export interface M12SequenceSpec {
  /** Ordered function phases of the unit: ['skeleton', 'fn:a', 'fn:b'] ('final' is never listed: it only repairs). */
  phases(ctx: M12Context, unit: M12Unit): Promise<string[]>;
  /** Extra system text appended to prompt.md for the phase (file read through ctx.read). */
  promptAddendum(ctx: M12Context, phase: string): Promise<string>;
  parameters(phase: string): Record<string, unknown>;
  context(ctx: M12Context, unit: M12Unit, phase: string, assembled: string, repair?: M12Repair): Promise<string>;
  /** Merge the answer into the assembled file. Problems here are repaired in the same phase. */
  apply(ctx: M12Context, unit: M12Unit, phase: string, assembled: string, payload: Record<string, unknown>): Promise<{ source: string; problems: string[] }>;
  /** Gate of the whole assembled file, after the last function. */
  finalProblems(ctx: M12Context, unit: M12Unit, source: string): Promise<string[]>;
}

export interface M12ModelLayerSpec {
  /** A mechanical fix of the answer before the gate (type annotations and type imports only, never logic). */
  normalize?(ctx: M12Context, unit: M12Unit, code: string): Promise<string>;
  /** When set, the worker grows one file across phases. Layers without it keep a single call. */
  sequence?: M12SequenceSpec;
  layer: Extract<M12Layer, 'usecases' | 'workflows' | 'requests' | 'external' | 'adapter'>;
  /** A problem no answer of the model can fix (the def or its L4 lacks something): the unit stops `blocked` with this code, the model is not called. */
  preflight?(ctx: M12Context, unit: M12Unit): Promise<{ code: string; detail: string } | null>;
  /**
   * A unit the code can write whole, with nothing left for a model to decide (d1_225): its source, or null when the model is needed. The same gate
   * and the same proof as an answer of the model apply; no worker is dispatched.
   */
  byCode?(ctx: M12Context, unit: M12Unit): Promise<string | null>;
  /** Module-wide files the layer's units import, written before any worker is dispatched; the trace lines. */
  prepare?(ctx: M12Context, units: readonly M12Unit[]): Promise<string[]>;
  workerAgentName: string;
  folder: string;
  toolName: string;
  toolDescription: string;
  /** The human prompt of one unit (the system prompt is the step's prompt.md). */
  context(ctx: M12Context, unit: M12Unit, repair?: M12Repair): Promise<string>;
  /**
   * d1_353 s2, d1_355 s2: true when the def moved without taking anything out or changing it against the file on disk (it gained something, or only what the code writes moved). Such a file
   * is repaired from its own text (the gate says what is missing) instead of written again from scratch, so what already worked keeps its names.
   */
  repairFromFile?(ctx: M12Context, unit: M12Unit, existing: string): Promise<boolean> | boolean;
  /**
   * d1_355 s2: what code can write over the file on disk before the repair is asked of the model (the settings of the L4). A file whose only problems this answers is written by code, proved
   * (gate, imports, compiler) and done; any other problem still goes to the repair with the file as it was.
   */
  fixByCode?(ctx: M12Context, unit: M12Unit, source: string): Promise<string> | string;
  /**
   * d1_356: this layer's file may be found in `<module>_old` when the run is the effort's (`@@agentNewReleaseL1` moved the module aside and `/run` holds for the declaration of a system
   * before `/compare` gives anything back). A unit with no file in place whose old file is the one its old receipt recorded gets that file and receipt back in place, and goes on as a file that was there
   * (`dragOf`, `repairFromFile`, `fixByCode`, `checkKept`): what moved is looked at, and a model is called only for what code and the compiler cannot answer.
   */
  restoreFromOld?: boolean;
  /** d1_354 s2: the tool parameters of the answer when the layer's differ from `M12_CODE_SCHEMA` (a usecase also lists `sourceGaps`). */
  schema?: Record<string, unknown>;
  /** Problems of the answer, before anything is written. */
  gate(ctx: M12Context, unit: M12Unit, code: string, notApplicable: readonly M12RuleNotApplicable[]): Promise<string[]>;
}

/**
 * Imports of this project must name a file that exists (the l1 compile is not available to catch it): the
 * outputs this run generated and the page contracts. A platform import (102034) is not looked up: the Studio
 * often has no l1 index of a dependency project loaded, and requiring it refused every model answer
 * ("names a file that does not exist") until the repairs ran out, 05/10/2026. The gates already keep platform
 * imports under /_102034_/l1/.
 */
export async function missingImports(ctx: M12Context, code: string): Promise<string[]> {
  const out: string[] = [];
  for (const specifier of importSpecifiers(code)) {
    if (!specifier.startsWith('/_')) continue;
    const info = infoOfRef(specifier, ctx.run.project);
    if (!info) { out.push(`Import "${specifier}" is not a file reference.`); continue; }
    if (info.project !== ctx.run.project) continue;
    if ((await ctx.read(specifier)) === null) out.push(`Import "${specifier}" names a file of this project that does not exist (generate order: domain, persistence, controllers, usecases, requests).`);
  }
  return out;
}

/**
 * The answer's not-applicable list. A rule of this unit needs a reason of at least 10 characters to be waived.
 * A ruleId the unit does not list but the module has (the prompt shows the other rules of the module, and the model says which
 * do not concern it) is not a waiver of anything: it is dropped, not refused. Refusing it rejected a correct fecharComanda until
 * the repairs ran out (05/10/2026). A ruleId no rule of the module has is a problem (d1_239): dropping it hid a waiver the gate
 * never saw. Without `moduleRuleIds` the module is not known and nothing outside the unit is refused.
 */
export function readNotApplicable(value: unknown, ruleIds: readonly string[], moduleRuleIds?: readonly string[]): { items: M12RuleNotApplicable[]; problems: string[] } {
  const items: M12RuleNotApplicable[] = [];
  const problems: string[] = [];
  for (const raw of Array.isArray(value) ? value : []) {
    const ruleId = typeof raw?.ruleId === 'string' ? raw.ruleId : '';
    const reason = typeof raw?.reason === 'string' ? raw.reason.trim() : '';
    if (!ruleIds.includes(ruleId)) {
      if (moduleRuleIds && !moduleRuleIds.includes(ruleId)) problems.push(`notApplicable ${JSON.stringify(ruleId)} is not a rule of this module.`);
      continue;
    }
    if (reason.length < 10) {
      problems.push(`notApplicable ${ruleId} needs a reason of at least 10 characters (why this rule does not govern this operation); got ${JSON.stringify(reason)} (${reason.length} characters).`);
      continue;
    }
    items.push({ ruleId, reason });
  }
  return { items, problems };
}

/**
 * d1_356: the file and the receipt of `unit` in `<module>_old`, put back in place when the file is the one the old receipt recorded (a hand edit, a receipt without halves or an old file that is
 * not ready are left alone). Null when nothing was restored.
 */
export async function restoreFromOld(ctx: M12Context, unit: M12Unit): Promise<M12UnitStatus | null> {
  const { project, module: moduleName } = ctx.run;
  const oldModule = `${moduleName}_old`;
  const folder = unit.output.folder === moduleName || unit.output.folder.startsWith(`${moduleName}/`) ? `${oldModule}${unit.output.folder.slice(moduleName.length)}` : '';
  if (!folder) return null;
  const text = await readOptional({ ...unit.output, folder });
  const status = await readUnitStatus(project, oldModule, unit.layer, unit.unitId);
  if (text === null || !status?.inputParts || (status.status !== 'done' && status.status !== 'reused')) return null;
  if ((await sha256Text(text)) !== status.outputs[unit.outputRef]) return null;
  await writeText(unit.output, text);
  const { schemaVersion: _version, updatedAt: _at, ...rest } = status;
  return writeUnitStatus(project, moduleName, rest);
}

/** The phase step of a model layer: every selected unit of the layer goes to one worker. */
export function modelDispatcherAgent(agentName: string, description: string, spec: M12ModelLayerSpec): IAgentAsync {
  async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number, args?: string): Promise<mls.msg.AgentIntent[]> {
    const run = parseM12StepInvocation(args || step.prompt || '', Number(mls.actualProject || 0));
    if (run.kind === 'refusal') return [updateM12Status(context, parentStep, step, hookSequential, 'failed', run.diagnostic)];
    try {
      const { ctx, selected } = await loadRun(run);
      const lines: string[] = [];
      const workers: mls.msg.AgentIntent[] = [];
      const layerOf = orderWithinLayer(layerUnits(selected, spec.layer));
      if (spec.prepare && (layerOf.length || emitterTargetLayer(run.project, run.module, run.target) === spec.layer)) lines.push(...await spec.prepare(ctx, layerOf));
      for (const unit of layerOf) {
        const base = { layer: spec.layer, unitId: unit.unitId, defRef: unit.defRef, attempt: 0 };
        const stop = spec.preflight ? await spec.preflight(ctx, unit) : null;
        if (stop) {
          await writeUnitStatus(run.project, run.module, { ...base, status: 'blocked', code: stop.code, diagnostic: stop.detail, inputHash: '', outputs: {} });
          lines.push(`${unit.unitId}: blocked, ${clip(stop.detail, 300)}`);
          continue;
        }
        const waiting = await blockingDependencies(ctx, unit);
        if (waiting.length) {
          const diagnostic = `BLOCKED_BY: ${waiting.join(', ')}`;
          await writeUnitStatus(run.project, run.module, { ...base, status: 'blocked', code: 'BLOCKED_BY', diagnostic, inputHash: '', outputs: {} });
          lines.push(`${unit.unitId}: blocked, ${clip(diagnostic, 300)}`);
          continue;
        }
        const parts = await unitInputParts(ctx, unit);
        const inputHash = parts.hash;
        let prior = await readUnitStatus(run.project, run.module, spec.layer, unit.unitId);
        const scratch = run.scratch ?? run.force;
        let onDisk = (await reuseDecision([unit.output], false)).kind === 'reuse';
        if (!onDisk && !scratch && spec.restoreFromOld) {
          const restored = await restoreFromOld(ctx, unit);
          if (restored) { prior = restored; onDisk = true; }
        }
        let decision = await reuseDecision([unit.output], scratch);
        let repairWith: { source: string; problems: string[] } | null = null;
        let kept = false;
        let asserted = false;
        let fixedByCode = '';
        // d1_349 s2: the engine of the module was rewritten in this run (prepareWorkflows): every process with its file is compiled against it, like a dependency that moved.
        const againstEngine = ctx.engineMoved === true && !run.target;
        // d1_353: a scope run compares too. A file kept by hash is compiled when a type it imports moved (a connection, an entity, a port regenerated in the same pass); the compiler decides: kept, or repaired.
        // A scope run never rewrites a file that exists: with a hand edit or a receipt without halves it reuses it as before (the stamp gives it the halves).
        const scopeOnly = !run.target && !againstEngine;
        if (onDisk && !scratch) {
          // d1_329: a target without "force" does not redo a unit from scratch. Only a dependency moved: compile the file against it.
          let move = await dragOf(unit, prior, parts);
          // The engine of the module moved: the file is only compiled against it (the def or the receipt moving does not send it to the model from scratch).
          if (againstEngine) move = 'deps';
          // d1_349 s4: a target without "force" also checks a file whose inputs did not move: the gate of now may refuse a file an older gate let pass (the compiler and the gate decide: kept, or repaired). Nothing is generated from scratch for it.
          if (move === 'same' && run.target) move = 'deps';
          // d1_331: the operator asserts that the def and the L4 did not move; only a receipt without halves (stamping was not possible) is taken so.
          if (move === 'other' && run.asserted && await assertedOk(unit, prior)) { move = 'deps'; asserted = true; }
          // d1_353: the def side moved too under an unedited file: a target generates it; a scope run never rewrites a file that exists, it compiles it.
          const defMoved = move === 'own' || move === 'ownDeps';
          if (move === 'own') move = 'other';
          if (move === 'ownDeps') move = scopeOnly ? 'deps' : 'other';
          // d1_353 s2: the def only grew (an operation added to a connection): the file on disk goes to the repair with what it lacks, whatever the run; it is not written again from scratch.
          if (defMoved && move === 'other' && spec.repairFromFile && await spec.repairFromFile(ctx, unit, (await readOptional(unit.output)) ?? '')) move = 'deps';
          if (move === 'other') { if (!scopeOnly) decision = { kind: 'generate' }; }
          else if (move === 'deps') {
            const checked = await checkKept(ctx, unit, spec, prior);
            if (checked.problems.length) {
              repairWith = checked;
              decision = { kind: 'generate' };
              // d1_355 s2: the part of the problems that code answers (the settings) is written over the file, with no model; it must pass every gate and compile, or the repair goes on as it was.
              const fixed = spec.fixByCode ? await spec.fixByCode(ctx, unit, checked.source) : checked.source;
              if (fixed !== checked.source && !(await spec.gate(ctx, unit, fixed, prior?.notApplicable ?? [])).length && !(await missingImports(ctx, fixed)).length) {
                const proved = await writeAndProve(ctx, unit, fixed, inputHash, 1);
                releaseCompileModels();
                if (proved.status === 'done') { fixedByCode = proved.line; repairWith = null; }
              }
            } else kept = true;
          }
        }
        if (fixedByCode) {
          lines.push(`${unit.unitId}: repaired by code — the def moved only where code writes (the settings of the L4); the file on disk was fixed, proved and written, no model: ${fixedByCode}`);
          continue;
        }
        if (decision.kind === 'reuse') {
          // The halves are those of the inputs the file was made from. A file kept after a compile (or whose hash did not move) is
          // made from the inputs of now. A reuse under a hash that moved keeps the old halves, or none (a receipt without halves stays without).
          // `imports` is written only when the file was compiled against the imports of now (kept) or the receipt already had the half: a plain reuse never stamps a file that was not looked at.
          const halves = kept ? { own: parts.own, deps: parts.deps, imports: parts.imports } : prior?.inputHash === inputHash ? { own: parts.own, deps: parts.deps, ...(prior?.inputParts?.imports !== undefined ? { imports: parts.imports } : {}) } : prior?.inputParts;
          await writeUnitStatus(run.project, run.module, { ...base, status: 'reused', code: '', diagnostic: '', inputHash, outputs: prior?.outputs ?? {}, ...(halves ? { inputParts: halves } : {}), ...(prior?.notApplicable ? { notApplicable: prior.notApplicable } : {}) });
          lines.push(`${unit.unitId}: ${kept ? `kept${asserted ? ' (asserted)' : ''} — only a dependency moved and the file compiles against it` : 'reused'}`);
          continue;
        }
        const derived = spec.byCode ? await spec.byCode(ctx, unit) : null;
        if (derived !== null) {
          const source = derived.endsWith('\n') ? derived : `${derived}\n`;
          const problems = [...await spec.gate(ctx, unit, source, []), ...await missingImports(ctx, source)];
          if (problems.length) {
            const diagnostic = problems.map(problem => clip(problem, 600)).slice(0, 20).join('\n');
            await writeUnitStatus(run.project, run.module, { ...base, status: 'failed', code: 'CODE_REFUSED', diagnostic, inputHash, outputs: {} });
            lines.push(`${unit.unitId}: the file written by code was refused: ${clip(diagnostic, 300)}`);
            continue;
          }
          const proved = await writeAndProve(ctx, unit, source, inputHash, 1);
          releaseCompileModels();
          lines.push(`${unit.unitId}: generated — written by code, ${proved.status === 'done' ? proved.line : `${proved.status}: ${proved.status === 'failed' ? proved.errors.join(' | ') : proved.line}`}`);
          continue;
        }
        const workerArgs: M12WorkerArgs = { project: run.project, module: run.module, unitId: unit.unitId, attempt: 1, force: run.force };
        if (spec.sequence) workerArgs.phase = 'skeleton';
        if (repairWith) {
          // The file on disk goes to the repair that already exists: its problems as the refusal, its text as the previous answer.
          const diagnostic = repairWith.problems.map(problem => clip(problem, 600)).slice(0, 20).join('\n');
          if (spec.sequence) {
            await writeDraft(run.project, run.module, spec.layer, unit.unitId, 'assembled', repairWith.source);
            await writeDraft(run.project, run.module, spec.layer, unit.unitId, 'answer', '');
            workerArgs.phase = 'final';
          } else {
            await writeDraft(run.project, run.module, spec.layer, unit.unitId, 'code', repairWith.source);
            workerArgs.attempt = 2;
          }
          await writeUnitStatus(run.project, run.module, { ...base, status: 'failed', code: 'MODEL_REPAIR', attempt: 1, diagnostic, inputHash, outputs: {} });
          workers.push(addM12Step(context, step.stepId, workerStep(spec.workerAgentName, spec.layer, workerArgs)));
          lines.push(`${unit.unitId}: repaired${asserted ? ' (asserted)' : ''} — only a dependency moved; the file on disk goes to the repair with ${repairWith.problems.length} problem(s)`);
          continue;
        }
        workers.push(addM12Step(context, step.stepId, workerStep(spec.workerAgentName, spec.layer, workerArgs)));
        lines.push(`${unit.unitId}: generated — dispatched to the model`);
      }
      const trace = clip([`build ${M12_BUILD}`, `${workers.length} unit(s) dispatched to the model`, ...lines].join('\n') || `No ${spec.layer} unit selected.`, 3000);
      if (!workers.length) return [updateM12Status(context, parentStep, step, hookSequential, 'completed', trace)];
      // Workers first, then this step stays in_progress: it auto-completes when its last worker does.
      return [...workers, updateM12Status(context, parentStep, step, hookSequential, 'in_progress', trace)];
    } catch (error) {
      return [updateM12Status(context, parentStep, step, hookSequential, 'failed', clip(errorText(error)))];
    }
  }
  return { agentName, agentProject: 102021, agentFolder: `agentMaterializeL1/${spec.folder}`, agentDescription: description, visibility: 'private', beforePromptStep };
}

/**
 * d1_329: what moved since the receipt. `same`: nothing. `deps`: only what other units and contracts give, on a receipt that
 * is ready, with the file as this agent wrote it. `other`: the def, the L4, a hand edit, or a receipt without halves (generate as before).
 * d1_353: `own` is the def side moving under a file that is unedited (`other` for everything but s2); `ownDeps` is that AND a dependency or an imported file moved too:
 * a target generates it as before; a scope run compiles it (the def side moving alone never does: that is the target's).
 */
export async function dragOf(unit: M12Unit, prior: M12UnitStatus | null, parts: { own: string; deps: string; imports?: string }): Promise<'same' | 'deps' | 'own' | 'ownDeps' | 'other'> {
  if (!prior?.inputParts || (prior.status !== 'done' && prior.status !== 'reused')) return 'other';
  const text = await readOptional(unit.output);
  if (text === null || (await sha256Text(text)) !== prior.outputs[unit.outputRef]) return 'other';
  // d1_353: a receipt that has the `imports` half also moves when a file the unit imports changed; one from before it is read as before (the stamp adds the half).
  const moved = prior.inputParts.deps !== parts.deps || (prior.inputParts.imports !== undefined && parts.imports !== undefined && prior.inputParts.imports !== parts.imports);
  if (prior.inputParts.own !== parts.own) return moved ? 'ownDeps' : 'own';
  return moved ? 'deps' : 'same';
}

/** d1_331: a ready receipt without halves whose output is still the bytes the receipt recorded (no hand edit). */
export async function assertedOk(unit: M12Unit, prior: M12UnitStatus | null): Promise<boolean> {
  if (!prior || prior.inputParts || (prior.status !== 'done' && prior.status !== 'reused')) return false;
  const text = await readOptional(unit.output);
  return text !== null && (await sha256Text(text)) === prior.outputs[unit.outputRef];
}

/** The file on disk against the dependencies of now: the gate of the layer, the imports, the compiler, the rules of a usecase. */
export async function checkKept(ctx: M12Context, unit: M12Unit, spec: M12ModelLayerSpec, prior: M12UnitStatus | null): Promise<{ source: string; problems: string[] }> {
  const source = (await readOptional(unit.output)) ?? '';
  const waived = prior?.notApplicable ?? [];
  const problems = [...await spec.gate(ctx, unit, source, waived), ...await missingImports(ctx, source)];
  const dropped = unit.definition.artifactType === 'usecase' ? rulesNotEmitted(unit.definition, source).filter(ruleId => !waived.some(item => item.ruleId === ruleId)) : [];
  if (dropped.length) problems.push(`RULE_NOT_EMITTED: ${dropped.join(', ')} are in the rulePlan of ${unit.defRef} and absent from ${unit.outputRef}.`);
  problems.push(...(await compileAssembled(ctx, unit, source)).map(error => `Compile: ${error}`));
  return { source, problems };
}

/**
 * Compiles the growing file without keeping it: the real output is restored (or removed) even when the
 * compiler throws. An unavailable compiler is not a code error, same as writeAndProve.
 */
async function compileAssembled(ctx: M12Context, unit: M12Unit, source: string): Promise<string[]> {
  const previous = await readOptional(unit.output);
  let errors: string[] = [];
  try {
    const stored = await writeSource(unit.output, source);
    const results = await compileM12Files([{ info: unit.output, expected: stored.text }], ctx.compiler);
    const unavailable = results.every(result => result.errors.length === 1 && isUnavailable(result.errors[0]));
    errors = unavailable ? [] : compileDiagnostics(results);
  } catch (error) {
    errors = [errorText(error)];
  } finally {
    releaseCompileModels();
    if (previous !== null) await writeText(unit.output, previous);
    else await removeStorFile(unit.output);
  }
  return errors;
}

function schedulePhase(
  context: mls.msg.ExecutionContext,
  parentStep: mls.msg.AIAgentStep,
  step: mls.msg.AIAgentStep,
  hookSequential: number,
  spec: M12ModelLayerSpec,
  args: M12WorkerArgs,
  phase: string,
  attempt: number,
  trace: string,
): mls.msg.AgentIntent[] {
  const next = workerStep(spec.workerAgentName, spec.layer, { ...args, phase, attempt });
  return [
    addM12Step(context, parentStep.stepId, next),
    updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(trace), 'input'),
  ];
}

/** The worker of a model layer: prompt, gate, write, prove, repair (never fails the task). */
export function modelWorkerAgent(description: string, spec: M12ModelLayerSpec): IAgentAsync {
  const DRAFT = 'code';
  const promptFile = { project: 102021, level: 2, folder: `agentMaterializeL1/${spec.folder}`, shortName: 'prompt', extension: '.md' };

  async function unitOf(args: M12WorkerArgs): Promise<{ ctx: M12Context; unit: M12Unit }> {
    const { ctx } = await loadRun({ project: args.project, module: args.module, scope: '', target: '', force: args.force });
    const unit = ctx.units.find(item => item.layer === spec.layer && item.unitId === args.unitId);
    if (!unit) throw new Error(`M12_UNIT_UNKNOWN: ${spec.layer} ${args.unitId} is not a def of ${args.module}.`);
    return { ctx, unit };
  }

  async function repairInput(args: M12WorkerArgs): Promise<M12Repair | undefined> {
    if (args.attempt < 2) return undefined;
    const status = await readUnitStatus(args.project, args.module, spec.layer, args.unitId);
    return {
      problems: (status?.diagnostic || 'The previous attempt failed.').split('\n').filter(Boolean),
      previous: await readDraft(args.project, args.module, spec.layer, args.unitId, DRAFT),
    };
  }

  async function beforePromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
    let args: M12WorkerArgs;
    try { args = parseM12WorkerArgs(step.prompt || '', Number(mls.actualProject || 0)); }
    catch (error) { await recordM12ArgsRefusal(step.prompt || '', spec.layer, errorText(error)); return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `M12_FAILED: ${errorText(error)}`)]; }
    try {
      const { ctx, unit } = await unitOf(args);
      // Through the reader: it loads the stor index of project 102021 when the open project is another one.
      const systemFile = await ctx.read(fileRef(promptFile));
      if (!systemFile) throw new Error(`M12_PROMPT_MISSING: _102021_/l2/agentMaterializeL1/${spec.folder}/prompt.md`);
      if (spec.sequence) {
        if (!args.phase) throw new Error('M12_WORKER_ARGS_PHASE');
        const addendum = await spec.sequence.promptAddendum(ctx, args.phase);
        const system = addendum.trim() ? `${systemFile}\n${addendum}` : systemFile;
        if (args.phase === 'skeleton' && args.attempt === 1) await writeDraft(args.project, args.module, spec.layer, args.unitId, 'assembled', '');
        const stored = (await readDraft(args.project, args.module, spec.layer, args.unitId, 'assembled')) ?? '';
        const status = args.attempt >= 2 || args.phase === 'final' ? await readUnitStatus(args.project, args.module, spec.layer, args.unitId) : null;
        const repair = args.attempt >= 2
          ? { problems: (status?.diagnostic || 'The previous attempt failed.').split('\n').filter(Boolean), previous: await readDraft(args.project, args.module, spec.layer, args.unitId, 'answer') }
          : args.phase === 'final'
            ? { problems: (status?.diagnostic || 'The final gate refused the file.').split('\n').filter(Boolean), previous: stored }
            : undefined;
        const human = await spec.sequence.context(ctx, unit, args.phase, stored, repair);
        if (system.length + human.length > M12_PROMPT_LIMIT) throw new Error(`M12_PROMPT_LIMIT: ${system.length + human.length}`);
        return [m12PromptReady(context, parentStep, step, hookSequential, { system, human, toolName: spec.toolName, toolDescription: spec.toolDescription, parameters: spec.sequence.parameters(args.phase) })];
      }
      const human = await spec.context(ctx, unit, await repairInput(args));
      if (systemFile.length + human.length > M12_PROMPT_LIMIT) throw new Error(`M12_PROMPT_LIMIT: ${systemFile.length + human.length}`);
      return [m12PromptReady(context, parentStep, step, hookSequential, { system: systemFile, human, toolName: spec.toolName, toolDescription: spec.toolDescription, parameters: spec.schema ?? M12_CODE_SCHEMA })];
    } catch (error) {
      const diagnostic = clip(errorText(error));
      await writeUnitStatus(args.project, args.module, { layer: spec.layer, unitId: args.unitId, defRef: '', status: 'failed', code: 'PROMPT_FAILED', attempt: args.attempt, diagnostic, inputHash: '', outputs: {} });
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `M12_FAILED: ${diagnostic}`)];
    }
  }

  async function afterPromptStep(_agent: IAgentMeta, context: mls.msg.ExecutionContext, parentStep: mls.msg.AIAgentStep, step: mls.msg.AIAgentStep, hookSequential: number): Promise<mls.msg.AgentIntent[]> {
    let args: M12WorkerArgs;
    try { args = parseM12WorkerArgs(step.prompt || '', Number(mls.actualProject || 0)); }
    catch (error) { await recordM12ArgsRefusal(step.prompt || '', spec.layer, errorText(error)); return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `M12_FAILED: ${errorText(error)}`, 'input')]; }
    let defRef = '';
    let inputHash = '';
    const fail = async (problems: string[]): Promise<mls.msg.AgentIntent[]> => {
      const diagnostic = problems.map(problem => clip(problem, 600)).slice(0, 20).join('\n');
      await writeUnitStatus(args.project, args.module, { layer: spec.layer, unitId: args.unitId, defRef, status: 'failed', code: canRepair(args) ? 'MODEL_REPAIR' : 'MODEL_REFUSED', attempt: args.attempt, diagnostic, inputHash, outputs: {} });
      return repairOrGiveUp(context, parentStep, step, hookSequential, spec.workerAgentName, spec.layer, args, diagnostic.replace(/\n/gu, ' | '));
    };
    try {
      const { ctx, unit } = await unitOf(args);
      defRef = unit.defRef;
      inputHash = await unitInputHash(ctx, unit);
      const payload = (m12ToolPayload(step, spec.toolName) ?? {}) as { code?: unknown; notApplicable?: unknown; sourceGaps?: unknown };
      const code = typeof payload.code === 'string' ? payload.code : '';
      // d1_288: the model says the source does not give what the code needs. The unit stops refused with the list; a repair cannot create what the source lacks,
      // and the file already on disk is left as it was (a sequence writes the file only when every function is accepted).
      const gaps = readSourceGaps(payload.sourceGaps);
      if (gaps.length) {
        await writeDraft(args.project, args.module, spec.layer, args.unitId, DRAFT, code);
        const diagnostic = gaps.map(gap => `${gap.needs}${gap.why ? `: ${gap.why}` : ''}`).map(line => clip(line, 600)).slice(0, 20).join('\n');
        await writeUnitStatus(args.project, args.module, { layer: spec.layer, unitId: args.unitId, defRef, status: 'failed', code: 'SOURCE_GAP', attempt: args.attempt, diagnostic, inputHash, outputs: {} });
        return [updateM12Status(context, parentStep, step, hookSequential, 'completed', clip(`M12_FAILED: SOURCE_GAP ${args.unitId}: ${diagnostic.replace(/\n/gu, ' | ')}`), 'input')];
      }
      // Always overwrite: the repair must never read the draft of an older run.
      await writeDraft(args.project, args.module, spec.layer, args.unitId, DRAFT, code);
      if (spec.sequence) {
        if (!args.phase) return fail(['M12_WORKER_ARGS_PHASE']);
        const sequence = spec.sequence;
        const phase = args.phase;
        await writeDraft(args.project, args.module, spec.layer, args.unitId, 'answer', JSON.stringify(payload));
        const assembled = (await readDraft(args.project, args.module, spec.layer, args.unitId, 'assembled')) ?? '';
        const applied = await sequence.apply(ctx, unit, phase, assembled, payload as Record<string, unknown>);
        if (applied.problems.length) return fail(applied.problems);
        const compileErrors = await compileAssembled(ctx, unit, applied.source);
        if (compileErrors.length) return fail(compileErrors.map(error => `Compile: ${error}`));
        await writeDraft(args.project, args.module, spec.layer, args.unitId, 'assembled', applied.source);
        if (phase !== 'final') {
          const phases = await sequence.phases(ctx, unit);
          const index = phases.indexOf(phase);
          if (index < 0) return fail([`M12_SEQUENCE_PHASE: ${phase} is not a phase of ${args.unitId}.`]);
          if (index + 1 < phases.length) return schedulePhase(context, parentStep, step, hookSequential, spec, args, phases[index + 1], 1, `${spec.layer} ${args.unitId}: ${phase} accepted`);
        }
        const finals = await sequence.finalProblems(ctx, unit, applied.source);
        if (finals.length) {
          // The final phase itself refused: repair it. Otherwise open it, once, with the gate's problems.
          if (phase === 'final') return fail(finals);
          await writeUnitStatus(args.project, args.module, { layer: spec.layer, unitId: args.unitId, defRef, status: 'failed', code: 'MODEL_REPAIR', attempt: args.attempt, diagnostic: finals.map(problem => clip(problem, 600)).slice(0, 20).join('\n'), inputHash, outputs: {} });
          return schedulePhase(context, parentStep, step, hookSequential, spec, args, 'final', 1, `Final gate: ${finals.join(' | ')}`);
        }
        const proved = await writeAndProve(ctx, unit, applied.source, inputHash, args.attempt);
        releaseCompileModels();
        if (proved.status === 'failed') return fail(proved.errors.map(error => `Compile: ${error}`));
        if (proved.status !== 'done') return fail([proved.line]);
        return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `${spec.layer} ${args.unitId}: ${proved.line}`, true)];
      }
      if (!code.trim()) return fail(['The answer has no code.']);
      const raw = code.endsWith('\n') ? code : `${code}\n`;
      const source = spec.normalize ? await spec.normalize(ctx, unit, raw) : raw;
      const waived = Array.isArray(payload.notApplicable) ? payload.notApplicable as Array<{ ruleId?: unknown; reason?: unknown }> : [];
      const notApplicable = waived.filter(item => typeof item?.ruleId === 'string' && typeof item?.reason === 'string').map(item => ({ ruleId: String(item.ruleId), reason: String(item.reason).trim() }));
      const problems = [...await spec.gate(ctx, unit, source, notApplicable), ...await missingImports(ctx, source)];
      if (problems.length) return fail(problems);
      const proved = await writeAndProve(ctx, unit, source, inputHash, args.attempt, notApplicable);
      releaseCompileModels();
      if (proved.status === 'failed') return fail(proved.errors.map(error => `Compile: ${error}`));
      if (proved.status !== 'done') return fail([proved.line]);
      return [updateM12Status(context, parentStep, step, hookSequential, 'completed', `${spec.layer} ${args.unitId}: ${proved.line}`, true)];
    } catch (error) {
      return fail([errorText(error)]);
    }
  }

  return { agentName: spec.workerAgentName, agentProject: 102021, agentFolder: `agentMaterializeL1/${spec.folder}`, agentDescription: description, visibility: 'private', beforePromptStep, afterPromptStep };
}
