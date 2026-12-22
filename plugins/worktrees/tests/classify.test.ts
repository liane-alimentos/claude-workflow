import { expect, test } from 'claude-code/testing'

import { DAY, HOUR, classify, isBulk, splitChanges } from '../hooks/classify'
import type { Wt } from '../types'

const NOW = 100 * DAY
const z = (...l: string[]) => l.map(x => `${x}\0`).join('')
const TEMPOS = 'docs/demandas/183-conclusao/tempos.md'

function wt(over: Partial<Wt> = {}): Wt {
  const facts = {
    path: 'C:/r/.claude/worktrees/a', repo: 'C:/r', repoName: 'r', name: 'a', branch: 'feat/a',
    dirty: 0, flowFiles: [], nested: [], lostCommits: 0, pr: { number: 1, state: 'MERGED' }, isInBase: false,
    base: 'main', lastSessionMs: NOW - HOUR, lastCommitMs: NOW - DAY, sizeMb: 1,
    session: { id: 'local_1', title: 's', isArchived: true, lastActivityMs: NOW - HOUR },
    cliSessionMs: null, createdMs: null, ...over,
  }
  return { ...facts, ...classify(facts, NOW) }
}

test('sessão arquivada não deixa a worktree em uso', async () => {
  expect(wt().status).toBe('concluida')
  const aberta = { id: 'local_1', title: 's', isArchived: false, lastActivityMs: NOW - HOUR }
  expect(wt({ session: aberta }).status).toBe('em-uso')
  expect(wt({ session: null }).status).toBe('em-uso')
})

test('arquivada com trabalho continua protegida', async () => {
  expect(wt({ dirty: 1 }).isRemovable).toBe(false)
  expect(wt({ lostCommits: 4 }).status).toBe('nao-enviado')
  expect(wt({ pr: { number: 2, state: 'OPEN' } }).isRemovable).toBe(false)
})

test('tempos.md do fluxo libera só com aviso e fora do lote', async () => {
  const w = wt({ flowFiles: [TEMPOS] })
  expect(w.isRemovable).toBe(true)
  expect(w.reason.includes('tempos.md')).toBe(true)
  expect(isBulk(w)).toBe(false)
  expect(isBulk(wt())).toBe(true)
})

test('worktree com outra dentro não é removível', async () => {
  const w = wt({ nested: ['b'] })
  expect(w.status).toBe('contem')
  expect(w.isRemovable).toBe(false)
})

test('separa fim de linha, registro do fluxo e trabalho', async () => {
  const c = splitChanges(
    z(' M so-crlf.py', ' M com conteudo.py', `?? ${TEMPOS}`, '?? novo.ts', ' D apagado.ts', '?? docs/tempos.md'),
    z('1\t1\tcom conteudo.py', '0\t3\tapagado.ts'),
  )
  expect(c.eol).toEqual(['so-crlf.py'])
  expect(c.flow).toEqual([TEMPOS])
  expect(c.work).toEqual(['com conteudo.py', 'novo.ts', 'apagado.ts', 'docs/tempos.md'])
})

test('sem o numstat, modificação conta como trabalho', async () => {
  expect(splitChanges(z(' M a.py'), null).work).toEqual(['a.py'])
})
