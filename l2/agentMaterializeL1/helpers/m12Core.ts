/// <mls fileReference="_102021_/l2/agentMaterializeL1/helpers/m12Core.ts" enhancement="_blank"/>

// Identity of a run, invocation parsing and the planned step tree. flow.json is the spec of all of it.


export const M12_AGENT_NAME = 'agentMaterializeL1' as const;
/**
 * Build of this agent, printed in the plan and in every phase trace: the Studio loads an agent by file name from
 * its own stor and compiled cache, so the trace is how a run shows which code it is running.
 */
export const M12_BUILD = 'm12-2026-10-21.48 (an import the Studio could not fetch (a project it has not loaded, no GitHub session) leaves the unit unproven, not failed; the Studio compile is back on: the imports are loaded first and the worker is warmed once with a long deadline before any compile, and a timeout turns the breaker on for the run instead of a 60s wait per file; an import the compiler did not load in time leaves the unit unproven, not failed; a request service waits for the workflow of the processes its routes reach; a readonly output member is set when the object is built; the input validator applies a required path to each item of a list, and a test runs it; a request never types a repository of its own; a child a route writes with its parent, matched by its fields to a 1:N relationship of the l4, gets its port methods and a request section; the workflow transition gate reads each call by its brackets, so a record built inside the call is judged too; a collection of objects is a list in the entity and the usecase signature and is stored whole at its path; a workflow transition must write the state it leads to on the record; a port and its adapter carry the methods a process applies through them and no usecase brings (an operation with no usecase, a system transition); the workflow prompt carries every entity its prose names; the workflow service (§11): a workflows45 phase writes one function per process function from the l4 prose, over a mechanical Task adapter, and a module tick for the scheduled ones; a request whose usecase is a process operation calls the process; own scope read per entity, a direct step is a column and a longer chain a join; a caller needs one grant of the route, own applies only to the grants held and is set before the validation; a contract route the controller def leaves out gets its handler from the contract access; the usecase def carries only its intent (§10): its function, port, selector, transition payload, rules and unique keys follow from the operation, the entity, the table and the l4; an MDM entity no usecase owns is read and written by the request through ctx.mdm, the own-scope anchor being the session actor; MDM links go with their compact keys; no inline or unknown repository; entities are type aliases, so they fit Record-based usecase outputs; tests60 back on, with the code model; a usecase reads only the input it declares, a sequence number is calculated; a transition writes the state it leads to; null from the MDM is absent, never an error; a request takes its contract input type and the controller passes it uncast; the request def goes compact, under the prompt limit; list filters are optional in the scaffold; platform MDM rules belong to the engine; an absent optional output field is left out; compile errors carry line, column and code; l4 collections are lists and MDM entities follow l4 optionality; no input casts in requests; an MDM usecase gets the flat engine shape and the ctx.mdm types; node: means an import, not a local named node; a text or day search is not an exact filter; a rule about a parent record obliges reading it; a rule handed to a usecase in a comment must be in that usecase; a list applies every filter its input declares; the usecase prompt says what each context section decides; a usecase never reads a derived field from a record the repository returned; a stored record comes back with every declared object, even empty; a write keeps the version it read: the repository increments it; usecase context sends the entities its rules name, by title and relationship; repository types only from ports; controller input opens named contract interfaces; requests typed by the contract outputs; no as-unknown/as-any; usecases (input, ctx) only; whole-module registration; controllers after request services; l1 proven by worker diagnostics only, breaker on a silent worker; briefing §2.1: def fields are hints; recipes first; usecases and request services always to the model; prompts declare modelType)' as const;
export const M12_PORTS_AGENT_NAME = 'agentM12Ports' as const;
export const M12_DOMAIN_AGENT_NAME = 'agentM12Domain' as const;
export const M12_EXTERNAL_AGENT_NAME = 'agentM12External' as const;
export const M12_EXTERNAL_UNIT_AGENT_NAME = 'agentM12ExternalUnit' as const;
export const M12_ADAPTER_AGENT_NAME = 'agentM12Adapter' as const;
export const M12_ADAPTER_UNIT_AGENT_NAME = 'agentM12AdapterUnit' as const;
export const M12_PERSISTENCE_AGENT_NAME = 'agentM12Persistence' as const;
export const M12_SEED_ROWS_AGENT_NAME = 'agentM12SeedRows' as const;
export const M12_SEED_ROW_UNIT_AGENT_NAME = 'agentM12SeedRowUnit' as const;
export const M12_USECASES_AGENT_NAME = 'agentM12Usecases' as const;
export const M12_USECASE_UNIT_AGENT_NAME = 'agentM12UsecaseUnit' as const;
export const M12_WORKFLOWS_AGENT_NAME = 'agentM12Workflows' as const;
export const M12_WORKFLOW_UNIT_AGENT_NAME = 'agentM12WorkflowUnit' as const;
export const M12_REQUESTS_AGENT_NAME = 'agentM12Requests' as const;
export const M12_REQUEST_SERVICE_AGENT_NAME = 'agentM12RequestService' as const;
export const M12_USES_FROM_CODE_AGENT_NAME = 'agentM12UsesFromCode' as const;
export const M12_CONTROLLERS_AGENT_NAME = 'agentM12Controllers' as const;
export const M12_TESTS_AGENT_NAME = 'agentM12Tests' as const;
export const M12_TESTS_PAGE_AGENT_NAME = 'agentM12TestsPage' as const;
export const M12_REGISTER_AGENT_NAME = 'agentM12Register' as const;
export const M12_FINALIZE_AGENT_NAME = 'agentM12Finalize' as const;
export const M12_L1ADAPTERS_AGENT_NAME = 'agentM12L1Adapters' as const;
export const M12_ENDPOINTS_AGENT_NAME = 'agentM12Endpoints' as const;
export const M12_HEX_USECASES_AGENT_NAME = 'agentM12HexUsecases' as const;
export const M12_HEX_USECASE_FN_AGENT_NAME = 'agentM12HexUsecaseFn' as const;
export const M12_HEX_USECASE_JOIN_AGENT_NAME = 'agentM12HexUsecaseJoin' as const;
export const M12_ROUTES_AGENT_NAME = 'agentM12Routes' as const;
export const M12_USECASE_DTS_AGENT_NAME = 'agentM12UsecaseDts' as const;
export const M12_ROUTE_FN_AGENT_NAME = 'agentM12RouteFn' as const;
export const M12_ROUTE_JOIN_AGENT_NAME = 'agentM12RouteJoin' as const;
export const M12_HEX_DERIVED_AGENT_NAME = 'agentM12HexDerived' as const;
export const M12_HEX_DERIVED_FN_AGENT_NAME = 'agentM12HexDerivedFn' as const;
export const M12_HEX_DERIVED_JOIN_AGENT_NAME = 'agentM12HexDerivedJoin' as const;
export const M12_L1ADAPTER_FN_AGENT_NAME = 'agentM12L1AdapterFn' as const;
export const M12_L1ADAPTER_JOIN_AGENT_NAME = 'agentM12L1AdapterJoin' as const;
export const M12_SEEDS_AGENT_NAME = 'agentM12Seeds' as const;
export const M12_SEED_FN_AGENT_NAME = 'agentM12SeedFn' as const;
export const M12_SEED_JOIN_AGENT_NAME = 'agentM12SeedJoin' as const;

