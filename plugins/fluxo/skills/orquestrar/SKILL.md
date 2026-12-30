---
name: orquestrar
description: Manual da sessão principal no fluxo orquestrado de demandas (sessão de coordenação que abre uma sessão por demanda; Arquiteto → Developer → Reviewer, com aprovação do usuário a cada etapa). Usar ao abrir uma sessão para continuar o desenvolvimento, escolher a próxima demanda, iniciar, retomar ou conduzir uma demanda em um repositório que tenha .claude/fluxo.json, ou quando o usuário pedir para delegar, especificar, implementar ou revisar uma demanda pelo fluxo.
---

# Fluxo de trabalho orquestrado

Como os subagentes do plugin `fluxo` entregam uma demanda: da ideia ao PR. Um **escopo** por vez, com aprovação explícita do usuário antes de qualquer implementação.

Há dois tipos de sessão principal: a **sessão de coordenação**, que cuida do backlog e abre uma sessão por demanda, e a **sessão da demanda**, que conduz uma demanda pelas etapas. Veja "Sessão de coordenação" abaixo para saber qual você é.

## Configuração do projeto
Leia `.claude/fluxo.json` na raiz do repositório antes de tudo. Campos (todos opcionais):

| Campo | Padrão | Uso |
|---|---|---|
| `branchPrincipal` | `main` | Branch base das demandas; a guarda impede commit e merge nela |
| `pastaDemandas` | `docs/development` | Onde ficam `NNN-slug/{us,spec,tasks}.md`; único lugar onde o Arquiteto escreve |
| `kanban` | `<pastaDemandas>/readme.md` | Fonte única de status e backlog |
| `templates` | `<pastaDemandas>/_template` | Modelos de `us`, `spec`, `tasks` e `flow-evaluation` |
| `pastaHandoff` | `docs/handoff` | Handoffs de sessão, somente leitura depois de escritos |
| `pastaWorktrees` | `../worktrees` | Onde criar o worktree de cada demanda |
| `regras` | `AGENT.md`, `CLAUDE.md` | Arquivos de regras que todo agente lê |
| `pastaReleases` | `docs/releases` | Notas de implantação pendentes (`pendentes/`) e uma pasta por publicação, com o runbook; veja `/fluxo:publicar` |
| `apps` | inferido das tags | Apps publicadas por tag, `{ "api": "apps/api", "web": "apps/web" }`: o nome é o prefixo da tag `<app>-vX.Y.Z` |
| `reviewerComandos` | nenhum | Programas e subcomandos extras que o Reviewer pode rodar para build e testes, ex.: `{ "dotnet": ["build", "test"], "pytest": ["*"], "npx": ["vitest"] }`. `"*"` libera qualquer argumento; em `npx`, a lista é de ferramentas locais, sempre com `--no-install`. Shells, `git`, `gh`, `node`, `npm` e comandos de escrita não entram |

Sem o arquivo, o repositório ainda não está no fluxo: ofereça `/fluxo:iniciar`.

As regras próprias do projeto (comandos de teste, armadilhas, restrições como "migrations uma por vez") ficam nos arquivos de `regras` e **prevalecem** sobre este manual onde forem mais específicas.

## Tipos de demanda
Há três caminhos. O tipo é decidido antes de abrir a sessão da demanda.

| Tipo | Quando | Artefatos | Aprovações do usuário | Branch |
|---|---|---|---|---|
| **Funcionalidade** | Comportamento novo ou mudança de regra de negócio | `us.md`, `spec.md`, `tasks.md` | US, Spec e Tasks | `feat/NNN-slug` (ou `docs/NNN-slug`) |
| **Funcionalidade pequena** | Mudança simples e localizada (texto, marca, layout, configuração, um campo, um ajuste de tela) | `us.md` com a seção "Solução", e `tasks.md` | Uma, das Tasks | `feat/NNN-slug` (ou `docs/NNN-slug`) |
| **Correção** | O sistema não faz o que já foi especificado ou documentado (bug) | `bug.md` | O diagnóstico; nenhuma, se trivial | `fix/NNN-slug` |

