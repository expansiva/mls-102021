/// <mls fileReference="_102021_/l2/agentDefsL1/steps/stages/usecases/bodyAnswer.ts" enhancement="_blank"/>

/** Written on the def by the code. The model does not send it. */
export const USECASE_SCHEMA = '2026-12-17-l1-usecase-v2';

/** Tool the model calls once per use case. */
export const WRITE_STAGE_USECASE = 'writeStageUsecase';

export const CATEGORIES = ['notFound', 'conflict', 'forbidden', 'ruleViolation', 'unavailable'] as const;

export type UsecaseCategory = (typeof CATEGORIES)[number];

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

/** Strict tool parameters. Every property is required. An empty list is `[]`. */
export const WRITE_STAGE_USECASE_PARAMETERS = {
  type: 'object',
  additionalProperties: false,
  required: ['input', 'output', 'reads', 'writes', 'rules', 'access', 'gaps', 'errors'],
  properties: {
    input: { type: 'array', items: fieldSchema },
    output: { type: 'array', items: fieldSchema },
    reads: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['port', 'function', 'args'],
        properties: {
          port: { type: 'string' },
          function: { type: 'string' },
          args: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    writes: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['port', 'function', 'fields'],
        properties: {
          port: { type: 'string' },
          function: { type: 'string' },
          fields: { type: 'array', items: { type: 'string' } },
        },
      },
    },
    rules: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['rule', 'how'],
        properties: {
          rule: { type: 'string' },
          how: { type: 'string' },
        },
      },
    },
    access: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['actor', 'how'],
        properties: {
          actor: { type: 'string' },
          how: { type: 'string' },
        },
      },
    },
    gaps: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['name', 'text'],
        properties: {
          name: { type: 'string' },
          text: { type: 'string' },
        },
      },
    },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['code', 'category', 'defaultTextEn'],
        properties: {
          code: { type: 'string' },
          category: { type: 'string', enum: [...CATEGORIES] },
          defaultTextEn: { type: 'string' },
        },
      },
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

/** The eight fields the model decides. Derived fields stay out of this object. */
export interface UsecaseAnswer {
  input: UsecaseField[];
  output: UsecaseField[];
  reads: UsecaseRead[];
  writes: UsecaseWrite[];
  rules: UsecaseRule[];
  access: UsecaseAccess[];
  gaps: UsecaseGap[];
  errors: UsecaseError[];
}

const ANSWER_KEYS = ['input', 'output', 'reads', 'writes', 'rules', 'access', 'gaps', 'errors'] as const;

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
  for (const key of ANSWER_KEYS) {
    if (!Array.isArray(row[key])) throw new Error(`${WRITE_STAGE_USECASE} requires ${key}`);
  }
  return {
    input: readFields(row.input, 'input'),
    output: readFields(row.output, 'output'),
    reads: readReads(row.reads),
    writes: readWrites(row.writes),
    rules: readRules(row.rules),
    access: readAccess(row.access),
    gaps: readGaps(row.gaps),
    errors: readErrors(row.errors),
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
    return { port: row.port, function: row.function, fields: row.fields };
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
