// Hook tempos: grava o tempos.md da demanda a partir dos eventos da sessão, sem passar pelo modelo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const HOOK = join(ROOT, 'plugins', 'fluxo', 'hooks', 'tempos.mjs');

let sandbox;

function git(cwd, ...args) {
  execFileSync('git', args, { cwd, stdio: 'ignore' });
}

function makeRepo(name, branch, { fluxo = '{ "pastaDemandas": "docs/demandas" }' } = {}) {
  const path = join(sandbox, name);
  mkdirSync(path, { recursive: true });
  git(path, 'init', '-q');
  git(path, 'symbolic-ref', 'HEAD', `refs/heads/${branch}`);
  if (fluxo !== null) {
    mkdirSync(join(path, '.claude'), { recursive: true });
    writeFileSync(join(path, '.claude', 'fluxo.json'), fluxo);
  }
  return path;
}

function run(input) {
  const result = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: '' },
  });
  assert.equal(result.status, 0);
  assert.equal(result.stdout, '');
  return result;
}

function linhas(arquivo) {
  return readFileSync(arquivo, 'utf8').trim().split('\n');
}

before(() => {
  sandbox = realpathSync(mkdtempSync(join(tmpdir(), 'fluxo-tempos-')));
});

after(() => {
  rmSync(sandbox, { recursive: true, force: true });
});

test('grava início, fim, mensagem do usuário e fim do turno na pasta da demanda', () => {
  const repo = makeRepo('a', 'feat/051-credencial-mockup');
  run({ hook_event_name: 'UserPromptSubmit', cwd: repo, prompt: 'segue' });
  run({ hook_event_name: 'PreToolUse', cwd: repo, tool_name: 'Agent', tool_input: { subagent_type: 'fluxo:developer', description: 'Implementar | a 051\nagora', prompt: 'x' } });
  run({ hook_event_name: 'SubagentStop', cwd: repo, agent_type: 'fluxo:developer' });
  run({ hook_event_name: 'PreToolUse', cwd: repo, tool_name: 'SendMessage', tool_input: { to: 'fluxo:architect', message: 'resposta' } });
  run({ hook_event_name: 'Stop', cwd: repo });
  const arquivo = join(repo, 'docs', 'demandas', '051-credencial-mockup', 'tempos.md');
  const l = linhas(arquivo);
  assert.equal(l[0], '| Quando | Evento | Quem |');
  assert.equal(l.length, 7);
  assert.match(l[2], /^\| \d{4}-\d{2}-\d{2} \d{2}:\d{2} \| mensagem do usuário \| usuário \|$/);
  assert.match(l[3], /\| início: Implementar \/ a 051 agora \| developer \|$/);
  assert.match(l[4], /\| fim \| developer \|$/);
  assert.match(l[5], /\| retomada \| architect \|$/);
  assert.match(l[6], /\| fim do turno da sessão \| sessão \|$/);
});

test('acrescenta ao arquivo que já existe, sem repetir o cabeçalho', () => {
  const repo = makeRepo('b', 'fix/045-total-pedido', { fluxo: '{}' });
  const pasta = join(repo, 'docs', 'development', '045-total-pedido');
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'tempos.md'), '| Quando | Evento | Quem |\n|---|---|---|\n| 2026-12-01 10:00 | antigo | sessão |\n');
  run({ hook_event_name: 'Stop', cwd: repo });
  const l = linhas(join(pasta, 'tempos.md'));
  assert.equal(l.length, 4);
  assert.equal(l.filter(x => x.startsWith('| Quando')).length, 1);
});

test('não grava fora de uma demanda, sem fluxo.json nem para ferramentas de subagente', () => {
  const coord = makeRepo('c', 'main');
  run({ hook_event_name: 'Stop', cwd: coord });
  assert.equal(existsSync(join(coord, 'docs')), false);

  const semFluxo = makeRepo('d', 'feat/010-x', { fluxo: null });
  run({ hook_event_name: 'Stop', cwd: semFluxo });
  assert.equal(existsSync(join(semFluxo, 'docs')), false);

  const repo = makeRepo('e', 'feat/020-y');
  run({ hook_event_name: 'PreToolUse', cwd: repo, agent_type: 'fluxo:developer', tool_name: 'Agent', tool_input: {} });
  run({ hook_event_name: 'PreToolUse', cwd: repo, tool_name: 'Bash', tool_input: { command: 'ls' } });
  assert.equal(existsSync(join(repo, 'docs')), false);
});

test('entrada inválida ou pasta inexistente terminam sem erro', () => {
  const r = spawnSync(process.execPath, [HOOK], { input: 'não é json', encoding: 'utf8' });
  assert.equal(r.status, 0);
  run({ hook_event_name: 'Stop', cwd: join(sandbox, 'nao-existe') });
});