/** The layers a def belongs to, in the order they are materialized. `tests` has no def of its own. */
/**
 * Dependency order. A controller imports its request service, so with the Studio compiler proving l1 it can only
 * compile after the service exists (05/10/2026: written first, every controller failed "imports unavailable").
 * The folder and step names keep their numbers (controllers30 runs after requests50): renaming them again would
 * leave a stale copy with the same agent name in the Studio stor, which loads the last file it finds.
 */
// The workflow service (§11) calls the usecases and is called by the request services: between the two.
// d1_208: the declaration of a system outside the app comes before the gateways (persistence) and the routes (requests) that read its types.
export const M12_LAYERS = ['ports', 'l1adapters', 'hexDerived', 'endpoints', 'hexSeeds', 'hexUsecases', 'routes', 'domain', 'external', 'adapter', 'persistence', 'seedRows', 'usecases', 'workflows', 'requests', 'controllers', 'tests'] as const;
export type M12Layer = typeof M12_LAYERS[number];

export const M12_STEP_IDS = ['ports05', 'l1adapters06', 'derived09', 'endpoints07', 'seeds11', 'usecases08', 'usecaseDts', 'routes10', 'domain10', 'external15', 'adapter17', 'persistence20', 'seedRows25', 'usecases40', 'workflows45', 'requests50', 'usesFromCode', 'controllers30', 'tests60', 'register70', 'finalize80'] as const;
export type M12StepId = typeof M12_STEP_IDS[number];

const LAYER_STEP: Record<M12Layer, M12StepId> = {
  ports: 'ports05',
  l1adapters: 'l1adapters06',
  hexDerived: 'derived09',
  endpoints: 'endpoints07',
  hexSeeds: 'seeds11',
  hexUsecases: 'usecases08',
  routes: 'routes10',
  domain: 'domain10',
  external: 'external15',
  adapter: 'adapter17',
  persistence: 'persistence20',
  seedRows: 'seedRows25',
  usecases: 'usecases40',
  workflows: 'workflows45',
  requests: 'requests50',
  controllers: 'controllers30',
  tests: 'tests60',
};

const STEP_AGENT: Record<M12StepId, string> = {
  ports05: M12_PORTS_AGENT_NAME,
  l1adapters06: M12_L1ADAPTERS_AGENT_NAME,
  derived09: M12_HEX_DERIVED_AGENT_NAME,
  endpoints07: M12_ENDPOINTS_AGENT_NAME,
  seeds11: M12_SEEDS_AGENT_NAME,
  usecases08: M12_HEX_USECASES_AGENT_NAME,
  usecaseDts: M12_USECASE_DTS_AGENT_NAME,
  routes10: M12_ROUTES_AGENT_NAME,
  domain10: M12_DOMAIN_AGENT_NAME,
  external15: M12_EXTERNAL_AGENT_NAME,
  adapter17: M12_ADAPTER_AGENT_NAME,
  persistence20: M12_PERSISTENCE_AGENT_NAME,
  seedRows25: M12_SEED_ROWS_AGENT_NAME,
  usecases40: M12_USECASES_AGENT_NAME,
  workflows45: M12_WORKFLOWS_AGENT_NAME,
  requests50: M12_REQUESTS_AGENT_NAME,
  usesFromCode: M12_USES_FROM_CODE_AGENT_NAME,
  controllers30: M12_CONTROLLERS_AGENT_NAME,
  tests60: M12_TESTS_AGENT_NAME,
  register70: M12_REGISTER_AGENT_NAME,
  finalize80: M12_FINALIZE_AGENT_NAME,
};

