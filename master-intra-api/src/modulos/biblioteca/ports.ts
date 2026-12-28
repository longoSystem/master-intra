import type {
  CriarExemplarEntrada,
  EmprestimoDto,
  ExemplarDto,
  Id,
  ListarEmprestimosQuery,
  ListarObrasQuery,
  ObraAvaliacaoDto,
  ObraDto,
  RegrasBibliotecaDto,
  ReservaObraDto,
  SalvarObraEntrada,
  StatusEmprestimo,
  StatusReservaObra,
} from '@master-intra/contratos';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';

export interface ExemplarRegistro {
  id: Id;
  obraId: Id;
  obraTitulo: string;
  codigoPatrimonio: string;
  unidadeId: Id | null;
  disponivel: boolean;
}

export interface EmprestimoRegistro {
  id: Id;
  exemplarId: Id;
  obraId: Id;
  obraTitulo: string;
  codigoPatrimonio: string;
  usuarioId: Id;
  retiradoEm: Date;
  prazoEm: Date;
  renovacoes: number;
  devolvidoEm: Date | null;
  status: StatusEmprestimo;
}

export interface ReservaObraRegistro {
  id: Id;
  obraId: Id;
  obraTitulo: string;
  usuarioId: Id;
  posicaoFila: number;
  status: StatusReservaObra;
  notificadoEm: Date | null;
  criadoEm: Date;
}

export interface RepositorioBiblioteca {
  listarObras(ctx: ContextoTransacao, query: ListarObrasQuery): Promise<ResultadoPaginado<ObraDto>>;
  buscarObra(ctx: ContextoTransacao, id: Id): Promise<ObraDto | null>;
  criarObra(ctx: ContextoTransacao, dados: SalvarObraEntrada): Promise<ObraDto>;
  atualizarObra(ctx: ContextoTransacao, id: Id, dados: SalvarObraEntrada): Promise<ObraDto>;

  listarExemplares(ctx: ContextoTransacao, obraId: Id): Promise<ExemplarDto[]>;
  buscarExemplar(ctx: ContextoTransacao, id: Id): Promise<ExemplarRegistro | null>;
  criarExemplar(ctx: ContextoTransacao, obraId: Id, dados: CriarExemplarEntrada): Promise<ExemplarDto>;
  definirDisponibilidadeExemplar(ctx: ContextoTransacao, id: Id, disponivel: boolean): Promise<void>;

  listarEmprestimos(ctx: ContextoTransacao, query: ListarEmprestimosQuery): Promise<ResultadoPaginado<EmprestimoRegistro>>;
  buscarEmprestimo(ctx: ContextoTransacao, id: Id): Promise<EmprestimoRegistro | null>;
  contarEmprestimosAtivos(ctx: ContextoTransacao, usuarioId: Id): Promise<number>;
  possuiEmprestimoAtrasado(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<boolean>;
  criarEmprestimo(ctx: ContextoTransacao, exemplarId: Id, usuarioId: Id, retiradoEm: Date, prazoEm: Date): Promise<EmprestimoRegistro>;
  atualizarEmprestimo(
    ctx: ContextoTransacao,
    id: Id,
    dados: { prazoEm?: Date; renovacoes?: number; devolvidoEm?: Date | null; status?: StatusEmprestimo },
  ): Promise<EmprestimoRegistro>;
  listarEmprestimosAtivosParaAviso(ctx: ContextoTransacao): Promise<EmprestimoRegistro[]>;

  contarReservasAguardando(ctx: ContextoTransacao, obraId: Id): Promise<number>;
  proximaReservaAguardando(ctx: ContextoTransacao, obraId: Id): Promise<ReservaObraRegistro | null>;
  listarReservasUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<ReservaObraRegistro[]>;
  criarReserva(ctx: ContextoTransacao, obraId: Id, usuarioId: Id): Promise<ReservaObraRegistro>;
  atualizarReserva(
    ctx: ContextoTransacao,
    id: Id,
    dados: { status: StatusReservaObra; notificadoEm?: Date | null },
  ): Promise<ReservaObraRegistro>;

  listarAvaliacoes(ctx: ContextoTransacao, obraId: Id): Promise<ObraAvaliacaoDto[]>;
  salvarAvaliacao(ctx: ContextoTransacao, obraId: Id, usuarioId: Id, nota: number, comentario: string | null): Promise<ObraAvaliacaoDto>;
}

export interface FonteRegrasBiblioteca {
  obterRegras(ctx: ContextoTransacao): Promise<RegrasBibliotecaDto>;
  salvarRegras(ctx: ContextoTransacao, regras: RegrasBibliotecaDto): Promise<RegrasBibliotecaDto>;
}

export type EmprestimoParaDto = EmprestimoDto;
export type ReservaParaDto = ReservaObraDto;
