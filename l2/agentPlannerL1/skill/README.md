# agentPlannerL1 — explicação para quem não leu o código

Este agente é do caminho anterior. O `/rebuild` e o `/stage` do agentDefsL1 não leem o plano daqui. O New Release do caminho novo é o `/stage <m> newRelease` desse agente. As etapas dele leem do `pool/l1` só o `l4diff.json`. Nenhum código de produção lê esta pasta.

## 1. O que recebe e o que escreve

**Lê**, por código: a mensagem mais antiga `l2→l1` em `l4/<m>/pool/l1` cujo artefato é `needs.json` (`helpers/p1Core.ts`); o `l4diff.json` da mesma pasta, se existir; o inventário do `l1/<m>` já gravado. Mensagem `implement` fica na caixa.

**Escreve:**

| arquivo | o que é | quem lê depois |
|---|---|---|
| `l4/<m>/pool/l2/web/backend.json` | o plano (endpoints, casos de uso, portas, tabelas, `changes[]`, `testSupport[]`) | o esforço do agentPlannerL2, que lê `pool/l2/<device>/backend.json` antes de montar o effort e recusa se o arquivo falta; a revisão do New Release do What, que lê o artefato `backend` em `pool/l2/web`; o agentNewReleaseL1, na cópia de criação. O agentDefsL1 do `/rebuild` e do `/stage` não lê |
| `l4/<m>/pool/l1/pipeline.json` | o rastro da rodada | este agente, na entrada seguinte |
| mensagem `l1→l2` com artefato `pool/l2/web/backend.json` | o aviso de que o plano saiu | o planner do L2 |

Depois de entregar o plano, **apaga** da caixa `pool/l1` as mensagens que leu na entrada, com um traço `processed` no `pipeline.json` antes de apagar; as repetidas ficam listadas em `supersededMessages` (`helpers/p1Core.ts`, `consumeP1Messages`). Não escreve nem apaga arquivo em `l1/<m>` nem em `l2/<m>`.

`/candidate` (sozinho ou com um caminho sem `..`) muda a raiz do módulo para `<m>/tobe/plan` ou para esse caminho (`helpers/p1Core.ts`, `applyP1CandidateRoot`). As escritas caem nessa raiz. Sem a flag, a raiz canônica fica.

## 2. Conceitos

- **Plano × def** — o plano é a lista do que criar, atualizar, manter ou tirar. **Não é** o def (`*.defs.ts`): quem escreve o def é o agentDefsL1. Quem escreve o plano é o `plan20`, por código. Quem lê o plano por código, fora daqui: o esforço do agentPlannerL2, a revisão do New Release do What e o agentNewReleaseL1 na cópia de criação. O modelo lê o rascunho só quando sobra item sem casar.
- **Inventário** — rotas, casos de uso, portas e tabelas que já estão no `l1/<m>` (`helpers/l1Inventory.ts`). **Não é** o `needs.json`. Sem l1, `present` é falso. O `entry10` grava no pipeline; o `plan20` lê. O modelo não lê o disco do l1.
- **`needs.json`** — o pedido do L2 em `pool/l1/web/needs.json`. **Não é** o plano nem o diff. O L2 escreve; este agente lê por código (`helpers/p1Core.ts`, `p1NeedsFile`). O modelo vê o recorte que o `plan20` monta, não o arquivo cru, e só na chamada do resto.
- **Estados** — `toCreate`: não há no inventário (`steps/plan20/contracts.ts`). `done`: o caso de uso do l1 cobre o pedido. `toRemove`: está no l1 e nenhuma página (nem a integração) pede. Há também `toUpdate`, quando o l1 existe e falta campo derivado. O código marca. O modelo não escolhe status quando a lista já fechou.

## 3. Passos

| passo | o que decide | código ou modelo |
|---|---|---|
| entrada (`agentPlannerL1.ts`) | aceita `@@agentPlannerL1 <m>` e o `/candidate`; recusa token, `..`, pipeline do l4 incompleto, caixa vazia ou só `implement` | código |
| `steps/entry10` | monta o inventário e grava o `pipeline.json` | código |
| `steps/plan20` | casa o pedido com o inventário e grava o `backend.json`; se sobra item sem casar, uma chamada | código; modelo só nesse resto |

