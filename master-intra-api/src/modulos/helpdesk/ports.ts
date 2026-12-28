import type {
  CategoriaChamadoDto,
  ChamadoAvaliacaoDto,
  ChamadoInteracaoDto,
  GrupoAtendimentoDto,
  Id,
  ListarChamadosQuery,
  NivelImpactoUrgencia,
  PainelHelpDeskDto,
  PrioridadeChamado,
  SalvarCategoriaChamadoEntrada,
  SalvarGrupoAtendimentoEntrada,
  StatusChamado,
  SugestaoArtigoHelpDeskDto,
} from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';

export interface ChamadoRegistro {
  id: Id;
  numero: number;
  solicitanteId: Id;
  solicitanteNome: string;
  grupoId: Id;
  grupoNome: string;
  categoriaId: Id;
  categoriaNome: string;
  atendenteId: Id | null;
  atendenteNome: string | null;
  titulo: string;
  descricaoHtml: string;
  impacto: NivelImpactoUrgencia;
  urgencia: NivelImpactoUrgencia;
  prioridade: PrioridadeChamado;
  status: StatusChamado;
  slaRespostaAte: Date;
  slaSolucaoAte: Date;
  primeiraRespostaEm: Date | null;
  pausadoEm: Date | null;
  tempoPausadoSegundos: number;
  resolvidoEm: Date | null;
  encerradoEm: Date | null;
  criadoEm: Date;
}

export interface DadosNovoChamado {
  solicitanteId: Id;
  grupoId: Id;
  categoriaId: Id;
  titulo: string;
  descricaoHtml: string;
  impacto: NivelImpactoUrgencia;
  urgencia: NivelImpactoUrgencia;
  prioridade: PrioridadeChamado;
  slaRespostaAte: Date;
  slaSolucaoAte: Date;
}

export interface AtualizacaoChamado {
  grupoId?: Id;
  atendenteId?: Id | null;
  status?: StatusChamado;
  slaRespostaAte?: Date;
  slaSolucaoAte?: Date;
  primeiraRespostaEm?: Date | null;
  pausadoEm?: Date | null;
  tempoPausadoSegundos?: number;
  resolvidoEm?: Date | null;
  encerradoEm?: Date | null;
}

export interface FiltroChamados {
  status?: StatusChamado;
  grupoId?: Id;
  prioridade?: PrioridadeChamado;
  solicitanteOuAtendenteId?: Id;
  busca?: string;
}

export interface FonteFlagModulo {
  /** Decisão 13.5: retorna `true` apenas se o módulo estiver explicitamente ativo para a empresa/unidade. */
  moduloAtivo(ctx: ContextoTransacao, codigo: string, unidadeId: Id | null): Promise<boolean>;
  unidadeDoUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<{ unidadeId: Id | null; fuso: string } | null>;
}

export interface FonteArtigosConhecimento {
  sugerirParaHelpDesk(ator: UsuarioAutenticado, termo: string): Promise<SugestaoArtigoHelpDeskDto[]>;
}

export interface RepositorioHelpDesk {
  listarGrupos(ctx: ContextoTransacao): Promise<GrupoAtendimentoDto[]>;
  buscarGrupo(ctx: ContextoTransacao, id: Id): Promise<GrupoAtendimentoDto | null>;
  criarGrupo(ctx: ContextoTransacao, dados: SalvarGrupoAtendimentoEntrada): Promise<GrupoAtendimentoDto>;
  atualizarGrupo(ctx: ContextoTransacao, id: Id, dados: SalvarGrupoAtendimentoEntrada): Promise<GrupoAtendimentoDto>;

  listarCategorias(ctx: ContextoTransacao, grupoId?: Id): Promise<CategoriaChamadoDto[]>;
  buscarCategoria(ctx: ContextoTransacao, id: Id): Promise<CategoriaChamadoDto | null>;
  criarCategoria(ctx: ContextoTransacao, dados: SalvarCategoriaChamadoEntrada): Promise<CategoriaChamadoDto>;
  atualizarCategoria(ctx: ContextoTransacao, id: Id, dados: SalvarCategoriaChamadoEntrada): Promise<CategoriaChamadoDto>;

  listarChamados(
    ctx: ContextoTransacao,
    filtro: FiltroChamados,
    paginacao: Pick<ListarChamadosQuery, 'pagina' | 'por_pagina'>,
  ): Promise<ResultadoPaginado<ChamadoRegistro>>;
  buscarChamado(ctx: ContextoTransacao, id: Id): Promise<ChamadoRegistro | null>;
  criarChamado(ctx: ContextoTransacao, dados: DadosNovoChamado): Promise<ChamadoRegistro>;
  atualizarChamado(ctx: ContextoTransacao, id: Id, dados: AtualizacaoChamado): Promise<ChamadoRegistro>;

  listarInteracoes(ctx: ContextoTransacao, chamadoId: Id, incluirInternas: boolean): Promise<ChamadoInteracaoDto[]>;
  criarInteracao(
    ctx: ContextoTransacao,
    chamadoId: Id,
    autorId: Id,
    interna: boolean,
    mensagem: string,
    anexoId: Id | null,
  ): Promise<ChamadoInteracaoDto>;

  salvarAvaliacao(
    ctx: ContextoTransacao,
    chamadoId: Id,
    usuarioId: Id,
    nota: number,
    comentario: string | null,
  ): Promise<ChamadoAvaliacaoDto>;
  painel(ctx: ContextoTransacao): Promise<PainelHelpDeskDto>;
  listarResolvidosParaEncerramento(ctx: ContextoTransacao): Promise<ChamadoRegistro[]>;
}