**Triagem.** A sessão de coordenação classifica o pedido e confirma com o usuário em uma linha, por exemplo: "Isto é uma correção (trivial), certo?" ou "Isto é uma funcionalidade pequena, certo?". Na dúvida entre correção e funcionalidade, a classificação é funcionalidade.

**Funcionalidade pequena.** Poucos arquivos, sem mudar contrato, schema, migração, permissão ou segurança, e sem regra de negócio nova que precise de discussão. O Arquiteto pode derrubar a triagem: se a investigação mostrar que não cabe no critério, ele encerra com `PEQUENA: não` e o motivo, e a demanda segue o caminho completo na mesma pasta (o `us.md` já escrito vale como a US, e a etapa seguinte é a Spec).

**Demanda grande.** Se o pedido parecer exigir mais de 15 tasks ou várias apps com entregas independentes, a coordenação propõe dividi-lo em demandas menores antes de abrir a sessão.

**Correção trivial.** Causa conhecida ou evidente, correção em poucos arquivos, sem mudar contrato, schema, migração, permissão ou segurança, e sem regra de negócio nova. A coordenação propõe, o usuário confirma, e o Arquiteto pode derrubar: se o diagnóstico não sustentar a triagem, ele encerra com `TRIVIAL: não` e o motivo, e a correção passa a ter a aprovação do diagnóstico.

**Reclassificação.** Se o Arquiteto concluir que não é bug (o sistema faz o que foi especificado e o pedido muda a regra), ele encerra com `PERGUNTA:` recomendando tratar como funcionalidade. Com o ok do usuário, a demanda segue o caminho completo na mesma pasta, com a US escrita a partir do `bug.md`, e a sessão renomeia a branch para `feat/NNN-slug` (`git branch -m`) antes do primeiro push.

## Sessão de coordenação
**Qual sessão você é.** O hook `SessionStart` do plugin já informa isso no início da sessão, pela branch. Você é a **sessão da demanda** quando a branch atual é a de uma demanda (`feat/NNN-slug`, `docs/NNN-slug` ou `fix/NNN-slug`) ou quando a sessão foi aberta pelo brief de uma sessão de coordenação (que nomeia a demanda, a branch e a pasta do worktree). Um pedido do usuário como "vamos fazer a 001" numa sessão que não está na branch da demanda não faz dela a sessão da demanda. Nos outros casos (checkout principal, worktree automático do app, como `claude/<nome>`, ou um pedido como "continuar o desenvolvimento" ou "próxima demanda"), você é a **sessão de coordenação**.

**O que a coordenação faz:**
1. Lê o kanban, o handoff mais recente e as sessões de demanda já abertas, e conversa com o usuário sobre qual demanda começar ou retomar. Decisões e dúvidas de escopo que já aparecem aqui são resolvidas com o usuário antes de abrir a sessão, incluindo o **tipo** da demanda (funcionalidade ou correção, e se a correção é trivial; veja "Tipos de demanda").
2. Faz a preparação (etapa 0): reserva o próximo `NNN`, cria a branch (`feat/`, `docs/` ou `fix/`, conforme o tipo) a partir de `origin/<branchPrincipal>` e o worktree em `<pastaWorktrees>/NNN-slug`. O `NNN` é reservado aqui, para que duas sessões em paralelo não escolham o mesmo número.
3. Abre uma **sessão filha** na pasta do worktree, uma por demanda, com um brief que basta para começar sem esta conversa:
   - demanda `NNN-slug`, branch e pasta do worktree;
   - o tipo (funcionalidade, funcionalidade pequena, correção ou correção trivial), confirmado pelo usuário;
   - o pedido do usuário com as palavras dele, e as decisões já tomadas (numa correção, os passos para reproduzir e o comportamento esperado que o usuário informou);
   - a etapa de onde começar (a US numa funcionalidade, `pequena` numa funcionalidade pequena, o `bug` numa correção) e a instrução de seguir `/fluxo:orquestrar` como sessão da demanda.
