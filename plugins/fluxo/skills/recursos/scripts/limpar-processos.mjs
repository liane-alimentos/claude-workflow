#!/usr/bin/env node
// Lista processos de desenvolvimento órfãos (o pai já terminou) ligados a um worktree e encerra os escolhidos.
// Funciona no Windows (PowerShell ou bash) e no Linux/WSL2. Uso:
//   node limpar-processos.mjs [--raiz <pasta>]                    só lista
//   node limpar-processos.mjs [--raiz <pasta>] --encerrar 12,34   encerra esses PIDs, com os filhos
// Só encerra PIDs que estejam na lista. Não há opção "todos": um servidor compartilhado também pode aparecer.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const WINDOWS = process.platform === 'win32';
const RUNTIME = /^(node|bun|deno|python[\d.]*w?|py|dotnet|testhost|esbuild|chrome-headless-shell|next-server.*)(\.exe)?$/i;
const SHELL = /^(cmd|powershell|pwsh|bash|sh|dash)(\.exe)?$/i;
// Shell que só executa um comando (cmd /c, sh -c), e não o terminal do usuário.
const SHELL_DE_COMANDO = /\s(\/d\s+|\/s\s+)*(\/c|-c|-command)\s/i;
const INIT = /^(init|systemd|Relay)/;

function normalizar(texto, windows) {
  return windows ? texto.replace(/[\\/]+/g, '/').toLowerCase() : texto;
}

function cita(texto, pasta) {
  for (let i = texto.indexOf(pasta); i !== -1; i = texto.indexOf(pasta, i + 1)) {
    const depois = texto[i + pasta.length];
    if (depois === undefined || /[/"'\s]/.test(depois)) return true;
  }
  return false;
}

// Processos: { pid, ppid, nome, comando, cwd, criado, memoria }. Devolve os órfãos do worktree `raiz`.
export function acharOrfaos(processos, { raiz, worktrees = [], proprio = -1, windows = WINDOWS }) {
  const porPid = new Map(processos.map((p) => [p.pid, p]));
  const paiDe = (p) => {
    const pai = porPid.get(p.ppid);
    if (!pai || pai === p) return null;
    // PID reaproveitado: o "pai" nasceu depois do filho.
    if (pai.criado > p.criado) return null;
    if (!windows && (pai.pid === 1 || INIT.test(pai.nome))) return null;
    return pai;
  };
  const intermediario = (p) => RUNTIME.test(p.nome) || (SHELL.test(p.nome) && SHELL_DE_COMANDO.test(p.comando));

  const protegidos = new Set();
  for (let p = porPid.get(proprio); p && !protegidos.has(p.pid); p = porPid.get(p.ppid)) protegidos.add(p.pid);

  const alvo = normalizar(raiz, windows);
  const pastas = [...new Set([alvo, ...worktrees.map((w) => normalizar(w, windows))])].sort((a, b) => b.length - a.length);
  const orfaos = new Map();
  for (const p of processos) {
    if (!RUNTIME.test(p.nome)) continue;
    // Um worktree pode estar dentro de outro: vale a pasta mais específica.
    const onde = [p.cwd, p.comando].filter(Boolean).map((t) => normalizar(t, windows));
    if (pastas.find((pasta) => onde.some((t) => cita(t, pasta))) !== alvo) continue;
    let topo = p;
    let pai = paiDe(topo);
    while (pai && intermediario(pai)) {
      topo = pai;
      pai = paiDe(topo);
    }
    if (pai || protegidos.has(topo.pid)) continue;
    // O topo pode ser só o "cmd /c"; o comando que interessa é o do processo encontrado.
    if (!orfaos.has(topo.pid)) orfaos.set(topo.pid, { ...topo, comando: p.comando });
  }
  return [...orfaos.values()].map((p) => {
    const arvore = [p.pid, ...descendentes(processos, p.pid)];
    return { ...p, arvore, memoria: arvore.reduce((soma, pid) => soma + (porPid.get(pid)?.memoria ?? 0), 0) };
  });
}

function descendentes(processos, pid, vistos = new Set([pid])) {
  const pai = processos.find((p) => p.pid === pid);
  const filhos = processos.filter((p) => p.ppid === pid && !vistos.has(p.pid) && (!pai || p.criado >= pai.criado));
  for (const filho of filhos) vistos.add(filho.pid);
  return filhos.flatMap((filho) => [filho.pid, ...descendentes(processos, filho.pid, vistos)]);
}

function processosWindows() {
  const script = [
    '[Console]::OutputEncoding = [Text.Encoding]::UTF8',
    "Get-CimInstance Win32_Process | ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; ppid = $_.ParentProcessId; nome = $_.Name; comando = [string]$_.CommandLine; criado = if ($_.CreationDate) { $_.CreationDate.ToFileTimeUtc() } else { 0 }; memoria = $_.WorkingSetSize } } | ConvertTo-Json -Compress",
  ].join('; ');
  const saida = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, windowsHide: true,
  });
  return JSON.parse(saida);
}

