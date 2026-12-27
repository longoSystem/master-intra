import type { Id, ListarCampanhasQuery, ListarIdeiasQuery, PaginacaoEntrada, ReferenciaDto, SituacaoIdeia } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ResumoPublicavel } from '../comum/servicoPublicavel.js';

export interface DadosCampanha {
  responsavelId: Id;
  inicioEm: Date;
  terminoEm: Date;
  aceitaAnonimo: boolean;
  premiacao: string | null;
}

export interface DadosCriterio {
  nome: string;
  descricao: string | null;
  peso: number;
}

export interface CriterioRegistro extends DadosCriterio {
  id: Id;
  ordem: number;
}

export interface CampanhaRegistro extends ResumoPublicavel, Omit<DadosCampanha, 'responsavelId'> {
  /** Id interno (`campanhas_ideias.id`); o público é o do conteúdo. */
  campanhaId: Id;
  descricaoHtml: string | null;
  responsavel: ReferenciaDto;
  encerradaEm: Date | null;
  criterios: readonly CriterioRegistro[];
  totalIdeias: number;
}

export interface NovaIdeia {
  /** Nulo em ideia anônima, que guarda só o hash do código de acompanhamento. */
  autorId: Id | null;
  codigoHash: string | null;
  titulo: string;
  descricaoHtml: string;
  anexoId: Id | null;
}

export interface IdeiaRegistro {
  id: Id;
  /** Id público da campanha. */
  campanha: { id: Id; titulo: string };
  titulo: string;
  descricaoHtml: string;
  autor: ReferenciaDto | null;
  anonima: boolean;
  situacao: SituacaoIdeia;
  anexoId: Id | null;
  premio: string | null;
  tarefaId: Id | null;
  criadoEm: Date;
  totalVotos: number;
  totalComentarios: number;
  votei: boolean;
}

export interface LeitorIdeias {
  /** `null` = gestão. Quem responde pela campanha a vê mesmo fora do público. */
  leitor: PerfilVisibilidade | null;
  usuarioId: Id;
  agora: Date;
}

export type FiltroCampanhas = ListarCampanhasQuery & LeitorIdeias;
export type FiltroIdeias = ListarIdeiasQuery & LeitorIdeias;

export interface ComentarioRegistro {
  id: Id;
  autor: ReferenciaDto;
  texto: string;
  criadoEm: Date;
}

export interface NotaIdeia {
  criterioId: Id;
  nota: number;
  comentario: string | null;
}

export interface RetornoRegistro {
  situacao: SituacaoIdeia;
  mensagem: string;
  criadoEm: Date;
}

export interface RepositorioIdeias {
  criarCampanha(ctx: ContextoTransacao, conteudoId: Id, dados: DadosCampanha, criterios: readonly DadosCriterio[]): Promise<Id>;
  /** `criterios` nulo mantém os atuais. */
  atualizarCampanha(ctx: ContextoTransacao, campanhaId: Id, dados: DadosCampanha, criterios: readonly DadosCriterio[] | null): Promise<void>;
  encerrarCampanha(ctx: ContextoTransacao, campanhaId: Id, quando: Date): Promise<void>;
  buscarCampanha(ctx: ContextoTransacao, conteudoId: Id): Promise<CampanhaRegistro | null>;
  listarCampanhas(ctx: ContextoTransacao, filtro: FiltroCampanhas): Promise<PaginaRegistros<CampanhaRegistro>>;
  temAvaliacoes(ctx: ContextoTransacao, campanhaId: Id): Promise<boolean>;

  enviar(ctx: ContextoTransacao, campanhaId: Id, ideia: NovaIdeia): Promise<Id>;
  buscar(ctx: ContextoTransacao, id: Id, usuarioId: Id | null): Promise<IdeiaRegistro | null>;
  buscarPorCodigo(ctx: ContextoTransacao, codigoHash: string): Promise<IdeiaRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroIdeias): Promise<PaginaRegistros<IdeiaRegistro>>;
  /** Serializa avaliação, decisão, prêmio e conversão da mesma ideia. */
  travar(ctx: ContextoTransacao, id: Id): Promise<void>;

  /** Idempotentes: um voto por pessoa. */
  votar(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void>;
  removerVoto(ctx: ContextoTransacao, id: Id, usuarioId: Id): Promise<void>;

  comentar(ctx: ContextoTransacao, id: Id, autorId: Id, texto: string): Promise<ComentarioRegistro>;
  comentarios(ctx: ContextoTransacao, id: Id, pagina: PaginacaoEntrada): Promise<PaginaRegistros<ComentarioRegistro>>;
  buscarComentario(ctx: ContextoTransacao, id: Id, comentarioId: Id): Promise<ComentarioRegistro | null>;
  excluirComentario(ctx: ContextoTransacao, comentarioId: Id, quando: Date): Promise<void>;

  avaliacoes(ctx: ContextoTransacao, id: Id): Promise<(NotaIdeia & { avaliadorId: Id })[]>;
  salvarAvaliacao(ctx: ContextoTransacao, id: Id, avaliadorId: Id, notas: readonly NotaIdeia[]): Promise<void>;
  definirSituacao(ctx: ContextoTransacao, id: Id, situacao: SituacaoIdeia, premio?: { premio: string; quando: Date }): Promise<void>;
  registrarRetorno(ctx: ContextoTransacao, id: Id, responsavelId: Id, situacao: SituacaoIdeia, mensagem: string): Promise<void>;
  retornos(ctx: ContextoTransacao, id: Id): Promise<RetornoRegistro[]>;
  vincularTarefa(ctx: ContextoTransacao, id: Id, tarefaId: Id): Promise<void>;

  /** Ideias sem decisão das campanhas do responsável, das mais antigas às mais novas. */
  aguardandoRetorno(ctx: ContextoTransacao, responsavelId: Id, limite: number): Promise<{ id: Id; titulo: string }[]>;
  /** Campanhas já encerradas com ideias sem decisão. */
  campanhasSemRetorno(ctx: ContextoTransacao, agora: Date): Promise<{ id: Id; titulo: string; responsavelId: Id }[]>;
}

export interface NovaTarefaDeIdeia {
  ideiaId: Id;
  titulo: string;
  descricaoHtml: string;
  criadorId: Id;
  responsavelId: Id;
  prazoEm: Date | null;
}

/** RF-IDE-08: implementado pelo módulo de tarefas na wave 05. */
export interface CriadorTarefas {
  criarDeIdeia(ctx: ContextoTransacao, tarefa: NovaTarefaDeIdeia): Promise<Id>;
}
