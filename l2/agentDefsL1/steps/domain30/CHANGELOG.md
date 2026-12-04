# domain30

## 2026-12-04 (d1_398 s1)

- `filledBy: 'system'` is `derived` only when `serverFillsField` says the server fills it (a timestamp, or a reference to a platform role). Any other field stays an input. The create section says a moment whose l4 description names a later operation stays empty.

## 2026-12-03 (d1_396 s5)

- `EXTERNAL_ENTITY_WITHOUT_CONNECTION` is a review, not an error: the entity is no longer blocked and its def is emitted.

## 2026-12-03 (d1_396 s4a)

- A field of the L4 with `filledBy: 'system'` is read as `derived: true` (the system fills the stored value): the def keeps the one mark, with no new key. `filledBy` is consumed, not listed in `FIELD_KEYS_OMITTED`. Any other value is not a mark.
- The New Release compare reads `filledBy: 'system'` the way it reads `derived`, so trading one for the other is not a change.

## 2026-09-21 (d1_04)

- Writes domain entity defs, and a value object only when a record reference names it.
- Reads `record.fields` as a v3 map. Does not rebuild an NS4 field list.
- Keeps platform rule spelling and owner. Does not copy those rules into invariants.
- Reports a missing reference, an ambiguous target, a structural cycle and a name collision with a path.
- Does not call a model. A second pass with the same bytes writes nothing.
