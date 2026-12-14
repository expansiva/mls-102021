/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/d1Refs.ts" enhancement="_blank"/>

export function futureOutputPath(defPath: string): string {
  return defPath.endsWith('.defs.ts') ? defPath.replace(/\.defs\.ts$/, '.ts') : '';
}
