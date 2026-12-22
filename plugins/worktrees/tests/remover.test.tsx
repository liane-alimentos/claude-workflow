import { expect, mock, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const REPO = 'C:/projetos/liane/app'
const WT = `${REPO}/.claude/worktrees/a`
const TEMPOS = 'docs/demandas/183-conclusao/tempos.md'
const PANE = {
  plugin: 'worktrees',
  component: 'Pane',
  requestId: 'worktrees',
  surface: 'desktop',
  props: { title: 'Worktrees', isFocused: false, bodyColumns: 90, placement: 'dock', scroll: { offset: 0, bodyRows: 40 }, view: {} },
} as const
const p = (s: string) => s.replace(/\\/g, '/').replace(/\/$/, '')

/** Um repositório com a worktree `a`, já na main; `git.status` muda durante o teste. */
function mundo(on: On, status: string) {
  const git = { status, inner: '', removals: [] as string[] }
  on('env.get', (_, e) => ({ value: e.name === 'USERPROFILE' ? 'C:/u' : undefined }))
  on('process.run', (_, e) => {
    const a = e.argv.join(' ')
    let stdout = ''
    let exitCode = 0
    if (a.includes('worktree list')) stdout = `worktree ${REPO}\nHEAD 1\nbranch refs/heads/main\n\nworktree ${WT}\nHEAD 2\nbranch refs/heads/feat/a\n${git.inner}`
    else if (a.includes('git status')) stdout = git.status
    else if (a.includes('symbolic-ref')) stdout = 'origin/main'
    else if (a.includes('git log')) stdout = '1'
    else if (a.includes('worktree remove')) git.removals.push(a)
    else if (a.startsWith('gh')) stdout = '[]'
    else if (a.includes('du.exe')) stdout = '5'
    return { value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('fs.exists', () => ({ value: true }))
  on('fs.stat', () => ({ value: { kind: 'dir', size: 0, mtimeMs: 1, isLink: false } }))
  on('fs.list', (_, e) => ({
    value: p(e.path) === 'C:/projetos/liane' ? [{ name: 'app', kind: 'dir', size: 0, mtimeMs: 0, isLink: false }] : [],
  }))
  on('store.get', () => ({ value: undefined }))
  on('store.set', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'worktrees' } }))
  on('ui.status', () => ({ value: undefined }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  return git
}

async function remover($: any, clock: any, depois: () => void) {
  await $.session.start({ cwd: REPO, surface: 'desktop', isInteractive: true })
  await clock.advance(5000)
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: `rm:${WT}` })
  const tree = JSON.stringify(await ui.drawn())
  depois()
  await ui.press({ key: `yes:${WT}` })
  await clock.advance(1000)
  const fim = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return { tree, fim }
}

test('worktree limpa sai sem --force', async ($, on) => {
  const clock = mock.clock(on)
  const git = mundo(on, '')
  await remover($, clock, () => {})
  expect(git.removals).toEqual([`git worktree remove ${WT}`])
})

test('com tempos.md avisa e só então usa --force', async ($, on) => {
  const clock = mock.clock(on)
  const git = mundo(on, `?? ${TEMPOS}\0`)
  const { tree } = await remover($, clock, () => {})
  expect(tree).toContain('apaga tempos.md')
  expect(git.removals).toEqual([`git worktree remove --force ${WT}`])
})

test('trabalho surgido depois da varredura barra a remoção', async ($, on) => {
  const clock = mock.clock(on)
  const git = mundo(on, '')
  const { fim } = await remover($, clock, () => { git.status = '?? novo.ts\0' })
  expect(git.removals).toEqual([])
  expect(fim).toContain('sem commit desde a varredura')
})

test('worktree criada dentro dela barra a remoção', async ($, on) => {
  const clock = mock.clock(on)
  const git = mundo(on, '')
  await remover($, clock, () => { git.inner = `\nworktree ${WT}/.claude/worktrees/b\nHEAD 3\n` })
  expect(git.removals).toEqual([])
})
