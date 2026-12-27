import { SituacaoVencimento, TipoDiferenca, type DiferencaDto } from '@master-intra/contratos';
import { DIA_MS, diaLocal } from '../../compartilhado/utilitarios/fuso.js';
import { textoDeHtml } from '../comunicados/regras.js';
import type { TopicoRegistro } from './ports.js';

export const DIAS_AVISO_VENCIMENTO = 30;

/** Dia civil local `dias` à frente, em AAAA-MM-DD. */
export const diaEm = (agora: Date, dias: number): string => diaLocal(new Date(agora.getTime() + dias * DIA_MS));

/** O dia do vencimento ainda é válido (RF-BAS-16). */
export function situacaoVencimento(venceEm: string | null, agora: Date): SituacaoVencimento {
  if (venceEm === null) return SituacaoVencimento.SEM_VENCIMENTO;
  if (venceEm < diaLocal(agora)) return SituacaoVencimento.VENCIDO;
  return venceEm <= diaEm(agora, DIAS_AVISO_VENCIMENTO) ? SituacaoVencimento.A_VENCER : SituacaoVencimento.VIGENTE;
}

const escapar = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A versão guarda corpo e tópicos juntos: histórico e comparação cobrem o manual inteiro. */
export function corpoDaVersao(corpoHtml: string | null, topicos: readonly Pick<TopicoRegistro, 'titulo' | 'corpoHtml' | 'arquivos'>[]): string | null {
  if (topicos.length === 0) return corpoHtml;
  const partes = topicos.map((t) => {
    const arquivos = t.arquivos.length === 0 ? '' : `<ul>${t.arquivos.map((a) => `<li>${escapar(a.nome)}</li>`).join('')}</ul>`;
    return `<h2>${escapar(t.titulo)}</h2>${t.corpoHtml ?? ''}${arquivos}`;
  });
  return `${corpoHtml ?? ''}${partes.join('')}`;
}

const linhasDe = (html: string | null): string[] =>
  textoDeHtml(html ?? '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '');

/** Acima disso o miolo vira "tudo removido, tudo adicionado": a tabela é quadrática. */
const LIMITE_CELULAS = 4_000_000;

/** Diferença linha a linha pela maior subsequência comum (RF-BAS-17). */
export function compararTextos(antes: string | null, depois: string | null): DiferencaDto[] {
  const a = linhasDe(antes);
  const b = linhasDe(depois);
  let inicio = 0;
  while (inicio < a.length && inicio < b.length && a[inicio] === b[inicio]) inicio++;
  let fim = 0;
  while (fim < a.length - inicio && fim < b.length - inicio && a[a.length - 1 - fim] === b[b.length - 1 - fim]) fim++;
  const marcar = (tipo: TipoDiferenca) => (texto: string): DiferencaDto => ({ tipo, texto });
  return [
    ...a.slice(0, inicio).map(marcar(TipoDiferenca.IGUAL)),
    ...compararMiolo(a.slice(inicio, a.length - fim), b.slice(inicio, b.length - fim)),
    ...a.slice(a.length - fim).map(marcar(TipoDiferenca.IGUAL)),
  ];
}

function compararMiolo(a: readonly string[], b: readonly string[]): DiferencaDto[] {
  const removido = (texto: string): DiferencaDto => ({ tipo: TipoDiferenca.REMOVIDO, texto });
  const adicionado = (texto: string): DiferencaDto => ({ tipo: TipoDiferenca.ADICIONADO, texto });
  if (a.length === 0 || b.length === 0 || a.length * b.length > LIMITE_CELULAS) return [...a.map(removido), ...b.map(adicionado)];

  const largura = b.length + 1;
  const tabela = new Uint32Array((a.length + 1) * largura);
  const em = (i: number, j: number): number => tabela[i * largura + j] ?? 0;
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) tabela[i * largura + j] = a[i] === b[j] ? em(i + 1, j + 1) + 1 : Math.max(em(i + 1, j), em(i, j + 1));

  const saida: DiferencaDto[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    const la = a[i];
    const lb = b[j];
    if (la !== undefined && la === lb) {
      saida.push({ tipo: TipoDiferenca.IGUAL, texto: la });
      i++;
      j++;
    } else if (la !== undefined && (lb === undefined || em(i + 1, j) >= em(i, j + 1))) {
      saida.push(removido(la));
      i++;
    } else if (lb !== undefined) {
      saida.push(adicionado(lb));
      j++;
    }
  }
  return saida;
}
