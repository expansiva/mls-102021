# agentDefsL1 — explicação para quem não leu o código

Documentação para pessoas e para agentes de outras filas. **Nenhum código lê esta pasta**, e ela não entra em prompt. Quem muda o agente atualiza este arquivo no mesmo commit.

O caminho em vigor é `/rebuild` e `/stage`. O agente escreve os defs de um módulo `<m>` em `l1/<m>/`, em seis etapas. As pastas de cada tipo estão em `steps/stages/layout.ts` (`DEF_FOLDERS`).

## 1. O que recebe e o que escreve

**Recebe**, do nível 4 do mesmo módulo:

- a ontologia (`ontology/*.defs.ts`, sem o `index`), nas etapas 1, 2 e 5;
- `integration.defs.ts`, nas etapas 2 e 5;
- o contrato do L2 (rotas, tipos de entrada e saída, atores, regras) e o acesso (`access.defs.ts`), na etapa 3;
- `rules.defs.ts` e o acesso de novo, quando um caso de uso da etapa 4 os cita;
- no `/stage <m> newRelease`, só o `l4diff.json` de `pool/l1/web` (`steps/stages/newRelease.ts`). A etapa 3 também lê esse arquivo quando precisa da revisão de base de uma rota já aceita (`steps/stages/endpoints/runEndpoints.ts`).

**Escreve** (caminhos sob `l1/<m>/`, salvo o Improve):

| arquivo | o que é | quem lê depois |
|---|---|---|
| `pipeline/agentDefsL1/stages.json` | o registro das etapas (`finished`, unidades, `stale`) | o próprio `/stage` |
| `pipeline/agentDefsL1/removed.json` | o hash do def que um `reopen` apagou, só para entidade, porta, caso de uso, persistência e montagem | a escrita seguinte do mesmo def (`steps/stages/defWriter.ts`); o arquivo some quando o mapa fica vazio |
| `layer_3_domain/entities/<Entidade>.defs.ts` e `layer_3_domain/errors.defs.ts` | entidades e os três erros fixos | etapas 2, 3 e 5; o materializador |
| `layer_2_application/ports/<Entidade>Port.defs.ts` e `Ports.defs.ts` | portas | etapas 3, 4, 5 e 6; o materializador |
| `pipeline/agentDefsL1/stage2.json` | lacunas de porta que a etapa 2 não copiou | não entra em `stages.json`; este agente não o relê |
| `layer_1_external/http_controllers/<página>.defs.ts` | um controller por página do contrato | o materializador |
| `layer_1_external/auth/authorityMap.defs.ts` | um par `grantId` + ator por concessão do módulo | o materializador |
| `pipeline/agentDefsL1/stage3.json` e um arquivo por rota | prosa aceita, fila e custo | a própria etapa 3 e o `newRelease` |
| `layer_2_application/usecases/<nome>.defs.ts` | o caso de uso | a etapa 3 (a rota aponta para ele) e o materializador |
| `pipeline/agentDefsL1/stage4.json` | lista aceita, fila, corpos e o estado do `newRelease` | a etapa 4 e o `newRelease` |
| `layer_1_external/persistence/<Entidade>Adapter.defs.ts` e, na família `tdm`, `<Entidade>Table.defs.ts` | o adaptador e a tabela | a etapa 6 e o materializador |
| `layer_1_external/integration/outbound.defs.ts` | eventos de saída, quando o L4 tem algum | a etapa 6 |
| `layer_1_external/assembly.defs.ts` | a montagem | o materializador |
| `l4/<m>/improve.defs.ts` | lacuna verificada (`moduleGap`) | o Improve do L4 |

`steps/stages/layout.ts` reserva `layer_2_application/workflows` para a etapa 4. O escritor da etapa 4 (`steps/stages/usecases/runCases.ts`) não grava workflow.

## 2. Conceitos

