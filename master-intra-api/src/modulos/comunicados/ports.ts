import type {
  AnexoDto,
  FiltroCaixaEntrada,
  FinalidadeComunicadoDto,
  Id,
  MotivoConclusaoComunicado,
  OrigemDestinatario,
  PapelDestinatario,
  SalvarFinalidadeEntrada,
  SelecaoDestinatarios,
  SituacaoDestinatario,
  StatusComunicado,
  TipoEventoComunicado,
  TipoPosicionamento,
} from '@master-intra/contratos';
import type { ContextoTransacao, ValorJson } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

/** Comunicado como lido do armazenamento (camelCase interno). */
export interface ComunicadoRegistro {
  id: Id;
  numero: number;
  assunto: string;
  corpoHtml: string;
  finalidadeId: Id;
  finalidadeNome: string;
  emissorId: Id;
  emissorNome: string;
  status: StatusComunicado;
  agendadoPara: Date | null;
  enviadoEm: Date | null;
  limiteRetorno: Date | null;
  concluidoEm: Date | null;
  motivoConclusao: MotivoConclusaoComunicado | null;
  concluidoPorId: Id | null;
  exigePosicionamento: boolean;
  bloquearComentarios: boolean;
  concluirSoComComentario: boolean;
  respostasRapidas: string[];
  avisarEmail: boolean;
  comunicadoOrigemId: Id | null;
  selecao: SelecaoDestinatarios;
  arquivadoEm: Date | null;
  canceladoEm: Date | null;
}

/** Dados graváveis de um comunicado (criação/edição enquanto agendado). */
export interface DadosComunicado {
  assunto: string;
  corpoHtml: string;
  finalidadeId: Id;
  agendadoPara: Date | null;
  limiteRetorno: Date | null;
  exigePosicionamento: boolean;
  bloquearComentarios: boolean;
  concluirSoComComentario: boolean;
  respostasRapidas: string[];
  avisarEmail: boolean;
  selecao: SelecaoDestinatarios;
}

export interface NovoComunicado extends DadosComunicado {
  numero: number;
  emissorId: Id;
  comunicadoOrigemId: Id | null;
}

export interface DestinatarioRegistro {
  id: Id;
  comunicadoId: Id;
  usuarioId: Id;
  usuarioNome: string;
  papel: PapelDestinatario;
  oculto: boolean;
  situacao: SituacaoDestinatario;
  lidoEm: Date | null;
  respondidoEm: Date | null;
  dispensadoEm: Date | null;
}

export interface NovoDestinatario {
  usuarioId: Id;
  papel: PapelDestinatario;
  oculto: boolean;
  origem: OrigemDestinatario;
  origemId: Id | null;
}

export interface PosicionamentoRegistro {
  id: Id;
  destinatarioId: Id;
  autorId: Id;
  autorNome: string;
  tipo: TipoPosicionamento;
  respostaRapida: string | null;
  texto: string | null;
  foraDoPrazo: boolean;
  criadoEm: Date;
}

export interface NovoPosicionamento {
  comunicadoId: Id;
  destinatarioId: Id;
  autorId: Id;
  tipo: TipoPosicionamento;
  respostaRapida: string | null;
  texto: string | null;
  foraDoPrazo: boolean;
}

export interface EventoRegistro {
  id: Id;
  tipo: TipoEventoComunicado;
  atorId: Id | null;
  atorNome: string | null;
  detalhes: ValorJson | null;
  ocorridoEm: Date;
}

export type ColunaOrdenacaoComunicado = 'numero' | 'assunto' | 'enviado_em' | 'limite_retorno' | 'criado_em';

interface FiltroListaBase {
  pagina: number;
  por_pagina: number;
  ordenarPor: ColunaOrdenacaoComunicado;
  direcao: Direcao;
  busca?: string | undefined;
  finalidadeId?: Id | undefined;
}

export interface FiltroCaixa extends FiltroListaBase {
  usuarioId: Id;
  filtro: FiltroCaixaEntrada;
}

export interface FiltroEnviados extends FiltroListaBase {
  /** `null`: todos (gestor do módulo). */
  emissorId: Id | null;
  status?: StatusComunicado | undefined;
  arquivados: boolean;
}

/** Item de listagem: comunicado + situação do usuário consultado (caixa de entrada). */
export interface ComunicadoListado {
  comunicado: ComunicadoRegistro;
  minhaSituacao: SituacaoDestinatario | null;
}

export interface ContagemDestinatarios {
  total: number;
  lidos: number;
  respondidos: number;
  pendentes: number;
  dispensados: number;
}

export interface ComunicadoParaLembrete {
  id: Id;
  numero: number;
  assunto: string;
  emissorId: Id;
  pendentes: Id[];
}