const STEP_TITLE: Record<M12StepId, string> = {
  ports05: 'Materialize ports',
  l1adapters06: 'Materialize l1 adapters',
  derived09: 'Materialize the derived fills (hexagonal), one model call each',
  endpoints07: 'Materialize the endpoints and the assembly (hexagonal)',
  seeds11: 'Materialize the seed rows (hexagonal), one model call each',
  usecases08: 'Materialize the use cases (hexagonal), one model call each',
  usecaseDts: 'Emit the use case declarations',
  routes10: 'Materialize the routes (hexagonal), one model call each',
  domain10: 'Materialize domain',
  external15: 'Materialize the declarations of the outside systems',
  adapter17: 'Materialize the adapters of the outside systems',
  persistence20: 'Materialize persistence',
  seedRows25: 'Materialize reference seed rows',
  usecases40: 'Materialize usecases',
  workflows45: 'Materialize the workflow service',
  requests50: 'Materialize request services',
  usesFromCode: 'Complete request uses from the code',
  controllers30: 'Materialize controllers',
  tests60: 'Materialize monitor tests',
  register70: 'Register the module in l5',
  finalize80: 'Materialization report',
};

/** Which layer materializes a def, by its artifactType. Unknown types are not planned (the report names them). */
export const LAYER_OF_TYPE: Readonly<Record<string, M12Layer>> = {
  l1Port: 'ports',
  l1Table: 'l1adapters',
  l1Adapter: 'l1adapters',
  domainEntity: 'domain',
  valueObject: 'domain',
  repositoryPort: 'domain',
  accessScope: 'domain',
  authorityMap: 'domain',
  table: 'persistence',
  repositoryAdapter: 'persistence',
  repositoryRegistration: 'persistence',
  persistenceSeeds: 'seedRows',
  integrationOutbound: 'persistence',
  usecase: 'usecases',
  workflowProcess: 'workflows',
  externalConnection: 'external',
  requestService: 'requests',
  httpController: 'controllers',
};

/** Repair rounds per LLM unit after the first attempt. */
export const M12_REPAIR_BUDGET = 2;
/** System + human prompt ceiling per LLM call, in characters. */
export const M12_PROMPT_LIMIT = 160_000;

/** What the user asked for. */
export interface M12Request {
  /** Folder prefix under l1, by whole segments; '' = every module of the project. */
  scope: string;
  /** Full path of one `.defs.ts` (or of the `.ts` generated from it); exclusive with scope. */
  target: string;
  /** Regenerate reusable units and overwrite outputs this agent did not write. A target implies it. */
  force: boolean;
  /** `"force": true` was said (a target alone implies `force`, not this). Absent = same as `force`. A model unit with output regenerates from scratch only when this is set; otherwise a dependency-only change keeps or repairs it (d1_329). */
  scratch?: boolean;
  /** `"asserted": true` on a target: the operator says the def and the L4 of a unit without `inputParts` did not move (the recipe proves it with `git diff`); it goes through keep/repair, not from scratch. */
  asserted?: boolean;
  /** d1_434: the units of the layer this step handles when it is a later wave of the dispatch (the ones that waited for a unit of the same batch). Absent: every selected unit of the layer. */
  only?: string[];
  /** One adapter function, `EntityAdapter.function`. The l1adapters phase calls the model for that function only. */
  onlyFunction?: string;
  /** Adapter artifact ids a `refresh` redoes whole (every function and the test). Absent on a refresh: the adapter phase refuses, unless `onlyUnits` names the units to reopen. */
  onlyAdapters?: string[];
  /** Derived entity ids and use case ids a `refresh` reopens once (the first wave). The rest of the round stays as it is. */
  onlyUnits?: string[];
  /** Cost ceiling in USD for the l1adapters phase. Absent means 5. */
  maxCost?: number;
  /** `"lost": "<Entity>Adapter.<function>"`: the answer of that function's prompt will never be read; the call stays counted and the function is freed to be asked again. */
  lost?: string;
  /** Model calls the l1adapters phase may send (the `limit` of its state). `0`: none; the phase stops with the reason. Absent: 3 per function. */
  calls?: number;
  /** Rewrite a port, a table, an assembly and an endpoint only when the text emitted now differs from the file. Not with `target` or `force`. */
  refresh?: boolean;
  /** List what a run would do and write nothing. With `refresh`, each code file is `kept` or `would redo: the def moved`. */
  dry?: boolean;
}

/** The args of every phase step: one module, the request that selects its units. */
export interface M12RunArgs extends M12Request {
  project: number;
  module: string;
}

