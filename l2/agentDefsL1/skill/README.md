# agentDefsL1 — explicação para quem não leu o código

Documentação para pessoas e para agentes de outras filas. **Nenhum código lê esta pasta**, e ela não entra em prompt. Quem muda o agente atualiza este arquivo no mesmo commit.

O caminho em vigor é `/rebuild` e `/stage`. O agente escreve os defs de um módulo `<m>` em `l1/<m>/`, em seis etapas. As pastas de cada tipo estão em `steps/stages/layout.ts` (`DEF_FOLDERS`).

## 1. O que recebe e o que escreve

**Recebe**, do nível 4 do mesmo módulo:

- a ontologia (`ontology/*.defs.ts`, sem o `index`), nas etapas 1 a 5;
- `integration.defs.ts`, nas etapas 2, 4 e 5;
- o contrato do L2 (rotas, tipos de entrada e saída, atores, regras), na etapa 3, junto com o acesso (`access.defs.ts`) e as regras (`rules.defs.ts`);
- o acesso de novo, na etapa 6;
- na etapa 4, para cada corpo (`steps/stages/usecases/bodyPackage.ts`): o pedido original do módulo (`sourcePrompt` de `module.defs.ts`), a ontologia, `rules.defs.ts`, o acesso, cada jornada de `journeys/` (sem o índice) e `integration.defs.ts`. As cópias em `pipeline/`, `pool/` e `tobe/` não são lidas. Do contrato do L2 vêm os atores de cada rota que o caso serve (`steps/inventory.ts`);
- no `/stage <m> newRelease`, o `l4diff.json` de `pool/l1/web` e o caderno do L1 (`steps/stages/newRelease.ts`). A etapa 3 também lê o `l4diff.json` quando precisa da revisão de base de uma rota já aceita (`steps/stages/endpoints/runEndpoints.ts`).

**Escreve** (caminhos sob `l1/<m>/`):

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
| `pipeline/improveNotes.json` | o caderno do L1: as escolhas que o L4 não fechou (etapas 4 e 5) | a etapa 4, o `newRelease` e a etapa 5 |

`steps/stages/layout.ts` reserva `layer_2_application/workflows` para a etapa 4. O escritor da etapa 4 (`steps/stages/usecases/runCases.ts`) não grava workflow.

## 2. Conceitos

- **Etapa e `stages.json`** — uma etapa é um número de 1 a 6 com escritor. O arquivo guarda, por etapa, os arquivos e o hash, `finishedAt`, `unitsDone`, `complete` e, quando cabe, `stale` e `notes`. **Não é** o plano de outro agente. Quem escreve é `steps/stages/runStage.ts`. Quem lê é o próximo `/stage` do mesmo módulo. `finished` no registro é `finishedAt` mais `unitsDone`: a etapa 3 conta rotas, a etapa 4 conta a lista e cada caso de uso. Unidade pendente é um id de `units` que ainda não está em `unitsDone` (`complete` fica falso e o `/stage` seguinte recusa enquanto a anterior não fecha). `stale` marca a etapa como pendente sem apagar o arquivo: um `redo` ou um `reopen keep` faz isso nas etapas posteriores; elas rodam de novo a partir do que a etapa reaberta passou a escrever.

- **Capacidade** — é a função da porta, com o id do catálogo da plataforma (`capability` em `steps/stages/ports/buildStagePorts.ts`). A frase em inglês vem desse catálogo. **Não é** a lista do que a pessoa faz. Quem escreve é a etapa 2, por código. Quem lê por código são as etapas 3 e 5. Quem lê por modelo é a etapa 3, no pacote da rota, e a etapa 4, na lista de funções de porta.

- **Porta e adaptador** — a porta é o contrato da função (nome, parâmetros, retorno, campos de escrita) em `layer_2_application/ports`. O adaptador é a implementação em `layer_1_external/persistence`, um por porta, escrito na etapa 5. **A porta não é o adaptador.** A etapa 6 só aponta o arquivo do adaptador; não o repete.