`skills/architecture.md` entra no prompt dessa chamada (`steps/plan20/agentP1Plan.ts`).

**`steps/answer20` (quem o cria é o `agentPlannerL4 /l4files`).** É o caminho dos arquivos do plano no L4, em que o modelo responde a cada ação (`can`, `canIf` ou `cannot`). Está em `P1_STEP_IDS` e fora de `P1_FLOW_STEP_IDS`: o comando de hoje continua montando só `entry10` e `plan20`. O passo recebe `{ moduleName, l4Files: true, round, file, candidate }` (`candidate` é a raiz da versão: com ele tudo se lê e grava nela; sem ele, o módulo), com `planId` `answer20`, `answer20-2` ou `answer20-3`, e não usa a mensagem do pool nem o `pipeline.json`. Sem `l4Files: true`, recusa. É carregado só quando é despachado, para ficar fora do grafo estático do agente.

| arquivo | o que faz |
|---|---|
| `package.ts` | monta, por código, o texto que o modelo recebe |
| `integration.ts` | a seção `siblings` do pacote: o outro lado de cada chegada e de cada evento |
| `answer.ts` | a ferramenta `submitP1Answers` (com `offers` só na 1ª volta do zero) e a leitura da resposta; `kind` é posto pelo código, e um endereço de campo escrito com os recipientes do arquivo da ontologia (o `record` depois da entidade e cada `fields` seguido de um nome, em qualquer mistura), em `basis` ou `offers[].basis`, vira `ontology.<E>.<a>.<b>` |
| `prompt.md` | o que se pede ao modelo (`reasoning`, esforço alto) |
| `revise.md` | o que se acrescenta ao `prompt.md` na revisão |
| `run.ts` | uma volta: a chamada, as correções, a segunda pergunta do `cannot` e o que se entrega |
| `planFiles.ts` | o que a volta lê e o que grava |
| `agentP1Answer.ts` | põe o passo no despacho e carrega os outros no primeiro uso |

O que uma volta lê e grava:

- **Lê** o L4 do módulo; o registry e, de cada irmão, a integração e a ontologia (para a seção `siblings`); o plano das telas da volta, que o L2 grava em `pool/l2/frontend20/round-<n>.json`; na 2ª e na 3ª volta, as respostas de antes do próprio `pool/l1/answer20/round-<n-1>.json` e o arquivo que veio em `file`, relativo a `l4/<mod>/pool/`, com `changed`, `replies` e `removed`. Na revisão (1ª volta com `file`), o arquivo traz também `items` (o que mudou no L4), e as respostas de antes são as `operations` do `backend.json` da raiz, cada uma como `can`; do `tobe_backend.json` saem o que está em aberto (tarefa `failed` de `operation:<id>`) e o motivo de `remove` ainda pendente. Sem um dos arquivos da volta, sem `items` ou sem `removed` na revisão, é erro com o caminho.
- **Conferência:** `checkBackendPlan` do `mls-102035`, sobre as telas e o L4. O que ela recusa volta ao modelo como veio.
- **Grava** só em `l4/<mod>/pool/`: o rascunho e, por último, `pool/l1/answer20/round-<n>.json`, com o plano inteiro (`answers`, `tables`, `answered`, `unanswered`, `doubts`, `removed`, `warnings`), que diz que a volta acabou. Ele sai também quando sobra ação sem resposta ou a chamada falha de vez. Os quatro arquivos do plano no L4 e as tarefas quem grava é o fecho da conversa: o L1 não marca nada. `removed` leva o que saiu nesta volta, com o motivo do pedido (`<pageId>.<actionId>` ou `<pageId>`), senão o do `remove` pendente, senão uma frase fixa. `tables` são as entidades do L4 com `storage.target` `moduleDatabase`.

O que o pacote leva:

