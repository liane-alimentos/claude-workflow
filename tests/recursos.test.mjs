// Política de recursos: gravação idempotente nos arquivos de regras e limpeza de processos órfãos.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FIM, INICIO, aplicarBloco, lerPolitica } from '../plugins/fluxo/skills/recursos/scripts/politica.mjs';
import { acharOrfaos } from '../plugins/fluxo/skills/recursos/scripts/limpar-processos.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = join(ROOT, 'plugins', 'fluxo');
const APLICAR = join(PLUGIN, 'skills', 'recursos', 'scripts', 'aplicar-politica.mjs');
const LIMPAR = join(PLUGIN, 'skills', 'recursos', 'scripts', 'limpar-processos.mjs');
const HOOK = join(PLUGIN, 'hooks', 'session-start.mjs');

let sandbox;
before(() => {
  sandbox = realpathSync.native(mkdtempSync(join(tmpdir(), 'fluxo-recursos-')));
});
after(() => rmSync(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }));

function repo(nome, arquivos = {}) {
  const pasta = join(sandbox, nome);
  mkdirSync(join(pasta, '.claude'), { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: pasta });
  for (const [arquivo, texto] of Object.entries(arquivos)) writeFileSync(join(pasta, arquivo), texto);
  return pasta;
}
const rodar = (script, ...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });
const ler = (pasta, nome) => readFileSync(join(pasta, nome), 'utf8');
const blocos = (texto) => texto.split(INICIO).length - 1;

test('grava nos dois arquivos, e rodar de novo não muda nada', () => {
  const r = repo('dois', { 'CLAUDE.md': '# Projeto\n\nRegra própria.\n', 'AGENTS.md': '# Agentes\n' });
  assert.equal(rodar(APLICAR, '--raiz', r, '--conferir').status, 1);
  assert.equal(blocos(ler(r, 'CLAUDE.md')), 0, '--conferir não grava');
  assert.equal(rodar(APLICAR, '--raiz', r).status, 0);
  const antes = [ler(r, 'CLAUDE.md'), ler(r, 'AGENTS.md')];
  assert.ok(antes[0].startsWith('# Projeto\n\nRegra própria.\n\n'));
  for (const texto of antes) assert.ok(blocos(texto) === 1 && texto.includes(lerPolitica()));
  assert.equal(rodar(APLICAR, '--raiz', r).status, 0);
  assert.deepEqual([ler(r, 'CLAUDE.md'), ler(r, 'AGENTS.md')], antes);
  assert.equal(rodar(APLICAR, '--raiz', r, '--conferir').status, 0);
});

test('cria os arquivos que faltam', () => {
  const r = repo('vazio');
  assert.equal(rodar(APLICAR, '--raiz', r).status, 0);
  assert.equal(blocos(ler(r, 'CLAUDE.md')), 1);
  assert.match(ler(r, 'AGENTS.md'), /CLAUDE\.md/);
});

test('CLAUDE.md que importa o AGENTS.md não repete o bloco', () => {
  const r = repo('importa', { 'CLAUDE.md': `@AGENTS.md\n\n${lerPolitica()}\n`, 'AGENTS.md': '# A\n' });
  assert.equal(rodar(APLICAR, '--raiz', r).status, 0);
  assert.equal(blocos(ler(r, 'CLAUDE.md')), 0);
  assert.equal(blocos(ler(r, 'AGENTS.md')), 1);
});

test('marcador quebrado: não altera nenhum arquivo', () => {
  const r = repo('quebrado', { 'CLAUDE.md': '# P\n', 'AGENTS.md': `${INICIO}\ntexto do usuário\n` });
  const saida = rodar(APLICAR, '--raiz', r);
  assert.equal(saida.status, 2);
  assert.match(saida.stderr, /AGENTS\.md/);
  assert.equal(ler(r, 'CLAUDE.md'), '# P\n');
});

test('atualiza o bloco no lugar, junta duplicados e preserva CRLF e o texto em volta', () => {
  const velho = `${INICIO}\r\nvelho\r\n${FIM}\r\n`;
  const final = aplicarBloco(`\uFEFF# P\r\n${velho}meio\r\n${velho}fim\r\n`, 'a\nb');
  assert.equal(final, '\uFEFF# P\r\na\r\nb\r\nmeio\r\nfim\r\n');
  assert.equal(aplicarBloco('x', `${INICIO}\n${FIM}`), `x\n\n${INICIO}\n${FIM}\n`);
});

test('SessionStart entrega a política só enquanto o projeto não tem o bloco', () => {
  const r = repo('hook', { 'CLAUDE.md': '# P\n', '.claude/fluxo.json': '{}' });
  const contexto = () => JSON.parse(spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ cwd: r }), encoding: 'utf8' }).stdout).hookSpecificOutput.additionalContext;
  assert.ok(contexto().includes(lerPolitica()));
  rodar(APLICAR, '--raiz', r);
  assert.match(contexto(), /sessão de coordenação/);
  assert.equal(blocos(contexto()), 0);
});

