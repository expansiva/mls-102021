/// <mls fileReference="_102021_/l2/helpers/l1Defs/mdmPortMap.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import test from 'node:test';

import { ddm } from '/_102034_/l4/ontology/ddm.defs.js';
import { mdm } from '/_102034_/l4/ontology/mdm.defs.js';
import { tdm } from '/_102034_/l4/ontology/tdm.defs.js';

import { MDM_HOW_UNCLEAR, mdmPortMap } from '/_102021_/l2/helpers/l1Defs/mdmPortMap.js';
import { TABLE_HOW_UNCLEAR, catalogHow, platformProxyCalls, tableCapabilitySignatures, type PortCall } from '/_102021_/l2/helpers/l1Defs/portSignatures.js';

test('every MDM port-map key is a capability id of the mdm catalog', () => {
  const ids = Object.keys(mdm.capabilities);
  for (const id of Object.keys(mdmPortMap)) {
    assert.equal(ids.includes(id), true, id);
  }
});

const VERB_PREFIX = ['list', 'find', 'get', 'create', 'update', 'delete', 'attach', 'invite', 'insert', 'upsert', 'hydrate', 'reactivate', 'inactivate', 'merge', 'promote', 'run', 'related'];

function isVerb(token: string): boolean {
  return VERB_PREFIX.some(prefix => token === prefix || (token.startsWith(prefix) && /[A-Z]/.test(token.charAt(prefix.length))));
}

function citedMethods(how: string): string[] {
  const dotted = [...how.matchAll(/\b(?:ctx\.)?[A-Za-z_][\w]*(?:\.[A-Za-z_][\w]*)+\b/g)].map(item => item[0]);
  const found = new Set<string>(dotted);
  for (const item of how.matchAll(/\b[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*\b/g)) {
    if (!isVerb(item[0])) continue;
    if (dotted.some(name => name.endsWith(`.${item[0]}`) || name === item[0])) continue;
    found.add(item[0]);
  }
  for (const item of how.matchAll(/(?:^|[,;]| then | and | or )(get|create|update|delete|link|unlink|insert|upsert|count|reactivate)\b/g)) {
    if (dotted.some(name => name.endsWith(`.${item[1]}`))) continue;
    found.add(item[1]);
  }
  return [...found];
}

function callAppears(how: string, call: string): boolean {
  if (how.includes(call)) return true;
  const words = call.replace(/([A-Z])/g, ' $1').trim().toLowerCase();
  return words.includes(' ') && how.toLowerCase().includes(words);
}

function assertMap(id: string, how: string, calls: readonly PortCall[]): void {
  for (const step of calls) {
    assert.equal(callAppears(how, step.call), true, `${id} call ${step.call} is not in how`);
    assert.equal(how.includes(step.does), true, `${id} does of ${step.call} is not in how`);
  }
  for (const method of citedMethods(how)) {
    assert.equal(calls.some(step => step.call === method), true, `${id} how cites ${method} and the map does not`);
  }
}

test('each mdm and tdm map line is the catalog how, and every cited method is a call', () => {
  for (const [id, calls] of Object.entries(mdmPortMap)) {
    const sentence = mdm.capabilities[id as keyof typeof mdm.capabilities];
    assert.equal(typeof sentence, 'string', id);
    assertMap(id, catalogHow(sentence), calls);
  }
  for (const id of MDM_HOW_UNCLEAR) {
    assert.equal(mdmPortMap[id], undefined, id);
    const sentence = mdm.capabilities[id as keyof typeof mdm.capabilities];
    assert.deepEqual(citedMethods(catalogHow(sentence)), [], id);
  }
  const families = [tdm.capabilities, ddm.capabilities] as const;
  for (const [id, signature] of Object.entries(tableCapabilitySignatures)) {
    if ((TABLE_HOW_UNCLEAR as readonly string[]).includes(id)) {
      assert.equal(signature.calls.length, 0, id);
      continue;
    }
    for (const family of families) {
      const row = family[id as keyof typeof family] as { sentence?: string } | undefined;
      if (!row?.sentence) continue;
      assertMap(id, catalogHow(row.sentence), signature.calls);
    }
  }
  for (const [id, calls] of Object.entries(platformProxyCalls)) {
    for (const family of families) {
      const row = family[id as keyof typeof family] as { sentence?: string } | undefined;
      if (!row?.sentence) continue;
      assertMap(id, catalogHow(row.sentence), calls);
    }
  }
});