4. **Encerra.** Aberta a sessão filha, a coordenação diz ao usuário que a demanda segue lá e que esta sessão pode ser fechada. Ela não acompanha as sessões filhas nem resume os turnos delas: cada resumo relê o contexto inteiro da coordenação. Se uma filha mandar mensagem, responde em poucas linhas. Para a próxima demanda, o usuário abre uma coordenação nova (ou esta, se ainda for o mesmo dia).

**O que a coordenação não faz:** não aciona `fluxo:architect`, `fluxo:developer` nem `fluxo:reviewer` e não responde às perguntas da demanda pelo usuário. As aprovações de US, Spec, Tasks e diagnóstico acontecem na sessão da demanda, com o usuário.

**Paralelismo:** uma demanda por sessão filha. A coordenação só abre outra demanda ao mesmo tempo se o usuário pedir, respeitando as restrições dos arquivos de `regras` (por exemplo, "migrations uma demanda por vez").

**Depois do merge:** o status `concluída` e o `flow-evaluation.md` são gravados pela sessão da demanda. Se ela já tiver sido encerrada, a coordenação grava, numa branch própria e com PR.

**A demanda vai sempre para uma sessão filha.** Isso vale mesmo quando o usuário diz "aqui", "agora" ou "neste repositório": essas palavras indicam o repositório ou o momento, não esta sessão. Não reaproveite a branch nem o worktree de outra sessão para conduzir a demanda aqui; a sessão filha abre na pasta do worktree da demanda.

**Exceções:** a coordenação só passa a ser a sessão da demanda quando o usuário pede explicitamente para não abrir sessão filha (por exemplo, "faça nesta sessão" ou "sem sub-sessão") ou quando não há como abrir outra sessão (no CLI, por exemplo). Ela avisa o usuário em uma linha e segue a partir da etapa 0, no worktree da demanda. **Na dúvida, pergunte** antes de começar, oferecendo abrir a sessão filha como primeira opção.

## Papéis

| Papel | Modelo | Responsabilidade | Não faz |
|---|---|---|---|
| **Usuário** | — | Define a demanda, confirma o tipo, aprova US, Spec e Tasks (só as Tasks numa funcionalidade pequena, ou o diagnóstico da correção), decide escalações e faz o merge | — |
| **Sessão de coordenação** | O escolhido pelo usuário | Conversa sobre o backlog, reserva o `NNN`, cria a branch e o worktree e abre uma sessão filha por demanda | Não aciona os subagentes do fluxo nem conduz as etapas |
| **Sessão principal** (da demanda) | O escolhido pelo usuário | Cria a branch e o worktree (quando a coordenação não criou), delega, leva aprovações e perguntas ao usuário, conta as rodadas, grava os registros do fluxo (handoff, status `em-implementação`, `em-review` e `concluída`, e `flow-evaluation.md`), faz o push e abre o PR | Não escreve código, testes, US, Spec nem Tasks; não lê código nem diff (veja "Sessão leve") |
| **`Plan`** (opcional) | O padrão do agente | Explora código, docs e handoff e entrega um plano | Não altera estado |
| **`fluxo:architect`** | `opus`; `sonnet` na funcionalidade pequena e na correção | Escreve `us.md`, `spec.md` e `tasks.md`, uma etapa por vez (numa funcionalidade pequena, `us.md` e `tasks.md` juntos), ou o `bug.md` de uma correção, e faz commit | Não altera código; não faz push, merge nem rebase |
| **`fluxo:developer`** | `sonnet` | Implementa as tasks, com o teste antes onde há regra de negócio; reutilizado em ajustes curtos, novo em rodadas pesadas | Não decide dúvida de requisito; não altera teste só para fazê-lo passar; não faz push nem merge |
| **`fluxo:reviewer`** | `opus`; `sonnet` na funcionalidade pequena e na correção | Julga a implementação contra os CA-N, verifica que os testes nasceram da spec e procura defeitos no código (erro engolido, estado, segurança, contrato, teste fraco). É a única revisão | Não edita arquivos nem altera o estado do Git |