/** Port de persistência dos comunicados (implementado por Prisma e por fakes em memória). */
export interface RepositorioComunicados {
  /** Próximo número sequencial da empresa (contadores_empresa, atômico). */
  proximoNumero(ctx: ContextoTransacao): Promise<number>;
  criar(ctx: ContextoTransacao, dados: NovoComunicado): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosComunicado): Promise<void>;
  /** `bloquear`: SELECT ... FOR UPDATE (serializa respostas concorrentes). */
  buscar(ctx: ContextoTransacao, id: Id, opcoes?: { bloquear?: boolean }): Promise<ComunicadoRegistro | null>;
  listarCaixa(ctx: ContextoTransacao, filtro: FiltroCaixa): Promise<PaginaRegistros<ComunicadoListado>>;
  listarEnviados(ctx: ContextoTransacao, filtro: FiltroEnviados): Promise<PaginaRegistros<ComunicadoListado>>;
  /** Comunicados em andamento em que o usuário é responsável com resposta pendente e prazo aberto. */
  pendentesDoUsuario(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<ComunicadoListado[]>;

  // Destinatários (snapshot gravado no envio — decisão 13.6)
  inserirDestinatarios(ctx: ContextoTransacao, comunicadoId: Id, lote: readonly NovoDestinatario[]): Promise<number>;
  listarDestinatarios(ctx: ContextoTransacao, comunicadoId: Id): Promise<DestinatarioRegistro[]>;
  buscarDestinatario(ctx: ContextoTransacao, comunicadoId: Id, usuarioId: Id): Promise<DestinatarioRegistro | null>;
  contarDestinatarios(ctx: ContextoTransacao, comunicadoId: Id): Promise<ContagemDestinatarios>;
  /** Responsáveis ainda PENDENTES (DISPENSADO não conta). */
  contarResponsaveisPendentes(ctx: ContextoTransacao, comunicadoId: Id): Promise<number>;
  /** Idempotente: só grava se `lido_em` ainda é nulo. */
  marcarLido(ctx: ContextoTransacao, destinatarioId: Id, quando: Date): Promise<boolean>;
  /** UPDATE condicional (`situacao = 'PENDENTE'`): `true` apenas para a primeira resposta. */
  registrarResposta(ctx: ContextoTransacao, destinatarioId: Id, situacao: SituacaoDestinatario, quando: Date): Promise<boolean>;
  /** Marca DISPENSADO os responsáveis pendentes inativos/desligados; devolve os comunicados afetados. */
  dispensarInativos(ctx: ContextoTransacao, quando: Date): Promise<{ comunicadoId: Id; usuarioId: Id }[]>;

  // Ciclo de vida (transições condicionais — só uma chamada concorrente vence)
  marcarPublicado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean>;
  concluir(ctx: ContextoTransacao, id: Id, motivo: MotivoConclusaoComunicado, quando: Date, porId: Id | null): Promise<boolean>;
  cancelar(ctx: ContextoTransacao, id: Id, quando: Date): Promise<boolean>;
  definirArquivado(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void>;
  listarExpirados(ctx: ContextoTransacao, agora: Date): Promise<Id[]>;
  listarParaLembrete(ctx: ContextoTransacao, agora: Date, dias: 1 | 3): Promise<ComunicadoParaLembrete[]>;
  marcarLembrete(ctx: ContextoTransacao, id: Id, dias: 1 | 3, quando: Date): Promise<void>;

  // Posicionamentos e histórico
  criarPosicionamento(ctx: ContextoTransacao, dados: NovoPosicionamento): Promise<PosicionamentoRegistro>;
  listarPosicionamentos(ctx: ContextoTransacao, comunicadoId: Id, autorId?: Id): Promise<PosicionamentoRegistro[]>;
  registrarEvento(ctx: ContextoTransacao, comunicadoId: Id, tipo: TipoEventoComunicado, atorId: Id | null, detalhes: ValorJson | null): Promise<void>;
  listarEventos(ctx: ContextoTransacao, comunicadoId: Id): Promise<EventoRegistro[]>;

  // Anexos (tabela polimórfica `anexos`, recurso_tipo = COMUNICADO)
  vincularAnexos(ctx: ContextoTransacao, comunicadoId: Id, anexoIds: readonly Id[], enviadoPorId: Id): Promise<number>;
  listarAnexos(ctx: ContextoTransacao, comunicadoId: Id): Promise<AnexoDto[]>;

  // Finalidades (RF-COM-18)
  listarFinalidades(ctx: ContextoTransacao, incluirInativas: boolean): Promise<FinalidadeComunicadoDto[]>;
  buscarFinalidade(ctx: ContextoTransacao, id: Id): Promise<FinalidadeComunicadoDto | null>;
  criarFinalidade(ctx: ContextoTransacao, dados: SalvarFinalidadeEntrada): Promise<FinalidadeComunicadoDto>;
  atualizarFinalidade(ctx: ContextoTransacao, id: Id, dados: SalvarFinalidadeEntrada): Promise<FinalidadeComunicadoDto>;
}
