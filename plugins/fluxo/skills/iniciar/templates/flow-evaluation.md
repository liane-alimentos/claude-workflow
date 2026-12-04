# NNN-slug — Avaliação do fluxo

Preencher ao final da demanda, para decidir o que manter ou ajustar no fluxo com subagentes, inclusive os modelos. Copie este arquivo para a pasta da demanda.

- **Demanda:** NNN-slug
- **PR:**
- **Preenchido por / data:**

## Tempos
Do `tempos.md` da demanda, em minutos. "Agentes" é a soma dos intervalos entre início e fim de cada subagente; "Espera do usuário" é a soma dos intervalos entre a pergunta ou o resumo e a resposta ou aprovação.

| Fase | Agentes | Sessão | Espera do usuário | Total |
|---|---|---|---|---|
| Especificação (US, Spec, Tasks, ou `pequena`, ou `bug`) | | | | |
| Implementação | | | | |
| Revisão inicial | | | | |
| Rodadas de correção | | | | |
| Entrega (registros, push, PR) | | | | |
| Do PR ao merge | | | | |

**Total, do início ao merge:**
**O que mais pesou, e por quê:**

## Rodadas de correção
Rodadas entre Developer e Reviewer, contadas pela sessão principal. O limite é 3.

| Rodada | Veredito | Bloqueantes (origem) | Menores |
|---|---|---|---|
| 1 | | | |

**Total de rodadas:**
**Escalou ao usuário?** Sim ou não, e por quê.

## Defeitos encontrados
Um defeito por linha, antes do merge.

| Defeito | Origem (Reviewer, plugin ou usuário) | Severidade | Arquivo | Corrigido? |
|---|---|---|---|---|
| | | | | |

## Defeitos que passaram
Apareceram depois do merge, ou foram achados pelo usuário depois do veredito `aprovado`.

| Defeito | Onde apareceu | Quem deveria ter pego | Por que passou |
|---|---|---|---|
| | | | |

## Tokens por agente

| Agente | Modelo | Execuções | Tokens |
|---|---|---|---|
| `architect` | `opus` | | |
| `developer` | `sonnet` | | |
| `reviewer` | `opus` | | |
| `pr-review-toolkit:code-reviewer` | `opus` | | |
| `pr-review-toolkit:pr-test-analyzer` | Herda da sessão | | |
| `pr-review-toolkit:silent-failure-hunter` | Herda da sessão | | |
| Sessão principal | | | |

## Intervenções manuais
O que o usuário ou a sessão principal precisou fazer fora do fluxo.

| Intervenção | Motivo |
|---|---|
| | |

## Bloqueios da guarda

| Agente | Comando ou caminho | Correto? | Observação |
|---|---|---|---|
| | | | |

## Falhas de subagente

| Agente | O que aconteceu | Resolvido com contexto limpo? |
|---|---|---|
| | | |

## Decisão
- **Manter:**
- **Ajustar:**
- **Modelos:** manter Arquiteto `opus`, Developer `sonnet` e Reviewer `opus`, ou trocar? Por quê?
- **Plugin:** cada agente do plugin compensou o custo?
