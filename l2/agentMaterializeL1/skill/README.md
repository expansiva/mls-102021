# agentMaterializeL1 — explicação para quem não leu o código

Documentação para pessoas e para agentes de outras filas. **Nenhum código lê esta pasta**, e ela não entra em
prompt. Quem muda o agente atualiza este arquivo no mesmo commit.

O agente escreve o backend (L1) de um módulo a partir dos defs. A raiz (`agentMaterializeL1.ts`) só planeja:
não chama modelo. O plano sai de `planModules`. Um módulo sem `assembly.defs.ts` e sem def da forma nova
(porta, tabela, adaptador ou def de etapa) é recusado com `L1_OLD_FORM`, e a mensagem pede o `/rebuild` do
`agentDefsL1`. Com `target`, essa recusa não corre: o alvo ainda seleciona a unidade, ou o finalize tira o
arquivo órfão.

## 1. O que recebe e o que escreve

**Recebe**, do módulo `<m>`:
- os defs em `l1/<m>` (porta, tabela, adaptador, domínio, caso de uso, endpoint, `assembly.defs.ts`);
- a ontologia e as regras do L4 que o domínio, a montagem e as seeds leem;
- os recibos já gravados em `l1/<m>/pipeline/agentMaterializeL1/`;
- no finalize, o `smoke.json` e o `smokeAccepted.json`, se existirem.

**Escreve:**

| arquivo | o que é | quem lê depois |
|---|---|---|
| o `.ts` ao lado de cada def de porta, tabela e domínio | texto emitido por código | o runtime; as rotas e os casos de uso importam o que precisam |
| o `.ts` do adaptador e o corpo do caso de uso e da rota | cabeça por código, corpo pelo modelo, juntados por código | a montagem, as rotas, o runtime |
| `l1/<m>/layer_1_external/assembly.ts` | raiz de composição | o runtime; `usecaseDts` exige o arquivo antes das rotas |
| `l1/<m>/pipeline/agentMaterializeL1/<camada>/<unidade>.json` | recibo da unidade (sai com a pasta quando o módulo termina inteiro) | este agente (reuso) e o hash do smoke |
| `l1/<m>/pipeline/agentMaterializeL1/report.json` | `partial` ou `complete`, com a contagem de casos de uso e de rotas no disco | quem roda o procedimento; `{"report":true}` só reescreve este arquivo |
| `l1/<m>/pipeline/agentMaterializeL1/registration.json` | como o registro no `l5` terminou | o finalize |
| `l5/project.json` (a parte de backend do módulo) | controllers, tabelas, montagem | o runtime |
| `smoke.json` | o smoke, escrito fora do agente | o finalize, para `complete` |

## 2. Conceitos

- **Def e o `.ts` ao lado** — um def, um `.ts` com o mesmo nome. Existe o `.ts`, não refaz: porta, tabela,
  domínio e montagem ficam (`kept`, ou `STALE, kept` quando o texto que o def emitiria agora é outro).
  Caso de uso, rota e função de adaptador com arquivo no disco também ficam (na rota, a `function <nome>(` na
  página), com ou sem recibo; no caso de uso com recibo, a linha diz que o def mudou. **O par decide, com uma
  exceção:** o que não passou na conferência, isto é, o recibo com `reportNote` `notGenerated:`, é trabalho na
  execução seguinte (outra tarefa), não na mesma, e a marca fica até uma resposta fechar (`retrying`). O corpo nunca é
  lido para isso: rota que o modelo escreveu só com a recusa está pronta. Def de caso de uso com `notGenerated: true`
  não se pergunta: sem arquivo, o código escreve o declarado. Página com uma rota a fazer é juntada de novo inteira:
  toda rota dela que está no arquivo e não tem corpo guardado entra na fila, e o trace diz quais. Rota cujo def mudou
  **não** reabre sozinha; a página de rotas ainda não entra nos `.ts` que o `agentDefsL1` apaga. Quem apaga o `.ts`
  no fluxo normal é o `agentDefsL1`, quando o conteúdo do def muda, para entidade, porta, caso de uso, persistência e
  montagem. Sem esse apagar, o "existe o `.ts`, não refaz" deixa o código velho.
  Quem reescreve o texto de código, quando o texto difere, é `refresh` (não combina com `target` nem com
  `force`). Quem pede o modelo de novo no caso de uso é `force`, ou o nome em `only` / `onlyUnits`.
  `force` não reabre rota já aceita nem tabela de seed já coberta. O `.ts` também sai quando o `target`
  aponta um def que não existe mais e os bytes ainda são os do recibo (`helpers/m12Orphans.ts`; arquivo
  editado à mão fica, `ORPHAN_EDITED`), ou quando a compilação de um arquivo novo falha
  (`helpers/m12Materialize.ts`, `writeAndProve`). Quem escreve o def é o `agentDefsL1`. Quem lê o `.ts` é
  o runtime e o passo seguinte deste agente.