- **Etapa e `stages.json`** — uma etapa é um número de 1 a 6 com escritor. O arquivo guarda, por etapa, os arquivos e o hash, `finishedAt`, `unitsDone`, `complete` e, quando cabe, `stale`, `notes` e `outside`. **Não é** o plano de outro agente. Quem escreve é `steps/stages/runStage.ts`. Quem lê é o próximo `/stage` do mesmo módulo. `finished` no registro é `finishedAt` mais `unitsDone`: a etapa 3 conta rotas, a etapa 4 conta a lista e cada caso de uso. Unidade pendente é um id de `units` que ainda não está em `unitsDone` (`complete` fica falso e o `/stage` seguinte recusa enquanto a anterior não fecha). `stale` marca a etapa como pendente sem apagar o arquivo: um `redo` ou um `reopen keep` faz isso nas etapas posteriores; elas rodam de novo a partir do que a etapa reaberta passou a escrever.

- **Capacidade** — é a função da porta, com o id do catálogo da plataforma (`capability` em `steps/stages/ports/buildStagePorts.ts`). A frase em inglês vem desse catálogo. **Não é** a lista do que a pessoa faz. Quem escreve é a etapa 2, por código. Quem lê por código são as etapas 3 e 5. Quem lê por modelo é a etapa 3, no pacote da rota, e a etapa 4, na lista de funções de porta.

- **Porta e adaptador** — a porta é o contrato da função (nome, parâmetros, retorno, campos de escrita) em `layer_2_application/ports`. O adaptador é a implementação em `layer_1_external/persistence`, um por porta, escrito na etapa 5. **A porta não é o adaptador.** A etapa 6 só aponta o arquivo do adaptador; não o repete.

- **Rota (endpoint) e o contrato do L2** — a rota é um endpoint do contrato do L2: id, tipo de entrada e de saída, atores e regras. A etapa 3 parte desse contrato e escreve o controller e a prosa (`needs`) que o modelo devolve. **Não inventa rota.** A prosa fica no arquivo da rota; o controller é código (`steps/stages/endpoints/writeEndpoints.ts`).

- **Caso de uso** — é o def `l1Usecase` em `layer_2_application/usecases`: entrada, saída, leituras, escritas, regras, acesso, lacunas e erros. A lista de nomes é uma chamada do modelo; cada corpo é outra. O código completa eventos, transação (verdadeira quando há escrita), dependências e, se há acesso, o campo `actor`. Um corpo recusado duas vezes vira def `notGenerated`, com o erro `USECASE_NOT_DEFINED`, e a rota continua apontando para ele (`steps/stages/usecases/bodyDerive.ts`). Uma gravação que move o registro de situação (a função `transition`, ou outra que não seja `create` e grave o campo de situação) diz em `writes[].transition` qual transição do L4 é; o gate confere o id (`steps/stages/usecases/bodyGate.ts`), e o evento que o L4 publica nessa transição entra nos `events` (`steps/stages/usecases/bodyDerive.ts`). Entidade sem `transitions` no L4 não é conferida.

- **Campo derivado e valor calculado na saída da rota** — a etapa 1 marca `derived: true` quando `writtenByOf` (`steps/stages/domain/buildDomain.ts`) não devolve dono. A ordem é: `filledBy` `module` vira `module`; `filledBy` `platform` ou `system` vira `system`; o dono mais próximo `organization` vira `organization`; com `derived: true` no L4 e sem esses `filledBy`, fica derivado; o resto é `module`. Uma raiz do catálogo da plataforma que o catálogo marca `filledBy` `system` ou `platform` sai `writtenBy: system` e perde `derived`. Quem calcula o valor **não é** esta etapa, nem uma porta, um adaptador ou um motor. O caso de uso que devolve ou usa o campo aplica a regra do L4 no corpo e lê, pelas portas do pacote, o que a regra pede (`steps/stages/usecases/promptStageUsecaseBody.md`; o mesmo está no `how` de `steps/stages/usecases/bodyAnswer.ts`). Sem regra no L4, o valor volta ausente, e isso não é lacuna. O código ainda lê um def `l1Derived` se o texto chegar até ele (`explainedDerived` em `steps/stages/shared/needs.ts`; `readDerivedGaps` em `steps/inventory.ts`), mas ninguém o grava: `buildDerivedDef` só aparece em teste. A etapa 3 só entrega domínio e portas a `buildEndpointRequests` (`steps/stages/endpoints/runEndpoints.ts`), então esse leitor não vê a pasta `derived`. Um nome da saída do contrato que não é campo da ontologia continua na fatia como folha solta (`steps/stages/endpoints/stageSupport.ts`); o modelo da etapa 3 diz o que a rota pede. A montagem passa `derived` vazio (`steps/stages/assembly/runAssembly.ts`).

