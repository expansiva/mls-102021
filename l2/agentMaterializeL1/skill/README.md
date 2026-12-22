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
| o `.ts` ao lado de cada def de porta, tabela, domínio, endpoint e da montagem | texto emitido por código | o runtime; as rotas e os casos de uso importam o que precisam |
| o `.ts` do adaptador e o corpo do caso de uso e da rota | cabeça por código, corpo pelo modelo, juntados por código | a montagem, as rotas, o runtime |
| `l1/<m>/layer_1_external/assembly.ts` | raiz de composição | o runtime; `usecaseDts` exige o arquivo antes das rotas |
| `l1/<m>/pipeline/agentMaterializeL1/<camada>/<unidade>.json` | recibo da unidade | este agente (reuso) e o hash do smoke |
| `l1/<m>/pipeline/agentMaterializeL1/report.json` | `partial` ou `complete` | quem roda o procedimento; `{"report":true}` só reescreve este arquivo |
| `l1/<m>/pipeline/agentMaterializeL1/registration.json` | como o registro no `l5` terminou | o finalize |
| `l5/project.json` (a parte de backend do módulo) | controllers, tabelas, montagem | o runtime |
| `smoke.json` | o smoke, escrito fora do agente | o finalize, para `complete` |

## 2. Conceitos

- **Def e o `.ts` ao lado** — um def, um `.ts` com o mesmo nome. Existe o `.ts`, não refaz: porta, tabela,
  domínio, endpoint e montagem ficam (`kept`, ou `STALE, kept` quando o texto que o def emitiria agora é
  outro). Caso de uso e função de adaptador com arquivo no disco também ficam, e a linha diz que o def mudou.
  **Não é** apagar o arquivo. Quem reescreve o texto de código é `refresh` (só quando o texto difere; não
  combina com `target` nem com `force`). Quem pede o modelo de novo é `force`, ou o nome em `only` /
  `onlyUnits`. O `.ts` sai em três casos: o `target` aponta um def que não existe mais e os bytes ainda são
  os do recibo (`helpers/m12Orphans.ts`; arquivo editado à mão fica, `ORPHAN_EDITED`); a compilação de um
  arquivo novo falha (`helpers/m12Materialize.ts`, `writeAndProve`); o join troca o corpo e grava de novo.
  Quem escreve o def é o `agentDefsL1`. Quem lê o `.ts` é o runtime e o passo seguinte deste agente.
- **Onda e ordem** — `helpers/m12Core.ts` (`M12_LAYERS`, `buildM12PlannedSteps`). Com domínio de etapa e
  portas, o domínio vai primeiro (as portas importam os tipos). Adaptadores (`l1adapters06`) e casos de uso
  (`usecases08`) partilham o mesmo antecessor e correm juntos. Endpoints vêm depois dos adaptadores. Seeds
  vêm depois dos endpoints e **não** seguram as rotas. `usecaseDts` e `routes10` esperam os casos de uso e
  os endpoints. `register70` e `finalize80` fecham, e um `dry` não os agenda. **Não é** a ordem antiga do
  texto de ajuda.
- **Código × corpo do modelo** — código, sem modelo: portas, tabelas, domínio de etapa, endpoints, montagem,
  declarações (`.d.ts`), registro e relatório. Modelo: uma chamada por função de adaptador (tdm/mdm), por
  caso de uso, por rota e por tabela de seed. O código escreve o cabeçalho, os tipos e a junção; o modelo
  escreve o corpo. A cabeça do caso de uso é do código (`hexagonal/steps/usecases08/agentM12HexUsecases.ts`).
- **Recibo e reuso** — o recibo é o JSON da unidade na pasta da camada. Função de adaptador: refaz só sem
  corpo aceito, com o recorte do def mudado, ou nomeada no comando (`hexagonal/emitters/adapterMaterialize.ts`,
  `reuseDecision`). Caso de uso: arquivo presente e sem `force` nem nome em `onlyUnits` fica, mesmo com
  `defHash` diferente. Mesma entrada não chama o modelo. **Não é** o `report.json`.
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
- **Registro no `l5`** — `register70` chama `hexagonal/steps/endpoints07/registerHexagonal.ts`. Um endpoint
  é controller, uma tabela é tabela, a montagem é a raiz de composição. Só uma rodada do módulo inteiro
  registra (`scope` vazio ou igual ao módulo, sem `target`). Página que importa arquivo que não existe
  segura o módulo inteiro. Quem lê o `l5/project.json` é o runtime.
- **`L1_OLD_FORM`** — recusa quando o módulo não tem def de montagem nem def da forma nova, e o pedido não
  traz `target` (`agentMaterializeL1.ts`, `planModules`). Se todos os módulos do pedido estão assim, a
  rodada devolve a recusa e não abre passo. Com `target`, não recusa por essa regra.
