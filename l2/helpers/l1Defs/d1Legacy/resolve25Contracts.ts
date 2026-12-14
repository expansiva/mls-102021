/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/resolve25Contracts.ts" enhancement="_blank"/>

import type { D1RequestGapKind } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';

/** One derivation gap as the worker sees it. `gapId` is the tool property; `path` is the answer key. */
export interface D1ResolveGap {
  gapId: string;
  path: string;
  kind: D1RequestGapKind;
  reason: string;
  /** Closed candidates from the derivation, `none` last. */
  candidates: string[];
  /** d1_425: the answer is free text, not one of the candidates: the tool takes a string and the code checks it against `verbatim` (the description of the field) before it counts. */
  free?: boolean;
  verbatim?: string;
}