- **Onda e ordem** — `helpers/m12Core.ts` (`M12_LAYERS`, `buildM12PlannedSteps`). Com domínio de etapa e
  portas, o domínio vai primeiro (as portas importam os tipos). Adaptadores (`l1adapters06`) e casos de uso
  (`usecases08`) partilham o mesmo antecessor e correm juntos. Endpoints vêm depois dos adaptadores. Seeds
  vêm depois dos endpoints e **não** seguram as rotas. `usecaseDts` e `routes10` esperam os casos de uso e
  os endpoints. `register70` e `finalize80` fecham, e um `dry` não os agenda. **Não é** a ordem antiga do
  texto de ajuda.
- **Código × corpo do modelo** — código, sem modelo: portas, tabelas, domínio de etapa, a montagem
  (`endpoints07` grava `layer_1_external/assembly.ts`), declarações (`.d.ts`), registro e relatório.
  O `endpoints07` só leria um `.ts` por endpoint em `layer_2_application/endpoints`; as etapas não escrevem
  essa pasta, e no módulo de hoje a página de rotas é do `routes10`. Modelo: uma chamada por função de
  adaptador (tdm/mdm), por caso de uso, por rota e por tabela de seed. O código escreve o cabeçalho, os
  tipos e a junção; o modelo escreve o corpo. A cabeça do caso de uso é do código
  (`hexagonal/steps/usecases08/agentM12HexUsecases.ts`).
- **Recibo e reuso** — o recibo é o JSON da unidade na pasta da camada. O `improve.defs.ts` na raiz de `l1/<m>` é o
  caderno da camada: não é unidade nem problema de def (`helpers/m12Units.ts`). Função de adaptador: refaz só sem
  corpo aceito, com o recorte do def mudado, ou nomeada no comando (`hexagonal/emitters/adapterMaterialize.ts`,
  `reuseDecision`). Caso de uso: arquivo presente e sem `force` nem nome em `onlyUnits` fica, mesmo com
  `defHash` diferente. Mesma entrada não chama o modelo. **Não é** o `report.json`.
- **Método de adaptador escrito pelo código** — no adaptador de papel (`mdm` com `roleTag`), `assign_role`,
  `link.contact` (`link_contact` e `list_contacts`) e `unlink` não vão ao modelo nem têm corpo aceito: o join os escreve
  (`isCodeWritten`, `codeMethod` em `hexagonal/emitters/adapterMaterialize.ts`). Papel repetido é 409; o canal é
  achado por tipo (`Phone` quando não vem) e valor, como veio; o vínculo não se duplica; `unlink` encerra todas
  as relações ativas entre os dois e tira o contato do resumo. `list_contacts` (mesma capacidade do
  `link_contact`; o nome decide) só lê: os canais ativos de que cada id é dono, um por dono, com tipo e valor, numa
  chamada; canal sem valor ou de tipo fora das sete opções é `MDM_RECORD_SHAPE`. `link` segue com o modelo.
- **Leituras do papel com e-mail de acesso no bloco** (d1_563) — quando o `locate_users` do def devolve `loginEmail`
  (o L4 o declara derivado dentro de `details.<módulo>`), `read_byId`, `locate_byName` e `locate_byRole` também são do
  código, sem modelo: só devolvem quem tem o papel, as listas andam todas as páginas, e o método privado `withLogin` põe o
  e-mail no bloco (registro sem bloco sai como veio). Arquivo que ainda tem `was not generated` num método que o código
  escreve é juntado de novo dos corpos guardados, sem chamada; para refazer só ele:
  `{"target":"_<projeto>_/l1/<módulo>/layer_1_external/persistence/<Entidade>Adapter.ts"}` (precisa dos corpos aceitos
  em `pipeline/agentMaterializeL1/adapters/<Entidade>/`).
