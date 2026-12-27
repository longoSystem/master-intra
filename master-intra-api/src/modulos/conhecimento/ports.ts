import type {
  AreaConhecimentoDto,
  AssuntoConhecimentoDto,
  Id,
  ListarConhecimentoQuery,
  MotivoPontuacaoConhecimento,
  PaginacaoEntrada,
  PontuacaoConhecimentoDto,
  ReferenciaDto,
  SalvarAreaConhecimentoEntrada,
  SalvarAssuntoConhecimentoEntrada,
  StatusAprovacaoConhecimento,
  TipoItemConhecimento,
} from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ResumoPublicavel } from '../comum/servicoPublicavel.js';

export interface ArquivoRegistro {
  id: Id;
  nome: string;
  tipoMime: string;
  tamanhoBytes: number;
}

export interface AprovacaoItem {
  statusAprovacao: StatusAprovacaoConhecimento;
  aprovadoPorId: Id | null;
  aprovadoEm: Date | null;
  motivoDevolucao: string | null;
}

export interface DadosItem {
  assuntoId: Id | null;
  areaId: Id | null;
  palavrasRelacionadas: string[];
  anexoId: Id | null;
  url: string | null;
  /** AAAA-MM-DD */
  venceEm: string | null;
}

export interface DadosVersao {
  titulo: string;
  corpoHtml: string | null;
  anexoId: Id | null;
  url: string | null;
  autorId: Id;
  resumoAlteracao: string | null;
}

export interface VersaoRegistro extends Omit<DadosVersao, 'autorId' | 'anexoId'> {
  numero: number;
  autor: ReferenciaDto;
  anexo: ArquivoRegistro | null;
  criadoEm: Date;
}

export interface DadosTopico {
  titulo: string;
  corpoHtml: string | null;
  arquivosIds: readonly Id[];
}

export interface TopicoRegistro {
  id: Id;
  titulo: string;
  corpoHtml: string | null;
  arquivos: ArquivoRegistro[];
}

/** `id` é o do conteúdo; `itemId`, o interno (`itens_conhecimento.id`). */
export interface ItemRegistro extends ResumoPublicavel {
  itemId: Id;
  tipo: TipoItemConhecimento;
  /** Texto completo da pergunta (`conteudos.resumo`). */
  pergunta: string | null;
  corpoHtml: string | null;
  assunto: ReferenciaDto | null;
  area: ReferenciaDto | null;
  palavrasRelacionadas: string[];
  anexo: ArquivoRegistro | null;
  url: string | null;
  venceEm: string | null;
  revisadoEm: Date | null;
  versaoAtual: number;
  statusAprovacao: StatusAprovacaoConhecimento;
  aprovadoPor: ReferenciaDto | null;
  motivoDevolucao: string | null;
  arquivadoEm: Date | null;
  criadoEm: Date;
  totalRespostas: number;
  possuiMelhorResposta: boolean;
  totalVisualizacoes: number;
}

export interface RespostaRegistro {
  id: Id;
  autor: ReferenciaDto;
  corpoHtml: string;
  melhor: boolean;
  criadoEm: Date;
}

/** `leitor` nulo = gestor do módulo (vê o publicado sem filtro de público). */
export interface LeitorConhecimento {
  leitor: PerfilVisibilidade | null;
  usuarioId: Id;
  agora: Date;
}
export type FiltroConhecimento = ListarConhecimentoQuery & LeitorConhecimento;

export interface NovaPontuacao {
  usuarioId: Id;
  itemId: Id;
  /** Só em RESPOSTA e MELHOR_RESPOSTA. */
  respostaId: Id | null;
  motivo: MotivoPontuacaoConhecimento;
  pontos: number;
}

export interface VencimentoItem {
  id: Id;
  titulo: string;
  autorId: Id;
  venceEm: string;
}