- **Smoke, `report.json`, `partial` × `complete`** — o relatório é `complete` só quando não há unidade
  aberta (lacuna declarada não abre), não falta recibo, não há def fora do plano e o smoke está ok.
  Sem `smoke.json` válido: `partial` e `SMOKE_PENDING`. Hash dos recibos e dos contratos diferente do que
  o smoke correu: `SMOKE_STALE`. Caso que bloqueia: `SMOKE_BLOCKED` (5xx ou 501, exceção, saída fora do
  tipo, diferença contra o último smoke limpo, zero rotas executadas quando havia rota planejada). Recusa
  sozinha e chegada (`arrival`) não bloqueiam. **`tsc` 0 não prova que as rotas saíram:** o relatório pode
  dizer gerado com `COMPILE_UNAVAILABLE_L1`, e o smoke é que conta as rotas executadas.

## 3. Passos

| passo | o que decide | código ou modelo |
|---|---|---|
| `ports05` (`hexagonal/steps/ports05`) | grava o `.ts` da porta e, com `refresh`, o da tabela, só se falta ou se o texto mudou | código |
| `domain10` (`hexagonal/steps/domain10` e `steps/domain10`) | entidade, erros e tabela de etapa; depois as unidades de domínio já selecionadas | código |
| `l1adapters06` (`hexagonal/steps/l1adapters06`) | tabela por código; cada função tdm/mdm; junta o `.ts` | código + **modelo** por função |
| `usecases08` (`hexagonal/steps/usecases08`) | um caso de uso por chamada; arquivo que existe fica | código junta; **modelo** escreve o corpo |
| `endpoints07` (`hexagonal/steps/endpoints07`) | montagem e um `.ts` por endpoint; def que não fecha para sem gravar | código |
| `seeds11` (`hexagonal/steps/seeds11`) | linhas que faltam em `seeds.ts`; MDM por código | código + **modelo** por tabela |
| `usecaseDts` (agente em `hexagonal/steps/usecases08`) | o `.d.ts` dos casos de uso, depois da montagem e antes da rota | código |
| `routes10` (`hexagonal/steps/routes10`) | uma rota por chamada, junta na página; caso de uso ausente vira rota declarada e não gerada | código junta; **modelo** escreve o corpo |
| `register70` (`steps/register70`) | registra o módulo no `l5`, ou diz que a página importa arquivo ausente | código |
| `finalize80` (`steps/finalize80`) | escreve o `report.json`; com `target` de def ausente, tira o órfão | código |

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
- `{"scope":"<m>"}` — o módulo. Um prefixo mais fundo seleciona unidades e não registra.
- `{"target":"<caminho do .defs.ts ou do .ts>"}` — uma unidade. Não é `force` para unidade de modelo que
  já tem arquivo e recibo. `{"force":true}` refaz do zero e cobre arquivo que este agente não escreveu.
- `{"target":"…","asserted":true}` — recibo sem `inputParts`: o operador afirma que o def e o L4 não
  mudaram; segue keep/repair. Recusado com `force` ou sem `target`.
- `{"stamp":true,"scope":"<m>"}` — grava `inputParts` nos recibos que ainda batem. `"dry":true` só conta.
- `{"report":true,"scope":"<m>"}` — só reescreve o relatório. Não gera.
- `{"scope":"<m>","dry":true}` — lista e não grava. Com `refresh`, cada arquivo de código é `kept` ou
  `would redo: the def moved`.
- `{"scope":"<m>","refresh":true}` — reescreve porta, tabela, montagem e endpoint quando o texto difere.
  `only` é lista separada por vírgula: nome que termina em `Adapter` refaz o adaptador; os outros nomes
  reabrem entidade derivada ou caso de uso. Sem adaptador em `only`, a fase de adaptador recusa.
- `{"scope":"<m>","onlyUnits":["<caso>","<página>.<função>"]}` — reabre só esses na primeira onda.
- `{"only":"<Entidade>Adapter.<função>"}` — uma função de adaptador. `maxCost` (teto em USD, omissão 5),
  `calls` (omissão 3 por função; 0 não chama), `lost` (a resposta dessa função não será lida; a chamada
  continua contada).

`/help` devolve o texto de ajuda. Esse texto ainda descreve a ordem antiga. Vale a ordem da seção 3.

## Smoke (procedimento)

O dono do módulo, fora do agente. O comando é o de `testing/smoke/smokeCli.ts` (`parseSmokeArgs`):
`<módulo> <repositório> --write`. O repositório é um diretório que tem `l1`.

1. Materializar: `@@agentMaterializeL1 {"scope":"<m>"}`. O relatório diz `SMOKE_PENDING` ou `SMOKE_STALE`.
2. Smoke, a partir de `l2`, com `<base>` na raiz do `mls-base`:
   `TSX_TSCONFIG_PATH=<base>/test/tsconfig.runtime.json <base>/node_modules/.bin/tsx --import <base>/test/register-hooks.mjs --import <base>/test/setup-l2.ts agentMaterializeL1/testing/smoke/smokeCli.ts <m> <repositório> --write`
   Diferença de propósito, uma a uma, na mesma linha: `--accept "<caso>" --reason "<porquê, 20 caracteres ou mais>"` e `--by <nome>`. Não há aceitar todas. O que não for nomeado continua a bloquear. Uma entrada por diferença em `smokeAccepted.json`.
3. Só o relatório: `@@agentMaterializeL1 {"report":true,"scope":"<m>"}`. Lê os recibos que existem e não gera. Aí o relatório pode ser `complete`.
