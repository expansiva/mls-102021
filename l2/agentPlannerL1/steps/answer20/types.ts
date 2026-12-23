/// <mls fileReference="_102021_/l2/agentPlannerL1/steps/answer20/types.ts" enhancement="_blank"/>

/**
 * Provisional: the names of the closed form of the plan files (`tobe_backend.json`, version 3.2).
 * They give way to `mls-102035/l2/solution/plan` when answer20 is wired to the conversation.
 */

export interface P1Action {
  /**
   * `<frontend>.<pageId>.<actionId>`, `event.<id>`, `arrival.<id>`, `arrival.<connectionId>.<operationId>`
   * or `process.<processId>.<taskId>`. Without a screen, `actors` is empty.
   */
  answerId: string;
  actors: string[];
  kind: 'see' | 'do';
  act: string;
  from: string[];
  steps: string[];
  informs: Array<{ what: string; field: string | null; required: boolean }>;
  expects: string;
}

export interface P1ActionAnswer {
  answerId: string;
  answer: 'can' | 'canIf' | 'cannot';
  basis: string[];
  does: string;
  condition?: { owner: 'backend' | 'screen' | 'l4' | 'platform'; text: string };
  missing?: { what: string; where: 'l4' | 'platform'; nearest: string; whyNot: string };
  offers?: Array<{ text: string; basis: string[] }>;
  refuses: Array<{ when: string; says: string }>;
  reads: string[];
  writes: string[];
}

export interface P1Unanswered {
  answerId: string;
  reason: string;
}