export type M12MessageInvocation =
  | { kind: 'help' }
  | { kind: 'stamp'; project: number; scope: string; dry: boolean }
  | { kind: 'report'; project: number; scope: string }
  | ({ kind: 'pending'; project: number } & M12Request)
  | ({ kind: 'run'; project: number } & M12Request)
  | { kind: 'refusal'; diagnostic: string };

export type M12StepInvocation =
  | ({ kind: 'run' } & M12RunArgs)
  | { kind: 'refusal'; diagnostic: string };

const AGENT_PREFIXES = [/^\s*@@\s*_102021_\/l2\/agentMaterializeL1(?:\s+|$)/iu, /^\s*@@\s*agentMaterializeL1(?:\s+|$)/iu];

export const M12_HELP = [
  'Usage: @@agentMaterializeL1 [{"scope":"<folder>"} | {"target":"<path of a .defs.ts>"}]',
  'No JSON: every l1 module of the current project. scope: an l1 folder prefix, e.g. "comandaRestaurante" (the whole backend of the module) or "comandaRestaurante/layer_2_application/usecases".',
  'target: one unit by its .defs.ts or the .ts generated from it, e.g. "_102047_/l1/comandaRestaurante/layer_2_application/usecases/createMesa.defs.ts" (regenerated regardless of reuse; a model unit whose only change is a dependency is kept when its file compiles against it and goes to the repair when it does not, unless "force": true).',
  'target also names a unit an emitter writes (it has no def): the module engine by its file, "_102047_/l1/<module>/layer_1_external/adapters/workflow/engine.ts", or "<module>/engine".',
  'target of a def that no longer exists (its .defs.ts or .ts) removes the output this agent wrote for it and its status file; a file edited by hand stays, with ORPHAN_EDITED.',
  '{"report":true,"scope":"<module>"}: only rewrites the report of the module from the receipts that exist: it generates nothing (step 3 of the smoke procedure).',
  '{"scope":"<module>","dry":true} / {"target":"…","dry":true}: lists the model units the run would generate, would keep or repair, and the serve pages it skips; it generates nothing. Every scope or target run states the same count in its plan.',
  '{"stamp":true,"scope":"<module>","dry":true}: writes the `inputParts` of the model units whose receipt still matches their inputs, and only that (no model, no output touched); "dry" only counts and lists the receipts that do not match. A unit without them generates from scratch on a target. d1_353: it also adds the `imports` half (the text of the files of the module the unit imports) to a receipt that has the other two: run it BEFORE a connection, entity or port is regenerated, because a scope run compares that half and compiles the unit whose imports moved (a receipt without it is reused as before).',
  'target on a model unit that has an output and a stamped receipt: unchanged = reused; only a dependency (or a file the unit imports, d1_353) moved = kept (it compiles against it) or repaired (the file on disk goes to the repair), on a scope run too; def or L4 moved, or no stamp = generated on a target (a scope run reuses it); a connection whose def only gained operations = repaired from the file on disk (d1_353 s2). One line per unit says which. A recipe whose fix is in the text of the generator needs "force": true, written in the recipe.',
  '{"target":"…","asserted":true}: for a model unit whose receipt has no `inputParts`, the operator asserts that its def and L4 did not move (the recipe proves it with git diff): it goes through keep/repair and answers `kept (asserted)` or `repaired (asserted)`. Not with "force".',
  'Optional "force": true regenerates reusable units from scratch and overwrites outputs this agent did not write.',
  '{"scope":"<module>","refresh":true}: rewrites a port, a table, an assembly and an endpoint only when the text the def emits now differs from the file. With "dry": true it lists each file and writes nothing. Not with "target" or "force". "only" is a comma-separated list: an adapter id (it ends in Adapter) is redone whole; any other name is a derived entity or a use case id, reopened once. Adapters with no adapter id in "only" stay, and with no "only" at all the adapter phase refuses.',
  '{"scope":"<module>","onlyUnits":["<useCase>","<page>.<function>"]}: reopens only the named units on the first wave (use cases by name, routes by <page>.<function>). Not with "target", "force", "refresh", "stamp" or "report".',
  'Order per module: ports05 (recipe, no model; writes a .ts only when the .defs.ts exists and the .ts does not) -> l1adapters06 (tables by code; one model call per adapter function, then a code join) -> domain10 -> persistence20 (recipes) -> seedRows25 (model, only tables the l4 says the module seed loads) -> usecases40 -> requests50 (model) -> usesFromCode (writes the def when the code calls more) -> controllers30 (recipe, imports the request service) -> tests60 (model) -> register70 -> finalize80. A unit whose dependency is not ready is blocked.',
  'Hexagonal path: l1adapters06 (M3) and usecases08 (M4) share one predecessor and run in the same wave. usecaseDts emits the .d.ts only after usecases08 and endpoints07 (it reads assembly.ts). routes10 (M5) starts only after the declarations.',
  '{"scope":"<module>","only":"<Entity>Adapter.<function>"} calls the model for that one adapter function. "maxCost" is the USD ceiling of that phase (default 5). "calls" is the number of model calls that phase may send (0: none; default 3 per function). "lost" frees one adapter function whose answer was lost (the call stays counted). "dry" lists how many adapter calls the run would make and calls nothing.',
].join('\n');

