/// <mls fileReference="_102047_/l1/manutencaoFrota/layer_3_domain/errors.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-12-16-l1-domain-v1",
  "artifactType": "l1DomainErrors",
  "artifactId": "errors",
  "moduleName": "manutencaoFrota",
  "status": "pending",
  "dependencies": [],
  "data": {
    "errors": [
      {
        "code": "NOT_FOUND",
        "category": "notFound",
        "i18nKey": "manutencaoFrota.errors.NOT_FOUND",
        "defaultTextEn": "Not found."
      },
      {
        "code": "VERSION_CONFLICT",
        "category": "conflict",
        "i18nKey": "manutencaoFrota.errors.VERSION_CONFLICT",
        "defaultTextEn": "The record changed since it was read."
      },
      {
        "code": "FORBIDDEN_ACTOR",
        "category": "forbidden",
        "i18nKey": "manutencaoFrota.errors.FORBIDDEN_ACTOR",
        "defaultTextEn": "The actor is not allowed."
      }
    ]
  }
} as const;

export default definition;