**Modelo por tipo.** O modelo do agente vem do arquivo dele; a sessão o troca no acionamento, com o parâmetro `model` do Agent. Numa funcionalidade pequena e numa correção, acione o `architect` e o `reviewer` com `model: "sonnet"`. Na funcionalidade completa, use o padrão (`opus`). O `developer` é sempre `sonnet`.

A guarda do plugin (`hooks/guard-agent.mjs`, ligada em `PreToolUse`) identifica o agente pelo `agent_type` e nega o que o papel não pode fazer. Na sessão principal e nos demais agentes, ela não interfere.

## Etapas

```text
Usuário pede a demanda → sessão cria a branch e o worktree
→ Arquiteto: US → usuário aprova → Arquiteto: Spec → usuário aprova → Arquiteto: Tasks → usuário aprova
→ Developer implementa e faz commit
→ Reviewer → reprovado: volta ao Developer (no máximo 3 rodadas; depois, escala ao usuário)
→ aprovado: a sessão grava os registros do fluxo, faz o push e abre o PR → o merge é do usuário
```

Numa **funcionalidade pequena**, as três etapas de especificação se reduzem a uma:

```text
Coordenação classifica e o usuário confirma → branch feat/NNN-slug e worktree
→ Arquiteto: us.md (com a Solução) e tasks.md juntos → usuário aprova as Tasks (salvo PEQUENA: não, que volta ao caminho completo)
→ Implementação, revisão, rodadas e entrega iguais às da funcionalidade
```

Numa **correção**, as etapas 1 e 2 se reduzem a uma:

```text
Coordenação classifica e o usuário confirma → branch fix/NNN-slug e worktree
→ Arquiteto: bug.md (reprodução, causa raiz, correção, CA-N, tasks)
   → normal: usuário aprova o diagnóstico
   → trivial: segue sem parar (salvo TRIVIAL: não, que volta ao caso normal)
→ Developer: teste que reproduz o bug (falha) → correção (passa)
→ Revisão, rodadas e entrega iguais às da funcionalidade
```

### 0. Preparação
Quando a demanda veio de uma sessão de coordenação, a branch e o worktree já existem: a sessão confere a pasta e a branch do brief e segue para a etapa 1. Caso contrário, a sessão escolhe o próximo `NNN` no kanban (maior + 1, nunca reutilizado), faz `git fetch`, cria a branch a partir de `origin/<branchPrincipal>` e o worktree em `<pastaWorktrees>/NNN-slug`, e **trabalha no worktree**. Os subagentes trabalham na pasta da sessão, então não use `isolation: worktree` no Agent: esse campo cria outro worktree a partir da branch padrão. Se a sessão não estiver no worktree, informe a pasta a cada subagente e confira que ele a usa.

**Planejamento (opcional):** se a demanda pedir exploração antes da US, acione o agente `Plan`. Ele só lê e entrega escopo, impacto, abordagem, riscos e perguntas.

### 1. Especificação
A sessão aciona o `fluxo:architect` com o pedido do usuário, a demanda (`NNN-slug`) e a etapa (`us`, `spec` ou `tasks`). Ele escreve só essa etapa a partir dos templates, atualiza o status no `us.md` e no kanban, faz commit e encerra.

Formato: `us.md` = história e critérios de aceite numerados (CA-N); `spec.md` = solução técnica, citando os CA que atende; `tasks.md` = passos pequenos e ordenados, cada um citando a seção da spec e como será verificado. Os documentos são curtos: o Arquiteto segue os limites de tamanho do agente, e cada linha a mais é lida por todos os agentes seguintes.

**Funcionalidade pequena:** a etapa é `pequena`, uma só. O Arquiteto escreve o `us.md` (com `Tipo: pequena` e a seção "Solução": abordagem, implantação e verificação) e o `tasks.md`, grava o status `tasks-em-revisão`, faz commit e encerra. Não há `spec.md`.

**Correção:** a etapa é `bug`, uma só. O Arquiteto investiga o código, escreve o `bug.md` inteiro (relato, como reproduzir, esperado × atual, causa raiz, correção proposta, CA-N e a tabela de tasks), grava o status `diagnóstico-em-revisão`, faz commit e encerra. Não há `us.md`, `spec.md` nem `tasks.md`.