- **Teste gerado do adaptador de tabela** (`hexagonal/emitters/adapterTestEmitter.ts`) — o valor de uma coluna sai do
  `postgresType` dela, o mesmo que a tabela declara (`columnPostgresType`): inteiro em coluna inteira, ISO com
  milissegundos em `TIMESTAMPTZ`, `AAAA-MM-DD` em `DATE`, texto decimal em `NUMERIC` de campo texto; `TEXT`,
  `BOOLEAN` e o que está dentro de `details` seguem o tipo do campo; tipo de coluna sem regra pula o teste. Cada
  teste começa com a tabela vazia. O filtro prefere coluna sem índice único e o valor "outro" é de fato outro (o
  segundo da lista fechada); o teste de `locate_byColumn` grava uma linha fora do filtro, que ordena primeiro.
  Texto e uuid levam o nome do campo (`hexagonal/emitters/sampleText.ts`), cortado para caber no `maxLength` e
  escrito pelo `pattern` do L4 (literais, `\d` e classes; outro pattern pula o teste); cada coluna de data ou de
  valor tem o próprio deslocamento. Assim nenhum par de campos da linha se troca sem o teste ver.
- **Tradução do registro da plataforma** — `fromMdm` é do código. `tags` é lido em `details.tags`, onde a
  plataforma o guarda (`hexagonal/emitters/mdmStoredPath.ts`, que a seed também usa). Quem ainda não tem o papel
  não tem o bloco `details.<módulo>`: quando o tipo o diz opcional, o bloco ausente sai ausente; presente e
  incompleto continua `MDM_RECORD_SHAPE`.
- **Teste gerado do adaptador de papel** (`hexagonal/emitters/mdmAdapterTestEmitter.ts`) — o valor novo de um campo
  da plataforma sai do `maxLength`/`pattern` do L4 e difere do semeado; o papel é semeado com o bloco do módulo
  inteiro (os campos que o L4 marca como obrigatórios, com valor que a edição não grava). `locate_users` sempre
  semeia o login. `link_contact`, `list_contacts` e `unlink` têm uma prova só: o telefone registrado duas vezes é
  um contato, uma relação e uma linha no resumo, e encerrado some dos três.
- **Lacuna declarada de função de adaptador** — a checagem recusou a função duas vezes e o `tsc` não entrou:
  o join grava o método que lança `AppError` com `STATUS.unavailable` (501) e a mensagem
  `<Adaptador>.<função> was not generated` (`declaredUnavailableMethod`). O texto do `tsc` não entra no
  arquivo. Quatro recusas do compilador param em `notGenerated` e não perguntam de novo.
- **Tradução da recusa na montagem** — o caso de uso lança o código que declara. A montagem
  (`hexagonal/emitters/assemblyEmitter.ts`, `refusalOf`) troca isso pelo `AppError` cujo status sai da
  categoria: não encontrado 404, conflito 409, proibido 403, regra 422, indisponível 501. `AppError` já
  pronto, erro sem código e código que nenhum def declara saem como estão (500). Quem escreve o mapa é o
  código da montagem; quem lê é o controller em execução.
- **Seeds** — `hexagonal/steps/seeds11`: uma chamada do modelo por tabela que ainda não está em `seeds.ts`.
  Tabela já coberta, ou já `accepted`, fica. Tabela cuja chave estrangeira não tem linha aceita espera.
  A seed MDM é código (`writeMdmSeed`), antes das chamadas. O join grava `seeds.ts`.
  Coluna obrigatória do L4 sem valor para os registros iniciais vira uma anotação no caderno do L1
  (`producer: agentMaterializeL1`, `where: seed:<coluna>`); a anotação da coluna que deixou de faltar sai.
  Nada é escrito na lista do Improve do L4.
- **Registro no `l5`** — `register70` chama `hexagonal/steps/endpoints07/registerHexagonal.ts`. A página em
  `http_controllers` é o controller, uma tabela é tabela, a montagem (`assembly.ts`, escrito pelo
  `endpoints07`) é a raiz de composição. A página de rotas em si é do `routes10`. Só uma rodada do módulo
  inteiro registra (`scope` vazio ou igual ao módulo, sem `target`). Um `scope` mais fundo não registra:
  os passos de caso de uso, rota, seed e montagem recebem o módulo, não a pasta, e por isso não restringem
  essas unidades. Página que importa arquivo que não existe segura o módulo inteiro. Quem lê o
  `l5/project.json` é o runtime.