/** A module name: lowerCamel, no path, no separator. */
export function tokenOk(value: string): boolean {
  return /^[a-z][A-Za-z0-9]{0,59}$/u.test(value);
}

/** A page id or unit id: lowerCamel or snake, no dot, no slash. */
export function unitIdOk(value: string): boolean {
  return /^[A-Za-z][A-Za-z0-9_]{0,79}$/u.test(value);
}

function scopeOk(value: string): boolean {
  return value === '' || value.split('/').every(part => /^[A-Za-z0-9_-]+$/u.test(part));
}

/** Comma-separated adapter ids for `refresh` + `only`. Empty or a blank token is refused by the caller. */
function adapterNameList(value: unknown): string[] | undefined {
  if (typeof value !== 'string' || !value.trim()) return undefined;
  const names = value.split(',').map(part => part.trim()).filter(Boolean);
  if (!names.length || names.some(name => !/^[A-Za-z][A-Za-z0-9]*$/u.test(name))) return undefined;
  return names;
}

/** Non-empty `onlyUnits`: use case names and route keys (`<page>.<function>`). */
function onlyUnitNames(value: unknown): string[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const names: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || !/^[A-Za-z][A-Za-z0-9_.-]*$/u.test(item)) return undefined;
    names.push(item);
  }
  return names;
}