### 2. Aprovação
**As aprovações de US, Spec e Tasks (ou só das Tasks, numa funcionalidade pequena) são sempre do usuário, e nenhum subagente as dispensa.** Depois de cada etapa, a sessão apresenta um resumo e as perguntas ao usuário e **para**. A etapa seguinte só começa com aprovação explícita. Sem a aprovação das Tasks, o `fluxo:developer` não é acionado.

**Funcionalidade pequena:** há uma aprovação, a das Tasks, com o `us.md` junto. A sessão apresenta os CA-N, a Solução e as Tasks num resumo só. Com o ok, grava `tasks-aprovada` e segue para a implementação.

**Correção:** há uma aprovação, a do diagnóstico (`bug.md`). Com ela, a sessão grava `diagnóstico-aprovado` e segue para a implementação. Na correção **trivial** confirmada pelo usuário na triagem, a sessão não para: apresenta o resumo do diagnóstico, grava `diagnóstico-aprovado` citando a confirmação da triagem e aciona o `developer`. Ela para, como no caso normal, quando o Arquiteto encerra com `TRIVIAL: não` ou `PERGUNTA:`, ou quando o diagnóstico mostra algo fora do critério de trivial.

Subagentes não falam com o usuário. Quando o `architect` ou o `developer` encerra com `PERGUNTA:`, a sessão leva a pergunta ao usuário e retoma o **mesmo** agente (`SendMessage`) com a resposta, porque ele está no meio da etapa. Para o `architect`, prefira também retomar o mesmo agente entre `US → Spec → Tasks` da mesma demanda (evita reexplorar o código 3 vezes mantendo a análise em `opus`). A sessão não responde por conta própria nem inventa regra de negócio.

### 3. Implementação
Ao acionar o `fluxo:developer`, a sessão grava o status `em-implementação` no `us.md` e no kanban. O brief é curto: a pasta do worktree, a branch, a pasta da demanda e as tasks a fazer. O Developer lê os documentos; a sessão não os copia no brief. Ele confere a pasta e a branch e segue as tasks na ordem: em cada uma, escreve o teste, registra a falha, implementa e faz um commit com o teste, o código e o ☑ da task no `tasks.md`. Para acompanhar, use `git log --oneline` e a coluna Status; task commitada sem ☑ é falha do Developer e deve ser cobrada. Numa correção, o primeiro commit é o teste que reproduz o bug, e a falha registrada tem de ser a da causa raiz do `bug.md`.

### 4. Revisão inicial
**Antes de revisar, traga a branch principal.** A sessão faz `git fetch`; se a `origin/<branchPrincipal>` andou desde a criação da branch, aciona o `developer` para fazer o merge dela e resolver os conflitos. Assim a revisão não precisa ser refeita depois por causa do merge.

A sessão aciona o `fluxo:reviewer`, informando a pasta da demanda e a referência-base do diff (`origin/<branchPrincipal>`). Ele é a única revisão: confere os CA-N e procura defeitos no código. O `pr-review-toolkit` não é mais usado: os agentes dele herdam todas as ferramentas da sessão e começam cada chamada com ~60 mil tokens de contexto, contra ~15 mil de um agente do fluxo.

**A classificação é do Reviewer.** A sessão usa a lista dele como veio:
- **Bloqueante:** CA-N não atendido, CA-N de regra de negócio sem teste, teste alterado só para passar, teste falhando, defeito de segurança, perda ou corrupção de dado, erro engolido em silêncio, ou quebra de contrato.
- **Menor:** o resto (estilo, nome, comentário, refatoração sugerida, caso raro sem impacto na entrega).
- **Ruído:** falso positivo ou fora do escopo da demanda; é registrado e descartado.

A revisão é **reprovada** se houver ao menos um achado bloqueante. Na reprovação, os achados menores vão junto. Na aprovação, eles vão para o PR como pendências e não abrem rodada. A sessão não promove um achado menor a bloqueante por conta própria; se discordar da classificação, leva a dúvida ao usuário.

