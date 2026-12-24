import type {
  ContatoPerfilDto,
  CriarSolicitacaoLgpdEntrada,
  DadosItemCurriculo,
  DadosPessoaisDto,
  EscopoConcessaoFicha,
  Id,
  PrivacidadePerfilDto,
  SolicitacaoLgpdDto,
  SugestaoEtiquetaDto,
  TalentoDto,
  TipoEtiqueta,
  TipoItemCurriculo,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

/** Dados cadastrais (RH/integração — RN-PER-01) usados no cabeçalho do perfil. */
export interface PessoaRegistro {
  id: Id;
  nome: string;
  email: string;
  ativo: boolean;
  externo: boolean;
  nascimento: Date | null;
  admissao: Date | null;
  ramal: string | null;
  telefone: string | null;
  avatarChave: string | null;
  superior: { id: Id; nome: string } | null;
  cargo: { id: Id; nome: string } | null;
  departamento: { id: Id; nome: string } | null;
  unidade: { id: Id; nome: string } | null;
}

/** Dados editáveis pelo próprio colaborador (RF-PER-02/03). */
export interface DadosPerfilRegistro {
  dadosPessoais: DadosPessoaisDto;
  contato: ContatoPerfilDto;
}

export interface ItemCurriculoRegistro {
  id: Id;
  usuarioId: Id;
  tipo: TipoItemCurriculo;
  ordem: number;
  dados: DadosItemCurriculo;
  atualizadoEm: Date;
}

export interface NoOrganogramaRegistro {
  id: Id;
  nome: string;
  superiorId: Id | null;
  cargo: string | null;
  departamento: string | null;
  subordinadosTotal: number;
}

export interface FiltroTalentos {
  pagina: number;
  por_pagina: number;
  habilidade?: string | undefined;
  formacao?: string | undefined;
  experiencia?: string | undefined;
}

/** Port de persistência do perfil do colaborador. */
export interface RepositorioPerfil {
  /** Pessoa da empresa do contexto (RLS) ou `null`. */
  pessoa(ctx: ContextoTransacao, id: Id): Promise<PessoaRegistro | null>;
  dadosPerfil(ctx: ContextoTransacao, usuarioId: Id): Promise<DadosPerfilRegistro>;
  salvarDadosPerfil(ctx: ContextoTransacao, usuarioId: Id, dados: DadosPerfilRegistro): Promise<void>;
  /** Preferências de privacidade (padrão: tudo visível). */
  privacidade(ctx: ContextoTransacao, usuarioId: Id): Promise<PrivacidadePerfilDto>;
  salvarPrivacidade(ctx: ContextoTransacao, usuarioId: Id, privacidade: PrivacidadePerfilDto): Promise<void>;
  etiquetas(ctx: ContextoTransacao, usuarioId: Id): Promise<{ tipo: TipoEtiqueta; nome: string }[]>;
  substituirEtiquetas(ctx: ContextoTransacao, usuarioId: Id, tipo: TipoEtiqueta, nomes: readonly string[]): Promise<void>;
  /** Mais usadas no departamento (`departamentoId`) ou na empresa (`null`). */
  sugestoesEtiqueta(ctx: ContextoTransacao, tipo: TipoEtiqueta, departamentoId: Id | null, termo: string | undefined, limite: number): Promise<SugestaoEtiquetaDto[]>;
  curriculo(ctx: ContextoTransacao, usuarioId: Id): Promise<ItemCurriculoRegistro[]>;
  itemCurriculo(ctx: ContextoTransacao, id: Id): Promise<ItemCurriculoRegistro | null>;
  criarItemCurriculo(ctx: ContextoTransacao, usuarioId: Id, ordem: number, dados: DadosItemCurriculo): Promise<Id>;
  atualizarItemCurriculo(ctx: ContextoTransacao, id: Id, ordem: number, dados: DadosItemCurriculo): Promise<void>;
  excluirItemCurriculo(ctx: ContextoTransacao, id: Id): Promise<void>;
  /** Anexo enviado pelo próprio usuário (certificado) — `null` se não existir ou for de outro. */
  anexoDoUsuario(ctx: ContextoTransacao, anexoId: Id, usuarioId: Id): Promise<{ mime: string } | null>;
  /** Nó ativo do organograma. */
  no(ctx: ContextoTransacao, id: Id): Promise<NoOrganogramaRegistro | null>;
  subordinados(ctx: ContextoTransacao, superiorId: Id): Promise<NoOrganogramaRegistro[]>;
  buscarPessoas(ctx: ContextoTransacao, termo: string, limite: number): Promise<NoOrganogramaRegistro[]>;
  buscarTalentos(ctx: ContextoTransacao, filtro: FiltroTalentos): Promise<PaginaRegistros<TalentoDto>>;
  /** Colaboradores ativos internos (opcionalmente só dos departamentos informados). */
  ativos(ctx: ContextoTransacao, departamentoIds: readonly Id[]): Promise<Id[]>;
}

/** Valores cifrados campo a campo (RNF-SEG-05): chave do campo → texto cifrado. */
export type CamposCifrados = Record<string, string>;

export interface ConcessaoRegistro {
  id: Id;
  titularId: Id;
  autorizado: { id: Id; nome: string };
  escopo: EscopoConcessaoFicha;
  concedidoEm: Date;
  expiraEm: Date | null;
  revogadoEm: Date | null;
}

/**
 * Port da ficha médica. Em produção a RLS (000200) também restringe as linhas ao
 * titular ou a um autorizado com concessão válida — não há bypass administrativo.
 */
export interface RepositorioFichaMedica {
  ficha(ctx: ContextoTransacao, titularId: Id): Promise<{ id: Id; campos: CamposCifrados; atualizadoEm: Date } | null>;
  salvarFicha(ctx: ContextoTransacao, titularId: Id, campos: CamposCifrados): Promise<Id>;
  contatos(ctx: ContextoTransacao, titularId: Id): Promise<CamposCifrados[]>;
  substituirContatos(ctx: ContextoTransacao, titularId: Id, contatos: readonly CamposCifrados[]): Promise<void>;
  /**
   * Escopo da concessão válida (`revogado_em IS NULL AND (expira_em IS NULL OR expira_em > agora)`,
   * titular e autorizado ativos na mesma empresa) ou `null`.
   */
  concessaoVigente(ctx: ContextoTransacao, titularId: Id, autorizadoId: Id, agora: Date): Promise<EscopoConcessaoFicha | null>;
  concessoes(ctx: ContextoTransacao, titularId: Id): Promise<ConcessaoRegistro[]>;
  concessao(ctx: ContextoTransacao, id: Id): Promise<ConcessaoRegistro | null>;
  /** Existe concessão não revogada (índice único parcial). */
  existeConcessaoAtiva(ctx: ContextoTransacao, titularId: Id, autorizadoId: Id, agora: Date): Promise<boolean>;
  criarConcessao(ctx: ContextoTransacao, dados: { titularId: Id; autorizadoId: Id; escopo: EscopoConcessaoFicha; expiraEm: Date | null; concedidoEm: Date }): Promise<Id>;
  revogarConcessao(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
}

/** Encaminha a solicitação de remoção ao módulo LGPD (RF-PER-16). */
export interface SolicitanteLgpd {
  criarSolicitacao(ator: UsuarioAutenticado, entrada: CriarSolicitacaoLgpdEntrada, meta: MetadadosRequisicao): Promise<SolicitacaoLgpdDto>;
}
