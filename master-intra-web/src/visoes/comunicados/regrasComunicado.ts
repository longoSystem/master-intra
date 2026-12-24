import type { Component } from 'vue';
import { Ban, CalendarClock, CheckCircle2, CircleDashed, Clock, FileEdit, Hourglass, MinusCircle, XCircle } from 'lucide-vue-next';
import {
  MAX_RESPOSTAS_RAPIDAS,
  type ComunicadoDetalheDto,
  type DestinatarioComunicadoDto,
  type PapelDestinatario,
  type SalvarComunicadoEntrada,
  type SituacaoDestinatario,
  type StatusExibicaoComunicado,
} from '@master-intra/contratos';
import type { TomStatus } from '@/componentes/base/EtiquetaStatus.vue';
import { ptBR } from '@/i18n/pt-BR';

export interface Etiqueta {
  readonly texto: string;
  readonly tom: TomStatus;
  readonly icone: Component;
}

const tc = ptBR.comunicados;

/** RN-COM-01/02: status do comunicado (ícone + texto), independente da situação do destinatário. */
export function etiquetaStatus(status: StatusExibicaoComunicado): Etiqueta {
  const mapa: Readonly<Record<StatusExibicaoComunicado, Omit<Etiqueta, 'texto'>>> = {
    RASCUNHO: { tom: 'neutro', icone: FileEdit },
    AGENDADO: { tom: 'info', icone: CalendarClock },
    EM_ANDAMENTO: { tom: 'alerta', icone: Clock },
    CONCLUIDO: { tom: 'sucesso', icone: CheckCircle2 },
    CANCELADO: { tom: 'neutro', icone: Ban },
  };
  return { texto: tc.status[status], ...mapa[status] };
}

/** RN-COM-01/03: situação de cada destinatário; dispensado fica fora do percentual (13.6). */
export function etiquetaSituacao(situacao: SituacaoDestinatario): Etiqueta {
  const mapa: Readonly<Record<SituacaoDestinatario, Omit<Etiqueta, 'texto'>>> = {
    PENDENTE: { tom: 'perigo', icone: Hourglass },
    RESPONDIDO: { tom: 'sucesso', icone: CheckCircle2 },
    RESPONDIDO_FORA_PRAZO: { tom: 'alerta', icone: XCircle },
    DISPENSADO: { tom: 'neutro', icone: MinusCircle },
  };
  return { texto: tc.situacao[situacao], ...mapa[situacao] };
}

export const ICONE_SEM_SITUACAO: Component = CircleDashed;

export interface GruposDestinatarios {
  readonly responsaveis: readonly DestinatarioComunicadoDto[];
  readonly copias: readonly DestinatarioComunicadoDto[];
  readonly copiasOcultas: readonly DestinatarioComunicadoDto[];
}

/**
 * RN-COM-05 / CA-01: a API já omite cópias ocultas para quem não pode vê-las; a tela reforça
 * a regra e só as exibe quando o usuário tem o controle de alcance (emissor/gestor).
 */
export function agruparDestinatarios(detalhe: Pick<ComunicadoDetalheDto, 'destinatarios' | 'alcance'>): GruposDestinatarios {
  const de = (papel: PapelDestinatario) => detalhe.destinatarios.filter((d) => d.papel === papel);
  return {
    responsaveis: de('RESPONSAVEL'),
    copias: de('COPIA'),
    copiasOcultas: detalhe.alcance === null ? [] : de('COPIA_OCULTA'),
  };
}

/** RF-COM-14: destaque em vermelho só para o emissor/gestor (quem tem o alcance). */
export function destacarPendente(destinatario: DestinatarioComunicadoDto, podeVerAlcance: boolean): boolean {
  return podeVerAlcance && destinatario.pendente && destinatario.situacao === 'PENDENTE';
}

/** Decisão 13.6: "Encerrar" só para quem a API autoriza e apenas sem limite de retorno, em andamento. */
export function podeEncerrar(detalhe: Pick<ComunicadoDetalheDto, 'pode_encerrar' | 'limite_retorno' | 'status_exibicao'>): boolean {
  return detalhe.pode_encerrar && detalhe.limite_retorno === null && detalhe.status_exibicao === 'EM_ANDAMENTO';
}

// ---------------------------------------------------------------------------
// Formulário em duas etapas (RF-COM-01..09)
// ---------------------------------------------------------------------------

export interface PessoaSelecionada {
  readonly id: number;
  readonly nome: string;
}

export interface FormularioComunicado {
  assunto: string;
  finalidadeId: number | null;
  corpoHtml: string;
  agendadoPara: string | null;
  limiteRetorno: string | null;
  exigePosicionamento: boolean;
  bloquearComentarios: boolean;
  concluirSoComComentario: boolean;
  respostasRapidas: string[];
  avisarEmail: boolean;
  anexoIds: number[];
  responsaveis: PessoaSelecionada[];
  copias: PessoaSelecionada[];
  copiasOcultas: PessoaSelecionada[];
  segmentos: number[];
  comunicadoOrigemId: number | null;
}