- **`L1_OLD_FORM`** — recusa quando o módulo não tem def de montagem nem def da forma nova, e o pedido não
  traz `target` (`agentMaterializeL1.ts`, `planModules`). Se todos os módulos do pedido estão assim, a
  rodada devolve a recusa e não abre passo. Com `target`, não recusa por essa regra.
- **Smoke, `report.json`, `partial` × `complete`** — o relatório é `complete` só quando não há unidade
  aberta (lacuna declarada não abre), não falta recibo, não há def fora do plano e o smoke está ok.
  Unidade sem recibo e com o `.ts` no lugar conta como `reused`; sem recibo e sem `.ts` é recibo que falta.
  Sem `smoke.json` válido: `partial` e `SMOKE_PENDING`. Hash dos recibos e dos contratos diferente do que
  o smoke correu: `SMOKE_STALE`. Caso que bloqueia: `SMOKE_BLOCKED` (5xx ou 501, exceção, saída fora do
  tipo, diferença contra o último smoke limpo, zero rotas executadas quando havia rota planejada). Recusa
  sozinha não bloqueia. Chegada pendente (`pendingArrivals`) não bloqueia o smoke e deixa o relatório
  `partial` (`steps/finalize80/agentM12Finalize.ts`, `applyPendingArrivals`). O mesmo arquivo conta, do
  disco, casos de uso e rotas: gerado, declarado, não gerado e ausente (`applyHexCoverage`). Um ausente
  deixa `partial`. É nessa contagem que se vê quantas rotas saíram. **`tsc` 0 não prova que as rotas
  saíram:** o relatório pode dizer gerado com `COMPILE_UNAVAILABLE_L1`, e o smoke é que conta as rotas
  executadas.

- **Terminou inteiro, a pasta sai** (d1_555, `steps/finalize80/agentM12Finalize.ts`, `closeRun`) — a rodada cobriu o
  módulo (sem `target`, `scope` vazio ou igual ao módulo), o relatório é `complete` e a contagem não tem caso de uso nem
  rota não gerados. Então o finalize (ou o `{"report":true}`) apaga tudo sob `l1/<m>/pipeline/agentMaterializeL1/`, o
  `report.json` por último, e as pastas vazias onde o programa sabe remover. O resumo do relatório vai no resultado da
  tarefa. Senão nada se apaga, e a linha `Run folder kept:` diz o que segurou. O `improve.defs.ts` e o caderno não saem.
  A sequência não muda: materializar (`partial`, falta a fumaça), `smokeCli --write`, `{"report":true}` (`complete`, a
  pasta sai).
- **Repetir um módulo terminado** — pedido por `scope`, sem `target`, `force`, `only`, `onlyUnits` nem `refresh`, sem a
  pasta e com todo def com o seu `.ts` (fora o `integration/outbound`), mais `refusalMessages.ts` e `seeds.ts` onde o
  módulo os pede: responde `nothing to do: <m> is finished` e não grava nada.
- **Sem a fumaça anterior** — `lastCleanSmokeCommit` (`testing/smoke/smokeWrite.ts`) acha a fumaça anterior pelo histórico
  do git do `smoke.json`. Com o arquivo fora do módulo, a comparação com a rodada anterior deixa de existir, e a fumaça
  vale só pelo que ela mesma confere.

## 3. Passos

