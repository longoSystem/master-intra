import type {
  ConsentimentoDto,
  CriarIncidenteLgpdEntrada,
  ExportacaoDadosTitularDto,
  GravidadeIncidente,
  IncidenteLgpdDto,
  ModoEliminacaoLgpd,
  OperacaoTratamentoDto,
  PoliticaPrivacidadeDto,
  SalvarOperacaoTratamentoEntrada,
  StatusIncidenteLgpd,
  StatusSolicitacaoLgpd,
  TipoSolicitacaoLgpd,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export type PoliticaVigente = NonNullable<PoliticaPrivacidadeDto['politica']>;

export interface SolicitacaoRegistro {
  id: number;
  protocolo: string;
  titularId: number;
  tipo: TipoSolicitacaoLgpd;
  status: StatusSolicitacaoLgpd;
  descricao: string | null;
  prazoEm: Date;
  respondidaEm: Date | null;
  resposta: string | null;
  responsavelId: number | null;
  criadoEm: Date;
}

export interface NovaSolicitacao {
  titularId: number;
  tipo: TipoSolicitacaoLgpd;
  descricao: string | null;
  protocolo: string;
  prazoEm: Date;
}

export interface FiltroSolicitacoes {
  titularId?: number;
  status?: StatusSolicitacaoLgpd;
  tipo?: TipoSolicitacaoLgpd;
  /** Somente abertas/em análise com prazo vencido antes desta data. */
  vencidasAntesDe?: Date;
  pagina: number;
  por_pagina: number;
}

export interface AlteracaoSolicitacao {
  status?: StatusSolicitacaoLgpd;
  responsavelId?: number | null;
  resposta?: string;
  respondidaEm?: Date;
}

export interface AlteracaoIncidente {
  status?: StatusIncidenteLgpd;
  gravidade?: GravidadeIncidente;
  descricao?: string;
  comunicadoAnpdEm?: Date | null;
  encerradoEm?: Date | null;
}

export type DadosTitular = ExportacaoDadosTitularDto['titular'];
export type ComentarioTitular = ExportacaoDadosTitularDto['comentarios'][number];

/** Port do módulo LGPD (RF-LGP-01..08). */
export interface RepositorioLgpd {
  politicaVigente(ctx: ContextoTransacao): Promise<PoliticaVigente | null>;
  listarOperacoes(ctx: ContextoTransacao, apenasAtivas: boolean): Promise<OperacaoTratamentoDto[]>;
  criarOperacao(ctx: ContextoTransacao, dados: SalvarOperacaoTratamentoEntrada): Promise<OperacaoTratamentoDto>;
  atualizarOperacao(ctx: ContextoTransacao, id: number, dados: SalvarOperacaoTratamentoEntrada): Promise<OperacaoTratamentoDto | null>;
  existeTratamento(ctx: ContextoTransacao, tratamento: string, excetoId?: number): Promise<boolean>;

  /** Sequencial por empresa e ano (contadores_empresa), base do protocolo único. */
  proximoSequencialProtocolo(ctx: ContextoTransacao, ano: number): Promise<number>;
  criarSolicitacao(ctx: ContextoTransacao, dados: NovaSolicitacao): Promise<SolicitacaoRegistro>;
  listarSolicitacoes(ctx: ContextoTransacao, filtro: FiltroSolicitacoes): Promise<PaginaRegistros<SolicitacaoRegistro>>;
  todasSolicitacoesDoTitular(ctx: ContextoTransacao, titularId: number): Promise<SolicitacaoRegistro[]>;
  buscarSolicitacao(ctx: ContextoTransacao, id: number): Promise<SolicitacaoRegistro | null>;
  atualizarSolicitacao(ctx: ContextoTransacao, id: number, dados: AlteracaoSolicitacao): Promise<SolicitacaoRegistro>;

  listarConsentimentos(ctx: ContextoTransacao, usuarioId: number): Promise<ConsentimentoDto[]>;
  /** false quando a base legal não existe, está inativa ou não é de consentimento. */
  registrarConsentimento(
    ctx: ContextoTransacao,
    usuarioId: number,
    entrada: { baseLegalId: number; concedido: boolean; versaoTexto: string | null; agora: Date },
  ): Promise<boolean>;

  dadosTitular(ctx: ContextoTransacao, usuarioId: number): Promise<DadosTitular | null>;
  comentariosDoTitular(ctx: ContextoTransacao, usuarioId: number): Promise<ComentarioTitular[]>;
  contarNotificacoes(ctx: ContextoTransacao, usuarioId: number): Promise<number>;
  /** Anonimiza (ou anonimiza + exclui conteúdo pessoal). Devolve o que foi mantido por guarda legal. */
  eliminarTitular(ctx: ContextoTransacao, usuarioId: number, modo: ModoEliminacaoLgpd, agora: Date): Promise<string[]>;

  listarIncidentes(ctx: ContextoTransacao, filtro: { status?: StatusIncidenteLgpd; pagina: number; por_pagina: number }): Promise<PaginaRegistros<IncidenteLgpdDto>>;
  criarIncidente(ctx: ContextoTransacao, dados: CriarIncidenteLgpdEntrada, registradoPorId: number): Promise<IncidenteLgpdDto>;
  buscarIncidente(ctx: ContextoTransacao, id: number): Promise<IncidenteLgpdDto | null>;
  atualizarIncidente(ctx: ContextoTransacao, id: number, dados: AlteracaoIncidente): Promise<IncidenteLgpdDto>;

  /** Descarte agendado (RF-LGP-07). */
  descartarRascunhosAntesDe(ctx: ContextoTransacao, antesDe: Date): Promise<number>;
  /** Remove registros de anexos excluídos antes da data; devolve as chaves de armazenamento. */
  descartarAnexosExcluidosAntesDe(ctx: ContextoTransacao, antesDe: Date): Promise<string[]>;
}
