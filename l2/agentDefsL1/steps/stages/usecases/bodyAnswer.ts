/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.ts" enhancement="_blank"/>

import type { ImproveNoteDraft } from '/_102035_/l2/solution/improve/notes.js';

/** Written on the def by the code. The model does not send it. */
export const USECASE_SCHEMA = '2026-12-22-l1-usecase-v3';

/** Tool the model calls once per use case. */
export const WRITE_STAGE_USECASE = 'writeStageUsecase';

export const CATEGORIES = ['notFound', 'conflict', 'forbidden', 'ruleViolation', 'unavailable'] as const;

export type UsecaseCategory = (typeof CATEGORIES)[number];

const IMPORTANCES: readonly ImproveNoteDraft['importance'][] = ['must', 'should', 'could', 'none'];

const fieldSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['name', 'type', 'required'],
  properties: {
    name: { type: 'string' },
    type: { type: 'string' },
    required: { type: 'boolean' },
  },
} as const;

const describedField = {
  ...fieldSchema,
  properties: {
    name: { ...fieldSchema.properties.name, description: 'Field name. A dotted path makes a nested object.' },
    type: { ...fieldSchema.properties.type, description: 'string, number, boolean, an entity name, an entity name followed by [] for a list, or a union of quoted literals (`"open" | "received"`). A field may end in ` | null`. An amount is `string`: exact decimal text, as the ports take it.' },
    required: { ...fieldSchema.properties.required, description: 'false makes the field optional in the generated type.' },
  },
};

const noteSchema = {
  type: 'object',
  additionalProperties: false,
  required: ['subject', 'l4Names', 'l4Says', 'decided', 'ifWrong', 'importance', 'l4ShouldSay'],
  properties: {
    subject: { type: 'string', description: 'Short camelCase English name of the matter. One item for each matter.' },
    l4Names: { type: 'array', description: 'L4 entities, fields, rules or journeys the note is about. [] when there is none.', items: { type: 'string' } },
    l4Says: { type: 'string', description: 'What the L4 says about it and where, in its own words, or that it says nothing. A route need is not the L4.' },
    decided: { type: 'string', description: 'What this use case does about it, clear enough for the next use case to do the same. When it could not be done, say so.' },
    ifWrong: { type: 'string', description: 'What happens to the person using the module if this is not what they wanted, and whether they would notice.' },
    importance: { type: 'string', enum: [...IMPORTANCES], description: 'How much the L4 needs to change, judged against what the user asked for in `request` and not against every module that could exist. must: something the user asked for does not work, or gives a wrong result. should: it works, and the user will probably ask to change it. could: everything the user asked for works and is right, even if a stored value could be better; the change only helps a case the user did not ask for. none: noted only to keep the use cases equal.' },
    l4ShouldSay: { type: 'string', description: 'One sentence with what the L4 should say. Empty when importance is none.' },
  } satisfies Record<keyof ImproveNoteDraft, object>,
} as const;

