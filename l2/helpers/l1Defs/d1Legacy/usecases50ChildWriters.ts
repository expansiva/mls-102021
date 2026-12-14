/// <mls fileReference="_102021_/l2/helpers/l1Defs/d1Legacy/usecases50ChildWriters.ts" enhancement="_blank"/>

/** `childId` is recorded by the usecases that write `parentId`, through `relationshipId`. */
export interface D1ChildWriter {
  childId: string;
  parentId: string;
  relationshipId: string;
}
