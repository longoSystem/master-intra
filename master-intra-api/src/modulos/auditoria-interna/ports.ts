import type {
  AcaoCorretivaDto,
  AuditoriaDto,
  CriarAcaoCorretivaEntrada,
  CriarAuditoriaEntrada,
  CriarNaoConformidadeEntrada,
  CriarPlanoAuditoriaEntrada,
  Id,
  ListarAuditoriasQuery,
  ModeloChecklistDto,
  NaoConformidadeDto,
  PlanoAuditoriaDto,
  RelatorioAuditoriaComparativoDto,
  RespostaAuditoriaEntrada,
  SalvarModeloChecklistEntrada,
  StatusAuditoriaInterna,
  StatusNaoConformidade,
} from '@master-intra/contratos';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';

export interface AuditoriaRegistro {
  id: Id;
  planoId: Id | null;
  modeloId: Id;
  departamentoId: Id;
  departamentoNome: string;
  auditorId: Id;
  auditorNome: string;
  titulo: string;
  dataPrevista: Date;
  realizadaEm: Date | null;
  notaFinal: number | null;
  status: StatusAuditoriaInterna;
  criadoEm: Date;
}

export interface NaoConformidadeRegistro {
  id: Id;
  auditoriaId: Id;
  respostaId: Id | null;
  descricao: string;
  responsavelId: Id;
  responsavelNome: string;
  prazo: Date;
  verificadorId: Id | null;
  verificadaEm: Date | null;
  eficaz: boolean | null;
  status: StatusNaoConformidade;
  criadoEm: Date;
}

export interface AcaoCorretivaRegistro {
  id: Id;
  naoConformidadeId: Id;
  descricao: string;
  responsavelId: Id;
  prazo: Date;
  concluidaEm: Date | null;
  evidencia: string | null;
}

export interface RepositorioAuditoriaInterna {
  departamentoDoUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<Id | null>;

  listarPlanos(ctx: ContextoTransacao): Promise<PlanoAuditoriaDto[]>;
  criarPlano(ctx: ContextoTransacao, criadoPorId: Id, dados: CriarPlanoAuditoriaEntrada): Promise<PlanoAuditoriaDto>;

  listarModelos(ctx: ContextoTransacao): Promise<ModeloChecklistDto[]>;
  buscarModelo(ctx: ContextoTransacao, id: Id): Promise<ModeloChecklistDto | null>;
  criarModelo(ctx: ContextoTransacao, dados: SalvarModeloChecklistEntrada): Promise<ModeloChecklistDto>;

  listarAuditorias(ctx: ContextoTransacao, query: ListarAuditoriasQuery): Promise<ResultadoPaginado<AuditoriaRegistro>>;
  buscarAuditoria(ctx: ContextoTransacao, id: Id): Promise<AuditoriaRegistro | null>;
  criarAuditoria(ctx: ContextoTransacao, dados: CriarAuditoriaEntrada): Promise<AuditoriaRegistro>;
  registrarExecucao(
    ctx: ContextoTransacao,
    auditoriaId: Id,
    respostas: readonly RespostaAuditoriaEntrada[],
    notaFinal: number,
    realizadaEm: Date,
  ): Promise<AuditoriaRegistro>;

  listarNaoConformidades(ctx: ContextoTransacao, auditoriaId?: Id, responsavelId?: Id): Promise<NaoConformidadeRegistro[]>;
  buscarNaoConformidade(ctx: ContextoTransacao, id: Id): Promise<NaoConformidadeRegistro | null>;
  criarNaoConformidade(ctx: ContextoTransacao, auditoriaId: Id, dados: CriarNaoConformidadeEntrada): Promise<NaoConformidadeRegistro>;
  atualizarNaoConformidade(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusNaoConformidade; verificadorId?: Id | null; verificadaEm?: Date | null; eficaz?: boolean | null },
  ): Promise<NaoConformidadeRegistro>;

  listarAcoes(ctx: ContextoTransacao, naoConformidadeId: Id): Promise<AcaoCorretivaRegistro[]>;
  buscarAcao(ctx: ContextoTransacao, id: Id): Promise<AcaoCorretivaRegistro | null>;
  criarAcao(ctx: ContextoTransacao, naoConformidadeId: Id, dados: CriarAcaoCorretivaEntrada): Promise<AcaoCorretivaRegistro>;
  concluirAcao(ctx: ContextoTransacao, id: Id, evidencia: string, concluidaEm: Date): Promise<AcaoCorretivaRegistro>;

  relatorioComparativo(ctx: ContextoTransacao, auditoriaId: Id): Promise<RelatorioAuditoriaComparativoDto | null>;
}

export type AuditoriaDtoAlias = AuditoriaDto;
export type NaoConformidadeDtoAlias = NaoConformidadeDto;
export type AcaoCorretivaDtoAlias = AcaoCorretivaDto;