/** Strict tool parameters. Every property is required. An empty list is `[]`. */
export const WRITE_STAGE_USECASE_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['input', 'output', 'reads', 'writes', 'rules', 'access', 'gaps', 'errors', 'notes'],
  properties: {
    input: { type: 'array', description: 'Fields the use case receives. They become the <Name>Input type.', items: describedField },
    output: {
      type: 'string',
      description: 'TypeScript of what the use case returns: only `export interface` declarations, the last one named `<useCase>Output`. Prefer the entity itself when it is enough (`orders: Order[]`). When a row carries more than the entity, declare an interface that `extends` it and nest there what belongs to the row. A record it points to is a field with the name of that entity in camelCase and the entity itself as type (`product: Product`), never loose fields of it (`productName`). What is calculated for the row is a field of the row. When a row is not an entity, declare its own interface, and the same holds for the records it points to. Use the entity names of `models`, the interfaces you declare here, `string`, `number`, `boolean`, `Money` for an amount, literal unions, `null` and `[]`. A field that may be absent takes `?`. Put one short English `/** */` comment on each interface and on each field its name does not explain. No imports.',
    },
    reads: {
      type: 'array',
      description: 'Port functions the use case reads. The materializer lets the body call only these and the writes.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['port', 'function', 'args'],
        properties: {
          port: { type: 'string', description: 'Port name, as the package lists it.' },
          function: { type: 'string', description: 'Function of that port, as the package lists it.' },
          args: { type: 'array', description: 'One value per param of that function, in the same order.', items: { type: 'string' } },
        },
      },
    },
    writes: {
      type: 'array',
      description: 'Port functions the use case writes. A use case with a write runs inside a transaction.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['port', 'function', 'fields', 'transition'],
        properties: {
          port: { type: 'string', description: 'Port name, as the package lists it.' },
          function: { type: 'string', description: 'Function of that port, as the package lists it.' },
          fields: { type: 'array', description: 'Fields of the record this call sets.', items: { type: 'string' } },
          transition: { type: 'string', description: 'Id of the L4 transition this write performs, when it moves the record to another state. Empty when it does not. The event the L4 publishes on that transition goes out after this write.' },
        },
      },
    },
    rules: {
      type: 'array',
      description: 'The rules this operation applies and the values it calculates. Each `rule` is a rule id from the L4 rules, the L4 field whose description says the calculation, or the subject of a note. When the output returns an entity, say here how each of its `derived` fields is filled, or why it is absent. When the use case publishes an event, say here how each field its `carries` lists in `integration`, and the port does not bring, is computed before it is published.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['rule', 'how'],
        properties: {
          rule: { type: 'string', description: 'Rule id from the L4 rules, the L4 field whose description says the calculation (`Order.details.total`), or the subject of a note.' },
          how: { type: 'string', description: 'English prose: how this operation applies the rule. A data scope of a grant narrower than the organization is applied here: the body compares the owner of each record with input.actor.mdmId. No port, route or session scope applies it.' },
        },
      },
    },
    access: {
      type: 'array',
      description: 'How each actor may use this operation.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['actor', 'how'],
        properties: {
          actor: { type: 'string', description: 'Actor name, from the context.' },
          how: { type: 'string', description: 'English prose: what this actor may do here. When the grant of this actor has a data scope narrower than the organization, this use case applies it: it keeps only the records whose owner is input.actor.mdmId, and an actor with no mdmId sees none. Nothing outside the use case applies that scope: not a port, a route or a session scope.' },
        },
      },
    },
    gaps: {
      type: 'array',
      description: 'Only when the whole operation cannot be done. The body throws the matching error and returns nothing. The name is l4Gap.<subject> of the note that explains it.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'text'],
        properties: {
          name: { type: 'string', description: 'Gap name, l4Gap.<camelCase>.' },
          text: { type: 'string', description: 'English: what the L4 does not give.' },
        },
      },
    },
    errors: {
      type: 'array',
      description: 'Every refusal the use case throws, one entry each: a rule that refuses, not found, an old version, a gap.',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['code', 'category', 'defaultTextEn'],
        properties: {
          code: { type: 'string', description: "Error code. A gap's error uses the gap name." },
          category: { type: 'string', enum: [...CATEGORIES], description: 'Kind of the refusal. The code maps it to the HTTP status.' },
          defaultTextEn: { type: 'string', description: 'English message of the error.' },
        },
      },
    },
    notes: {
      type: 'array',
      description: 'Every choice about the business that the L4 leaves open and this use case made, and every place where the L4 goes against the request. How the code is built is not one. The next use cases follow them.',
      items: noteSchema,
    },
  },
} as const;

export interface UsecaseField {
  name: string;
  type: string;
  required: boolean;
}

export interface UsecaseRead {
  port: string;
  function: string;
  args: string[];
}

export interface UsecaseWrite {
  port: string;
  function: string;
  fields: string[];
  /** L4 transition id this write performs. Absent or empty when the record does not change state. */
  transition?: string;
}

export interface UsecaseRule {
  rule: string;
  how: string;
}

export interface UsecaseAccess {
  actor: string;
  how: string;
}

