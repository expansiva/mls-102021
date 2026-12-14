/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/controllers60Contracts.ts" enhancement="_blank"/>

import type { D1ActiveStatus } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';

export interface D1ControllerProblem {
  severity: 'error' | 'review';
  code: string;
  path: string;
  message: string;
}

export interface D1ControllerUsecase {
  usecaseId: string;
  entity: string;
  operation: string;
  /** Copied from `selection.usecases[].status`. */
  status: D1ActiveStatus;
  functionName: string;
  defPath: string;
}

export interface D1ControllerGrant {
  grantId: string;
  actorRef: string;
  entityRefs: string[];
  disclosure: 'fieldsOnly' | 'fullRecord' | 'aggregateOnly';
  allowedFields: string[];
  anchorEntity: string;
  scopeMode: string;
}