| seção do pacote | o que leva |
|---|---|
| `module`, `journeys`, `ontology`, `rules`, `access`, `workflows`, `integration` | os `.defs.ts` inteiros da raiz do módulo, de `ontology/` e de `journeys/`; `improve.defs.ts`, `pool`, `pipeline` e `tobe` ficam fora |
| `siblings` | o que está no outro módulo, por `checkIntegrationFit` do `mls-102035`. Por chegada de irmão do registry: quem publica, os campos que o evento leva (tipo e `derived`) e, por campo que a chegada precisa, `from`, situação (`ok`, `handled`, `staleSource`, `noSource`, `notMapped`) e `value` ou `published`. Por evento publicado que alguém recebe: os campos que cada um pede, e o que o evento não leva. Irmão sem L4 é dito; sem ninguém do outro lado, `(none)`. Nunca o L4 do outro. Chegada de módulo que não está no projeto sai com uma linha que o diz. O `report.json` do L1 não é lido: só o L4 decide |
| `platform` | o bloco `session`: o que o caso de uso sabe de quem está logado (a forma `SessionActor`, a mesma constante que o `portEmitter.ts` escreve no `Ports.ts`); por entidade, frase e assinatura de cada capacidade declarada; a assinatura é a da função que o L1 gera (etapas 1 e 2 do agentDefsL1, em memória, sem gravar). Se o módulo não passa nelas, fica a assinatura do catálogo e uma linha diz a causa. Função que o L4 não deixa tipar (`signature`, `mdmFk`) nunca sai com assinatura vazia: vai a do catálogo, se houver, senão só o nome e a frase; a marca de `mdmFk` fica, a de `signature` não. O que se filtra e se ordena numa tabela; só o nome do que o módulo não declara |
| `screens` | `label`, `explain` (o texto curto), `actors` e `shows` das telas do plano que têm ação a responder; o plano é dado por quem chama |
| `actions` | as ações das telas (cada passo citado vai com `title` e `description` lidos de `journeys/`, passo que o L4 não tem é erro; `detail` e `order` como vieram; `act` só na ação sem tela), mais as sem tela que o código tira da integração (chegadas, eventos) e dos processos (tarefas que não são de pessoa nem de espera, e funções sem `receives`). Ação `see` que chama uma lista (`locate.*`, `listByForeignKey`) ganha `unused`, por código, com o que a função gerada já aceita e a ação não pede: `filters` (colunas do `where` fora de `informs`), `order` (colunas do `orderBy`, menos as de campo `type: record`, que ordenariam pelo código interno e não pelo nome; no `filters` elas ficam) e `search` (a entidade tem busca por texto e a ação não a chama). Só campo guardado do registro (nunca `id`, calculado ou de dentro de `details`) que o acesso mostra a todos os atores da ação. Sem nada, ou sem função gerada, a chave não aparece. O prompt pede que o modelo olhe cada um ao propor `offers`. `unused` só vai na 1ª volta do zero |

Uma volta (`answer20`, `answer20-2`, `answer20-3`; quem conta é quem cria o passo):

