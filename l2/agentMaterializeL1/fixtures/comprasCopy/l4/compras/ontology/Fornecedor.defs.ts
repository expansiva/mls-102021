/// <mls fileReference="_102047_/l4/compras/ontology/Fornecedor.defs.ts" enhancement="_blank"/>

import type { Ns5OntologyEntityV3, Ns5Readonly } from '/_102035_/l2/solution/types.js';

export const comprasEntityFornecedor = {
  "schemaVersion": "2026-09-17-ns5-ontology-v3.1",
  "moduleName": "compras",
  "entityId": "Fornecedor",
  "title": "Fornecedor",
  "description": "Empresa fornecedora com CNPJ, razão social e contato, da qual a organização compra; cadastra os produtos que fornece com o preço combinado de cada um.",
  "displayField": "details.identification.name",
  "relationships": {
    "produtos": {
      "relationshipId": "fornecedorForneceProduto",
      "to": "Produto",
      "via": "SuppliesProduct",
      "cardinality": "N:N",
      "title": "Produtos fornecidos",
      "description": "Produtos que o fornecedor fornece; o preço combinado de cada um fica no namespace compras."
    },
    "opcoes": {
      "relationshipId": "opcaoFornecedor",
      "to": "OpcaoFornecedor",
      "via": "OpcaoFornecedor.fornecedorId",
      "cardinality": "1:N",
      "title": "Opções de fornecedor",
      "description": "Opções de fornecedor pesquisadas pela IA em que este fornecedor aparece como estimativa.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "pedidos": {
      "relationshipId": "pedidoFornecedor",
      "to": "PedidoCompra",
      "via": "PedidoCompra.fornecedorId",
      "cardinality": "1:N",
      "title": "Pedidos de compra",
      "description": "Pedidos de compra gerados para este fornecedor.",
      "mode": "fk",
      "direction": "to",
      "required": true
    },
    "solicitacoes": {
      "relationshipId": "solicitacaoFornecedor",
      "to": "SolicitacaoCompra",
      "via": "OpcaoFornecedor",
      "cardinality": "1:N",
      "title": "Solicitações de compra",
      "description": "Solicitações de compra que escolheram este fornecedor, lidas através da opção escolhida.",
      "mode": "throughTable",
      "path": "SolicitacaoCompra.opcaoEscolhidaId -> OpcaoFornecedor.fornecedorId",
      "derived": true,
      "direction": "to"
    }
  },
  "capabilities": {
    "read.byId": "Lê o fornecedor pelo id quando a tela ou a lista já tem o mdmId e precisa preencher o registro.",
    "locate.byName": "Encontra fornecedores cujo nome contém o texto digitado, para o comprador pesquisar e evitar duplicidade antes de cadastrar.",
    "locate.byDocument": "Encontra o fornecedor pelo CNPJ, para o comprador deduplicar antes de cadastrar.",
    "register.createOrAttach": "Cadastra o fornecedor: cria o registro quando não existe, com CNPJ, razão social e contato, e marca com o papel compras.Fornecedor.",
    "edit.moduleNamespace": "Escreve o preço combinado de cada produto no namespace compras do fornecedor.",
    "edit.platformFields": "Atualiza a razão social e os demais dados de plataforma do fornecedor.",
    "link": "Vincula os produtos que o fornecedor fornece, na jornada de vincular produtos.",
    "link.contact": "Adiciona o contato (telefone, WhatsApp ou e-mail) do fornecedor.",
    "inactivate": "Inativa o fornecedor sem apagá-lo, quando a organização deixa de comprar dele.",
    "listLinks": "Mostra os produtos fornecidos e os contatos vinculados, com validade e papel."
  },
  "rules": [
    "rule-foreign-namespace-refused",
    "rule-identity-never-in-namespace",
    "rule-company-legal-name-required"
  ],
  "kind": "role",
  "subtype": "Company",
  "roleTag": "compras.Fornecedor",
  "source": "/_102034_/l4/ontology/mdm.defs.ts",
  "record": {
    "fields": {
      "id": {
        "type": "uuid",
        "required": true,
        "indexed": true,
        "filledBy": "platform",
        "description": "mdmId; stable through promotion and merge."
      },
      "version": {
        "type": "integer",
        "required": true,
        "filledBy": "platform",
        "writePrecondition": true,
        "description": "Bumped by the engine on every write; optimistic concurrency."
      },
      "details": {
        "type": "object",
        "required": true,
        "description": "The JSONB document, as a map of groups (see groups).",
        "fields": {
          "identification": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "name": {
                "type": "string",
                "required": true,
                "indexed": true,
                "maxLength": 200,
                "description": "Nome pelo qual o fornecedor é reconhecido.",
                "title": "Nome"
              },
              "status": {
                "type": "enum",
                "required": true,
                "indexed": true,
                "filledBy": "platform",
                "values": [
                  {
                    "value": "Active",
                    "title": "Ativo"
                  },
                  {
                    "value": "Inactive",
                    "title": "Inativo"
                  },
                  {
                    "value": "Merged",
                    "title": "Mesclado"
                  },
                  {
                    "value": "Blocked",
                    "title": "Bloqueado"
                  }
                ],
                "title": "Situação",
                "description": "Situação do registro mestre, mantida pelo motor."
              },
              "docType": {
                "type": "enum",
                "indexed": true,
                "values": [
                  {
                    "value": "CNPJ",
                    "title": "CNPJ"
                  }
                ],
                "title": "Tipo de documento",
                "description": "Documento do fornecedor; sempre CNPJ.",
                "required": true
              },
              "docId": {
                "type": "string",
                "indexed": true,
                "description": "Número do CNPJ do fornecedor.",
                "title": "CNPJ",
                "required": true
              },
              "countryCode": {
                "type": "string",
                "required": true,
                "indexed": true,
                "pattern": "^[A-Z]{2}$",
                "maxLength": 2,
                "default": "US",
                "description": "País do fornecedor (ISO 3166-1 alfa-2).",
                "title": "País"
              },
              "tags": {
                "type": "string",
                "required": true,
                "collection": true,
                "filledBy": "platform",
                "description": "Papéis de módulo; compras.Fornecedor é escrito pelo motor ao anexar o papel.",
                "title": "Papéis"
              }
            },
            "description": "Also columns of the index table; that is what makes them filterable and sortable. A field earns a column only when something has to filter or sort by it."
          },
          "base": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "contacts": {
                "type": "object",
                "required": true,
                "collection": true,
                "of": "ContactSummary",
                "filledBy": "platform",
                "description": "Contato do fornecedor, resumo dos canais vinculados por HasContact; um contato é um registro, nunca uma string aqui.",
                "title": "Contatos"
              },
              "relationshipRefs": {
                "type": "object",
                "required": true,
                "filledBy": "platform",
                "description": "Chaves compactas recalculadas pelo motor a cada vínculo.",
                "title": "Vínculos"
              }
            },
            "description": "What every record has, whatever its subtype, and which nothing filters by."
          },
          "company": {
            "type": "object",
            "owner": "platform",
            "fields": {
              "legalName": {
                "type": "string",
                "required": true,
                "description": "Razão social oficial registrada do fornecedor.",
                "title": "Razão social"
              }
            },
            "description": "Corporations, LLCs, nonprofits, government entities — and the internal structures of any of them."
          },
          "general": {
            "type": "object",
            "owner": "organization",
            "open": true,
            "description": "Campos promovidos pela organização; o módulo lê e não declara."
          },
          "compras": {
            "type": "object",
            "owner": "module",
            "fields": {
              "precos": {
                "type": "object",
                "collection": true,
                "title": "Preços combinados",
                "description": "Preço combinado de cada produto que o fornecedor fornece.",
                "fields": {
                  "produtoId": {
                    "type": "record",
                    "required": true,
                    "to": [
                      "Produto"
                    ],
                    "title": "Produto",
                    "description": "Produto que o fornecedor fornece."
                  },
                  "precoUnitario": {
                    "type": "money",
                    "required": true,
                    "title": "Preço unitário",
                    "description": "Preço combinado por unidade."
                  },
                  "moeda": {
                    "type": "enum",
                    "required": true,
                    "values": [
                      {
                        "value": "BRL",
                        "title": "Real"
                      },
                      {
                        "value": "USD",
                        "title": "Dólar"
                      },
                      {
                        "value": "EUR",
                        "title": "Euro"
                      }
                    ],
                    "title": "Moeda",
                    "description": "Moeda do preço combinado."
                  }
                }
              }
            },
            "description": "Dados próprios do módulo compras sobre o fornecedor: o preço combinado de cada produto que ele fornece."
          }
        }
      }
    }
  }
} as const satisfies Ns5Readonly<Ns5OntologyEntityV3>;

export type ComprasEntityFornecedorType = typeof comprasEntityFornecedor;

export default comprasEntityFornecedor;