function processosLinux() {
  const lista = [];
  for (const pid of readdirSync('/proc').filter((nome) => /^\d+$/.test(nome))) {
    try {
      const stat = readFileSync(`/proc/${pid}/stat`, 'utf8');
      const campos = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
      let cwd = '';
      try {
        cwd = readlinkSync(`/proc/${pid}/cwd`);
      } catch { /* processo de outro usuário */ }
      lista.push({
        pid: Number(pid),
        ppid: Number(campos[1]),
        nome: stat.slice(stat.indexOf('(') + 1, stat.lastIndexOf(')')),
        comando: readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ').trim(),
        cwd,
        criado: Number(campos[19]),
        memoria: Number(campos[21]) * 4096,
      });
    } catch { /* terminou durante a leitura */ }
  }
  return lista;
}

function git(pasta, ...args) {
  return execFileSync('git', args, { cwd: pasta, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

function vivo(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (erro) {
    return erro.code === 'EPERM';
  }
}

async function encerrar({ pid, arvore }) {
  if (WINDOWS) {
    try {
      execFileSync('taskkill.exe', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
    } catch { /* conferido abaixo */ }
  } else {
    for (const sinal of ['SIGTERM', 'SIGKILL']) {
      for (const alvo of arvore.filter(vivo)) {
        try {
          process.kill(alvo, sinal);
        } catch { /* já terminou ou é de outro usuário */ }
      }
      for (let i = 0; i < 20 && arvore.some(vivo); i += 1) await new Promise((ok) => setTimeout(ok, 100));
    }
  }
  for (let i = 0; i < 20 && arvore.some(vivo); i += 1) await new Promise((ok) => setTimeout(ok, 100));
  return !arvore.some(vivo);
}

async function main() {
  const { values } = parseArgs({ options: { raiz: { type: 'string' }, encerrar: { type: 'string' } } });
  const pasta = resolve(values.raiz ?? '.');
  let raiz;
  try {
    raiz = git(pasta, 'rev-parse', '--show-toplevel');
  } catch {
    throw new Error(`${pasta} não está num repositório Git`);
  }
  const worktrees = git(raiz, 'worktree', 'list', '--porcelain').split(/\r?\n/)
    .filter((linha) => linha.startsWith('worktree ')).map((linha) => linha.slice(9));
  const pids = values.encerrar?.split(',').map((texto) => texto.trim());
  if (pids?.some((pid) => !/^[1-9]\d*$/.test(pid))) throw new Error('--encerrar recebe PIDs separados por vírgula');

  const orfaos = acharOrfaos(WINDOWS ? processosWindows() : processosLinux(), { raiz, worktrees, proprio: process.pid });
  if (!pids) {
    if (!orfaos.length) console.log(`Nenhum processo órfão em ${raiz}.`);
    for (const p of orfaos) console.log(`${p.pid}\t${Math.round(p.memoria / 1048576)} MB\t${p.comando.slice(0, 200)}`);
    if (orfaos.length) console.log('\nConfira cada um antes de encerrar com --encerrar <pid,...>: um servidor compartilhado também pode aparecer aqui.');
    return;
  }
  for (const pid of new Set(pids.map(Number))) {
    const orfao = orfaos.find((p) => p.pid === pid);
    const ok = orfao ? await encerrar(orfao) : false;
    if (!ok) process.exitCode = 1;
    console.log(`${pid}: ${ok ? 'encerrado' : orfao ? 'não foi possível encerrar' : 'fora da lista de órfãos deste worktree; não encerrado'}`);
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((erro) => {
    console.error(`Erro: ${erro.message}`);
    process.exitCode = 2;
  });
}
