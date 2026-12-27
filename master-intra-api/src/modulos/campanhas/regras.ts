import { TipoAutomacaoPublicacao, VariavelModelo } from '@master-intra/contratos';
import type { PessoaAtiva } from '../../compartilhado/pessoas/diretorio.js';
import { deLocal } from '../../compartilhado/utilitarios/fuso.js';
import { textoDeHtml } from '../comunicados/regras.js';
import type { AutomacaoRegistro, CampanhaRegistro, CargoMovimentacao, MudancaCargo } from './ports.js';

const LIMITE_TEXTO = 5000;

/** Dia/mês no ano, em AAAA-MM-DD; 29/02 vira 28/02 em ano comum. */
export function ocorrenciaNoAno(ano: number, mes: number, dia: number): string {
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes - 1, Math.min(dia, ultimo))).toISOString().slice(0, 10);
}

/** Instante do dia civil local no horário da automação. */
export const momentoLocal = (dia: string, minutos: number): Date => deLocal(new Date(Date.parse(`${dia}T00:00:00.000Z`) + minutos * 60_000));

/** Data em que a pessoa completa `anos` de casa. */
export function diaTempoCasa(admissao: string, anos: number): string {
  const [ano = 0, mes = 1, dia = 1] = admissao.split('-').map(Number);
  return ocorrenciaNoAno(ano + anos, mes, dia);
}

/** Do menor para o maior; a ordem importa para reconhecer rebaixamento. */
const ESCADA = [/aprendiz/, /estagi/, /trainee/, /auxiliar/, /assistente/, /junior|\bjr\b/, /pleno|\bpl\b/, /senior|\bsr\b/, /especialista/, /lider/, /supervis/, /coordena/, /gerente|gerencia/, /diretor/, /vice.?president/, /president/];

interface Nivel {
  texto: string;
  degrau: number;
  numero: number | null;
}

function lerNivel(nivel: string | null): Nivel | null {
  const texto = (nivel ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  if (texto === '') return null;
  const numero = /\d+/.exec(texto)?.[0];
  return { texto, degrau: ESCADA.findIndex((r) => r.test(texto)), numero: numero === undefined ? null : Number(numero) };
}

/** Negativo = nível menor; `null` = não dá para comparar. */
export function compararNiveis(anterior: string | null, novo: string | null): number | null {
  const a = lerNivel(anterior);
  const n = lerNivel(novo);
  if (!a || !n) return null;
  if (a.texto === n.texto) return 0;
  if ((a.degrau < 0) !== (n.degrau < 0)) return null;
  if (a.degrau >= 0 && a.degrau !== n.degrau) return n.degrau - a.degrau;
  if (a.numero !== null && n.numero !== null) {
    const semNumero = (v: Nivel) => v.texto.replace(/\d+/, '').trim();
    return a.degrau >= 0 || semNumero(a) === semNumero(n) ? n.numero - a.numero : null;
  }
  return a.degrau >= 0 ? 0 : null;
}

export type ClasseMudanca = 'PUBLICAVEL' | 'REBAIXAMENTO' | 'INDEFINIDA' | 'SEM_MUDANCA';

/** RN-CPA-01: na dúvida sobre o sentido da mudança, não publica. */
export function classificarMudanca(m: Pick<MudancaCargo, 'cargo' | 'anterior'>): ClasseMudanca {
  if (!m.cargo || !m.anterior || m.cargo.id === m.anterior.id) return 'SEM_MUDANCA';
  const sentido = compararNiveis(m.anterior.nivel, m.cargo.nivel);
  if (sentido === null) return 'INDEFINIDA';
  return sentido < 0 ? 'REBAIXAMENTO' : 'PUBLICAVEL';
}

export interface DadosModelo {
  pessoa?: PessoaAtiva;
  anterior?: CargoMovimentacao | null;
  anos?: number;
  campanha?: CampanhaRegistro;
}

/** Aplica as variáveis ao texto já sem HTML: o dado da pessoa nunca é interpretado como marcação. */
export function aplicarModelo(a: Pick<AutomacaoRegistro, 'modeloTitulo' | 'modeloHtml'>, d: DadosModelo): { titulo: string; texto: string; comFoto: boolean } {
  const titulo = d.campanha?.modeloTitulo ?? a.modeloTitulo;
  const corpo = textoDeHtml(d.campanha?.modeloHtml ?? a.modeloHtml);
  const valores: Record<VariavelModelo, string> = {
    nome: d.pessoa?.nome ?? '',
    foto: '',
    cargo: d.pessoa?.cargo?.nome ?? '',
    cargo_anterior: d.anterior?.nome ?? '',
    departamento: d.pessoa?.departamento?.nome ?? '',
    unidade: d.pessoa?.unidade?.nome ?? '',
    anos: d.anos === undefined ? '' : String(d.anos),
    campanha: d.campanha?.nome ?? '',
  };
  const mapa = new Map<string, string>(Object.entries(valores));
  const trocar = (t: string): string =>
    t
      .replace(/\{\{([^{}]*)\}\}/g, (_m, v: string) => mapa.get(v.trim()) ?? '')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  return {
    titulo: trocar(titulo).slice(0, 200),
    texto: trocar(corpo).slice(0, LIMITE_TEXTO),
    comFoto: /\{\{\s*foto\s*\}\}/.test(`${titulo}${corpo}`) && (d.pessoa?.avatarChave ?? null) !== null,
  };
}

export const exigePessoa = (tipo: TipoAutomacaoPublicacao): boolean => tipo !== TipoAutomacaoPublicacao.CALENDARIO;