- **Rota (endpoint) e o contrato do L2** — a rota é um endpoint do contrato do L2: id, tipo de entrada e de saída, atores e regras. A etapa 3 parte desse contrato e escreve o controller e a prosa (`needs`) que o modelo devolve. **Não inventa rota.** A prosa fica no arquivo da rota; o controller é código (`steps/stages/endpoints/writeEndpoints.ts`).

- **Caso de uso** — é o def `l1Usecase` em `layer_2_application/usecases`: entrada, saída, leituras, escritas, regras, acesso, lacunas e erros. A lista de nomes é uma chamada do modelo; cada corpo é outra. O código completa os `needs`, eventos, transação (verdadeira quando há escrita), dependências e, se há acesso, o campo `actor`. A saída e os `needs` estão no item seguinte. Um corpo recusado duas vezes vira def `notGenerated`, com o erro `USECASE_NOT_DEFINED`, e a rota continua apontando para ele (`steps/stages/usecases/bodyDerive.ts`). Uma gravação que move o registro de situação (a função `transition`, ou outra que não seja `create` e grave o campo de situação) diz em `writes[].transition` qual transição do L4 é; o gate confere o id (`steps/stages/usecases/bodyGate.ts`), e o evento que o L4 publica nessa transição entra nos `events` (`steps/stages/usecases/bodyDerive.ts`). Entidade sem `transitions` no L4 não é conferida. O caso serve todas as rotas que a lista lhe dá, e todos os atores de cada uma: a seção `routes` do pacote traz uma linha por rota com os atores do contrato do L2, e o gate recusa o corpo cujo `access` deixa um deles de fora (`access does not cover <ator>, an actor of route <rota>`). Ele confere só a presença do ator, não o texto de `how`. Rota sem ator no contrato sai sem essa parte na linha e não é conferida.

- **Saída em TypeScript e `needs`** — o modelo escreve a saída como interfaces (`export interface`), a principal com o nome `<caso>Output`. Usa a própria entidade quando basta; quando a linha leva mais que a entidade, declara uma interface que a estende e põe dentro dela o que é da linha: o registro apontado entra inteiro, num campo com o nome da entidade em camelCase e a própria entidade como tipo (`product: Product`), e nunca como campos soltos dele (`productName`); o que é calculado para a linha é um campo dela. A linha que não é entidade tem interface própria, e o registro entra nela do mesmo jeito. O código escreve o resto do arquivo: o cabeçalho, um `import type` por entidade citada (de `layer_3_domain/entities`), `export type Money = string` quando `Money` é citado, o nome da interface em `output` e, logo depois de `description`, os `needs`: uma entrada por rota que o caso serve, com as frases copiadas do controller. O `import type` e as interfaces somem na compilação, e nenhum `.ts` importa o def. O gate (`steps/stages/usecases/outputTypes.ts`) recusa só o que impede o arquivo de existir: erro de sintaxe; declaração que não é interface; `<caso>Output` ausente ou sem campo; tipo que não é entidade, interface dali, `string`, `number`, `boolean`, `Money`, literal, `null` ou `[]`; interface com nome de entidade ou `Money`; campo `page`, `pageSize`, `hasMore` ou `offset` em qualquer nível; e o texto `= {`, que os leitores do def tomam pelo começo da definição. Não confere se há comentário nem se o `extends` combina com a entidade: o segundo é do compilador. Os textos do def são em inglês, e o gate (`steps/stages/usecases/bodyGate.ts`) recusa letra acentuada num comentário da saída, no `how` de uma regra e no `how` de um acesso; pontuação, símbolos, valores literais e as anotações do caderno passam. Na entrada, o tipo de um campo é `string`, `number`, `boolean`, uma entidade ou lista dela, ou união de textos literais (`"open" | "received"`), com ou sem `null`. Na lista de funções de porta que o modelo lê, o parâmetro que tem valor padrão o mostra (`limit?: number = 20`). Um corpo `notGenerated` sai com os `needs`, `output` vazio e sem interface. Na lista da etapa 4, a coluna da saída de um caso já gravado mostra o texto das interfaces numa linha; a seção `current` do pacote do corpo só vai quando o def em disco já tem essa forma. O def da forma anterior (`output` como lista de campos) continua válido, e hoje o agentMaterializeL1 **só lê essa forma anterior**: um def na forma nova não vira `.ts`.

