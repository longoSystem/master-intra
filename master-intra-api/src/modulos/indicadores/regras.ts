import {
  EscopoIndicador,
  FrequenciaRecorrencia,
  ModuloCodigo,
  TAMANHO_MINIMO_GRUPO,
} from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { alcancaEmpresa } from '../../compartilhado/pessoas/diretorio.js';
import { DIA_MS, diaLocal } from '../../compartilhado/utilitarios/fuso.js';

export const META_ENGAJAMENTO_PADRAO = 60;

/** RN-IND-01: grupos com menos de 5 pessoas são suprimidos para preservar privacidade. */
export function grupoSuprimido(tamanhoGrupo: number): boolean {
  return tamanhoGrupo < TAMANHO_MINIMO_GRUPO;
}

/** RN-IND-02: gestor vê só a equipe; diretoria/admin com escopo TODOS vê o consolidado. */
export function resolverEscopoIndicador(ator: UsuarioAutenticado): EscopoIndicador {
  return alcancaEmpresa(ator, ModuloCodigo.IND) ? EscopoIndicador.CONSOLIDADO : EscopoIndicador.EQUIPE;
}

/** Padrão: últimos 30 dias em horário de Brasília. */
export function resolverPeriodo(de?: string, ate?: string, agora: Date = new Date()): { de: string; ate: string } {
  const fim = ate ?? diaLocal(agora);
  const inicio = de ?? diaLocal(new Date(Date.parse(`${fim}T12:00:00.000Z`) - 29 * DIA_MS));
  return { de: inicio, ate: fim };
}

export function percentual(parte: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((parte / total) * 10000) / 100;
}

export function calcularProximoEnvio(atual: Date, frequencia: FrequenciaRecorrencia): Date {
  const proximo = new Date(atual.getTime());
  if (frequencia === FrequenciaRecorrencia.DIARIA) proximo.setUTCDate(proximo.getUTCDate() + 1);
  else if (frequencia === FrequenciaRecorrencia.SEMANAL) proximo.setUTCDate(proximo.getUTCDate() + 7);
  else if (frequencia === FrequenciaRecorrencia.MENSAL) proximo.setUTCMonth(proximo.getUTCMonth() + 1);
  else proximo.setUTCFullYear(proximo.getUTCFullYear() + 1);
  return proximo;
}

/** Mapeia o caminho da rota `/api/v1/<prefixo>/...` para o código de módulo. */
export function moduloDaRota(url: string): ModuloCodigo | null {
  const semPrefixo = url.replace(/^\/api\/v1\//, '').split('?')[0] ?? '';
  const segmento = semPrefixo.split('/')[0] ?? '';
  return MAPA_PREFIXO_MODULO[segmento] ?? null;
}

const MAPA_PREFIXO_MODULO: Readonly<Record<string, ModuloCodigo>> = {
  inicio: ModuloCodigo.INI,
  notificacoes: ModuloCodigo.NOT,
  perfil: ModuloCodigo.PER,
  avisos: ModuloCodigo.AVI,
  comunicados: ModuloCodigo.COM,
  contatos: ModuloCodigo.CTT,
  enquetes: ModuloCodigo.ENQ,
  institucional: ModuloCodigo.INS,
  noticias: ModuloCodigo.NTC,
  softwares: ModuloCodigo.SOF,
  social: ModuloCodigo.SOC,
  aniversariantes: ModuloCodigo.ANI,
  estrutura: ModuloCodigo.EST,
  admin: ModuloCodigo.ADM,
  lgpd: ModuloCodigo.LGP,
  eventos: ModuloCodigo.EVE,
  galerias: ModuloCodigo.GAL,
  agenda: ModuloCodigo.AGE,
  conhecimento: ModuloCodigo.BAS,
  capacitacao: ModuloCodigo.CAP,
  requisicoes: ModuloCodigo.REQ,
  reservas: ModuloCodigo.RES,
  tarefas: ModuloCodigo.TAR,
  arquivos: ModuloCodigo.ARQ,
  ideias: ModuloCodigo.IDE,
  documentos: ModuloCodigo.DOC,
  campanhas: ModuloCodigo.CPA,
  indicadores: ModuloCodigo.IND,
  integracoes: ModuloCodigo.API,
  holerites: ModuloCodigo.HOL,
  recrutamento: ModuloCodigo.REC,
  chat: ModuloCodigo.CHT,
  canais: ModuloCodigo.CAN,
  engajamento: ModuloCodigo.ENG,
  helpdesk: ModuloCodigo.HLP,
  biblioteca: ModuloCodigo.BIB,
  'auditoria-interna': ModuloCodigo.AUD,
  extranet: ModuloCodigo.EXT,
};
