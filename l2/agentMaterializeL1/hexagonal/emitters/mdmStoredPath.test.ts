/// <mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmStoredPath.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { storedPathOf, type StoredFieldMapEntry, type StoredLeafKind } from '/_102021_/l2/agentMaterializeL1/hexagonal/emitters/mdmStoredPath.js';

const REAL = fileURLToPath(new URL('../../../../../mls-102047', import.meta.url));
/** Frozen copy of one module: the real one is rebuilt at any time. */
const COPY = fileURLToPath(new URL('../../fixtures/comprasCopy', import.meta.url));

function pathOf(rel: string): string {
  return `${rel.startsWith('l1/compras/') ? COPY : REAL}/${rel}`;
}

function fieldMapOf(rel: string): StoredFieldMapEntry[] {
  const text = readFileSync(pathOf(rel), 'utf8');
  const start = text.indexOf('"fieldMap"');
  const array = text.indexOf('[', start);
  let depth = 0;
  let end = array;
  for (; end < text.length; end += 1) {
    if (text[end] === '[') depth += 1;
    else if (text[end] === ']') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  return JSON.parse(text.slice(array, end + 1)) as StoredFieldMapEntry[];
}

/** The read the emitter wrote before this change: `to` with no dot is one key, otherwise the first segment is the block. */
function legacyRead(to: string): string {
  if (!to.includes('.')) return `this.mdmKey(flat, '${to}')`;
  const group = to.split('.')[0] ?? '';
  const leaf = to.slice(group.length + 1);
  return `this.mdmBlock(this.mdmKey(flat, '${group}')).${leaf}`;
}

function storedRead(entry: StoredFieldMapEntry): string {
  const path = storedPathOf([entry], entry.from, 'field');
  const to = path.join('.');
  if (!to.includes('.')) return `this.mdmKey(flat, '${to}')`;
  const group = path[0] ?? '';
  return `this.mdmBlock(this.mdmKey(flat, '${group}')).${path.slice(1).join('.')}`;
}

const ADAPTERS = [
  'l1/manutencaoFrota/layer_1_external/persistence/VeiculoAdapter.defs.ts',
  'l1/manutencaoFrota/layer_1_external/persistence/MotoristaAdapter.defs.ts',
  'l1/compras/layer_1_external/persistence/FornecedorAdapter.defs.ts',
  'l1/compras/layer_1_external/persistence/ProdutoAdapter.defs.ts',
];

test('d1_513 e4a: storedPathOf reproduces the read the emitter already writes', () => {
  for (const rel of ADAPTERS) {
    for (const entry of fieldMapOf(rel)) {
      assert.equal(storedRead(entry), legacyRead(entry.to), `${rel} ${entry.from}`);
      assert.deepEqual(storedPathOf([entry], entry.from, 'field'), entry.to.split('.'));
    }
  }
});

test('d1_513 e4a: an unmapped subtype or status is one top key, and any other leaf stays in its group', () => {
  assert.deepEqual(storedPathOf([], 'identification.subtype', 'subtype'), ['subtype']);
  assert.deepEqual(storedPathOf([], 'identification.status', 'status'), ['status']);
  assert.deepEqual(storedPathOf([], 'desk.note', 'field'), ['desk', 'note']);
  const mapped: StoredFieldMapEntry[] = [{ from: 'identification.status', to: 'status' }];
  assert.deepEqual(storedPathOf(mapped, 'identification.status', 'status'), ['status']);
});

function kindOf(name: string): StoredLeafKind {
  if (name === 'subtype' || name === 'status') return name;
  return 'field';
}

test('d1_513 e4a: each read in the emitted adapter matches storedPathOf', () => {
  const pairs: Array<[string, string]> = [
    ['l1/manutencaoFrota/layer_1_external/persistence/VeiculoAdapter.defs.ts', 'l1/manutencaoFrota/layer_1_external/persistence/VeiculoAdapter.ts'],
    ['l1/manutencaoFrota/layer_1_external/persistence/MotoristaAdapter.defs.ts', 'l1/manutencaoFrota/layer_1_external/persistence/MotoristaAdapter.ts'],
    ['l1/compras/layer_1_external/persistence/FornecedorAdapter.defs.ts', 'l1/compras/layer_1_external/persistence/FornecedorAdapter.ts'],
    ['l1/compras/layer_1_external/persistence/ProdutoAdapter.defs.ts', 'l1/compras/layer_1_external/persistence/ProdutoAdapter.ts'],
  ];
  for (const [defs, sourceRel] of pairs) {
    const map = fieldMapOf(defs);
    const source = readFileSync(pathOf(sourceRel), 'utf8');
    const fromMdm = source.slice(source.indexOf('fromMdm'), source.indexOf('toMdmDetails'));
    const fromOf = (local: string): string => {
      if (local.startsWith('extra_')) {
        const body = local.slice('extra_'.length);
        const cut = body.lastIndexOf('_');
        return `${body.slice(0, cut)}.${body.slice(cut + 1)}`;
      }
      const cut = local.indexOf('_');
      return `${local.slice(0, cut)}.${local.slice(cut + 1)}`;
    };
    for (const match of fromMdm.matchAll(/const ([A-Za-z0-9_]+) = this\.mdmKey\(flat, '([^']+)'\)/gu)) {
      const from = fromOf(match[1] ?? '');
      // Emitted before d1_561 s2, which moved this read to the top of the document.
      if (from === 'identification.tags') continue;
      const entry = map.find(item => item.from === from);
      const path = entry ? storedPathOf(map, entry.from, 'field') : storedPathOf([], from, kindOf(from.slice(from.lastIndexOf('.') + 1)));
      assert.deepEqual(path, [match[2]], `${sourceRel} ${from}`);
    }
    for (const match of fromMdm.matchAll(/const ([A-Za-z0-9_]+) = this\.mdmBlock\(this\.mdmKey\(flat, '([^']+)'\)\)\.([A-Za-z0-9_]+)/gu)) {
      const from = fromOf(match[1] ?? '');
      // Emitted before d1_561 s2, which moved this read to the top of the document.
      if (from === 'identification.tags') continue;
      const entry = map.find(item => item.from === from);
      const path = entry ? storedPathOf(map, entry.from, 'field') : storedPathOf([], from, kindOf(from.slice(from.lastIndexOf('.') + 1)));
      assert.deepEqual(path, [match[2], match[3]], `${sourceRel} ${from}`);
    }
  }
});

test('d1_561 s2: identification.tags with no map entry sits at the top of the document; a module tags leaf does not', () => {
  assert.deepEqual(storedPathOf([], 'identification.tags', 'field'), ['tags']);
  assert.deepEqual(storedPathOf([], 'care.tags', 'field'), ['care', 'tags']);
});