- O que o L4 deixa em aberto: antes de responder a uma ação que grava, o prompt pede para procurar o que ninguém disse (valor sem limite, valor que deixa de valer depois de outra ação, registro tirado de uso enquanto está em uso), decidir pelo mais simples e deixar uma anotação em `notes`, sem pergunta. O que o L4 já diz, nas suposições inclusive, não está em aberto. `canIf` só diz o que a tela tem de mudar (`text`); o código grava o dono `screen`. O que o backend impõe vai em `does` ou `refuses`. `does` pode ficar vazio quando o passo e a capacidade já dizem tudo.
- O que uma leitura traz: `reads` tem toda entidade de que a resposta precisa: as de onde vem um valor calculado e aquelas cujos campos a leitura traz junto. Um registro apontado de que nada se usa não entra. Quando a tela mostra (`shows`) campo de um registro apontado, a ação de leitura o traz junto, mesmo que outra ação da tela leia a mesma entidade para outra coisa, e o diz em `does`. Os `shows` vão no pacote por tela (seção `screens`), e não por ação.
- O que o prompt pede da resposta: a transição recusa o registro fora dos estados de `from`, e a ação que grava num registro o recusa quando o L4 diz que aquele estado não admite mudança, mesmo que a tela só liste os do estado certo; a ação recusa o valor informado pela pessoa que passa de um limite que o L4 diz, no campo (`min`, `max`) ou numa regra, e, quando o L4 limita só de um lado, decide o outro e deixa uma anotação; a ação que busca, filtra ou ordena cita em `basis` a capacidade que faz isso.
- A 1ª sem `file` pergunta tudo (plano do zero). A 1ª com `file` é a **revisão**, e chega mesmo com `changed` vazio. Perguntam-se: o que veio em `changed` e o que não tem resposta (como novos); o que está em aberto e o que a mudança atinge, pela regra do `mls-102035` (`solution/plan/touched.ts`; nas ações sem tela, o `from`, que é a própria linha do L4, entra nos lugares como está). A resposta de uma ação de tela leva também os atores dela: o acesso mudado de outro ator não a atinge; ação sem ator conhecido (aviso, chegada, processo, ou de tela sem passo de jornada) é atingida por todo acesso ao que lê. Os dois últimos vão com a resposta anterior em `answered before` (o que está em aberto leva também `open`, o texto do `failed`); a chamada leva `items` em `what changed in the L4`, e o texto do sistema é o `prompt.md` seguido do `revise.md`. Resposta igual à anterior, sem contar `offers`, fica a anterior e não entra em `answered`. A que falha fica sem resposta (o fecho conserva a operação e a deixa em aberto). Sem nada a perguntar, não há chamada.
- Da 2ª em diante: o que veio em `changed` (como novo, sem a resposta anterior), o que estava em aberto (`cannot`, ou `canIf` de `screen`) e tem `reply` (vai com a resposta anterior), e o que ainda não tem resposta. As outras ficam como estão; a resposta de ação que saiu do plano sai.
- Oferta só na 1ª volta do zero, por código (nem na revisão nem da 2ª em diante, correções e segunda pergunta inclusive): o pacote vai sem `unused`, a ferramenta sem `offers`, e a resposta anterior (`previous`) e a recusada (`refused`) são reenviadas sem as ofertas. Oferta que venha mesmo assim é descartada na leitura, sem recusa e sem aviso. A ação respondida de novo fica sem oferta; a que não é perguntada mantém a que tinha. O `prompt.md` vai em todas as voltas.
- Resposta recusada (pela leitura ou pela conferência) volta sozinha, com o motivo e a resposta dada em JSON (sem resposta, só o motivo), até duas vezes. Depois fica sem resposta: a ação nova ou mudada perde a anterior e é perguntada de novo na volta seguinte; na réplica, a anterior permanece. As outras seguem. Cada item de `unanswered` leva a causa (`callFailed`, `noAnswer`, `repeated`, `refused`), os códigos da conferência (só em `refused`) e o detalhe em `reason`; o L1 não escreve a frase que a pessoa lê. O `trace` do passo que fecha a volta repete cada falha, porque o `pool/` some no fim.
- Oferta errada (incompleta, ou `basis` que não existe) também volta. Se depois das correções só a oferta estiver errada, ou a correção não voltar, cai a oferta errada, com aviso `P1_OFFER_DROPPED`, e a resposta fica.
- Cada `cannot` é perguntado de novo, sozinho, só com o lugar mais próximo que ele citou e a frase da plataforma. Iguais: vale. Diferentes: dúvida, e a resposta fica `cannot` com as duas razões.
- Uma chamada por vez, em passos filhos (`…-repair-N`, `…-recheck-N`, `…-transport-N`). O estado entre elas é `pool/l1/answer20-draft.json`. Chamada que não volta é tentada mais uma vez.

## 4. O que não faz

- Não escreve def nem `.ts`. Isso é do agentDefsL1 e do agentMaterializeL1.
- Não publica no `l5`.
- Não é a entrada do `/rebuild` nem do `/stage`.