### 5. Rodadas de correção
Reprovado o trabalho, a sessão devolve a lista de achados de uma vez (bloqueantes e menores), com a pasta, a branch e o último commit revisado, e depois revisa a rodada. Cada ida e volta é uma rodada.

- **Reuso seletivo por contexto.** Retome o `developer` com `SendMessage` em ajustes pequenos ou na rodada 1 quando o contexto ainda estiver leve (ganha velocidade e reaproveita cache). Se a execução anterior acumulou logs/diffs grandes ou a partir de rodadas mais pesadas, abra um **`developer` novo** (na demanda 050 do credito-gov, um Developer retomado chegou a 700 mil tokens por chamada). O **`reviewer`** é sempre **novo** por rodada, para ler só o diff da rodada com olhar limpo.
- **A revisão da rodada é focada.** Um `reviewer` novo recebe a lista devolvida e a referência do último commit revisado, confere cada achado no diff da rodada (`git diff <último-revisado>..HEAD`) e roda só os testes afetados. Achado novo só conta se estiver no diff da rodada.
- **Suíte inteira só nas pontas.** O `developer` roda a suíte inteira ao fim da implementação, e o `reviewer` a roda na revisão inicial. Nas rodadas, os dois rodam só os testes afetados. A CI do PR cobre a suíte no fim.
- **A sessão conta e registra as rodadas**, porque os subagentes não sabem quantas já houve.
- **Limite de 3 rodadas.** Se a terceira terminar reprovada, a sessão escala ao usuário, com os achados em aberto, e não aciona o `developer` de novo sem a decisão dele.
- **Rodada só por bloqueante.** A sessão não abre rodada por conta própria para achado menor.

### 5a. Rodadas de tela
Depois da revisão, o usuário costuma conferir a tela no ar e pedir ajustes. Ajuste só visual (CSS, layout, texto, ícone, ordem de elementos, sem regra de negócio, sem API e sem dado novo) segue um caminho curto:
- A sessão aciona um `developer` novo com o pedido do usuário nas palavras dele (e as capturas, se houver). Ele implementa, roda os testes afetados, lint e checagem de tipos, e faz commit. **Sem Reviewer nessa rodada.**
- Decisão visual sem mockup (peso, cor, destaque, o que vem primeiro) vira pergunta ao usuário com duas opções antes de codificar, em vez de a sessão escolher.
- Ajuste que mexe em regra, dado, API ou permissão não é de tela: segue o caminho da seção 5, com Reviewer.
- Antes do PR, se houve rodadas de tela, um `reviewer` novo faz **uma** revisão de rodada sobre o diff acumulado desde o último commit revisado.

### 6. Entrega
Com o veredito `aprovado`, a sessão escreve, num commit próprio, o handoff (`<pastaHandoff>/SESSION-HANDOFF-AAAA-MM-DD-NNN.md`, a partir dos resultados entregues pelo `developer`) e a **nota de implantação** (`<pastaReleases>/pendentes/NNN-slug.md`, do template `nota-implantacao.md`, a partir da seção "Implantação" da Spec, da "Solução" do `us.md` numa funcionalidade pequena, ou do `bug.md`, e do diff), e grava o status `em-review` no `us.md` (ou no `bug.md`) e no kanban. Os campos do cabeçalho da nota (Apps, Mudança, Migration, Compatível com a versão anterior, Variáveis de ambiente) são conferidos no diff, não copiados da Spec às cegas. Demanda só de documentação, sem nada a publicar, não tem nota. Confere por `git diff` que só documentação mudou desde o commit aprovado. Depois, faz o push, abre o PR (descrição em pt-BR, gravada em arquivo UTF-8 e passada com `--body-file`: resumo, CA atendidos, testes, o que falta testar manualmente e a implantação resumida, com o link da nota) e reporta ao usuário o que foi feito, os riscos e as pendências. **O merge é do usuário.**

Depois do merge, a sessão reúne os dados e grava uma cópia preenchida de `flow-evaluation.md` na pasta da demanda, junto com o status `concluída`. O `developer` não a grava. A publicação (versão, tags, runbook) não é da demanda: várias demandas saem juntas pelo `/fluxo:publicar`, na sessão de coordenação.

