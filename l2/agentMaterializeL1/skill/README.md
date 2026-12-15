# agentMaterializeL1: dois caminhos

O agente materializa o backend (L1) de um módulo a partir dos defs que o `agentDefsL1` e o `agentMaterializeL1` leem. Há **dois caminhos**, escolhidos pelo `artifactType` do def. Nenhum módulo precisa dizer qual.

## Qual def vai por qual caminho

| def (`artifactType`) | caminho | onde |
|---|---|---|
| `l1Port`, `l1Table`, `l1Adapter` | hexagonal (fase 1 e 2) | `hexagonal/steps/ports05`, `hexagonal/steps/l1adapters06`, `hexagonal/emitters/{portEmitter,tableEmitter,adapterMaterialize,adapterTestEmitter,mdmAdapterTestEmitter,strictCompile}` |
| `l1Endpoint` (uma página, várias rotas) | hexagonal (fase 3) | `hexagonal/steps/endpoints07`, `hexagonal/emitters/endpointEmitter.ts`: um `.ts` por def, por código |
| `l1Assembly` (`layer_1_external/assembly.defs.ts`) | hexagonal (fase 3) | `hexagonal/emitters/assemblyEmitter.ts`: `assembly.ts`, por código |
| `l1Usecase` | hexagonal (fase 3) | o `.ts` é juntado por código (`hexagonal/emitters/usecaseTypes.ts`: cabeçalho, tipos e assinatura do código; corpo do modelo) |
| `domainEntity`, `valueObject`, `repositoryPort`, `table`, `repositoryAdapter`, `usecase`, `httpController`, `requestService`, `accessScope`, `authorityMap`, `repositoryRegistration`, `persistenceSeeds`, `integrationOutbound`, `workflowProcess`, `externalConnection` | antigo | `steps/*` e `emitters/*` fora de `hexagonal/` |

Os defs `l1Endpoint`, `l1Usecase` e `l1Assembly` são **planos** (sem o envelope v2); o leitor antigo (`loadModuleUnits`) os deixa para o caminho novo, em vez de apontá-los como `DEF_INVALID`.

## O que é comum

`helpers/` (`m12Core`, `m12Io`, `m12Names`, `m12Units`, `m12Phase`…) e `helpers/reconcileL5.ts` (o registro no `l5`: o papel de cada arquivo sai do tipo do def; `l1Endpoint` é o controller, a montagem é a raiz de composição). A pasta `hexagonal/` importa só ela mesma e `helpers/` (o teste `hexagonal/hexagonalImports.test.ts` confere).

## O `assembly.defs.ts`

Escrito por código pelo `agentDefsL1` no passo 4 da fase 3 (`writeAssemblyDef`). **Só aponta**: os defs de adaptador do módulo, o `access.defs.ts` com os ids das concessões, o `integration.defs.ts` com os ids dos eventos. A família, a tabela, o ator, o alcance e a entidade do evento são lidos dos defs apontados (`hexagonal/steps/endpoints07/assemblyFacts.ts`). Referência que não existe, ou item do módulo que o def não aponta, para com o nome (`helpers/l1Defs/assemblyDef.ts`).

## Regras

- Um def, um `.ts`. "Existe o `.ts`, não refaz": o passo escreve o que falta e diz, pelo nome do arquivo, o que ficou antigo.
- O código não calcula nem decide; o que o modelo escreve é o corpo do caso de uso.
- Nada de um módulo no código do agente nem nos pedidos ao modelo.

## Quando o caminho antigo sai

Quando nenhum módulo do projeto tem def do tipo antigo (ainda gerados por ele). Medir, a partir de `mls-base`:

```bash
rtk proxy grep -rlE '"artifactType": "(domainEntity|valueObject|repositoryPort|table|repositoryAdapter|usecase|httpController|requestService|accessScope|authorityMap|repositoryRegistration|persistenceSeeds|integrationOutbound|workflowProcess|externalConnection)"' mls-1020*/l1 | grep -v pipeline
```

Resultado vazio = o antigo pode sair. Antes disso, nenhum def feito pelo agente é apagado.