/** `{"scope":"..."}` / `{"target":"..."}` after the @@ prefix; no JSON means every module. */
export function parseM12MessageInvocation(value: string, project: number): M12MessageInvocation {
  let raw = String(value || '');
  for (const prefix of AGENT_PREFIXES) raw = raw.replace(prefix, '');
  raw = raw.trim();
  if (raw.toLowerCase() === '/help') return { kind: 'help' };
  if (!Number.isSafeInteger(project) || project <= 0) return { kind: 'refusal', diagnostic: 'The current project is unavailable. Nothing was executed.' };
  if (!raw) return { kind: 'run', project, scope: '', target: '', force: false };
  if (!raw.startsWith('{')) return { kind: 'refusal', diagnostic: `Expected a JSON object or /help. Nothing was executed.\n${M12_HELP}` };
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch { return { kind: 'refusal', diagnostic: `Invalid JSON. Nothing was executed.\n${M12_HELP}` }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { kind: 'refusal', diagnostic: `The JSON must be an object. Nothing was executed.\n${M12_HELP}` };
  const record = parsed as Record<string, unknown>;
  const unknown = Object.keys(record).find(key => !['scope', 'target', 'force', 'stamp', 'dry', 'asserted', 'report', 'only', 'onlyUnits', 'maxCost', 'calls', 'lost', 'refresh'].includes(key));
  if (unknown) return { kind: 'refusal', diagnostic: `Unknown key "${unknown}". Nothing was executed.\n${M12_HELP}` };
  if (record.refresh !== undefined && record.refresh !== true) return { kind: 'refusal', diagnostic: '"refresh" is true. Nothing was executed.' };
  if (record.stamp === true) {
    if (record.target || record.force || record.refresh || record.onlyUnits !== undefined || (record.scope !== undefined && typeof record.scope !== 'string')) return { kind: 'refusal', diagnostic: '"stamp" takes only "scope" and "dry". Nothing was executed.' };
    const stampScope = typeof record.scope === 'string' ? record.scope.trim().replace(/^\/+|\/+$/gu, '') : '';
    if (!scopeOk(stampScope)) return { kind: 'refusal', diagnostic: `Invalid scope: ${stampScope}. Nothing was executed.` };
    return { kind: 'stamp', project, scope: stampScope, dry: record.dry === true };
  }
  // d1_343: the report alone. It reads the receipts that exist and writes the report; it generates nothing, with or without a model.
  if (record.report === true) {
    if (record.target || record.force || record.refresh || record.onlyUnits !== undefined || record.dry !== undefined || record.asserted !== undefined || (record.scope !== undefined && typeof record.scope !== 'string')) return { kind: 'refusal', diagnostic: '"report" takes only "scope". Nothing was executed.' };
    const reportScope = typeof record.scope === 'string' ? record.scope.trim().replace(/^\/+|\/+$/gu, '') : '';
    if (!scopeOk(reportScope)) return { kind: 'refusal', diagnostic: `Invalid scope: ${reportScope}. Nothing was executed.` };
    return { kind: 'report', project, scope: reportScope };
  }
  if (record.asserted !== undefined && (record.asserted !== true || !record.target || record.force === true)) return { kind: 'refusal', diagnostic: '"asserted": true goes with a "target" and without "force". Nothing was executed.' };
  if (record.dry !== undefined && (record.dry !== true || (!record.scope && !record.target))) return { kind: 'refusal', diagnostic: '"dry" belongs to "stamp", or to a "scope"/"target" run that only lists what it would generate. Nothing was executed.' };
  if (record.onlyUnits !== undefined && (record.target || record.force === true || record.refresh === true || typeof record.scope !== 'string' || !record.scope.trim())) return { kind: 'refusal', diagnostic: '"onlyUnits" goes only with "scope". Nothing was executed.' };
  const namedUnits = record.onlyUnits !== undefined ? onlyUnitNames(record.onlyUnits) : undefined;
  if (record.onlyUnits !== undefined && !namedUnits) return { kind: 'refusal', diagnostic: '"onlyUnits" is a non-empty list of unit names. Nothing was executed.' };
  const refreshNames = record.refresh === true && record.only !== undefined ? adapterNameList(record.only) : undefined;
  if (record.refresh === true && record.only !== undefined && !refreshNames) return { kind: 'refusal', diagnostic: '"only" names the adapters to redo, comma-separated. Nothing was executed.' };
  const refreshAdapters = refreshNames?.filter(name => name.endsWith('Adapter'));
  const refreshUnits = refreshNames?.filter(name => !name.endsWith('Adapter'));
  if (record.refresh !== true && record.only !== undefined && (typeof record.only !== 'string' || !/^[A-Za-z][A-Za-z0-9]*\.[A-Za-z_][A-Za-z0-9_]*$/u.test(record.only))) return { kind: 'refusal', diagnostic: '"only" is one adapter function, "<Entity>Adapter.<function>". Nothing was executed.' };
  if (record.maxCost !== undefined && (typeof record.maxCost !== 'number' || !Number.isFinite(record.maxCost) || record.maxCost < 0)) return { kind: 'refusal', diagnostic: '"maxCost" is a number of USD, zero or more. Nothing was executed.' };
  if (record.lost !== undefined && (typeof record.lost !== 'string' || !/^[A-Za-z][A-Za-z0-9]*\.[A-Za-z_][A-Za-z0-9_]*$/u.test(record.lost))) return { kind: 'refusal', diagnostic: '"lost" is one adapter function, "<Entity>Adapter.<function>". Nothing was executed.' };
  if (record.calls !== undefined && (typeof record.calls !== 'number' || !Number.isSafeInteger(record.calls) || record.calls < 0)) return { kind: 'refusal', diagnostic: '"calls" is a whole number of model calls, zero or more. Nothing was executed.' };
  const scope = typeof record.scope === 'string' ? record.scope.trim().replace(/^\/+|\/+$/gu, '') : '';
  const target = typeof record.target === 'string' ? record.target.trim() : '';
  if (record.refresh === true && (target || record.force === true)) return { kind: 'refusal', diagnostic: '"refresh" takes a "scope", not a "target" or "force". Nothing was executed.' };
  if (scope && target) return { kind: 'refusal', diagnostic: '"scope" and "target" cannot come together. Nothing was executed.' };
  if (!scopeOk(scope)) return { kind: 'refusal', diagnostic: `Invalid scope: ${scope}. Nothing was executed.` };
  const extra = { ...(refreshAdapters?.length ? { onlyAdapters: refreshAdapters } : {}), ...(refreshUnits?.length ? { onlyUnits: refreshUnits } : {}), ...(namedUnits ? { onlyUnits: namedUnits } : {}), ...(record.refresh !== true && typeof record.only === 'string' ? { onlyFunction: record.only } : {}), ...(typeof record.maxCost === 'number' ? { maxCost: record.maxCost } : {}), ...(typeof record.calls === 'number' ? { calls: record.calls } : {}), ...(typeof record.lost === 'string' ? { lost: record.lost } : {}), ...(record.refresh === true ? { refresh: true } : {}), ...(record.refresh === true && record.dry === true ? { dry: true } : {}) };
  if (record.dry === true) return { kind: 'pending', project, scope, target, force: record.force === true || Boolean(target), scratch: record.force === true, ...extra };
  return { kind: 'run', project, scope, target, force: record.force === true || Boolean(target), scratch: record.force === true, ...(record.asserted === true ? { asserted: true } : {}), ...extra };
}

export function parseM12StepInvocation(value: string, currentProject: number): M12StepInvocation {
  let parsed: unknown;
  try { parsed = JSON.parse(String(value || '{}')); } catch { return { kind: 'refusal', diagnostic: 'M12_ARGS_JSON' }; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { kind: 'refusal', diagnostic: 'M12_ARGS_OBJECT' };
  const raw = parsed as Record<string, unknown>;
  const allowed = new Set(['project', 'module', 'scope', 'target', 'force', 'scratch', 'asserted', 'only', 'onlyFunction', 'onlyAdapters', 'onlyUnits', 'maxCost', 'calls', 'lost', 'refresh', 'dry']);
  const unknown = Object.keys(raw).find(key => !allowed.has(key));
  if (unknown) return { kind: 'refusal', diagnostic: `M12_ARGS_UNKNOWN: ${unknown}` };
  const project = typeof raw.project === 'number' ? raw.project : Number.NaN;
  if (!Number.isSafeInteger(project) || project <= 0) return { kind: 'refusal', diagnostic: 'M12_ARGS_PROJECT' };
  if (project !== currentProject) return { kind: 'refusal', diagnostic: `M12_ARGS_PROJECT_MISMATCH: ${project} != ${currentProject}` };
  const moduleName = typeof raw.module === 'string' ? raw.module : '';
  if (!tokenOk(moduleName)) return { kind: 'refusal', diagnostic: 'M12_ARGS_MODULE' };
  const scope = typeof raw.scope === 'string' ? raw.scope : '';
  const target = typeof raw.target === 'string' ? raw.target : '';
  if (!scopeOk(scope) || (scope && target)) return { kind: 'refusal', diagnostic: 'M12_ARGS_SELECTOR' };
  const onlyFunction = typeof raw.onlyFunction === 'string' ? raw.onlyFunction : '';
  if (onlyFunction && !/^[A-Za-z][A-Za-z0-9]*\.[A-Za-z_][A-Za-z0-9_]*$/u.test(onlyFunction)) return { kind: 'refusal', diagnostic: 'M12_ARGS_ONLY' };
  const maxCost = typeof raw.maxCost === 'number' && Number.isFinite(raw.maxCost) && raw.maxCost >= 0 ? raw.maxCost : undefined;
  if (raw.maxCost !== undefined && maxCost === undefined) return { kind: 'refusal', diagnostic: 'M12_ARGS_MAX_COST' };
  const lost = typeof raw.lost === 'string' && /^[A-Za-z][A-Za-z0-9]*\.[A-Za-z_][A-Za-z0-9_]*$/u.test(raw.lost) ? raw.lost : undefined;
  if (raw.lost !== undefined && lost === undefined) return { kind: 'refusal', diagnostic: 'M12_ARGS_LOST' };
  const calls = typeof raw.calls === 'number' && Number.isSafeInteger(raw.calls) && raw.calls >= 0 ? raw.calls : undefined;
  if (raw.calls !== undefined && calls === undefined) return { kind: 'refusal', diagnostic: 'M12_ARGS_CALLS' };
  if (raw.refresh !== undefined && raw.refresh !== true) return { kind: 'refusal', diagnostic: 'M12_ARGS_REFRESH' };
  if (raw.dry !== undefined && raw.dry !== true) return { kind: 'refusal', diagnostic: 'M12_ARGS_DRY' };
  if (raw.refresh === true && (target || raw.force === true)) return { kind: 'refusal', diagnostic: 'M12_ARGS_REFRESH' };
  const onlyAdapters = Array.isArray(raw.onlyAdapters) && raw.onlyAdapters.every(item => typeof item === 'string') && raw.onlyAdapters.length ? raw.onlyAdapters as string[] : undefined;
  if (raw.onlyAdapters !== undefined && !onlyAdapters) return { kind: 'refusal', diagnostic: 'M12_ARGS_ONLY' };
  const onlyUnits = Array.isArray(raw.onlyUnits) && raw.onlyUnits.every(item => typeof item === 'string' && /^[A-Za-z][A-Za-z0-9_.-]*$/u.test(item)) && raw.onlyUnits.length ? raw.onlyUnits as string[] : undefined;
  if (raw.onlyUnits !== undefined && !onlyUnits) return { kind: 'refusal', diagnostic: 'M12_ARGS_ONLY' };
  return { kind: 'run', project, module: moduleName, scope, target, force: raw.force === true, ...(typeof raw.scratch === 'boolean' ? { scratch: raw.scratch } : {}), ...(raw.asserted === true ? { asserted: true } : {}), ...(Array.isArray(raw.only) && raw.only.every(item => typeof item === 'string') && raw.only.length ? { only: raw.only as string[] } : {}), ...(onlyFunction ? { onlyFunction } : {}), ...(onlyAdapters ? { onlyAdapters } : {}), ...(onlyUnits ? { onlyUnits } : {}), ...(maxCost !== undefined ? { maxCost } : {}), ...(calls !== undefined ? { calls } : {}), ...(lost !== undefined ? { lost } : {}), ...(raw.refresh === true ? { refresh: true } : {}), ...(raw.dry === true ? { dry: true } : {}) };
}

export function runArgsJson(args: M12RunArgs): string {
  return JSON.stringify({ project: args.project, module: args.module, scope: args.scope, target: args.target, force: args.force, ...(args.scratch === undefined ? {} : { scratch: args.scratch }), ...(args.asserted ? { asserted: true } : {}), ...(args.only?.length ? { only: args.only } : {}), ...(args.onlyFunction ? { onlyFunction: args.onlyFunction } : {}), ...(args.onlyAdapters?.length ? { onlyAdapters: args.onlyAdapters } : {}), ...(args.onlyUnits?.length ? { onlyUnits: args.onlyUnits } : {}), ...(args.maxCost !== undefined ? { maxCost: args.maxCost } : {}), ...(args.calls !== undefined ? { calls: args.calls } : {}), ...(args.lost !== undefined ? { lost: args.lost } : {}), ...(args.refresh ? { refresh: true } : {}), ...(args.dry ? { dry: true } : {}) });
}

export function phasePlanId(stepId: M12StepId, moduleName: string): string {
  return `${stepId}-${moduleName}`;
}

export function isM12PhasePlanId(value: string): boolean {
  return M12_STEP_IDS.some(stepId => value.startsWith(`${stepId}-`));
}

/** Steps that stay on the adapter branch while use cases run beside it. */
const ADAPTER_BRANCH: ReadonlySet<M12StepId> = new Set(['derived09', 'endpoints07']);

/**
 * Phase steps for each module, then the l5 registration when the whole module is in scope, then its report.
 * A phase that hosts LLM workers stays open until they finish, so `dependsOn` waits for the generated files.
 * On the hexagonal path, adapters (M3) and use cases (M4) share one predecessor. Declarations follow M4
 * and the assembly (`endpoints07`): `prepareDeclarations` reads `assembly.ts`. Routes (M5) wait for the declarations.
 */
export function buildM12PlannedSteps(
  project: number,
  request: M12Request,
  modules: ReadonlyArray<{ module: string; layers: readonly M12Layer[]; register: boolean }>,
): mls.msg.AIAgentStep[] {
  const steps: mls.msg.AIAgentStep[] = [];
  let carried: string[] = [];
  for (const item of modules) {
    const args: M12RunArgs = { project, module: item.module, scope: request.scope, target: request.target, force: request.force, ...(request.scratch === undefined ? {} : { scratch: request.scratch }), ...(request.asserted ? { asserted: true } : {}), ...(request.onlyFunction ? { onlyFunction: request.onlyFunction } : {}), ...(request.onlyAdapters?.length ? { onlyAdapters: request.onlyAdapters } : {}), ...(request.onlyUnits?.length ? { onlyUnits: request.onlyUnits } : {}), ...(request.maxCost !== undefined ? { maxCost: request.maxCost } : {}), ...(request.calls !== undefined ? { calls: request.calls } : {}), ...(request.lost !== undefined ? { lost: request.lost } : {}), ...(request.refresh ? { refresh: true } : {}), ...(request.dry ? { dry: true } : {}) };
    // The plan puts the domain first when the module has the stage format (the ports import its types): the steps follow that order.
    const layerOrder: readonly M12Layer[] = item.layers[0] === 'domain' && item.layers.includes('ports') ? ['domain', ...M12_LAYERS.filter(layer => layer !== 'domain')] : M12_LAYERS;
    const stepIds: M12StepId[] = [
      ...layerOrder.filter(layer => item.layers.includes(layer)).map(layer => LAYER_STEP[layer]),
      // d1_477 s4f: a dry plan lists the work and writes nothing. register70 and finalize80 write.
      ...(request.dry ? [] : [...(item.register ? ['register70' as const] : []), 'finalize80' as const]),
    ];
    // Not a def layer: one step per module that materializes persistence, before any later phase.
    const persistenceAt = stepIds.indexOf('persistence20');
    if (persistenceAt >= 0 && !stepIds.includes('seedRows25')) stepIds.splice(persistenceAt + 1, 0, 'seedRows25');
    const requestsAt = stepIds.indexOf('requests50');
    if (requestsAt >= 0) stepIds.splice(requestsAt + 1, 0, 'usesFromCode');
    const parallel = stepIds.includes('l1adapters06') && stepIds.includes('usecases08');
    const usecasesAt = stepIds.indexOf('usecases08');
    if (parallel && stepIds.includes('routes10') && usecasesAt >= 0) stepIds.splice(usecasesAt + 1, 0, 'usecaseDts');
    let fork: string[] = [];
    let adapterTail = '';
    let usecaseTail = '';
    let seedTail = '';
    let branched = false;
    for (const stepId of stepIds) {
      const planId = phasePlanId(stepId, item.module);
      let dependsOn: string[];
      if (!parallel) {
        dependsOn = carried;
        carried = [planId];
      } else if (stepId === 'l1adapters06' || stepId === 'usecases08') {
        if (!branched) { fork = carried; branched = true; }
        dependsOn = fork;
        if (stepId === 'l1adapters06') adapterTail = planId;
        else usecaseTail = planId;
        carried = [];
      } else if (ADAPTER_BRANCH.has(stepId) && adapterTail) {
        dependsOn = [adapterTail];
        adapterTail = planId;
      } else if (stepId === 'seeds11' && adapterTail) {
        // After endpoints07 on the adapter branch. Routes keep waiting for endpoints07, not for the seed.
        dependsOn = [adapterTail];
        seedTail = planId;
      } else if (stepId === 'usecaseDts' || stepId === 'routes10') {
        // usecaseDts reads assembly.ts (endpoints07). routes10 compiles against that file and the declarations.
        dependsOn = [usecaseTail || fork[0] || '', adapterTail].filter(Boolean);
        usecaseTail = planId;
      } else if (branched) {
        dependsOn = [adapterTail, usecaseTail, seedTail].filter(Boolean);
        branched = false;
        adapterTail = '';
        usecaseTail = '';
        seedTail = '';
        carried = [planId];
      } else {
        dependsOn = carried;
        carried = [planId];
      }
      steps.push({
        type: 'agent',
        stepId: 0,
        interaction: null,
        stepTitle: `${STEP_TITLE[stepId]} (${item.module})`,
        status: dependsOn.length ? 'waiting_dependency' : 'waiting_human_input',
        nextSteps: [],
        agentName: STEP_AGENT[stepId],
        prompt: runArgsJson(args),
        rags: [],
        planning: { planId, dependsOn, executionMode: 'sequential', executionHost: 'client' },
      } as mls.msg.AIAgentStep);
    }
    if (branched) carried = [adapterTail, usecaseTail].filter(Boolean);
  }
  return steps;
}

export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Trace strings live in the task record: keep them bounded. */
export function clip(text: string, max = 1500): string {
  return text.length > max ? `${text.slice(0, max)}…(+${text.length - max})` : text;
}
