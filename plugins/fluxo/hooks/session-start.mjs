#!/usr/bin/env node
// Hook SessionStart do plugin fluxo: num repositório com .claude/fluxo.json, diz à sessão
// se ela é a sessão de coordenação ou a sessão de uma demanda (pela branch atual).
// Nunca bloqueia a sessão: qualquer falha termina sem contexto e com código 0.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { importaAgents, lerPolitica, temPolitica } from '../skills/recursos/scripts/politica.mjs';

const DEMANDA = /^(feat|docs|fix)\/(\d{3}[a-z]?-[a-z0-9][a-z0-9-]*)$/;

function gitOut(cwd, ...args) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

function contextFor(branch) {
  const match = DEMANDA.exec(branch);
  if (match && match[1] === 'fix') {
    return [
      `Fluxo orquestrado (plugin fluxo): você é a sessão da demanda ${match[2]} (branch ${branch}), uma correção.`,
      'Antes de agir, carregue /fluxo:orquestrar (seção "Tipos de demanda") e siga as etapas da correção a partir do status no bug.md e no kanban.',
      'Você só orquestra e mantém o contexto leve (não lê código nem diff): o diagnóstico (bug.md) vai para fluxo:architect, a correção para fluxo:developer e a revisão para fluxo:reviewer, todos como subagentes nesta pasta (architect e reviewer com model sonnet na correção); a aprovação do diagnóstico é do usuário, nesta sessão, salvo correção trivial confirmada na triagem.',
    ].join(' ');
  }
  if (match) {
    return [
      `Fluxo orquestrado (plugin fluxo): você é a sessão da demanda ${match[2]} (branch ${branch}).`,
      'Antes de agir, carregue /fluxo:orquestrar e siga as etapas a partir do status e do tipo (funcionalidade ou pequena) no us.md e no kanban.',
      'Você só orquestra e mantém o contexto leve (não lê código nem diff): US, Spec e Tasks vão para fluxo:architect, a implementação para fluxo:developer e a revisão para fluxo:reviewer, todos como subagentes nesta pasta (architect e reviewer com model sonnet na funcionalidade pequena); as aprovações são do usuário, nesta sessão.',
    ].join(' ');
  }
  return [
    `Fluxo orquestrado (plugin fluxo): a branch atual (${branch || 'desconhecida'}) não é de uma demanda, então você é a sessão de coordenação.`,
    'Antes de agir num pedido de desenvolvimento, carregue /fluxo:orquestrar (seção "Sessão de coordenação").',
    'Classifique cada pedido como funcionalidade (US, Spec e Tasks), funcionalidade pequena (US e Tasks juntas, uma aprovação) ou correção (bug.md, branch fix/), e confirme o tipo com o usuário.',
    'Converse com o usuário sobre o backlog, reserve o NNN, crie a branch e o worktree e abra uma sessão filha por demanda; não acione os subagentes do fluxo aqui.',
    'Aberta a sessão filha, diga ao usuário que esta sessão pode ser fechada; não acompanhe nem resuma os turnos das filhas.',
    'A demanda é conduzida sempre numa sessão filha, mesmo quando o usuário diz "aqui", "agora" ou "neste repositório"; só a conduza nesta sessão se ele pedir explicitamente para não abrir sessão filha, ou se não houver como abrir sessões. Na dúvida, pergunte antes de começar.',
    'Pedidos que não são demandas (dúvidas, consultas) você atende normalmente.',
  ].join(' ');
}

// A política de recursos vem do CLAUDE.md do projeto. Sem o bloco lá (projeto ou branch que ainda
// não o tem), a sessão a recebe por aqui.
function politicaAusente(root) {
  const ler = (nome) => (existsSync(join(root, nome)) ? readFileSync(join(root, nome), 'utf8') : '');
  const claude = ler('CLAUDE.md');
  if (temPolitica(claude) || (importaAgents(claude) && temPolitica(ler('AGENTS.md')))) return '';
  return `\n\n${lerPolitica()}`;
}

function main() {
  let input = {};
  try {
    input = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    return;
  }
  const cwd = (input && typeof input.cwd === 'string' && input.cwd) || process.env.CLAUDE_PROJECT_DIR || '';
  if (!cwd || !existsSync(cwd)) return;
  const root = gitOut(cwd, 'rev-parse', '--show-toplevel') || cwd;
  if (!existsSync(join(root, '.claude', 'fluxo.json'))) return;
  const branch = gitOut(root, 'branch', '--show-current');
  let politica = '';
  try {
    politica = politicaAusente(root);
  } catch {
    // Sem a política, o papel da sessão ainda vale.
  }
  const output = { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: contextFor(branch) + politica } };
  process.stdout.write(JSON.stringify(output));
}

try {
  main();
} catch {
  // Sem contexto: a sessão segue normalmente.
}