- **Campo derivado e valor calculado na saída da rota** — a etapa 1 marca `derived: true` quando `writtenByOf` (`steps/stages/domain/buildDomain.ts`) não devolve dono. A ordem é: `filledBy` `module` vira `module`; `filledBy` `platform` ou `system` vira `system`; o dono mais próximo `organization` vira `organization`; com `derived: true` no L4 e sem esses `filledBy`, fica derivado; o resto é `module`. Uma raiz do catálogo da plataforma que o catálogo marca `filledBy` `system` ou `platform` sai `writtenBy: system` e perde `derived`. Quem calcula o valor **não é** esta etapa, nem uma porta, um adaptador ou um motor. Quem calcula é o **corpo do caso de uso**: calcula todo valor que devolve, usa ou publica e que a porta não traz, e lê pelas portas o que precisa para isso (os `reads` entram no def). O que o L4 diz, em qualquer lugar (campo, capacidade, regra, acesso, jornada), ele segue; o que o L4 deixa em aberto, ele decide pela leitura mais próxima do pedido original e anota no caderno. Campo que o L4 diz vir da plataforma volta como a porta o entrega; campo obrigatório que ninguém traz recebe o `default` do L4; valor que o L4 não dá fica ausente, nunca zero nem vazio. Como o valor é calculado vai em `rules[].how`, sob o id da regra do L4 ou o assunto da anotação (`steps/stages/usecases/promptStageUsecaseBody.md`). Depois, o agentMaterializeL1 escreve o corpo em TypeScript a partir do def e do L4: campo derivado chega vazio da porta, salvo o que o L4 diz vir da plataforma, e o corpo o calcula antes de usar, devolver ou publicar. O código ainda lê um def `l1Derived` se o texto chegar até ele (`explainedDerived` em `steps/stages/shared/needs.ts`; `readDerivedGaps` em `steps/inventory.ts`), mas ninguém o grava: `buildDerivedDef` só aparece em teste. A etapa 3 só entrega domínio e portas a `buildEndpointRequests` (`steps/stages/endpoints/runEndpoints.ts`), então esse leitor não vê a pasta `derived`. Um nome da saída do contrato que não é campo da ontologia continua na fatia como folha solta (`steps/stages/endpoints/stageSupport.ts`); o modelo da etapa 3 diz o que a rota pede. A montagem passa `derived` vazio (`steps/stages/assembly/runAssembly.ts`).

- **Recusa declarada (`errors[]`) e o status** — o caso de uso declara `errors[]` com `code`, `category` e o texto. As categorias que o gate aceita são `notFound`, `conflict`, `forbidden`, `ruleViolation` e `unavailable` (`steps/stages/usecases/bodyAnswer.ts`). O código copia a categoria para o status HTTP em todo pedido da rota: 404, 409, 403, 422 e 501 (`REFUSALS` em `steps/stages/endpoints/endpointRequests.ts`). O domínio já nasce com `NOT_FOUND`, `VERSION_CONFLICT` e `FORBIDDEN_ACTOR`. Uma lacuna `l4Gap.<nome>` precisa de um erro `unavailable` com o mesmo código.

- **Alcance da concessão e ator da sessão** — a concessão (`grantId`) vem do `access.defs.ts` do L4, com o ator (`actorRef`) e o alcance. A etapa 3 grava um mapa, uma entrada por concessão. No pacote da rota, o contexto é fixo: ator e sessão vêm de `ctx`. Se a fatia não exige concessão de alcance `custom`, o texto do alcance é a organização inteira, sem restrição de ator (`steps/stages/endpoints/runEndpoints.ts`). A concessão `custom` é aplicada pelo caso de uso: o corpo só mantém os registros cujo dono é `input.actor.mdmId`, e um ator sem `mdmId` não recebe nenhum. Porta, rota e sessão não aplicam, e o código desta etapa não filtra os registros (`steps/stages/usecases/promptStageUsecaseBody.md`; o `how` de `access` em `steps/stages/usecases/bodyAnswer.ts`). A etapa 4, quando o corpo declara acesso, acrescenta `actor: SessionActor` na entrada. **O modelo não escolhe o ator da sessão.**

