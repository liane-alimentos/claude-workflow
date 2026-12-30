# NNN-slug — Tasks

Pequenas, ordenadas, uma por commit quando possível. Cada task cita a seção da Spec e como será verificada.

**Testes primeiro, por parte:** cada task entrega uma parte do comportamento. Se a parte tem regra de negócio (cálculo, validação, permissão, persistência, contrato), o teste dela é escrito antes, dentro da task, e falha; depois vem o código até ele passar, num commit só. Tela que só mostra dados não ganha teste de comportamento: no máximo a estrutura da página e o CSS, e o resto se confere na tela. Não separe "escrever todos os testes" de "implementar tudo".

O Developer marca ☑ na coluna Status no mesmo commit da task.

| # | Task | Spec | Verificação | Status |
|---|---|---|---|---|
| 1 | <parte do comportamento> (CA-1, CA-2) | §Mudanças por camada › Backend | teste novo falha antes e passa depois (<comando de teste>) | ☐ |
| 2 | <parte do comportamento> (CA-3…) | §Mudanças por camada › Frontend | idem | ☐ |
| 3 | Fechamento: suíte inteira, lint e checagem de tipos | — | tudo passa | ☐ |