- **Recusa declarada (`errors[]`) e o status** — o caso de uso declara `errors[]` com `code`, `category` e o texto. As categorias que o gate aceita são `notFound`, `conflict`, `forbidden`, `ruleViolation` e `unavailable` (`steps/stages/usecases/bodyAnswer.ts`). O código copia a categoria para o status HTTP em todo pedido da rota: 404, 409, 403, 422 e 501 (`REFUSALS` em `steps/stages/endpoints/endpointRequests.ts`). O domínio já nasce com `NOT_FOUND`, `VERSION_CONFLICT` e `FORBIDDEN_ACTOR`. Uma lacuna `l4Gap.<nome>` precisa de um erro `unavailable` com o mesmo código.

- **Alcance da concessão e ator da sessão** — a concessão (`grantId`) vem do `access.defs.ts` do L4, com o ator (`actorRef`) e o alcance. A etapa 3 grava um mapa, uma entrada por concessão. No pacote da rota, o contexto é fixo: ator e sessão vêm de `ctx`. Se a fatia não exige concessão de alcance `custom`, o texto do alcance é a organização inteira, sem restrição de ator (`steps/stages/endpoints/runEndpoints.ts`). A concessão `custom` é aplicada pelo caso de uso: o corpo só mantém os registros cujo dono é `input.actor.mdmId`, e um ator sem `mdmId` não recebe nenhum. Porta, rota e sessão não aplicam, e o código desta etapa não filtra os registros (`steps/stages/usecases/promptStageUsecaseBody.md`; o `how` de `access` em `steps/stages/usecases/bodyAnswer.ts`). A etapa 4, quando o corpo declara acesso, acrescenta `actor: SessionActor` na entrada. **O modelo não escolhe o ator da sessão.**

- **Lacuna e o Improve do L4** — lacuna é um nome `l4Gap.<camelCase>` que o L4 não tem. A etapa 2 lista as que a montagem da porta recusou a copiar, em `stage2.json`, e não as manda ao Improve. As etapas 3, 4 e 5 mandam ao Improve só a lacuna que o código confirmou (`verificationStatus: verified`, `classification: moduleGap`), em `l4/<m>/improve.defs.ts`. Falha ao escrever o Improve vira nota; a resposta aceita permanece. `/stage <m> 3 improve` não chama modelo: republica as lacunas deste produtor que ainda não viraram sugestão e cujo nome o L4 continua sem ter (`republishEndpointGaps`). O código que escreve o Improve está em `steps/fase3` (o nome é antigo; as etapas 3, 4 e 5 o usam).

- **Montagem** — um arquivo, `layer_1_external/assembly.defs.ts`, escrito por código na etapa 6. Aponta os adaptadores da etapa 5, os ids das concessões e os ids dos eventos de saída. Não repete ator, alcance, família nem tabela. Não chama modelo, não grava derivado e não abre transação. Sem adaptador ou sem `access.defs.ts`, a etapa falha.

## 3. Passos