export type ErrosFormulario = Partial<Record<'assunto' | 'finalidade' | 'corpo' | 'limite' | 'comentario' | 'responsaveis', string>>;

export function formularioVazio(): FormularioComunicado {
  return {
    assunto: '',
    finalidadeId: null,
    corpoHtml: '',
    agendadoPara: null,
    limiteRetorno: null,
    exigePosicionamento: true,
    bloquearComentarios: false,
    concluirSoComComentario: false,
    respostasRapidas: [],
    avisarEmail: false,
    anexoIds: [],
    responsaveis: [],
    copias: [],
    copiasOcultas: [],
    segmentos: [],
    comunicadoOrigemId: null,
  };
}

function textoVazio(html: string): boolean {
  return html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim().length === 0;
}

/** Etapa 1: dados, prazos e opções (mesmas regras do schema da API, com mensagens de tela). */
export function validarEtapaDados(f: FormularioComunicado, agora: Date = new Date()): ErrosFormulario {
  const erros: ErrosFormulario = {};
  const te = tc.formulario.erros;
  if (f.assunto.trim().length < 3) erros.assunto = te.assunto;
  if (f.finalidadeId === null) erros.finalidade = te.finalidade;
  if (textoVazio(f.corpoHtml)) erros.corpo = te.corpo;
  if (f.limiteRetorno) {
    const limite = new Date(f.limiteRetorno);
    const envio = f.agendadoPara ? new Date(f.agendadoPara) : agora;
    if (limite <= envio) erros.limite = f.agendadoPara ? te.limite : te.limitePassado;
  }
  if (f.concluirSoComComentario && f.bloquearComentarios) erros.comentario = te.comentario;
  return erros;
}

/** Etapa 2: ao menos um responsável direto. */
export function validarEtapaDestinatarios(f: FormularioComunicado): ErrosFormulario {
  return f.responsaveis.length === 0 ? { responsaveis: tc.formulario.erros.responsaveis } : {};
}

/** Inclui uma resposta rápida se válida; retorna a mensagem de erro, ou null quando incluída. */
export function incluirRespostaRapida(lista: string[], valor: string): string | null {
  const texto = valor.trim();
  if (!texto || lista.length >= MAX_RESPOSTAS_RAPIDAS) return null;
  if (lista.some((r) => r.toLowerCase() === texto.toLowerCase())) return tc.formulario.erros.respostaRepetida;
  lista.push(texto.slice(0, 40));
  return null;
}

/** Payload limpo para a API (sem máscaras; datas ISO UTC; ids numéricos). */
export function montarEntrada(f: FormularioComunicado): SalvarComunicadoEntrada {
  const ids = (l: readonly PessoaSelecionada[]) => l.map((p) => p.id);
  return {
    assunto: f.assunto.trim(),
    corpo_html: f.corpoHtml,
    finalidade_id: f.finalidadeId ?? 0,
    agendado_para: f.agendadoPara,
    limite_retorno: f.limiteRetorno,
    exige_posicionamento: f.exigePosicionamento,
    bloquear_comentarios: f.bloquearComentarios,
    concluir_so_com_comentario: f.concluirSoComComentario,
    respostas_rapidas: [...f.respostasRapidas],
    avisar_email: f.avisarEmail,
    anexo_ids: [...f.anexoIds],
    destinatarios: {
      responsaveis: ids(f.responsaveis),
      copias: ids(f.copias),
      copias_ocultas: ids(f.copiasOcultas),
      segmentos: [...f.segmentos],
      departamentos: [],
      unidades: [],
      cargos: [],
    },
    comunicado_origem_id: f.comunicadoOrigemId,
  };
}

/** Recarrega um comunicado existente no formulário (edição de agendado ou base de correção). */
export function formularioDeDetalhe(d: ComunicadoDetalheDto, comoCorrecao: boolean): FormularioComunicado {
  const pessoas = (papel: PapelDestinatario) => d.destinatarios.filter((x) => x.papel === papel).map((x) => ({ id: x.usuario.id, nome: x.usuario.nome }));
  return {
    ...formularioVazio(),
    assunto: d.assunto,
    finalidadeId: d.finalidade.id,
    corpoHtml: d.corpo_html,
    agendadoPara: comoCorrecao ? null : d.agendado_para,
    limiteRetorno: comoCorrecao ? null : d.limite_retorno,
    exigePosicionamento: d.exige_posicionamento,
    bloquearComentarios: d.bloquear_comentarios,
    concluirSoComComentario: d.concluir_so_com_comentario,
    respostasRapidas: [...d.respostas_rapidas],
    avisarEmail: d.avisar_email,
    anexoIds: comoCorrecao ? [] : d.anexos.map((a) => a.id),
    responsaveis: pessoas('RESPONSAVEL'),
    copias: pessoas('COPIA'),
    copiasOcultas: pessoas('COPIA_OCULTA'),
    comunicadoOrigemId: comoCorrecao ? d.id : d.comunicado_origem_id,
  };
}
