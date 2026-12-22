import type { Wt } from '../types'

/** Sessão aberta com atividade há menos que isso: worktree em uso, nunca removível. */
export const ACTIVE_HOURS = 3
/** Sem PR e tudo enviado: só vira "parada" (removível) depois desse tempo. */
export const STALE_DAYS = 7
export const HOUR = 3600_000
export const DAY = 24 * HOUR

/** Registro de tempos que o hook do plugin fluxo grava sozinho na pasta da demanda. */
const FLOW_FILE = /(^|\/)\d{3}[a-z]?-[^/]+\/tempos\.md$/

export type Changes = {
  /** Trabalho de verdade: impede a remoção. */
  work: string[]
  /** Só o tempos.md do fluxo: pode sair, com aviso. */
  flow: string[]
  /** Só o fim de linha mudou: não há nada a perder. */
  eol: string[]
}

/**
 * Separa as alterações de uma worktree. `status` vem de
 * `git status --porcelain -z -uall --no-renames` e `numstat` de
 * `git diff HEAD --ignore-cr-at-eol --no-renames --numstat -z`, que omite o arquivo
 * em que só o fim de linha mudou. Sem numstat (null), tudo conta como conteúdo.
 */
export function splitChanges(status: string, numstat: string | null): Changes {
  const content =
    numstat === null ? null : new Set(numstat.split('\0').filter(Boolean).map(l => l.split('\t').slice(2).join('\t')))
  const out: Changes = { work: [], flow: [], eol: [] }
  for (const entry of status.split('\0').filter(Boolean)) {
    const code = entry.slice(0, 2)
    const path = entry.slice(3)
    const isModified = /^[ M]{2}$/.test(code)
    if (isModified && content && !content.has(path)) out.eol.push(path)
    else if ((isModified || code === '??') && FLOW_FILE.test(path)) out.flow.push(path)
    else out.work.push(path)
  }
  return out
}

export function ago(ms: number | null, now: number) {
  if (ms === null) return 'nunca'
  const d = now - ms
  if (d < HOUR) return `${Math.max(1, Math.round(d / 60_000))} min`
  if (d < DAY) return `${Math.round(d / HOUR)} h`
  return `${Math.round(d / DAY)} d`
}

type Verdict = Pick<Wt, 'status' | 'reason' | 'isRemovable'>
type Facts = Omit<Wt, 'status' | 'reason' | 'isRemovable'>

function verdict(w: Facts, now: number): Verdict {
  const last = Math.max(w.lastSessionMs ?? 0, w.lastCommitMs ?? 0)
  // Sessão arquivada já terminou, mesmo que a atividade dela seja recente.
  if (w.session?.isArchived !== true && w.lastSessionMs !== null && now - w.lastSessionMs < ACTIVE_HOURS * HOUR)
    return { status: 'em-uso', reason: `sessão ativa há ${ago(w.lastSessionMs, now)}`, isRemovable: false }
  if (w.dirty > 0)
    return { status: 'alteracoes', reason: `${w.dirty} arquivo(s) sem commit`, isRemovable: false }
  if (w.lostCommits > 0)
    return { status: 'nao-enviado', reason: `${w.lostCommits} commit(s) só nesta máquina`, isRemovable: false }
  if (w.pr?.state === 'MERGED')
    return { status: 'concluida', reason: `PR #${w.pr.number} merged`, isRemovable: true }
  if (w.pr?.state === 'CLOSED')
    return { status: 'pr-fechado', reason: `PR #${w.pr.number} fechado sem merge`, isRemovable: true }
  if (w.pr?.state === 'OPEN')
    return { status: 'pr-aberto', reason: `PR #${w.pr.number} aberto`, isRemovable: false }
  if (w.isInBase)
    return { status: 'concluida', reason: `tudo já está em ${w.base}`, isRemovable: true }
  if (now - last > STALE_DAYS * DAY)
    return { status: 'parada', reason: `tudo enviado, sem PR, parada há ${ago(last, now)}`, isRemovable: true }
  return { status: 'recente', reason: `sem PR, mexida há ${ago(last, now)}`, isRemovable: false }
}

export function classify(w: Facts, now: number): Verdict {
  const v = verdict(w, now)
  if (!v.isRemovable) return v
  // Apagar a pasta levaria junto as worktrees que moram dentro dela.
  if (w.nested.length > 0)
    return { status: 'contem', reason: `contém a worktree ${w.nested.join(', ')}`, isRemovable: false }
  if (w.flowFiles.length > 0) return { ...v, reason: `${v.reason}, só com registro do fluxo (tempos.md) sem commit` }
  return v
}

/** Entra no "Liberar" em lote: nada a perder, nem o registro do fluxo. */
export const isBulk = (w: Wt) => w.isRemovable && w.flowFiles.length === 0