| passo | o que decide | código ou modelo |
|---|---|---|
| `/rebuild <m>` | apaga todo o `l1/<m>` (nível 1), zera `stages.json` e roda a etapa 1. Recusa módulo v1 (controllers no caminho antigo ou def com `artifactType` `usecase`). `/rebuild` e `/stage` recusam também um módulo protegido por nome no código (`steps/stages/runStage.ts`) | código |
| etapa 1 `steps/stages/domain` | uma entidade por arquivo da ontologia e os três erros fixos | código |
| etapa 2 `steps/stages/ports` | uma porta por entidade, o índice `Ports` e o relatório `stage2.json` | código |
| etapa 3 `steps/stages/endpoints` | controllers e o mapa de autoridade; a prosa de cada rota que a assinatura não reaproveita | código escreve o def; **modelo** uma rota por vez (`steps/stages/endpoints/promptStageEndpoint.md`), com junção que grava o relatório |
| etapa 4 `steps/stages/usecases` | a lista de casos de uso e, em seguida, um corpo por nome novo | **modelo** (`steps/stages/usecases/promptStageBusinessCases.md` e `promptStageUsecaseBody.md`); o código deriva eventos, transação, dependências e o ator |
| etapa 5 `steps/stages/persistence` | um adaptador por porta, tabela só na família `tdm`, e o `outbound` se houver evento | código |
| etapa 6 `steps/stages/assembly` | a montagem, ou falha | código |
| `redo` | só nas etapas 3 e 4: tira os nomes da lista de unidades feitas, marca as etapas seguintes `stale` e manda de novo esses nomes ao modelo. O resto fica | código escolhe; **modelo** reescreve |
| `improve` | só `/stage <m> 3 improve`, com a etapa 3 já completa: reenvia lacunas ao Improve | código |
| `reopen` | apaga os arquivos desta etapa e das seguintes e roda de novo | código, e modelo se a etapa for 3 ou 4 |
| `reopen keep` | apaga só os arquivos desta etapa; as seguintes ficam gravadas, incompletas e `stale` | código |
| `newRelease` | lê o `l4diff.json`, reabre a etapa 1 com `keep` e roda 2 e 3. Se a etapa 3 ainda tem rota no modelo, ou se acabou de abrir a lista da etapa 4, para e pede para repetir o comando. Senão refaz só os corpos que o diff toca. A última linha é `newRelease: repeat` ou `newRelease: done` (`steps/stages/newRelease.ts`). Sem diff, não roda nada | código, e modelo se a etapa 3 ou a lista ou um corpo precisar |
| etapa 7 | `parseCommand` aceita o número 7 (`steps/stages/runStage.ts`). Não há escritor: `executeStage` responde que a etapa ainda não está implementada. Nada é apagado | código recusa |

A etapa seguinte só começa com a anterior gravada e completa, e com o hash dos arquivos anteriores igual ao do disco. Rodar de novo uma etapa que não é a última exige `reopen`, salvo `redo`.

## 4. O que não faz, e de quem é

- **Não muda o L4** (o What), fora as linhas de lacuna no Improve.
- **Não escreve o `.ts` ao lado do def** (o agentMaterializeL1). Se o def de entidade, porta, caso de uso, persistência ou montagem muda de conteúdo, o `.ts` desse caminho é apagado (`steps/stages/defWriter.ts`) para o materializador julgar de novo. A página de rotas não entra nessa lista: o materializador a refaz no passo `routes10`, pelo hash do def da rota, e o arquivo da página fica.
- **Não implementa tela** (o L2).
- **Não publica** o runtime. O `/publish` abaixo é o caminho anterior.
- **Não lê** o plano do agentPlannerL1. Do `pool/l1` usa o `l4diff.json`.

### Caminho anterior

`/run`, `/publish` e o comando de uma rota (`/route`, e qualquer texto que não seja `/rebuild`, `/stage` nem `/publish`) continuam ligados em `agentDefsL1.ts`, porque outra fila os chama. `/run` percorre as rotas do contrato e as leituras cegas e depois pode publicar (`steps/run/runModule.ts`). `/publish` grava defs a partir das rotas aceitas, sem modelo (`steps/publish`). Esse caminho **não é** o de hoje. O de hoje é `/rebuild` e `/stage`.

Nesse caminho antigo, `docs/conventions.md` entra no prompt da rota e no da leitura cega, e `docs/answerShape.md` entra no prompt da rota (`steps/design/runRoute.ts`, `steps/blind/runBlind.ts`). Os prompts das etapas 3 e 4 não incluem esses dois arquivos.

## Conferir os tipos do gerador

A partir de `mls-base`. Vale para o `mls-102021` inteiro, e não só para este agente. É o mesmo verificador que o build usa (`scripts/typeCheckRun.mjs`):

```bash
node --input-type=module -e 'import {typeCheckProject} from "./scripts/typeCheckRun.mjs"; const r=typeCheckProject({root:process.cwd(),projectId:"102021"}); console.log(r.marker); console.log(r.excerpt.join("\n")); process.exit(r.verdict.fatal || r.verdict.type || r.verdict.blocking ? 1 : 0);'
```

- Sai com 1 e mostra a linha quando há erro de tipo no projeto.
- **Não confere** os `*.test.ts`: quem os prova é a suíte (`node scripts/run-tests.mjs 102021 l2`).
- **Não substitui** o `tsc` do `mls-base` inteiro (frontend e backend) quando a mudança toca um tipo que outro projeto lê: este comando só responde pelo `mls-102021`.