export interface UsecaseGap {
  name: string;
  text: string;
}

export interface UsecaseError {
  code: string;
  category: string;
  defaultTextEn: string;
}

/** The nine fields the model decides. What the code derives stays out of this object. */
export interface UsecaseAnswer {
  input: UsecaseField[];
  /** TypeScript interfaces; `outputTypes.ts` reads them. */
  output: string;
  reads: UsecaseRead[];
  writes: UsecaseWrite[];
  rules: UsecaseRule[];
  access: UsecaseAccess[];
  gaps: UsecaseGap[];
  errors: UsecaseError[];
  /** Choices for the layer notebook. They do not go into the def. */
  notes: ImproveNoteDraft[];
}

const ANSWER_LISTS = ['input', 'reads', 'writes', 'rules', 'access', 'gaps', 'errors', 'notes'] as const;

/** The host puts the tool call in `interaction.payload[0]`. */
export function parseUsecaseAnswer(payload: unknown): UsecaseAnswer {
  const call = Array.isArray(payload) ? payload[0] : payload;
  const root = asRecord(call, 'usecase payload');
  const flexible = objectOrEmpty(root.result);
  let args: unknown = root.type === 'flexible' ? flexible.arguments : root.arguments ?? root;
  if (typeof args === 'string') {
    try {
      args = JSON.parse(args) as unknown;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`${WRITE_STAGE_USECASE} arguments are not JSON: ${message}`);
    }
  }
  const row = asRecord(args, WRITE_STAGE_USECASE);
  if (root.type === 'flexible' && flexible.toolName !== WRITE_STAGE_USECASE) {
    throw new Error(`expected tool ${WRITE_STAGE_USECASE}`);
  }
  for (const key of ANSWER_LISTS) {
    if (!Array.isArray(row[key])) throw new Error(`${WRITE_STAGE_USECASE} requires ${key}`);
  }
  if (typeof row.output !== 'string') throw new Error(`${WRITE_STAGE_USECASE} requires output`);
  return {
    input: readFields(row.input, 'input'),
    output: row.output,
    reads: readReads(row.reads),
    writes: readWrites(row.writes),
    rules: readRules(row.rules),
    access: readAccess(row.access),
    gaps: readGaps(row.gaps),
    errors: readErrors(row.errors),
    notes: readNotes(row.notes),
  };
}

function readFields(value: unknown, where: string): UsecaseField[] {
  if (!Array.isArray(value)) throw new Error(`${WRITE_STAGE_USECASE} requires ${where}`);
  return value.map((item, index) => {
    const row = asRecord(item, `${where} ${index}`);
    if (typeof row.name !== 'string') throw new Error(`${where} ${index} name must be a string`);
    if (typeof row.type !== 'string') throw new Error(`${where} ${index} type must be a string`);
    if (typeof row.required !== 'boolean') throw new Error(`${where} ${index} required must be a boolean`);
    return { name: row.name, type: row.type, required: row.required };
  });
}

function readReads(value: unknown): UsecaseRead[] {
  if (!Array.isArray(value)) throw new Error(`${WRITE_STAGE_USECASE} requires reads`);
  return value.map((item, index) => {
    const row = asRecord(item, `reads ${index}`);
    if (typeof row.port !== 'string') throw new Error(`reads ${index} port must be a string`);
    if (typeof row.function !== 'string') throw new Error(`reads ${index} function must be a string`);
    if (!stringList(row.args)) throw new Error(`reads ${index} args must be an array of strings`);
    return { port: row.port, function: row.function, args: row.args };
  });
}

function readWrites(value: unknown): UsecaseWrite[] {
  if (!Array.isArray(value)) throw new Error(`${WRITE_STAGE_USECASE} requires writes`);
  return value.map((item, index) => {
    const row = asRecord(item, `writes ${index}`);
    if (typeof row.port !== 'string') throw new Error(`writes ${index} port must be a string`);
    if (typeof row.function !== 'string') throw new Error(`writes ${index} function must be a string`);
    if (!stringList(row.fields)) throw new Error(`writes ${index} fields must be an array of strings`);
    const write: UsecaseWrite = { port: row.port, function: row.function, fields: row.fields };
    if (row.transition !== undefined) {
      if (typeof row.transition !== 'string') throw new Error(`writes ${index} transition must be a string`);
      write.transition = row.transition;
    }
    return write;
  });
}

