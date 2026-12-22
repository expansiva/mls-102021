/// <mls fileReference="_102047_/l1/compras/layer_1_external/persistence/FornecedorAdapter.defs.ts" enhancement="_blank"/>

export const definition = {
  "schemaVersion": "2026-09-24-d1-definition-v2",
  "artifactType": "l1Adapter",
  "artifactId": "FornecedorAdapter",
  "moduleName": "compras",
  "status": "pending",
  "dependencies": [
    "_102047_/l1/compras/layer_2_application/ports/FornecedorPort.defs.ts"
  ],
  "data": {
    "generatedBy": "agentDefsL1",
    "entityId": "Fornecedor",
    "family": "mdm",
    "source": "_102047_/l4/compras/ontology/Fornecedor.defs.ts",
    "binding": {
      "kind": "mdm"
    },
    "functions": [
      {
        "capability": "read.byId",
        "function": "read_byId",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          }
        ],
        "returns": "Row | null",
        "catalog": "Reads one record, or a handful at once, when the id is already known · get, getMany and hydrateMany over the index plus the document store, O(1) each · any screen that already holds the mdmId, and every list that has to fill in the records it points at · platform: ready"
      },
      {
        "capability": "locate.byName",
        "function": "locate_byName",
        "params": [
          {
            "name": "name",
            "type": "string"
          }
        ],
        "returns": "Row[]",
        "catalog": "Finds records whose name contains the typed text, anywhere in the string · listByType narrows by subtype and status in the index table and then matches the name in memory; aliases are not consulted and there is no default page size · anyone looking a record up · platform: partial"
      },
      {
        "capability": "locate.byDocument",
        "function": "locate_byDocument",
        "params": [
          {
            "name": "docType",
            "type": "\"SSN\" | \"EIN\" | \"Passport\" | \"DriversLicense\" | \"NationalId\" | \"CPF\" | \"CNPJ\" | \"VAT\" | \"Other\""
          },
          {
            "name": "docId",
            "type": "string"
          }
        ],
        "returns": "Row | null",
        "catalog": "Finds the single record that holds a national document (CPF, CNPJ, SSN, EIN) · findByDocument loads the index and filters in JS · whoever registers, to deduplicate before creating · platform: partial"
      },
      {
        "capability": "register.createOrAttach",
        "function": "register_createOrAttach",
        "params": [
          {
            "name": "company",
            "type": "{ legalName: string }"
          },
          {
            "name": "identification",
            "type": "{ countryCode: string; docId: string; docType: \"CNPJ\"; name: string }"
          }
        ],
        "returns": "Row",
        "catalog": "Creates the record when it does not exist and, either way, marks it with the module role · locate.byDocument, create when absent, then attachRole writes details[moduleId], the tag, the audit row and the recomputed compact refs · whoever registers · platform: ready",
        "writes": [
          "details.company.legalName",
          "details.identification.countryCode",
          "details.identification.docId",
          "details.identification.docType",
          "details.identification.name"
        ],
        "missingFromL4": [
          "lookupKey"
        ]
      },
      {
        "capability": "edit.moduleNamespace",
        "function": "edit_moduleNamespace",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          },
          {
            "name": "patch",
            "type": "{ details: { compras?: { precos?: NonNullable<Row['details']['compras']>['precos'] | null } } }"
          }
        ],
        "returns": "Row",
        "catalog": "Changes only details[moduleId], which is what this module knows about the record · attachRole or update carrying the module key; any other module key is refused · the module itself · platform: ready",
        "writes": [
          "details.compras.precos.moeda",
          "details.compras.precos.precoUnitario",
          "details.compras.precos.produtoId"
        ]
      },
      {
        "capability": "edit.platformFields",
        "function": "edit_platformFields",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          },
          {
            "name": "patch",
            "type": "{ company?: { legalName?: string }; identification?: { countryCode?: string; docId?: string; docType?: \"CNPJ\"; name?: string } }"
          }
        ],
        "returns": "Row",
        "catalog": "Changes the name, document, addresses, consent and the other fields the platform owns · entity.update; touching an identification field also rewrites the index row · whoever maintains the record · platform: partial",
        "writes": [
          "details.company.legalName",
          "details.identification.countryCode",
          "details.identification.docId",
          "details.identification.docType",
          "details.identification.name"
        ]
      },
      {
        "capability": "link",
        "function": "link",
        "params": [
          {
            "name": "from",
            "type": "string"
          },
          {
            "name": "to",
            "type": "string"
          },
          {
            "name": "type",
            "type": "string"
          },
          {
            "name": "role",
            "type": "string"
          }
        ],
        "returns": "void",
        "catalog": "Creates a versioned relationship, with a role, between two permanent records · link(from, to, type, role); the engine recomputes the compact keys on both sides · whoever maintains the record · platform: ready"
      },
      {
        "capability": "link.contact",
        "function": "link_contact",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          },
          {
            "name": "value",
            "type": "string"
          }
        ],
        "returns": "Row",
        "catalog": "Adds a phone, WhatsApp handle or e-mail that belongs to this record · create a ContactChannel record and link it with HasContact; the engine fills relationshipRefs.contacts · whoever maintains the record · platform: ready"
      },
      {
        "capability": "inactivate",
        "function": "inactivate",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          }
        ],
        "returns": "Row",
        "catalog": "Takes the record out of use without deleting it · status Active to Inactive, and reactivate undoes it · whoever maintains the record · platform: partial",
        "writes": [
          "status"
        ]
      },
      {
        "capability": "listLinks",
        "function": "listLinks",
        "params": [
          {
            "name": "mdmId",
            "type": "string"
          }
        ],
        "returns": "Row[]",
        "catalog": "Shows the related records, with their validity and role · relationship.list and relatedOfMany · the record screen · platform: ready"
      }
    ],
    "roleTag": "compras.Fornecedor",
    "subtype": "Company",
    "fieldMap": [
      {
        "from": "identification.name",
        "to": "name",
        "required": true,
        "type": "string"
      },
      {
        "from": "identification.docType",
        "to": "docType",
        "required": true,
        "type": "string"
      },
      {
        "from": "identification.docId",
        "to": "docId",
        "required": true,
        "type": "string"
      },
      {
        "from": "identification.countryCode",
        "to": "countryCode",
        "required": true,
        "type": "string"
      },
      {
        "from": "base.contacts",
        "to": "contacts",
        "required": true,
        "type": "list",
        "readOnly": true
      },
      {
        "from": "base.relationshipRefs",
        "to": "relationshipRefs",
        "required": true,
        "type": "object",
        "readOnly": true
      },
      {
        "from": "company.legalName",
        "to": "legalName",
        "required": true,
        "type": "string"
      },
      {
        "from": "compras.precos",
        "to": "compras.precos",
        "required": false,
        "type": "list"
      }
    ]
  }
} as const;

export default definition;
