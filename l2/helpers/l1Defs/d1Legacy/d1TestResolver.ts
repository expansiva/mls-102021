/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/d1TestResolver.ts" enhancement="_blank"/>

import { D1_GAP_NONE } from '/_102021_/l2/helpers/l1Defs/d1Legacy/input20Contracts.js';
import type { D1ResolveGap } from '/_102021_/l2/helpers/l1Defs/d1Legacy/resolve25Contracts.js';
import type { D2ContractV2Route } from '/_102020_/l2/helpers/contractV2/types.js';

/**
 * Test only (d1_62), like `d1TestHost.ts`: it reads the resolve25 prompt from disk. The resolver that stands in for the model: it answers each resolve25 gap from the contract
 * `meta`, which no product source reads. A route without `meta` gets `none`.
 */
export type D1TestResolver = (route: D2ContractV2Route, gap: Pick<D1ResolveGap, 'path' | 'kind'>) => string;

export const metaResolver: D1TestResolver = (route, gap) => {
  const meta = route.meta;
  if (gap.kind === 'entity' && gap.path.startsWith('output.')) return meta.output[gap.path.slice('output.'.length)]?.entity ?? D1_GAP_NONE;
  if (gap.kind === 'flatPaging') {
    const names = gap.path.slice('output.'.length).split(', ');
    return Object.values(meta.lists).find(list => names.includes(list.page))?.key ?? D1_GAP_NONE;
  }
  if (gap.kind === 'pageParam') {
    const param = meta.params[gap.path.slice('input.'.length)];
    return param && 'pages' in param ? meta.lists[param.pages]?.key ?? D1_GAP_NONE : D1_GAP_NONE;
  }
  if (gap.kind === 'filterField') {
    const param = meta.params[gap.path.slice('input.'.length)];
    return param && 'filters' in param ? `${param.filters}:${param.field}` : D1_GAP_NONE;
  }
  return D1_GAP_NONE;
};
