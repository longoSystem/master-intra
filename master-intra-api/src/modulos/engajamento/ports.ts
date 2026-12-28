import type {
  Id,
  ModeracaoPublicacao,
  PaginacaoEntrada,
  PapelComunidade,
  ReferenciaDto,
  StatusMembroComunidade,
  TipoComunidade,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export type TipoRecursoEngajamento = 'STORY' | 'RECONHECIMENTO' | 'CLASSIFICADO' | 'COMUNIDADE';

export interface StoryRegistro {
  id: Id;
  autor: ReferenciaDto;
  anexoId: Id;
  legenda: string | null;
  expiraEm: Date;
  moderacao: ModeracaoPublicacao;
  criadoEm: Date;
}

export interface ReconhecimentoRegistro {
  id: Id;
  remetente: ReferenciaDto;
  destinatario: ReferenciaDto;
  valorEmpresa: string;
  mensagem: string;
  compartilharFeed: boolean;
  conteudoId: Id | null;
  competenciaReferencia: Date;
  moderacao: ModeracaoPublicacao;
  criadoEm: Date;
}

export interface SeloPerfilRegistro {
  id: Id;
  usuarioId: Id;
  reconhecimentoId: Id;
  valorEmpresa: string;
  concedidoEm: Date;
}

export interface ClassificadoRegistro {
  id: Id;
  autor: ReferenciaDto;
  titulo: string;
  categoria: string;
  descricao: string;
  precoCentavos: number | null;
  contato: string;
  anexoId: Id | null;
  expiraEm: Date;
  moderacao: ModeracaoPublicacao;
  criadoEm: Date;
}

export interface ComunidadeMembroRegistro {
  usuario: ReferenciaDto;
  papel: PapelComunidade;
  status: StatusMembroComunidade;
  criadoEm: Date;
}

export interface ComunidadeRegistro {
  id: Id;
  nome: string;
  slug: string;
  descricao: string | null;
  tipo: TipoComunidade;
  criadoPorId: Id;
  moderacao: ModeracaoPublicacao;
  totalMembrosAtivos: number;
  meuStatus: StatusMembroComunidade | null;
  meuPapel: PapelComunidade | null;
  criadoEm: Date;
}

export interface PendenciaComunidade {
  comunidadeId: Id;
  nome: string;
  criadoEm: Date;
}

export interface RepositorioEngajamento {
  // Stories
  criarStory(ctx: ContextoTransacao, dados: { autorId: Id; anexoId: Id; legenda: string | null; expiraEm: Date }): Promise<Id>;
  buscarStory(ctx: ContextoTransacao, id: Id): Promise<StoryRegistro | null>;
  listarStoriesAtivos(ctx: ContextoTransacao, agora: Date, moderador: boolean, usuarioId: Id): Promise<StoryRegistro[]>;
  excluirStory(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  vincularAnexoMidiaStory(ctx: ContextoTransacao, anexoId: Id, storyId: Id, autorId: Id): Promise<boolean>;

  // Reconhecimentos
  contarReconhecimentosMes(ctx: ContextoTransacao, remetenteId: Id, competenciaInicio: Date): Promise<number>;
  usuarioAtivo(ctx: ContextoTransacao, usuarioId: Id): Promise<boolean>;
  criarReconhecimento(
    ctx: ContextoTransacao,
    dados: {
      remetenteId: Id;
      destinatarioId: Id;
      valorEmpresa: string;
      mensagem: string;
      compartilharFeed: boolean;
      conteudoId: Id | null;
      competenciaReferencia: Date;
      agora: Date;
    },
  ): Promise<Id>;
  buscarReconhecimento(ctx: ContextoTransacao, id: Id): Promise<ReconhecimentoRegistro | null>;
  listarReconhecimentos(
    ctx: ContextoTransacao,
    moderador: boolean,
    usuarioId: Id,
    paginacao: PaginacaoEntrada,
  ): Promise<PaginaRegistros<ReconhecimentoRegistro>>;
  listarSelosUsuario(ctx: ContextoTransacao, usuarioId: Id): Promise<SeloPerfilRegistro[]>;

  // Classificados
  criarClassificado(
    ctx: ContextoTransacao,
    dados: {
      autorId: Id;
      titulo: string;
      categoria: string;
      descricao: string;
      precoCentavos: number | null;
      contato: string;
      anexoId: Id | null;
      expiraEm: Date;
    },
  ): Promise<Id>;
  atualizarClassificado(
    ctx: ContextoTransacao,
    id: Id,
    dados: { titulo: string; categoria: string; descricao: string; precoCentavos: number | null; contato: string },
  ): Promise<void>;
  buscarClassificado(ctx: ContextoTransacao, id: Id): Promise<ClassificadoRegistro | null>;
  listarClassificados(
    ctx: ContextoTransacao,
    agora: Date,
    moderador: boolean,
    usuarioId: Id,
    filtro: PaginacaoEntrada & { categoria?: string | undefined; termo?: string | undefined },
  ): Promise<PaginaRegistros<ClassificadoRegistro>>;
  excluirClassificado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  // Comunidades
  criarComunidade(
    ctx: ContextoTransacao,
    dados: { nome: string; slug: string; descricao: string | null; tipo: TipoComunidade; criadoPorId: Id },
  ): Promise<Id>;
  buscarComunidade(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<ComunidadeRegistro | null>;
  listarComunidades(
    ctx: ContextoTransacao,
    moderador: boolean,
    usuarioId: Id,
    paginacao: PaginacaoEntrada,
  ): Promise<PaginaRegistros<ComunidadeRegistro>>;
  upsertMembroComunidade(
    ctx: ContextoTransacao,
    comunidadeId: Id,
    usuarioId: Id,
    papel: PapelComunidade,
    status: StatusMembroComunidade,
  ): Promise<void>;
  listarMembrosComunidade(ctx: ContextoTransacao, comunidadeId: Id): Promise<ComunidadeMembroRegistro[]>;
  buscarMembroComunidade(ctx: ContextoTransacao, comunidadeId: Id, usuarioId: Id): Promise<ComunidadeMembroRegistro | null>;
  removerMembroComunidade(ctx: ContextoTransacao, comunidadeId: Id, usuarioId: Id): Promise<void>;
  listarConvitesPendentes(ctx: ContextoTransacao, usuarioId: Id): Promise<PendenciaComunidade[]>;

  // Moderação unificada (RF-ENG-06)
  atualizarModeracao(ctx: ContextoTransacao, tipo: TipoRecursoEngajamento, id: Id, moderacao: ModeracaoPublicacao): Promise<boolean>;
}
