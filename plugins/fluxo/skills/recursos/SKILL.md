---
name: recursos
description: Aplica e confere num repositório a política de recursos da máquina (dependências compartilhadas entre worktrees, uma instância de cada serviço, teto de memória e concorrência, encerramento de processos), gravando o mesmo bloco no CLAUDE.md e no AGENTS.md, e lista ou encerra processos órfãos. Usar quando o usuário pedir para configurar ou atualizar essa política, quando a máquina estiver lenta com vários agentes, para limpar processos zumbis (node, python, dotnet), ou quando um worktree precisar de node_modules.
---

# Recursos da máquina

O texto da política está em [`politica.md`](politica.md), a fonte única. Os scripts ficam em `scripts/`, nesta skill; `<skill>` abaixo é a pasta dela. Eles rodam em Node, iguais no PowerShell, no Git Bash e no WSL2.

## Aplicar a política a um repositório
Trabalhe numa branch, nunca direto na principal, e entregue por PR.

```text
node "<skill>/scripts/aplicar-politica.mjs" --raiz <repositório>
node "<skill>/scripts/aplicar-politica.mjs" --raiz <repositório> --conferir
```

O script grava o bloco, entre os marcadores `fluxo:recursos`, no `CLAUDE.md` (Claude Code) e no `AGENTS.md` (Antigravity e outros agentes), e cria o arquivo que faltar. Rodar de novo troca o bloco no lugar, sem duplicar. Se o `CLAUDE.md` importa `@AGENTS.md`, o bloco fica só no `AGENTS.md`. `--conferir` não grava e termina com código 1 se houver algo desatualizado.

Depois, confira e proponha ao usuário, com o que encontrou:
- **pnpm:** projeto com `package-lock.json` ou `yarn.lock` é candidato a migrar (`pnpm import`), numa demanda própria: muda lockfile, CI e Dockerfile. O hard link só funciona com o store no mesmo volume do repositório, e o WSL2 tem um store separado do Windows.
- **`NODE_OPTIONS`:** procure `max-old-space-size` nos scripts do `package.json`, nos `.env.example` e na CI. Script que fixa um valor ignora o teto da máquina: proponha tirá-lo.
- **Serviços:** registre nas regras do projeto, fora do bloco, a instância compartilhada de cada serviço (contêiner, rede, porta) e como separar o banco ou schema por worktree. No Compose, isso é uma rede `external: true` e um projeto com nome fixo; com o nome padrão, cada worktree cria os seus contêineres.

## Reaproveitar o `node_modules` num worktree (projeto sem pnpm)
Só com o ok do usuário e só se `package.json` e lockfile da app forem idênticos aos do checkout principal. Confira os dois; qualquer diferença impede o link:

```text
git diff --no-index --quiet <principal>/<app>/package.json <worktree>/<app>/package.json
git diff --no-index --quiet <principal>/<app>/package-lock.json <worktree>/<app>/package-lock.json
```

O worktree não pode ter `node_modules` na app. Crie o link:
- Windows (PowerShell): `New-Item -ItemType Junction -Path <worktree>\<app>\node_modules -Target <principal>\<app>\node_modules`
- WSL2: `ln -s <principal>/<app>/node_modules <worktree>/<app>/node_modules`

Cuidados:
- O `.gitignore` precisa de `node_modules`, sem barra no fim: a forma `node_modules/` não cobre um link, e ele entraria no commit.
- Não ligue o `node_modules` do Windows num checkout do WSL2, nem o contrário: os binários nativos são diferentes.
- Se a demanda passar a mudar dependências, remova o link antes de instalar.
- **Antes de remover o worktree, remova o link**, e só ele: `cmd /c rmdir <worktree>\<app>\node_modules` (sem `/s`) ou `unlink <worktree>/<app>/node_modules`. Com o link lá, o `git worktree remove` deixa a pasta para trás, e apagá-la depois de forma recursiva pode levar o `node_modules` do checkout principal.

## Processos órfãos
```text
node "<skill>/scripts/limpar-processos.mjs" --raiz <worktree>
node "<skill>/scripts/limpar-processos.mjs" --raiz <worktree> --encerrar <pid,pid>
```

O primeiro comando só lista: PID, memória e comando dos processos Node, Python e .NET ligados ao worktree cujo pai já terminou. O segundo encerra os PIDs escolhidos, com os filhos, e recusa PID fora da lista.

- **Estar na lista é indício, não prova.** Um servidor compartilhado iniciado em segundo plano também aparece. O agente encerra por conta própria só o que ele mesmo iniciou; para o resto, mostre a lista ao usuário e espere o ok.
- No Windows, a ligação com o worktree vem da linha de comando: um processo iniciado só com caminho relativo não aparece. No WSL2, vale também a pasta de trabalho.
- Windows e WSL2 não enxergam os processos um do outro: rode em cada lado que foi usado.
- Servidores de build do .NET que sobraram: `dotnet build-server shutdown`, só com o ok do usuário, porque vale para a máquina toda.
