/// <mls fileReference="_102021_/l2/agentDefsL1/helpers/aggregateOnlyDef.test.ts" enhancement="_blank"/>

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { accessScopeIssues, reconstructAccessPolicy, type D1PolicyUnit } from '/_102021_/l2/agentDefsL1/helpers/d1Artifact.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));

function grant(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    grantId: 'readLedger',
    actorRef: 'actorA',
    entityRefs: ['Item'],
    disclosure: 'aggregateOnly',
    scopeMode: 'organization',
    session: 'verified',
    path: [{ entityId: 'Item', steps: [], pending: '' }],
    pending: '',
    ...extra,
  };
}

void test('an accessScope grant with aggregateOnly validates, and allowedFields does not', () => {
  assert.deepEqual(accessScopeIssues({ scopeId: 'accessScope', grants: [grant()] }), []);
  const withFields = accessScopeIssues({
    scopeId: 'accessScope',
    grants: [grant({ allowedFields: ['name'] })],
  });
  assert.equal(withFields.some(issue => issue.includes('allowedFields') && issue.includes('aggregateOnly')), true, withFields.join('\n'));
});

void test('policy reading returns an aggregateOnly grant', () => {
  const units: D1PolicyUnit[] = [
    {
      defPath: 'l1/zzMod/scope/accessScope.defs.ts',
      artifactType: 'accessScope',
      data: { grants: [grant()] },
      dependencies: [],
    },
    {
      defPath: 'l1/zzMod/controllers/page.defs.ts',
      artifactType: 'httpController',
      data: { pageId: 'page', handlers: [{ route: 'zzMod.page.read', grantIds: ['readLedger'] }] },
      dependencies: ['l1/zzMod/scope/accessScope.defs.ts'],
    },
  ];
  const read = reconstructAccessPolicy(units);
  assert.deepEqual(read.issues, []);
  assert.equal(read.policies[0]?.disclosure, 'aggregateOnly');
});

void test('the definition schema accepts aggregateOnly on a grant', () => {
  const schema = JSON.parse(readFileSync(path.join(HERE, '../schemas/definition-v1.schema.json'), 'utf8')) as {
    $defs: { grant: { properties: { disclosure: { enum: string[] } } } };
  };
  assert.deepEqual(schema.$defs.grant.properties.disclosure.enum, ['fieldsOnly', 'fullRecord', 'aggregateOnly']);
});