| passo | o que decide | código ou modelo |
|---|---|---|
| `ports05` (`hexagonal/steps/ports05`) | grava o `.ts` da porta e, com `refresh`, o da tabela, só se falta ou se o texto mudou | código |
| `domain10` (`hexagonal/steps/domain10` e `steps/domain10`) | entidade, erros e tabela de etapa; depois as unidades de domínio já selecionadas | código |
| `l1adapters06` (`hexagonal/steps/l1adapters06`) | tabela por código; cada função tdm/mdm, menos as que o código escreve; junta o `.ts` | código + **modelo** por função |
| `usecases08` (`hexagonal/steps/usecases08`) | um caso de uso por chamada; arquivo que existe fica | código junta; **modelo** escreve o corpo |
| `endpoints07` (`hexagonal/steps/endpoints07`) | grava `assembly.ts`; a montagem que não fecha para sem gravar. Lê `layer_2_application/endpoints`, que as etapas não escrevem, então no módulo de hoje não sai um `.ts` por endpoint | código |
| `refusals09` (`hexagonal/steps/refusals09`) | só no módulo com caso `v3`, antes do `endpoints07`: grava `layer_1_external/refusalMessages.ts`, as frases das recusas num bloco i18n (`en` pelo código, a língua do módulo pelo modelo). O arquivo que existe só é refeito pelo `target` dele, que roda só este passo | código + **modelo**, uma chamada |
| `seeds11` (`hexagonal/steps/seeds11`) | linhas que faltam em `seeds.ts`; MDM por código | código + **modelo** por tabela |
| `usecaseDts` (agente em `hexagonal/steps/usecases08`) | o `.d.ts` dos casos de uso, depois da montagem e antes da rota | código |
| `routes10` (`hexagonal/steps/routes10`) | uma rota por chamada, junta na página; caso de uso ausente vira rota declarada e não gerada; com `refresh`, junta a página de novo dos corpos guardados, sem chamada | código junta; **modelo** escreve o corpo |
| `register70` (`steps/register70`) | registra o módulo no `l5`, ou diz que a página importa arquivo ausente | código |
| `finalize80` (`steps/finalize80`) | escreve o `report.json`; módulo que terminou inteiro perde a pasta do agente; com `target` de def ausente, tira o órfão | código |

A conferência da entrada sai por código (d1_548): `hexagonal/emitters/routeInputSchema.ts` faz, do `input` do
contrato L2, o esquema de cada rota; a página o guarda numa constante e chama `checkRouteInput` (`_102034_`,
`routeInput.ts`) depois do papel e antes do corpo, que recusa com 400. Forma que o esquema não sabe dizer (objeto
aberto, união de objetos) para com a rota e o caminho. `{"scope":"<módulo>","refresh":true}` refaz a página dos corpos
guardados, sem modelo: igual fica, diferente é escrita; página com rota sem corpo guardado que valha não é tocada, e o
relatório diz qual. Rota nomeada em `only` continua pedindo o modelo.

A descrição do módulo sai por código (d1_547): `moduleDescription` em `assembly.ts` e `describe` em cada rota
(`hexagonal/emitters/routeDescription.ts`, do contrato L2 e da ontologia L4). Entrada obrigatória em lista ou objeto
aberto fica sem `describe`, e o relatório das rotas diz qual. O `usecases08` lê o def `v2` e o `v3`; outra versão para.

No pacote do caso, a seção `Events` (d1_556) só existe quando algum aviso do def tem `publishes` ou `carries`: uma linha por
aviso que tem, com o que ele leva e o texto aprovado, e uma linha fixa que manda deixar de fora os outros campos opcionais do
registro. O tipo do aviso continua sendo o registro inteiro: o código não recusa campo a mais, e o obrigatório vai.

As recusas saem na língua do módulo (d1_547 s4): a montagem lê `refusalText(<função do caso>, <código>)`; sem frase,
sai o inglês do próprio erro. Código, status e `i18nKey` não mudam. `force` e `refresh` do módulo mantêm o arquivo; sem chamada e sem arquivo, ele sai em inglês, com o marcador;
`{"target":"_<projeto>_/l1/<módulo>/layer_1_external/refusalMessages.ts"}` o refaz só quando a resposta traz todas as chaves (senão o arquivo fica e o relatório diz por quê).

## 4. O que não faz

- **Não escreve def** (o `agentDefsL1`).
- **Não decide regra de negócio** nem inventa campo, rota ou código de erro.
- **Não corre o smoke** (processo filho, `tsx`, `git`). Quem corre é `testing/smoke/smokeCli.ts`.
- **Não publica.** O `l5/project.json` local é a entrada do publish, de outra fila.
- **Não apaga `l1/<m>`.** Isso é o `/rebuild` do `agentDefsL1`.

## Comandos que a rodada aceita

`parseM12MessageInvocation` (`helpers/m12Core.ts`). JSON inválido, chave desconhecida ou combinação
proibida responde e não executa.

- `@@agentMaterializeL1` — todo módulo L1 do projeto atual.
- `{"scope":"<m>"}` — o módulo. Um prefixo mais fundo, num módulo da forma nova, não restringe caso de
  uso, rota, seed nem montagem: esses passos recebem o módulo, não a pasta. Também não corta domínio nem
  portas de etapa. Só deixa de registrar no `l5`.