## Sessão leve
A sessão da demanda é a parte mais cara do fluxo: ela começa com ~85 mil tokens (instruções, ferramentas, conectores) e relê o contexto inteiro a cada passo. Por isso ela coordena e conversa com o usuário, e o resto é de um agente ou automático.
- **Não leia código, diff nem saída longa de teste.** Para conferir o trabalho, use `git log --oneline`, `git diff --stat` e a coluna Status do `tasks.md`; os detalhes são do Reviewer. Leitura pontual só para responder a uma pergunta do usuário.
- **Brief curto:** pasta, branch, documentos da demanda, etapa ou rodada, e a lista de achados ou o pedido do usuário. O agente lê os documentos; não os copie.
- **Relatório curto:** peça aos agentes o formato de saída obrigatório deles, sem colar diffs nem saídas completas de teste.
- **Não fique conferindo o agente.** Agente em segundo plano avisa quando termina. Só verifique o estado dele se o usuário perguntar ou se não houver aviso depois de muito tempo (mais de 30 min sem nenhum commit).
- **Contexto longo:** depois da aprovação das Tasks e a cada 3 rodadas de tela, sugira ao usuário rodar `/compact` nesta sessão. Os registros do fluxo (`us.md`, `tasks.md`, kanban) guardam o estado; a sessão retoma a partir deles.

## Recursos da máquina
Várias demandas rodam ao mesmo tempo na mesma máquina. A política está na seção "Recursos da máquina" das regras do projeto; se ela não existir, ofereça `/fluxo:recursos`. Na condução da demanda:
- **Ao criar o worktree**, não instale dependências por reflexo. Com pnpm, a instalação usa o store global. Sem pnpm, pergunte ao usuário antes de instalar e siga o `/fluxo:recursos` para reaproveitar o `node_modules` quando `package.json` e lockfile não mudaram. Um link desses é removido antes do worktree.
- **Um agente pesado por vez** em cada demanda: não rode Developer e Reviewer em paralelo, nem a suíte na sessão enquanto um deles a roda.
- **Para conferir uma tela**, use o servidor que já está no ar. Se for indispensável ver o código do worktree, a sessão sobe um único servidor, em porta explícita, e o encerra depois da conferência.
- **Antes da entrega e ao parar**, confira que nada iniciado pela demanda ficou rodando (`/fluxo:recursos`, "Processos órfãos").

## Retomar uma demanda em outra sessão
Uma branch só pode estar em um worktree por vez. Quando a demanda passa de uma sessão para outra (as Tasks aprovadas numa sessão e a implementação noutra, por exemplo), a branch não pode ficar presa no worktree da sessão anterior.

- **Ao parar antes do fim:** a sessão da demanda que encerra o trabalho antes do PR (por exemplo, com as Tasks aprovadas e a implementação para depois) solta a branch. Ela confere que não há alteração pendente (`git status --porcelain` vazio e tudo commitado), roda `git switch --detach` no seu worktree e registra no kanban e no handoff onde a demanda parou e que a branch está livre.
- **Ao retomar:** a coordenação abre a sessão filha no worktree da demanda (`<pastaWorktrees>/NNN-slug`), se ele existir. Se a branch estiver presa noutro worktree, a coordenação só a solta se aquele worktree não tiver alteração pendente e se a sessão dele não estiver trabalhando; senão, pergunta ao usuário.

## Falha de um subagente
Falha é um agente que trava, encerra com erro ou entrega algo fora do formato obrigatório.

1. A sessão aciona o **mesmo** agente mais uma vez, com contexto limpo, a partir do que já foi commitado.
2. Se falhar de novo, a sessão escala ao usuário, que decide como seguir.

A sessão não assume o trabalho do agente por conta própria.

**Enquanto o agente roda:** a sessão espera o aviso de término, sem verificar periodicamente (veja "Sessão leve"). Se o agente estiver concluído sem relatório, a sessão lê só a última mensagem na transcrição.