test('a política cobre os requisitos, e as versões dos dois manifestos coincidem', () => {
  const texto = lerPolitica();
  for (const trecho of ['pnpm install --frozen-lockfile', 'npm ci', 'next dev', 'PostgreSQL', 'NODE_OPTIONS', 'tsc --noEmit', '-m:2', 'antes de concluir']) {
    assert.ok(texto.includes(trecho), trecho);
  }
  const versao = (arquivo) => JSON.parse(readFileSync(join(PLUGIN, arquivo), 'utf8')).version;
  assert.equal(versao('plugin.json'), versao('.claude-plugin/plugin.json'));
});

const proc = (pid, ppid, nome, comando, extra = {}) => ({ pid, ppid, nome, comando, criado: pid, memoria: 1, ...extra });

test('órfãos no Windows: pai morto, PID reaproveitado, cmd /c no meio e worktree aninhado', () => {
  const lista = [
    proc(1, 0, 'explorer.exe', 'explorer.exe'),
    proc(10, 999, 'node.exe', 'node C:\\r\\server.js'),
    proc(11, 10, 'node.exe', 'node C:\\r\\filho.js'),
    proc(20, 1, 'node.exe', 'node C:\\r\\vivo.js'),
    proc(30, 50, 'node.exe', 'node "C:/R/reaproveitado.js"'),
    proc(50, 1, 'node.exe', 'node C:\\outro\\x.js'),
    proc(60, 998, 'cmd.exe', 'cmd.exe /d /s /c next dev'),
    proc(61, 60, 'node.exe', 'node C:\\r\\node_modules\\next dev'),
    proc(70, 997, 'node.exe', 'node C:\\r\\.claude\\worktrees\\w\\s.js'),
    proc(80, 996, 'node.exe', 'node C:\\r2\\s.js'),
    proc(90, 995, 'powershell.exe', 'powershell.exe'),
    proc(91, 90, 'node.exe', 'node C:\\r\\terminal.js'),
    proc(95, 994, 'notepad.exe', 'notepad C:\\r\\a.txt'),
  ];
  const opcoes = { raiz: 'C:/r', worktrees: ['C:/r', 'C:/r/.claude/worktrees/w'], windows: true };
  const achados = acharOrfaos(lista, opcoes);
  assert.deepEqual(achados.map((p) => p.pid), [10, 30, 60]);
  assert.deepEqual(achados[0].arvore, [10, 11]);
  assert.match(achados[2].comando, /next dev/);
  assert.deepEqual(acharOrfaos(lista, { ...opcoes, proprio: 11 }).map((p) => p.pid), [30, 60]);
});

test('órfãos no Linux: adotado pelo init, achado pela pasta de trabalho', () => {
  const lista = [
    proc(1, 0, 'systemd', 'init'),
    proc(5, 1, 'Relay(6)', '/init'),
    proc(10, 1, 'node', 'node server.js', { cwd: '/r/apps' }),
    proc(20, 5, 'python3', 'python3 -m http.server', { cwd: '/r' }),
    proc(30, 31, 'node', 'node x.js', { cwd: '/r', criado: 40 }),
    proc(31, 1, 'bash', '-bash', { cwd: '/r' }),
  ];
  assert.deepEqual(acharOrfaos(lista, { raiz: '/r', windows: false }).map((p) => p.pid), [10, 20]);
});

test('processo real: lista o órfão, recusa PID de fora e encerra só o pedido', async (t) => {
  const r = repo('processos', { 'fica.js': 'setInterval(() => {}, 1000);' });
  const alvo = join(r, 'fica.js');
  // Um pai que inicia o filho solto e termina.
  const pai = `const c=require('child_process').spawn(process.execPath,[${JSON.stringify(alvo)}],{detached:true,stdio:'ignore'});c.unref();console.log(c.pid)`;
  const orfao = Number(execFileSync(process.execPath, ['-e', pai], { encoding: 'utf8', cwd: r }));
  const comPai = spawn(process.execPath, [alvo], { stdio: 'ignore', cwd: r });
  t.after(() => {
    for (const pid of [orfao, comPai.pid]) try { process.kill(pid, 'SIGKILL'); } catch { /* já terminou */ }
  });

  const lista = rodar(LIMPAR, '--raiz', r);
  assert.equal(lista.status, 0, lista.stderr);
  assert.match(lista.stdout, new RegExp(`^${orfao}\\t`, 'm'));
  assert.doesNotMatch(lista.stdout, new RegExp(`^${comPai.pid}\\t`, 'm'));

  const saida = rodar(LIMPAR, '--raiz', r, '--encerrar', `${orfao},${comPai.pid}`);
  assert.equal(saida.status, 1);
  assert.match(saida.stdout, new RegExp(`${orfao}: encerrado`));
  assert.match(saida.stdout, new RegExp(`${comPai.pid}: fora da lista`));
  assert.throws(() => process.kill(orfao, 0));
  assert.doesNotThrow(() => process.kill(comPai.pid, 0));
  assert.equal(rodar(LIMPAR, '--raiz', r, '--encerrar', 'node').status, 2);
});
