#!/usr/bin/env node
// Hook do plugin fluxo que grava o tempos.md da demanda sem gastar tokens da sessão.
// Na sessão de uma demanda (branch feat|docs|fix/NNN-slug num repositório com .claude/fluxo.json),
// acrescenta uma linha a <pastaDemandas>/NNN-slug/tempos.md a cada evento:
//   PreToolUse (Agent, Task, SendMessage) da sessão → início ou retomada de um subagente
//   SubagentStop                                    → fim de um subagente
//   UserPromptSubmit                                → mensagem do usuário
//   Stop                                            → a sessão fechou o turno (começa a espera do usuário)
// Nunca bloqueia nem muda nada na sessão: qualquer falha termina sem saída e com código 0.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DEMANDA = /^(feat|docs|fix)\/(\d{3}[a-z]?-[a-z0-9][a-z0-9-]*)$/;
const CABECALHO = '| Quando | Evento | Quem |\n|---|---|---|\n';

function gitOut(cwd, ...args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function agora(date = new Date()) {
  const p = n => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

// Texto de uma célula: uma linha só, sem "|", curto.
function celula(texto, max = 80) {
  const limpo = String(texto ?? '').replace(/[\r\n]+/g, ' ').replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
  return limpo.length > max ? `${limpo.slice(0, max - 1)}…` : limpo;
}

function papel(nome) {
  return celula(String(nome ?? '').replace(/^fluxo:/, ''), 40) || 'subagente';
}

/** O evento a registrar, ou null quando o hook não registra nada. */
export function evento(input) {
  const nome = input?.hook_event_name;
  if (nome === 'PreToolUse') {
    // Ferramentas usadas por um subagente não interessam: só as da sessão principal.
    if (input.agent_type) return null;
    const tool = input.tool_name;
    const entrada = input.tool_input ?? {};
    if (tool === 'Agent' || tool === 'Task') {
      const descricao = celula(entrada.description);
      return { evento: `início${descricao ? `: ${descricao}` : ''}`, quem: papel(entrada.subagent_type) };
    }
    if (tool === 'SendMessage') {
      return { evento: 'retomada', quem: papel(entrada.to) };
    }
    return null;
  }
  if (nome === 'SubagentStop') return { evento: 'fim', quem: papel(input.agent_type) };
  if (nome === 'UserPromptSubmit') return { evento: 'mensagem do usuário', quem: 'usuário' };
  if (nome === 'Stop') return { evento: 'fim do turno da sessão', quem: 'sessão' };
  return null;
}

/** O tempos.md da demanda da branch atual, ou null fora de uma demanda do fluxo. */
export function arquivoDaDemanda(cwd) {
  if (!cwd || !existsSync(cwd)) return null;
  const root = gitOut(cwd, 'rev-parse', '--show-toplevel');
  if (!root) return null;
  const configPath = join(root, '.claude', 'fluxo.json');
  if (!existsSync(configPath)) return null;
  const match = DEMANDA.exec(gitOut(root, 'branch', '--show-current'));
  if (!match) return null;
  let pasta = 'docs/development';
  try {
    const config = JSON.parse(readFileSync(configPath, 'utf8'));
    if (typeof config.pastaDemandas === 'string' && config.pastaDemandas.trim()) pasta = config.pastaDemandas.trim();
  } catch {
    // Config ilegível: usa o padrão.
  }
  return join(root, pasta, match[2], 'tempos.md');
}

function main() {
  let input;
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return;
  }
  const linha = evento(input);
  if (!linha) return;
  const cwd = (typeof input.cwd === 'string' && input.cwd) || process.env.CLAUDE_PROJECT_DIR || '';
  const arquivo = arquivoDaDemanda(cwd);
  if (!arquivo) return;
  const pasta = join(arquivo, '..');
  if (!existsSync(pasta)) mkdirSync(pasta, { recursive: true });
  const novo = !existsSync(arquivo);
  appendFileSync(arquivo, `${novo ? CABECALHO : ''}| ${agora()} | ${linha.evento} | ${linha.quem} |\n`);
}

try {
  main();
} catch {
  // O registro de tempo nunca atrapalha a sessão.
}
