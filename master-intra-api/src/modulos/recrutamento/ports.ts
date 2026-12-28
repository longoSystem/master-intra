import type {
  Id,
  PaginacaoEntrada,
  StatusCandidatura,
  StatusVaga,
  TipoDivulgacaoVaga,
} from '@master-intra/contratos';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';

export interface EtapaVagaRegistro {
  id: Id;
  vagaId: Id;
  nome: string;
  ordem: number;
  sigilosaGestorAtual: boolean;
}

export interface VagaRegistro {
  id: Id;
  titulo: string;
  descricaoHtml: string;
  requisitosHtml: string | null;
  tipoDivulgacao: TipoDivulgacaoVaga;
  departamentoId: Id | null;
  cargoId: Id | null;
  unidadeId: Id | null;
  gestorId: Id;
  status: StatusVaga;
  etapaVisivelGestorOrdem: number | null;
  publicadaEm: Date | null;
  encerradaEm: Date | null;
  criadoEm: Date;
  etapas: EtapaVagaRegistro[];
}

export interface CandidatoRegistro {
  id: Id;
  nome: string;
  email: string;
  telefone: string | null;
  curriculoResumo: string | null;
  anexoCurriculoId: Id | null;
  aceitePrivacidadeEm: Date;
  eliminarEm: Date;
  usuarioId: Id | null;
  criadoEm: Date;
}