- **Caderno do L1** — `l1/<m>/pipeline/improveNotes.json`, no formato comum de anotações da plataforma (`_102035_/l2/solution/improve/notes.ts`). É onde fica cada escolha que o L4 não fechou, e cada ponto em que o L4 contraria o pedido original. Uma anotação tem o assunto (`subject`, nome curto em camelCase), os nomes do L4 envolvidos, o que o L4 diz, o que foi decidido, o que acontece se a decisão estiver errada, o que o L4 deveria dizer e a importância (`must`, `should`, `could`, `none`), além de quem escreveu, o `where`, a origem (modelo ou código) e a revisão do L4. Limite de uma porta é limite da plataforma, e não é anotação.
  - **Quem escreve.** A etapa 4, com o `where` igual ao nome do caso de uso: o modelo devolve a lista `notes` junto com o corpo, e o corpo aceito troca as anotações daquele caso, inclusive por uma lista vazia (`steps/stages/usecases/runCases.ts`). A etapa 5, com o `where` `table:<Entidade>.<coluna>`, uma anotação `should` escrita pelo código para cada coluna obrigatória nova e sem default numa tabela que já existia (`steps/stages/persistence/runPersistence.ts`).
  - **Quem lê.** A etapa 4: o pacote de cada caso mostra, na seção `notebook`, uma linha por anotação dos outros (assunto, `where`, o que o L4 diz, o decidido e a importância), e o gate aceita esses assuntos em `rules` e em `gaps`; ao fechar a etapa, um assunto anotado por mais de um `where` vira a linha `same matter noted by:` no relatório e no trace. O `newRelease`: um caso da lista com anotação `must` é refeito mesmo que o diff não o toque. A etapa 5, para saber o que tirar. Fora deste agente, quem o lê é o Improve do L4 (`_102035_/l2/agentImproveSolution`), que junta os cadernos das camadas e deixa de fora as anotações `none`. O materializador não o lê: a decisão chega a ele pelo def (`rules[].how`), e o JSDoc do corpo cita cada `rules[].rule`, assunto de anotação inclusive.
  - **Quando uma anotação sai.** `redo` tira, ao abrir, as anotações de todos os casos nomeados. A etapa 4 aberta do zero (sem lista aceita) tira as dos casos de uso, e mantém as `table:`. Um corpo que termina `notGenerated` não deixa anotação. A etapa 5 tira a `table:<Entidade>.<coluna>` quando a coluna, na tabela que acabou de montar, já tem default, deixou de ser obrigatória ou não existe mais; enquanto ela continuar obrigatória e sem default, a anotação fica, mesmo que a coluna já não seja nova. Sem nada a pôr ou tirar, a etapa 5 não escreve o caderno. `/rebuild` apaga o caderno com o resto de `l1/<m>`.
  - **Quando falha.** Anotação que o caderno recusa (sem assunto, sem decisão ou com importância desconhecida) vira linha no relatório da etapa. Caderno que não se lê ou não se grava faz o passo falhar; na etapa 4 o def do caso já está gravado nesse ponto, e na etapa 5 nenhum arquivo da etapa é gravado. Gravar uma anotação exige a revisão atual do L4, que sai dos índices do módulo.

- **Lacuna** — é um nome `l4Gap.<assunto>` para uma operação que não pode ser feita **inteira**: o corpo lança o erro e não devolve nada. Quem escreve é a etapa 4, em `gaps` do def. O gate exige que o assunto seja o de uma anotação desta resposta ou do caderno, e um erro `unavailable` com o mesmo código (`steps/stages/usecases/bodyGate.ts`). Quando só uma parte não pode ser dada e o resto serve, não é lacuna: o caso devolve o resto, e a parte fica opcional e ausente. A etapa 3 não aponta lacuna: o modelo devolve só `needs`, mesmo quando o que a rota precisa não está no L4 (`steps/stages/endpoints/endpointGate.ts`). A etapa 2 lista em `stage2.json` o que a montagem da porta recusou a copiar. Nenhuma etapa de `/stage` escreve no Improve do L4 (`l4/<m>/improve.defs.ts`). Quem ainda escreve lá é o `/publish` do caminho anterior e o passo de registros iniciais do agentMaterializeL1, com o código que está em `steps/fase3` (o nome é antigo).

