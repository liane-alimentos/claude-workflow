#!/usr/bin/env node
// Grava a política de recursos no CLAUDE.md (Claude Code) e no AGENTS.md (Antigravity e outros agentes).
// Idempotente: rodar de novo não muda nada. Uso:
//   node aplicar-politica.mjs [--raiz <pasta>] [--conferir]
// --conferir não grava: termina com código 1 se algum arquivo estiver desatualizado.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { aplicarBloco, importaAgents, lerPolitica } from './politica.mjs';

const NOVO_AGENTS = '# Regras do agente neste repositório\n\nAs regras deste repositório estão em [`CLAUDE.md`](CLAUDE.md): leia-o inteiro antes de qualquer trabalho. Elas valem para todo agente.\n';
const NOVO_CLAUDE = '# CLAUDE.md\n';

function raizDoRepositorio(pasta) {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: pasta, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    throw new Error(`${pasta} não está num repositório Git`);
  }
}

function main() {
  const { values } = parseArgs({ options: { raiz: { type: 'string' }, conferir: { type: 'boolean' } } });
  const raiz = raizDoRepositorio(resolve(values.raiz ?? '.'));
  const politica = lerPolitica();
  const claude = join(raiz, 'CLAUDE.md');
  const agents = join(raiz, 'AGENTS.md');
  const ler = (caminho, novo) => (existsSync(caminho) ? readFileSync(caminho, 'utf8') : novo);

  const textoClaude = ler(claude, NOVO_CLAUDE);
  const alvos = [{ nome: 'AGENTS.md', caminho: agents, texto: ler(agents, NOVO_AGENTS), bloco: politica }];
  const mesmoArquivo = existsSync(claude) && existsSync(agents) && realpathSync(claude) === realpathSync(agents);
  if (!mesmoArquivo) {
    alvos.unshift({ nome: 'CLAUDE.md', caminho: claude, texto: textoClaude, bloco: importaAgents(textoClaude) ? null : politica });
  }

  // Calcula tudo antes de gravar: com marcador quebrado em um arquivo, nenhum é alterado.
  const mudancas = alvos.map((alvo) => {
    try {
      return { ...alvo, final: aplicarBloco(alvo.texto, alvo.bloco) };
    } catch (erro) {
      throw new Error(`${alvo.nome}: ${erro.message}; corrija à mão`);
    }
  });
  let desatualizados = 0;
  for (const { nome, caminho, final } of mudancas) {
    if (existsSync(caminho) && readFileSync(caminho, 'utf8') === final) {
      console.log(`${nome}: em dia`);
      continue;
    }
    desatualizados += 1;
    if (!values.conferir) writeFileSync(caminho, final);
    console.log(`${nome}: ${values.conferir ? 'desatualizado' : 'atualizado'}`);
  }
  if (values.conferir && desatualizados) process.exitCode = 1;
}

try {
  main();
} catch (erro) {
  console.error(`Erro: ${erro.message}`);
  process.exitCode = 2;
}
