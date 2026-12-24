import type { DadosComplementaresDto, Id, PaginacaoEntrada, TipoContatoExterno } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export interface Referencia {
  id: Id;
  nome: string;
}

/** Colaborador ativo do guia com as preferências de privacidade do titular (RN-CTT-01). */
export interface ColaboradorRegistro {
  id: Id;
  nome: string;
  email: string;
  telefone: string | null;
  ramal: string | null;
  avatarChave: string | null;
  cargo: Referencia | null;
  departamento: Referencia | null;
  unidade: Referencia | null;
  superior: Referencia | null;
  nascimento: Date | null;
  exibirEmail: boolean;
  exibirTelefone: boolean;
  exibirAniversario: boolean;
}

export interface FiltroDiretorio extends PaginacaoEntrada {
  /** Escopo Meu Departamento / Minha Unidade (já resolvido a partir do perfil do ator). */
  escopo: { departamentoId?: Id; unidadeId?: Id };
  letra?: string | undefined;
  nome?: string | undefined;
  /** Só casa com quem permite exibir o e-mail. */
  email?: string | undefined;
  palavraChave?: string | undefined;
  cargoId?: Id | undefined;
  departamentoId?: Id | undefined;
  unidadeId?: Id | undefined;
  direcao: Direcao;
}

/** Guia de colaboradores (RF-CTT-01..05): só ativos, internos e não anonimizados. */
export interface RepositorioDiretorio {
  /** `letras`: iniciais existentes no escopo (independente dos demais filtros). */
  listar(ctx: ContextoTransacao, filtro: FiltroDiretorio): Promise<PaginaRegistros<ColaboradorRegistro> & { letras: string[] }>;
  buscar(ctx: ContextoTransacao, usuarioId: Id): Promise<ColaboradorRegistro | null>;
}

export interface DadosContatoAgenda {
  tipo: TipoContatoExterno;
  nome: string;
  organizacao: string | null;
  cargo: string | null;
  email: string | null;
  telefone: string | null;
  celular: string | null;
  ramal: string | null;
  endereco: string | null;
  cidade: string | null;
  estado: string | null;
  observacoes: string | null;
  etiquetas: string[];
  dadosComplementares: DadosComplementaresDto | null;
  finalidadeComplementares: string | null;
}

export interface ContatoAgendaRegistro extends DadosContatoAgenda {
  id: Id;
  criadoEm: Date;
  atualizadoEm: Date;
}

export type ColunaOrdenacaoContato = 'nome' | 'organizacao' | 'criado_em';

export interface FiltroAgenda extends PaginacaoEntrada {
  tipo?: TipoContatoExterno | undefined;
  letra?: string | undefined;
  busca?: string | undefined;
  etiqueta?: string | undefined;
  ordenarPor: ColunaOrdenacaoContato;
  direcao: Direcao;
}

export interface CandidatoDuplicado {
  id: Id;
  nome: string;
  email: string | null;
  telefones: string[];
}

/** Agenda externa (RF-CTT-06..10). `chave` = e-mail/telefone normalizados (RF-CTT-08). */
export interface RepositorioAgenda {
  criar(ctx: ContextoTransacao, dados: DadosContatoAgenda, chave: string): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosContatoAgenda, chave: string): Promise<void>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<ContatoAgendaRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroAgenda): Promise<PaginaRegistros<ContatoAgendaRegistro>>;
  todos(ctx: ContextoTransacao, tipo?: TipoContatoExterno): Promise<ContatoAgendaRegistro[]>;
  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  /** Contatos ativos com o mesmo e-mail (minúsculo) ou telefone/celular (dígitos). */
  candidatosDuplicidade(ctx: ContextoTransacao, emails: readonly string[], telefones: readonly string[]): Promise<CandidatoDuplicado[]>;
}
