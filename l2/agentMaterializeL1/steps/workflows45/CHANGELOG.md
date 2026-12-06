# workflows45

## 2026-12-06 (d1_418 s3b)

- The fixed forms (recovery, wake handlers, `onTick` and the function that opens the process, `opens.input`) are now checked in the `final` phase too (`fixedFormProblem` in `apply`), not only in the skeleton: the final file is the whole file again and the model could change the header there (the `final` of one process of the reembolso did, 06/12). A refused final asks for a repair; no new prompt.

## 2026-12-06 (d1_418 s3, decision 122)

- When the defs of the process carry `opens.input` (written by support70), the function `opens.function` joins the fixed forms (`fixedForms`): its header is `export async function <fn>(input: { id: <Entity>['id']; from: <Entity>['<state field>'] }, ctx: RequestContext): Promise<…>`, built from the defs, with no list in the code. The skeleton gate checks it through `fixedFormProblem` (the result type is the model's: the form is fixed up to `: Promise<`); the skeleton prompt shows it. The body stays the model's, from the prose of the L4. No new prompt and no new gate. A process without `opens.input` is as before.

## 2026-12-04 (d1_401 s1)

- The `resolveStepPerson` instruction is in the workflow context only when `tablesHaveHumanStep` is true (the same predicate the module engine uses to export the helper). The fixed prompt no longer names it. The success-transition rule no longer cites a module example.