function readRules(value: unknown): UsecaseRule[] {
  if (!Array.isArray(value)) throw new Error(`${WRITE_STAGE_USECASE} requires rules`);
  return value.map((item, index) => {
    const row = asRecord(item, `rules ${index}`);
    if (typeof row.rule !== 'string') throw new Error(`rules ${index} rule must be a string`);
    if (typeof row.how !== 'string') throw new Error(`rules ${index} how must be a string`);
    return { rule: row.rule, how: row.how };
  });
}

function readAccess(value: unknown): UsecaseAccess[] {
  if (!Array.isArray(value)) throw new Error(`${WRITE_STAGE_USECASE} requires access`);
  return value.map((item, index) => {
    const row = asRecord(item, `access ${index}`);
    if (typeof row.actor !== 'string') throw new Error(`access ${index} actor must be a string`);
    if (typeof row.how !== 'string') throw new Error(`access ${index} how must be a string`);
    return { actor: row.actor, how: row.how };
  });
}

function readGaps(value: unknown): UsecaseGap[] {
  if (!Array.isArray(value)) throw new Error(`${WRITE_STAGE_USECASE} requires gaps`);
  return value.map((item, index) => {
    const row = asRecord(item, `gaps ${index}`);
    if (typeof row.name !== 'string') throw new Error(`gaps ${index} name must be a string`);
    if (typeof row.text !== 'string') throw new Error(`gaps ${index} text must be a string`);
    return { name: row.name, text: row.text };
  });
}

function readErrors(value: unknown): UsecaseError[] {
  if (!Array.isArray(value)) throw new Error(`${WRITE_STAGE_USECASE} requires errors`);
  return value.map((item, index) => {
    const row = asRecord(item, `errors ${index}`);
    if (typeof row.code !== 'string') throw new Error(`errors ${index} code must be a string`);
    if (typeof row.category !== 'string') throw new Error(`errors ${index} category must be a string`);
    if (typeof row.defaultTextEn !== 'string') throw new Error(`errors ${index} defaultTextEn must be a string`);
    return { code: row.code, category: row.category, defaultTextEn: row.defaultTextEn };
  });
}

function readNotes(value: unknown): ImproveNoteDraft[] {
  if (!Array.isArray(value)) throw new Error(`${WRITE_STAGE_USECASE} requires notes`);
  return value.map((item, index) => {
    const row = asRecord(item, `notes ${index}`);
    if (typeof row.subject !== 'string') throw new Error(`notes ${index} subject must be a string`);
    if (!stringList(row.l4Names)) throw new Error(`notes ${index} l4Names must be an array of strings`);
    if (typeof row.l4Says !== 'string') throw new Error(`notes ${index} l4Says must be a string`);
    if (typeof row.decided !== 'string') throw new Error(`notes ${index} decided must be a string`);
    if (typeof row.ifWrong !== 'string') throw new Error(`notes ${index} ifWrong must be a string`);
    if (typeof row.importance !== 'string') throw new Error(`notes ${index} importance must be a string`);
    if (typeof row.l4ShouldSay !== 'string') throw new Error(`notes ${index} l4ShouldSay must be a string`);
    return {
      subject: row.subject,
      l4Names: row.l4Names,
      l4Says: row.l4Says,
      decided: row.decided,
      ifWrong: row.ifWrong,
      // The strict tool schema limits the value; the notebook refuses any other and reports it.
      importance: row.importance as ImproveNoteDraft['importance'],
      l4ShouldSay: row.l4ShouldSay,
    };
  });
}

function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function objectOrEmpty(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function asRecord(value: unknown, where: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`usecase body: ${where} is not an object`);
  return value as Record<string, unknown>;
}