export interface CandidaturaRegistro {
  id: Id;
  vagaId: Id;
  etapaId: Id;
  etapaNome: string;
  etapaOrdem: number;
  candidatoId: Id | null;
  usuarioId: Id | null;
  nomeCandidato: string;
  emailCandidato: string | null;
  interna: boolean;
  sigilosa: boolean;
  status: StatusCandidatura;
  curriculoResumo: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface IndicacaoRegistro {
  id: Id;
  vagaId: Id;
  indicadoPorId: Id;
  candidatoId: Id | null;
  nomeIndicado: string;
  emailIndicado: string;
  observacoes: string | null;
  criadoEm: Date;
}

export interface AvaliacaoCandidatoRegistro {
  id: Id;
  candidaturaId: Id;
  avaliadorId: Id;
  nota: number | null;
  comentario: string | null;
  recomendacao: string | null;
  criadoEm: Date;
}

export interface FonteCurriculoPerfil {
  obterCurriculoColaborador(
    ctx: ContextoTransacao,
    usuarioId: Id,
  ): Promise<{ nome: string; email: string; resumo: string } | null>;
}

export interface RepositorioRecrutamento {
  criarVaga(
    ctx: ContextoTransacao,
    dados: {
      titulo: string;
      descricaoHtml: string;
      requisitosHtml: string | null;
      tipoDivulgacao: TipoDivulgacaoVaga;
      departamentoId: Id | null;
      cargoId: Id | null;
      unidadeId: Id | null;
      gestorId: Id;
      etapaVisivelGestorOrdem: number | null;
      etapas: Array<{ nome: string; ordem: number; sigilosaGestorAtual: boolean }>;
    },
  ): Promise<VagaRegistro>;
  atualizarVaga(
    ctx: ContextoTransacao,
    id: Id,
    dados: Partial<{
      titulo: string;
      descricaoHtml: string;
      requisitosHtml: string | null;
      tipoDivulgacao: TipoDivulgacaoVaga;
      departamentoId: Id | null;
      cargoId: Id | null;
      unidadeId: Id | null;
      gestorId: Id;
      status: StatusVaga;
      etapaVisivelGestorOrdem: number | null;
      publicadaEm: Date | null;
      encerradaEm: Date | null;
    }>,
  ): Promise<VagaRegistro | null>;
  buscarVagaPorId(ctx: ContextoTransacao, id: Id): Promise<VagaRegistro | null>;
  listarVagas(
    ctx: ContextoTransacao,
    filtro: { status?: StatusVaga; tipoDivulgacao?: TipoDivulgacaoVaga; termo?: string },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<VagaRegistro>>;

  buscarEtapaPorId(ctx: ContextoTransacao, vagaId: Id, etapaId: Id): Promise<EtapaVagaRegistro | null>;

  criarCandidato(
    ctx: ContextoTransacao,
    dados: {
      nome: string;
      email: string;
      telefone: string | null;
      curriculoResumo: string | null;
      anexoCurriculoId: Id | null;
      aceitePrivacidadeEm: Date;
      eliminarEm: Date;
      usuarioId: Id | null;
    },
  ): Promise<CandidatoRegistro>;
  buscarCandidatoPorId(ctx: ContextoTransacao, id: Id): Promise<CandidatoRegistro | null>;
  buscarCandidatoPorUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<CandidatoRegistro | null>;
  buscarCandidatoPorEmail(ctx: ContextoTransacao, email: string): Promise<CandidatoRegistro | null>;
  listarCandidatos(
    ctx: ContextoTransacao,
    filtro: { termo?: string; apenasInternos?: boolean },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<CandidatoRegistro>>;
  renovarPrivacidadeCandidato(
    ctx: ContextoTransacao,
    id: Id,
    aceiteEm: Date,
    eliminarEm: Date,
  ): Promise<CandidatoRegistro | null>;
  eliminarCandidatosExpirados(ctx: ContextoTransacao, antesDe: Date): Promise<number>;

  criarCandidatura(
    ctx: ContextoTransacao,
    dados: {
      vagaId: Id;
      etapaId: Id;
      candidatoId: Id | null;
      usuarioId: Id | null;
      interna: boolean;
      sigilosa: boolean;
      status: StatusCandidatura;
    },
  ): Promise<CandidaturaRegistro>;
  buscarCandidaturaPorId(ctx: ContextoTransacao, id: Id): Promise<CandidaturaRegistro | null>;
  buscarCandidaturaAtivaNaVaga(
    ctx: ContextoTransacao,
    vagaId: Id,
    ident: { usuarioId?: Id; candidatoId?: Id },
  ): Promise<CandidaturaRegistro | null>;
  listarCandidaturasDaVaga(
    ctx: ContextoTransacao,
    vagaId: Id,
    filtro: { etapaId?: Id; status?: StatusCandidatura },
    pag: PaginacaoEntrada,
  ): Promise<ResultadoPaginado<CandidaturaRegistro>>;
  listarTodasCandidaturasDaVaga(ctx: ContextoTransacao, vagaId: Id): Promise<CandidaturaRegistro[]>;
  listarMinhasCandidaturas(ctx: ContextoTransacao, usuarioId: Id): Promise<CandidaturaRegistro[]>;
  moverEtapaCandidatura(
    ctx: ContextoTransacao,
    id: Id,
    etapaId: Id,
    sigilosa: boolean,
  ): Promise<CandidaturaRegistro | null>;
  atualizarStatusCandidatura(
    ctx: ContextoTransacao,
    id: Id,
    status: StatusCandidatura,
  ): Promise<CandidaturaRegistro | null>;

  criarIndicacao(
    ctx: ContextoTransacao,
    dados: {
      vagaId: Id;
      indicadoPorId: Id;
      candidatoId: Id | null;
      nomeIndicado: string;
      emailIndicado: string;
      observacoes: string | null;
    },
  ): Promise<IndicacaoRegistro>;
  listarIndicacoesDaVaga(ctx: ContextoTransacao, vagaId: Id): Promise<IndicacaoRegistro[]>;

  criarAvaliacao(
    ctx: ContextoTransacao,
    dados: {
      candidaturaId: Id;
      avaliadorId: Id;
      nota: number | null;
      comentario: string | null;
      recomendacao: string | null;
    },
  ): Promise<AvaliacaoCandidatoRegistro>;
  listarAvaliacoesDaCandidatura(ctx: ContextoTransacao, candidaturaId: Id): Promise<AvaliacaoCandidatoRegistro[]>;

  ehGestorAtualDoColaborador(ctx: ContextoTransacao, gestorId: Id, colaboradorId: Id): Promise<boolean>;
}