## Regras
- **A sessão principal só orquestra:** delega, leva as aprovações ao usuário, faz o push e abre o PR, sem escrever código, testes, US, Spec nem Tasks. Exceção: os registros do fluxo (handoff, status e `flow-evaluation.md`).
- **Um escopo por vez**, salvo pedido explícito de paralelismo.
- **Relatório não é prova:** a sessão confere o resultado no histórico, nos testes e no diff antes de reportar ao usuário.
- **Guarda negou:** o agente não tenta contornar, e informa o bloqueio. A decisão é do usuário.
- Sem force-push e sem merge na branch principal pelos agentes.
- Tags de versão e GitHub Releases só pelo `/fluxo:publicar`, com o ok do usuário; a sessão da demanda não cria tag.
- **Testes automatizados são a fonte da verdade da regra de negócio:** desenhar os testes antes do desenvolvimento, a partir dos CA-N da spec; o `developer` implementa até passarem; o `reviewer` verifica que nasceram da spec. Tela que só mostra dados não ganha teste de comportamento: no máximo a estrutura da página e o CSS.
- Nunca colocar segredos, senhas, tokens ou dados pessoais em docs, commits ou PRs.
- Comentários de code review no PR (Copilot e outros): a sessão confere no código se procedem, propõe a resposta e só responde ou resolve no GitHub com o ok do usuário.

## Convenções
- Demanda: `NNN-slug`, com `NNN` sequencial de 3 dígitos (nunca reutilizado) e slug em kebab-case, sem acento.
- Branch: `feat/NNN-slug` (código), `docs/NNN-slug` (só documentação) ou `fix/NNN-slug` (correção).
- Worktree: `<pastaWorktrees>/NNN-slug` (um por demanda; remover após o merge).
- Status (ciclo de vida): `us-em-revisão` → `us-aprovada` → `spec-em-revisão` → `spec-aprovada` → `tasks-em-revisão` → `tasks-aprovada` → `em-implementação` → `em-review` → `concluída` (ou `cancelada`). O status do `us.md` e a linha do kanban sempre coincidem.
- Status da funcionalidade pequena: começa em `tasks-em-revisão` e segue o mesmo ciclo.
- Status da correção: `diagnóstico-em-revisão` → `diagnóstico-aprovado` → `em-implementação` → `em-review` → `concluída` (ou `cancelada`), no `bug.md` e no kanban.

## Requisitos de cada máquina
- **Plugins:** `fluxo@liane`, habilitado no `.claude/settings.json` do projeto; cada máquina instala uma vez. O `pr-review-toolkit` não é mais usado pelo fluxo e pode ser desligado no projeto.
- **Conectores:** cada conector ligado (e-mail, Drive, design, navegador) entra no contexto de toda sessão. Num repositório do fluxo, desligue os que o projeto não usa.
- **Node:** a guarda roda em Node. Sem ele, o hook falha sem bloquear.
- **Nova sessão:** agentes e hooks são lidos no início da sessão; depois de instalar ou atualizar o plugin, reinicie a sessão.

## Limites da guarda
- O Reviewer só define antes do comando as variáveis `DOTNET_ROOT`, `DOTNET_ROLL_FORWARD`, `DOTNET_NOLOGO`, `DOTNET_CLI_TELEMETRY_OPTOUT`, `CI`, `NO_COLOR` e `FORCE_COLOR`, com valor simples (caminho ou `$VAR`). As demais (como `PAGER`, `NODE_OPTIONS` e `GIT_*`) mudam o que roda e seguem negadas.
- Lê o texto do comando e nega o que foge da gramática simples que modela, mas não é uma análise completa de shell. Scripts e interpretadores (`node x.mjs`, `./x.sh`, `npm run`) não são inspecionados. Ela reduz erros; não é uma barreira de segurança completa.
- A restrição do `npx` do `reviewer` ("só o `tsc`") vale em parte por convenção.
- Pode negar comandos legítimos que não consegue analisar. O motivo vem na mensagem, e o agente reescreve o comando de forma simples.
- Vale só para os subagentes do fluxo. Sem proteção de branch no GitHub, nada no servidor impede um push direto.
