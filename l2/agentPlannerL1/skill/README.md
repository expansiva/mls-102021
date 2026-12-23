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

**`steps/answer20` (em construção; nenhum passo o chama ainda).** É o caminho dos arquivos do plano no L4, em que o modelo responde a cada ação. Por enquanto existe só o pacote que o modelo vai receber (`steps/answer20/package.ts`), montado por código:

| seção do pacote | o que leva |
|---|---|
| `module`, `journeys`, `ontology`, `rules`, `access`, `workflows`, `integration` | os `.defs.ts` inteiros da raiz do módulo, de `ontology/` e de `journeys/`; `improve.defs.ts`, `pool`, `pipeline` e `tobe` ficam fora |
| `platform` | por entidade, frase e assinatura de cada capacidade declarada; o que se filtra e se ordena numa tabela; só o nome do que o módulo não declara |
| `screens` | `label`, `description`, `actors` e `shows` das telas do `tobe_frontend.json` que têm ação a responder |
| `actions` | as ações das telas, mais as sem tela que o código tira da integração (chegadas, eventos) e dos processos (tarefas que não são de pessoa nem de espera) |

## 4. O que não faz

- Não escreve def nem `.ts`. Isso é do agentDefsL1 e do agentMaterializeL1.
- Não publica no `l5`.
- Não é a entrada do `/rebuild` nem do `/stage`.
