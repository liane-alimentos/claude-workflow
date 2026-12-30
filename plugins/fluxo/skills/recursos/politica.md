<!-- fluxo:recursos:inicio -->
## Recursos da máquina: worktrees e agentes em paralelo
Vários agentes trabalham ao mesmo tempo nesta máquina (Windows + WSL2), cada um no seu worktree. Estas regras evitam que ela trave e valem para todo agente e subagente. O bloco é gerado pelo `/fluxo:recursos`: não o edite; exceções do projeto ficam fora dele e prevalecem.

- **Dependências:** não duplique `node_modules`.
  - Com `pnpm-lock.yaml`, use `pnpm install --frozen-lockfile --prefer-offline`: os pacotes vêm do store global por hard link.
  - Sem pnpm, **não rode `npm install`, `npm ci` nem `yarn install` num worktree sem confirmar com o usuário**. Se `package.json` e lockfile forem idênticos aos do checkout principal, proponha reaproveitar o `node_modules` dele por link (passos no `/fluxo:recursos`). Se algum mudou, não reaproveite: peça o ok para instalar.
  - Nunca instale, atualize nem apague pacotes através de um `node_modules` ligado: isso altera o do checkout principal.
- **Uma instância de cada serviço por máquina:** não suba outro `next dev`, `vite`, watcher, PostgreSQL, Redis ou mock dentro do worktree.
  - Antes, veja o que já está no ar (`docker ps`, portas em uso) e use essa instância, pela rede Docker compartilhada ou pela porta dela.
  - Para isolar dados, use outro banco ou schema na mesma instância, nunca outro contêiner.
  - Só quando for indispensável ver no ar o código do worktree, suba um único servidor, em porta explícita, e encerre-o logo depois da conferência.
- **Memória e CPU:** respeite o `NODE_OPTIONS` do ambiente. Não o sobrescreva nem aumente o `--max-old-space-size`; se faltar memória, reduza o escopo ou o paralelismo e avise.
  - Valide sob demanda e uma coisa por vez: `tsc --noEmit`, testes filtrados e lint só dos arquivos alterados. Testes sem modo watch e com poucos workers (ex.: `--maxWorkers=2`).
  - `build` completo só quando a tarefa exigir ou a CI não cobrir, e nunca dois ao mesmo tempo.
  - .NET: `dotnet build -m:2 -nodeReuse:false` e `dotnet test -m:2 -nodeReuse:false`.
- **Processos:** anote o PID do que você iniciar em segundo plano (servidor, watcher, script Node ou Python) e **encerre tudo antes de concluir a tarefa**, também quando ela falhar. Encerre só o que você iniciou, pelo PID; nunca por nome (`taskkill /IM node.exe`, `pkill node`), porque derruba os outros agentes. Órfãos: `/fluxo:recursos`.
<!-- fluxo:recursos:fim -->