- **Montagem** — um arquivo, `layer_1_external/assembly.defs.ts`, escrito por código na etapa 6. Aponta os adaptadores da etapa 5, os ids das concessões e os ids dos eventos de saída. Não repete ator, alcance, família nem tabela. Não chama modelo, não grava derivado e não abre transação. Sem adaptador ou sem `access.defs.ts`, a etapa falha.

## 3. Passos

| passo | o que decide | código ou modelo |
|---|---|---|
| `/rebuild <m>` | apaga todo o `l1/<m>` (nível 1), zera `stages.json` e roda a etapa 1. Recusa módulo v1 (controllers no caminho antigo ou def com `artifactType` `usecase`). `/rebuild` e `/stage` recusam também um módulo protegido por nome no código (`steps/stages/runStage.ts`) | código |
| etapa 1 `steps/stages/domain` | uma entidade por arquivo da ontologia e os três erros fixos | código |
| etapa 2 `steps/stages/ports` | uma porta por entidade, o índice `Ports` e o relatório `stage2.json` | código |
| etapa 3 `steps/stages/endpoints` | controllers e o mapa de autoridade; a prosa (`needs`) de cada rota que a assinatura não reaproveita | código escreve o def; **modelo** uma rota por vez (`steps/stages/endpoints/promptStageEndpoint.md`), com junção que grava o relatório |
| etapa 4 `steps/stages/usecases` | a lista de casos de uso e, em seguida, um corpo por nome novo, com as anotações dele no caderno | **modelo** (`steps/stages/usecases/promptStageBusinessCases.md` e `promptStageUsecaseBody.md`); o código escreve os `needs`, os `import type` e o nome da saída, e deriva eventos, transação, dependências e o ator |
| etapa 5 `steps/stages/persistence` | um adaptador por porta, tabela só na família `tdm`, o `outbound` se houver evento e, no caderno, as anotações de coluna obrigatória sem default | código |
| etapa 6 `steps/stages/assembly` | a montagem, ou falha | código |
| `redo` | só nas etapas 3 e 4: tira os nomes da lista de unidades feitas, marca as etapas seguintes `stale` e manda de novo esses nomes ao modelo. O resto fica | código escolhe; **modelo** reescreve |
| `reopen` | apaga os arquivos desta etapa e das seguintes e roda de novo | código, e modelo se a etapa for 3 ou 4 |
| `reopen keep` | apaga só os arquivos desta etapa; as seguintes ficam gravadas, incompletas e `stale` | código |
| `newRelease` | lê o `l4diff.json`, reabre a etapa 1 com `keep` e roda 2 e 3. Se a etapa 3 ainda tem rota no modelo, ou se acabou de abrir a lista da etapa 4, para e pede para repetir o comando. Senão refaz só os corpos que o diff toca e os casos da lista com anotação `must` no caderno (o mesmo diff já registrado não refaz nada). A última linha é `newRelease: repeat` ou `newRelease: done` (`steps/stages/newRelease.ts`). Sem diff, não roda nada | código, e modelo se a etapa 3 ou a lista ou um corpo precisar |
| etapa 7 | `parseCommand` aceita o número 7 (`steps/stages/runStage.ts`). Não há escritor: `executeStage` responde que a etapa ainda não está implementada. Nada é apagado | código recusa |

A etapa seguinte só começa com a anterior gravada e completa, e com o hash dos arquivos anteriores igual ao do disco. Rodar de novo uma etapa que não é a última exige `reopen`, salvo `redo`.

## 4. O que não faz, e de quem é

- **Não muda o L4** (o What). O `/rebuild` e o `/stage` não escrevem no nível 4; só o `/publish` do caminho anterior acrescenta lacunas ao Improve.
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