- `{"target":"<caminho do .defs.ts ou do .ts>"}` — só seleciona adaptador e tabela
  (`helpers/m12Units.ts`). Entidade, porta, caso de uso, rota e montagem da forma nova não entram nas
  unidades, e a resposta é `Nothing selected`.
- `{"force":true}` — reabre o caso de uso (`hexagonal/steps/usecases08/loopUsecases.ts`, `usecaseWork`) e
  a montagem (`hexagonal/steps/endpoints07/runEndpoints.ts` passa `force` ao lugar do arquivo). Não reabre
  rota já aceita nem tabela de seed já coberta: `routeWork` e `seedWork` não recebem `force`. A rota
  reabre pelo `onlyUnits`. Domínio, porta e tabela de etapa ignoram `force` no `placeByCode`.
- `{"report":true,"scope":"<m>"}` — só reescreve o relatório. Não gera. A contagem de rotas e de casos de
  uso está nesse arquivo. Num módulo terminado e limpo (sem `pipeline/agentMaterializeL1` e com todo `.ts`
  no lugar), responde `nothing to do: <m> is finished` e não grava.
- `{"scope":"<m>","dry":true}` — lista e não grava. Sozinho conta só as funções de adaptador
  (`helpers/m12Pending.ts`): não conta caso de uso, rota nem seed. Com `refresh`, recusa o módulo que
  tenha domínio ou rotas (`agentMaterializeL1.ts`), isto é, o módulo completo da forma nova.
- `{"scope":"<m>","refresh":true}` — reescreve porta, tabela e montagem quando o texto difere. `only` é
  lista separada por vírgula: nome que termina em `Adapter` refaz o adaptador; os outros nomes reabrem o
  caso de uso. Sem adaptador em `only`, a fase de adaptador recusa.
- `{"scope":"<m>","onlyUnits":["<caso>","<página>.<função>"]}` — reabre só esses na primeira onda. É o
  que reabre uma rota já aceita.
- `{"only":"<Entidade>Adapter.<função>"}` — uma função de adaptador. `maxCost` (teto em USD, omissão 5),
  `calls` (omissão 3 por função; 0 não chama), `lost` (a resposta dessa função não será lida; a chamada
  continua contada).

`stamp`, `asserted` e o keep/repair são aceitos pelo parser e não têm efeito hoje: as camadas que o
carimbo percorre não são nenhuma de `M12_LAYERS` (`helpers/m12Stamp.ts`), e os tipos de modelo do caminho
antigo não estão em `LAYER_OF_TYPE` (`helpers/m12Materialize.ts`, `helpers/m12Core.ts`).

`/help` devolve o texto de ajuda. Esse texto ainda descreve a ordem antiga. Vale a ordem da seção 3.

## Smoke (procedimento)

O dono do módulo, fora do agente. O comando é o de `testing/smoke/smokeCli.ts` (`parseSmokeArgs`):
`<módulo> <repositório> --write`. O repositório é um diretório que tem `l1`.

1. Materializar: `@@agentMaterializeL1 {"scope":"<m>"}`. O relatório diz `SMOKE_PENDING` ou `SMOKE_STALE`.
2. Smoke, a partir de `l2`, com `<base>` na raiz do `mls-base`:
   `TSX_TSCONFIG_PATH=<base>/test/tsconfig.runtime.json <base>/node_modules/.bin/tsx --import <base>/test/register-hooks.mjs --import <base>/test/setup-l2.ts agentMaterializeL1/testing/smoke/smokeCli.ts <m> <repositório> --write`
   Diferença de propósito, uma a uma, na mesma linha: `--accept "<caso>" --reason "<porquê, 20 caracteres ou mais>"` e `--by <nome>`. Texto da entrada com o nome de um campo `timestamp` ou `date` do L4 do módulo vai com uma data válida (`smokePlan.ts`).
   Não há aceitar todas. O que não for nomeado continua a bloquear. Uma entrada por diferença em `smokeAccepted.json`.
3. Só o relatório: `@@agentMaterializeL1 {"report":true,"scope":"<m>"}`. Lê os recibos que existem e não gera. Aí o relatório pode ser `complete`.
