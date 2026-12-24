# agentNewReleaseL1 — explicação para quem não leu o código

Este agente é do caminho anterior. O `/rebuild` e o `/stage` do agentDefsL1 não leem o plano do agentPlannerL1. O New Release do caminho novo é o `/stage <m> newRelease` desse agente. As etapas dele leem do `pool/l1` só o `l4diff.json`. Nenhum código de produção lê esta pasta. Este agente não chama o agentDefsL1 nem o agentMaterializeL1: quem chama é a pessoa, na linha que o preparo imprime.

Com o gerador de hoje, o `/compare` sempre restaura o `_old`. Ele só segue quando o `report.json` tem `outcome` e `defsStatus` os dois em `complete` (`helpers/compare.ts`, `generatorGate`). O `report.json` que o `/publish` do agentDefsL1 grava não traz esses dois campos. Lido no código, sem rodar: a porta fecha, o módulo e o plano voltam e `_old` sai (`helpers/undo.ts`). `_old` fica só se essa restauração falha.

## 1. O que recebe e o que escreve

**Preparo** (`@@agentNewReleaseL1 <m>`), por código (`helpers/prepare.ts`):

| arquivo | o que é | quem lê depois |
|---|---|---|
| `l1/<m>_old/` | cópia de cada arquivo de `l1/<m>/`; os originais saem só depois de todas as cópias | o `/compare` |
| `l4/<m>/pool/l2/web/backend.json` e `effort.json` | cópia de criação: linha `done` ou `toUpdate` vira `toCreate` com `existing` vazio; `toRemove` nesses baldes fica | ninguém no `/run` de hoje: o agentDefsL1 não lê `backend` |
| `l1/<m>_old/pipeline/agentNewReleaseL1/saved/` | os dois originais e o `pipeline.json` do planner | o `/compare`, para devolver |
| `l1/<m>_old/pipeline/agentNewReleaseL1/prepared.json` | o que mudou de lugar | o `/compare` e o desfazer |
| `l4/<m>/pool/l1/web/postprocess.json` | o ajuste do plano antes da cópia | quem lê o fecho; o `/compare` não grava este arquivo |

O ajuste do plano (o "postprocess") corre antes de qualquer arquivo mudar de lugar: um caso de uso marcado `toRemove` que uma rota do contrato ainda chama volta a `done`, ou fica em `removed` quando o gerador o deriva. Se o plano falta ou não se lê, o preparo recusa e nada muda.

**`/compare`** lê o `report.json` do agentDefsL1. Com o relatório de hoje a porta não abre, então não chega a comparar os defs: restaura o módulo e o plano e apaga `_old` (`helpers/compare.ts`, `helpers/undo.ts`). A comparação dos `*.defs.ts` e o apagar de `_old` no sucesso só correm se `outcome` e `defsStatus` estiverem `complete`.

O `improve.defs.ts` da raiz do módulo é o caderno da camada, não um def: o `/compare` não o compara.

## 2. Conceitos

- **`igual`** — o def novo, sem o `doc` e sem o `status` do envelope, é o mesmo que o de `_old` (`helpers/compare.ts`). **Não é** “o texto do arquivo é idêntico”. O def, o `.ts` ao lado, o `.test.ts` do controller e o recibo dessa unidade voltam de `_old`, byte a byte. O código decide; o modelo não lê.
- **`mudou`** — o def existe nos dois lados e a estrutura difere. **Não é** uma unidade nova. O def novo fica e nenhum `.ts` fica com ele. Também vira `mudou` quando o def é `igual` mas o `.ts` de `_old` cita campo `removed` ou mudado de forma, ou quando o caminho está no balde `materialize` do esforço. O código marca.
- **`nova`** — o def existe só no `l1/<m>` novo. **Não é** um def que mudou. Nada volta de `_old` para ela. O código marca.
- **`removida`** — o def existe só em `_old`. **Não é** um `toRemove` do plano. Não volta, e o `.ts` dele também não. O código marca.

Arquivos de mais de uma unidade (`registration.json`, `report.json`, `materialization/`, seeds) só voltam quando todos os defs são `igual`; o motor de workflow, só quando há processo e todos os processos são `igual`.

`_old` volta inteiro quando o `/run` não está `complete` ou quando a comparação quebra: o módulo e o plano são restaurados e `_old` sai (`helpers/undo.ts`). `_old` fica se essa restauração falha, ou se apagar `_old` falha depois do módulo já final.

## 3. Passos

| passo | o que decide | código ou modelo |
|---|---|---|
| preparo (`helpers/prepare.ts`) | recusa se `l1/<m>_old` já tem arquivo ou se `l1/<m>` não tem; copia, apaga o original, reescreve o plano para criação | código |
| `/compare` (`helpers/compare.ts`) | sem `_old`, recusa `no prepared run`; o `report.json` de hoje não tem `outcome` nem `defsStatus` em `complete`, então restaura sempre; a classificação dos defs só corre com os dois `complete` | código |

O preparo termina apontando o `/run`, e não o `/stage`: a última linha útil é `@@agentDefsL1 <m> /run` e `@@agentNewReleaseL1 <m> /compare` (`helpers/prepare.ts`). Não há chamada de modelo.

## 4. O que não faz

- Não gera def nem `.ts`. O `/run` é do agentDefsL1; a pessoa envia o comando.
- Não materializa. No fim do `/compare` a mensagem cita o agentMaterializeL1; este agente não o chama.
- Não edita def no lugar, não tira retrato e não aceita `/units` nem `/check` (`helpers/report.ts` só aceita o módulo ou `/compare`).