export interface RepositorioAreas {
  listarAreas(ctx: ContextoTransacao): Promise<AreaConhecimentoDto[]>;
  existeArea(ctx: ContextoTransacao, id: Id): Promise<boolean>;
  /** Cria (id nulo) ou altera; reaproveita o nome de uma área excluída. `null` se o nome já estiver em uso ou o id não existir. */
  salvarArea(ctx: ContextoTransacao, id: Id | null, dados: SalvarAreaConhecimentoEntrada): Promise<Id | null>;
  excluirArea(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
}

export interface RepositorioConhecimento {
  // Assuntos
  listarAssuntos(ctx: ContextoTransacao): Promise<AssuntoConhecimentoDto[]>;
  /** Mesma convenção de `salvarArea`. */
  salvarAssunto(ctx: ContextoTransacao, id: Id | null, dados: SalvarAssuntoConhecimentoEntrada): Promise<Id | null>;
  excluirAssunto(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  // Itens
  criar(ctx: ContextoTransacao, conteudoId: Id, tipo: TipoItemConhecimento, dados: DadosItem & AprovacaoItem): Promise<Id>;
  atualizar(ctx: ContextoTransacao, itemId: Id, dados: DadosItem & AprovacaoItem): Promise<void>;
  definirAprovacao(ctx: ContextoTransacao, itemId: Id, dados: AprovacaoItem): Promise<void>;
  revisar(ctx: ContextoTransacao, itemId: Id, venceEm: string | null, quando: Date): Promise<void>;
  buscar(ctx: ContextoTransacao, conteudoId: Id): Promise<ItemRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroConhecimento): Promise<PaginaRegistros<ItemRegistro>>;
  /** Publicados e visíveis que se parecem com a pergunta, por relevância (RF-BAS-02). */
  sugerir(ctx: ContextoTransacao, leitor: LeitorConhecimento, termo: string, limite: number): Promise<ItemRegistro[]>;
  assuntosPopulares(ctx: ContextoTransacao, leitor: LeitorConhecimento, limite: number): Promise<{ id: Id; nome: string; icone: string; total: number }[]>;
  totaisPorTipo(ctx: ContextoTransacao, leitor: LeitorConhecimento): Promise<{ tipo: TipoItemConhecimento; total: number }[]>;
  /** Publicados e não arquivados com vencimento até `ate`, inclusive. */
  vencimentos(ctx: ContextoTransacao, ate: string, autorId?: Id): Promise<VencimentoItem[]>;
  devolvidos(ctx: ContextoTransacao, autorId: Id): Promise<{ id: Id; titulo: string }[]>;

  // Tópicos, arquivos e compartilhamento
  topicos(ctx: ContextoTransacao, itemId: Id): Promise<TopicoRegistro[]>;
  gravarTopicos(ctx: ContextoTransacao, itemId: Id, topicos: readonly DadosTopico[]): Promise<void>;
  /** Todos os anexos vinculados ao conteúdo, exceto a capa. */
  arquivosVinculados(ctx: ContextoTransacao, conteudoId: Id): Promise<ArquivoRegistro[]>;
  compartilhados(ctx: ContextoTransacao, itemId: Id): Promise<ReferenciaDto[]>;
  gravarCompartilhados(ctx: ContextoTransacao, itemId: Id, usuariosIds: readonly Id[]): Promise<void>;

  // Versões (RF-BAS-17)
  criarVersao(ctx: ContextoTransacao, itemId: Id, numero: number, dados: DadosVersao): Promise<void>;
  versao(ctx: ContextoTransacao, itemId: Id, numero: number): Promise<VersaoRegistro | null>;
  versoes(ctx: ContextoTransacao, itemId: Id, pagina: PaginacaoEntrada): Promise<PaginaRegistros<VersaoRegistro>>;

  // Respostas
  respostas(ctx: ContextoTransacao, itemId: Id, pagina: PaginacaoEntrada): Promise<PaginaRegistros<RespostaRegistro>>;
  resposta(ctx: ContextoTransacao, itemId: Id, id: Id): Promise<RespostaRegistro | null>;
  melhorResposta(ctx: ContextoTransacao, itemId: Id): Promise<RespostaRegistro | null>;
  responder(ctx: ContextoTransacao, itemId: Id, autorId: Id, corpoHtml: string): Promise<Id>;
  definirMelhor(ctx: ContextoTransacao, id: Id, quando: Date | null): Promise<void>;
  excluirResposta(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  // Pontuação e buscas sem solução
  /** Sem efeito quando o motivo já foi pontuado para o item/resposta. */
  pontuar(ctx: ContextoTransacao, p: NovaPontuacao): Promise<void>;
  estornar(ctx: ContextoTransacao, respostaId: Id, motivos: readonly MotivoPontuacaoConhecimento[]): Promise<void>;
  pontosDe(ctx: ContextoTransacao, usuarioId: Id): Promise<number>;
  ranking(ctx: ContextoTransacao, pagina: PaginacaoEntrada): Promise<PaginaRegistros<PontuacaoConhecimentoDto>>;
  registrarSemSolucao(ctx: ContextoTransacao, dados: { usuarioId: Id; termo: string; totalSugestoes: number; itemId: Id }): Promise<void>;
}
