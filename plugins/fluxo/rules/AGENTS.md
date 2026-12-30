# Fluxo orquestrado (Antigravity + Claude Code)

Este plugin compartilha as mesmas skills, templates e personas (`architect`, `developer`, `reviewer`) entre **Claude Code** e **Antigravity**.

## Quando ativar
Sempre que o repositório atual tiver `.claude/fluxo.json`, siga o fluxo descrito na skill `orquestrar` (`skills/orquestrar/SKILL.md`), respeitando a configuração do projeto (`branchPrincipal`, `pastaDemandas`, `kanban`, `pastaHandoff`, `regras`, `apps`, `pastaReleases`, `reviewerComandos`).

## Papel da sessão (equivalente ao `session-start.mjs`)
Ao iniciar uma tarefa de desenvolvimento em um repositório com `.claude/fluxo.json`, verifique a branch atual (`git branch --show-current`):
- **`feat/NNN-slug`, `docs/NNN-slug` ou `fix/NNN-slug`:** você é a **sessão da demanda** (`fix/` = correção com `bug.md`; `feat/`/`docs/` = funcionalidade ou funcionalidade pequena). Conduza as etapas a partir do status atual no `us.md`/`bug.md` e no kanban.
- **Qualquer outra branch:** você é a **sessão de coordenação**. Classifique o pedido (funcionalidade, funcionalidade pequena ou correção/trivial), confirme com o usuário, reserve o `NNN`, crie a branch/worktree e delegue a demanda.

## Limites por papel (equivalente ao `guard-agent.mjs`)
Como os hooks `PreToolUse` do Claude Code não executam no Antigravity, respeite estes limites por convenção ao delegar para subagentes:
- **`architect`:** escreve apenas em `<pastaDemandas>/` (e scratchpad). Não altera código, não faz push, merge nem rebase.
- **`developer`:** não faz push, merge na branch principal, rebase, `git reset --hard`, `git clean`, nem abre/faz merge de PR. Não altera `<pastaHandoff>/`.
- **`reviewer`:** somente leitura (não edita arquivos nem altera estado do Git). Só roda testes/builds de leitura e comandos listados em `reviewerComandos`.
- **Reuso seletivo:** reutilize o `architect` (`send_message`) entre `US → Spec → Tasks` da mesma demanda; reutilize o `developer` em ajustes curtos/rodada 1 enquanto o contexto estiver leve; use um `reviewer` novo por rodada.

## Recursos da máquina
Vários agentes rodam ao mesmo tempo. Siga a seção "Recursos da máquina" do `AGENTS.md` ou do `CLAUDE.md` do projeto. Se ela não existir, leia `skills/recursos/politica.md`, neste plugin, e siga-a antes de instalar dependências, subir serviços ou rodar build e testes. Em resumo:
- não duplique `node_modules`: pnpm com o store global; `npm install`/`npm ci` num worktree só com o ok do usuário;
- uma instância de cada servidor, watcher e banco por máquina; dados isolados por banco ou schema;
- não sobrescreva `NODE_OPTIONS`; validações leves em vez de `build` completo; .NET com `-m:2`;
- encerre pelo PID, antes de concluir, todo processo que você iniciou.

## Mapeamento rápido de ferramentas
Onde as skills mencionam ferramentas do Claude Code, use o equivalente no Antigravity:
- `AskUserQuestion` → `ask_question`
- `Agent` / `Task` → `invoke_subagent`
- `SendMessage` → `send_message`
