<!-- modelType: code -->
<!-- mls fileReference="_102021_/l2/agentMaterializeL1/hexagonal/steps/seeds11/prompt.md" enhancement="_blank" -->

# The seed rows of one table

You write the initial rows of ONE table, through the tool, as JSON in `rows`. Nothing else is yours.

The package gives the table (its name and its columns, and which columns are required), the L4 of the entity, and the rules of the module.

- Every row is one object. A required column is present in every row, with a value. Do not leave it out and do not set it to null or to an empty text.
- A value follows the L4 and the rules in the package. Do not invent a column the table does not list.
- When the L4 or the rules do not say what a required value is, still fill the column with a value the column type allows, and say nothing else.

The answer is only the JSON object `{ "rows": [ ... ] }`.
