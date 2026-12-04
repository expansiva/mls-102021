# persistence40

## 2026-12-03 (d1_396 s5)

- `RETENTION_DAYS`, `RETENTION_NOT_SERIES`, `TIME_FIELD`, `TIME_NOT_SERIES` and `TIMESERIES_APPEND_ONLY` are reviews, not errors: the entity is no longer blocked. An unusable `retentionDays` or `timeField` stays off the table def (the generated time column serves). `TIMESERIES_UNIQUE_KEY` stays an error.

## 2026-09-21 (d1_05)

- Writes one repository port, one table and one adapter per planned module-database item.
- Copies `uniqueKeys` from the domain draft onto the table. Does not copy enumerations.
- Uses `storage.table` as the only physical name. A divergent citation is refused.
- Does not call a model. A second pass with the same bytes writes nothing.
