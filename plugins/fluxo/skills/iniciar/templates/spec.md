# NNN-slug — Spec

## Critérios de aceite atendidos
Lista dos CA-N do `us.md` que esta spec cobre (e, se houver, os que não cobre).

## Abordagem
Solução técnica em poucos parágrafos. Respeitar as regras do projeto (arquivos de `regras` do `.claude/fluxo.json`).

## Mudanças por camada
### <Camada ou app> (`<pasta>`)
(Uma seção por camada ou app do projeto; remover as que não se aplicam.)

## Contratos
Endpoints, DTOs, modelos de dados, eventos. Cada item cita o CA que atende.

## Riscos e decisões
- …

## Implantação
O que a publicação precisa saber, para a nota de implantação: apps afetadas; migration (sim/não, quais); compatível com a versão anterior das outras apps (sim/não, e quem sai antes); variáveis de ambiente novas ou alteradas (só os nomes); outros (labels, cron, Keycloak, infra); passos antes e depois do deploy; como voltar. "Nenhuma ação além do deploy" quando for o caso.

## Estratégia de verificação
Como cada CA é provado: teste automatizado para regra de negócio (cálculo, validação, permissão, persistência, contrato); conferência na tela para o que é só exibição. Tela ganha no máximo um teste de estrutura da página e a checagem de CSS.
