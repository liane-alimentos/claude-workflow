---
name: iniciar
description: Prepara um repositório para o fluxo orquestrado de demandas (cria .claude/fluxo.json, pasta de demandas com templates e kanban, e liga os plugins no .claude/settings.json) e revisa o ambiente (fins de linha, artefatos de build versionados, comandos de teste, reviewerComandos). Usar quando o usuário pedir para adotar o fluxo num repositório que ainda não tem .claude/fluxo.json, ou para revisar o ambiente ou atualizar os templates de um repositório que já está no fluxo.
---

# Iniciar o fluxo num repositório

Faça numa branch própria (`docs/fluxo-orquestrado`, a partir da branch principal atualizada), nunca direto na branch principal, e entregue por PR.

**Repositório que já está no fluxo** (tem `.claude/fluxo.json`): faça só o passo 9 (ambiente, com a política de recursos) e atualize os templates em `<pastaDemandas>/_template/` e o ciclo de status do kanban (passos 4 e 5), numa branch `docs/fluxo-ambiente`, com PR.

1. **Descubra o projeto antes de propor:** branch principal (`git symbolic-ref refs/remotes/origin/HEAD`), as tags de publicação (`git tag --list '*-v*'`: o prefixo de cada uma é uma app, que vai para `apps` com a pasta dela), onde já ficam docs de demanda e handoffs, arquivo de regras (`CLAUDE.md`, `AGENT.md`, `AGENTS.md`) e os comandos de teste e build de cada app. Se o repositório já tem um fluxo próprio, leia-o e mostre ao usuário o que muda.
2. **Proponha ao usuário** os valores de `.claude/fluxo.json` e o que entra nos arquivos de regras, e espere o ok.
3. **Crie `.claude/fluxo.json`** só com os campos que fogem do padrão (padrões no `/fluxo:orquestrar`). Exemplo:
   ```json
   {
     "branchPrincipal": "master",
     "pastaDemandas": "docs/demandas",
     "kanban": "docs/demandas/README.md",
     "pastaHandoff": "docs/handoff",
     "regras": ["CLAUDE.md"],
     "apps": { "api": "apps/api", "web": "apps/web" }
   }
   ```
4. **Copie os templates** de `templates/`, nesta skill, para `<pastaDemandas>/_template/` (`us`, `spec`, `tasks`, `bug`, `nota-implantacao`, `runbook-publicacao` e `flow-evaluation`), e crie `<pastaReleases>/pendentes/` com um `README.md` de uma frase (as notas de implantação esperam ali o `/fluxo:publicar`).
5. **Crie o kanban** com a seção de nomeação (branches `feat/`, `docs/` e `fix/`), os ciclos de status (funcionalidade, funcionalidade pequena, que começa em `tasks-em-revisão`, e correção) e a tabela `| NNN | Slug | Título | Status | Branch / PR |`. Demandas antigas que não seguem `NNN-slug` ficam como estão; cite-as numa seção "Antes do fluxo".
6. **Ligue os plugins** no `.claude/settings.json` do projeto, preservando o que já existe:
   ```json
   {
     "extraKnownMarketplaces": {
       "liane": { "source": { "source": "github", "repo": "liane-alimentos/claude-workflow" } }
     },
     "enabledPlugins": {
       "fluxo@liane": true
     }
   }
   ```
   O `pr-review-toolkit` não é mais usado pelo fluxo (o `fluxo:reviewer` faz a revisão de código). Num repositório que o tem ligado, proponha tirá-lo do `enabledPlugins`. Proponha também desligar no projeto os conectores que ele não usa: cada um entra no contexto de toda sessão.
7. **No arquivo de regras**, troque qualquer fluxo antigo por uma seção curta: "Fluxo de trabalho: plugin `fluxo` — siga `/fluxo:orquestrar`; configuração em `.claude/fluxo.json`". Mantenha (e, se preciso, reorganize sob "Regras do projeto para o fluxo") o que é próprio do projeto: comandos de teste e build, contornos conhecidos, armadilhas, restrições de paralelismo e de operação em servidor. Inclua a regra "testes primeiro, só onde há regra de negócio" (tela que só mostra dados: no máximo estrutura da página e CSS).
8. **Revise o ambiente** (passo 9) antes do PR.
9. **Ambiente.** Atritos de ambiente repetem em toda demanda e custam tempo de cada agente; resolva-os uma vez aqui. Confira e proponha ao usuário, com o que encontrou:
   - **Fins de linha:** sem `.gitattributes`, ou com um `pre-commit` que reescreve fins de linha, cada commit pode tocar milhares de arquivos. Proponha `* text=auto eol=lf` (com exceções como `*.ps1 text eol=crlf`, se o projeto precisar) e, se houver muitos arquivos com CRLF, uma renormalização (`git add --renormalize .`) num commit próprio.
   - **Artefatos de build versionados:** `*.tsbuildinfo`, `dist/`, `bin/`, `obj/`, `coverage/`, relatórios de teste. Proponha tirá-los do Git (`git rm --cached`) e incluí-los no `.gitignore`.
   - **Testes:** rode a suíte de cada app na branch principal. Testes que já falham ali vão para os arquivos de regras como conhecidos, com a demanda que vai corrigi-los, para que nenhum agente perca tempo com eles. Registre nas regras, por app, o comando da suíte inteira e o comando para rodar **só alguns testes** (um arquivo ou um filtro), que as rodadas de correção usam.
   - **SDKs e caminhos:** onde estão o `dotnet`, o `python`/`poetry`, o `pnpm` e afins, e as variáveis que o teste precisa (ex.: `DOTNET_ROOT`). Registre nas regras.
   - **`reviewerComandos`:** liste em `.claude/fluxo.json` os programas que o Reviewer precisa para build e testes, com os subcomandos (`{ "pnpm": ["test", "build"], "dotnet": ["build", "test"] }`). Use `["*"]` só para programas de teste sem subcomando (`{ "pytest": ["*"] }`) e `"npx": ["vitest"]` para ferramentas locais, que rodam sempre com `--no-install`. Não libere subcomandos que rodam qualquer programa (`pnpm exec`, `pnpm dlx`, `poetry run`, `uv run`): a guarda deixaria o Reviewer rodar o que vier depois. Shells, `git`, `gh`, `node`, `npm` e comandos de escrita não entram; scripts (`bash scripts/x.sh`, `powershell -File`) não são liberados: exponha-os como um script do gerenciador de pacotes ou deixe registrado que a sessão os roda.
   - **Serviços dos testes:** se a suíte precisa de Docker ou banco, registre a instância compartilhada, como subi-la e o que fazer quando estiver fora do ar; testes em paralelo de duas demandas usam essa mesma instância, cada uma com o seu banco ou schema.
   - **Recursos da máquina:** siga a skill `/fluxo:recursos` para gravar a política no `CLAUDE.md` e no `AGENTS.md` (idempotente: rodar de novo só atualiza o bloco) e fazer as conferências de pnpm, `NODE_OPTIONS` e serviços.
10. Commit, push e PR com descrição em pt-BR (`--body-file` em UTF-8). O merge é do usuário.
