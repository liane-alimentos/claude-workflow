// Bloco da política de recursos: leitura do texto canônico e gravação idempotente num arquivo de regras.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const INICIO = '<!-- fluxo:recursos:inicio -->';
export const FIM = '<!-- fluxo:recursos:fim -->';
const ARQUIVO = join(dirname(fileURLToPath(import.meta.url)), '..', 'politica.md');

export function lerPolitica() {
  return readFileSync(ARQUIVO, 'utf8').replace(/\r\n/g, '\n').trim();
}

// O CLAUDE.md que importa o AGENTS.md (@AGENTS.md) já recebe o bloco por ele.
export function importaAgents(texto) {
  return /^\s*(?:[-*]\s+)?@(?:\.\/)?AGENTS\.md\s*$/m.test(texto);
}

export function temPolitica(texto) {
  return texto.split(/\r?\n/).some((linha) => linha.trim() === INICIO);
}

// Troca o bloco no lugar em que está, ou o acrescenta ao fim. Com `bloco` nulo, só retira.
// Preserva o resto do arquivo, inclusive o fim de linha predominante e o BOM.
export function aplicarBloco(texto, bloco) {
  const eol = (texto.match(/\r\n/g)?.length ?? 0) * 2 > (texto.match(/\n/g)?.length ?? 0) ? '\r\n' : '\n';
  const linhas = texto.split('\n');
  const saida = [];
  let dentro = false;
  let gravado = false;
  for (const linha of linhas) {
    const marca = linha.trim();
    if (marca === INICIO) {
      if (dentro) throw new Error('marcador de início repetido sem o de fim');
      dentro = true;
      if (bloco && !gravado) {
        saida.push(...bloco.split('\n').map((l) => l + (eol === '\r\n' ? '\r' : '')));
        gravado = true;
      }
    } else if (marca === FIM) {
      if (!dentro) throw new Error('marcador de fim sem o de início');
      dentro = false;
    } else if (!dentro) {
      saida.push(linha);
    }
  }
  if (dentro) throw new Error('marcador de início sem o de fim');
  if (gravado || !bloco) return saida.join('\n');
  const corpo = texto.trimEnd();
  return `${corpo}${corpo ? eol + eol : ''}${bloco.replace(/\n/g, eol)}${eol}`;
}
