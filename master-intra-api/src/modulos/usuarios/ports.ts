import type { Id, MovimentacaoDto, SituacaoUsuario, UsuarioDto } from '@master-intra/contratos';
import type { ContextoTransacao, ValorJson } from '../../compartilhado/ports/index.js';
import type { FiltroListagem, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';

export type ColunaOrdenacaoUsuario = 'nome' | 'email' | 'criado_em' | 'admissao';

export interface FiltroUsuarios extends FiltroListagem<ColunaOrdenacaoUsuario> {
  situacao?: SituacaoUsuario | undefined;
  unidadeId?: Id | undefined;
  departamentoId?: Id | undefined;
  cargoId?: Id | undefined;
}

/** Registro interno: DTO + CPF cifrado (nunca exposto sem decifrar e sem permissão). */
export interface UsuarioRegistro extends UsuarioDto {
  cpfCifrado: string | null;
  cpfHash: string | null;
  unidadesAcesso: Id[];
}

/** Campos persistíveis (null limpa, undefined mantém). */
export interface DadosUsuario {
  nome?: string;
  email?: string;
  cpfCifrado?: string | null;
  cpfHash?: string | null;
  matricula?: string | null;
  nascimento?: Date | null;
  admissao?: Date | null;
  superiorId?: Id | null;
  unidadeId?: Id | null;
  departamentoId?: Id | null;
  cargoId?: Id | null;
  ramal?: string | null;
  telefone?: string | null;
  externo?: boolean;
}

export interface PosicaoUsuario {
  cargoId: Id | null;
  departamentoId: Id | null;
  unidadeId: Id | null;
  superiorId: Id | null;
}

export interface AprovacaoPendente {
  solicitanteId: Id;
  assinatura: string;
}

export interface RepositorioUsuarios {
  listar(ctx: ContextoTransacao, filtro: FiltroUsuarios): Promise<PaginaRegistros<UsuarioDto>>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<UsuarioRegistro | null>;
  /** Todos os usuários não anonimizados (importação compara por chave). */
  listarParaImportacao(ctx: ContextoTransacao): Promise<UsuarioRegistro[]>;
  /** Campos únicos já usados por outro usuário (email, cpf, matricula). */
  camposEmUso(ctx: ContextoTransacao, dados: { email?: string; cpfHash?: string | null; matricula?: string | null }, ignorarId?: Id): Promise<string[]>;
  criar(ctx: ContextoTransacao, dados: DadosUsuario & { nome: string; email: string }): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosUsuario): Promise<void>;
  definirUnidadesAcesso(ctx: ContextoTransacao, id: Id, unidadeIds: readonly Id[]): Promise<void>;
  definirSituacao(ctx: ContextoTransacao, id: Id, situacao: SituacaoUsuario): Promise<void>;
  superiorDe(ctx: ContextoTransacao, id: Id): Promise<Id | null>;
  usuarioAtivo(ctx: ContextoTransacao, id: Id): Promise<boolean>;
  /** Fecha a movimentação vigente (vigente_ate) e abre a nova posição. */
  registrarMovimentacao(ctx: ContextoTransacao, usuarioId: Id, posicao: PosicaoUsuario, vigenteDesde: Date, registradoPorId: Id | null): Promise<void>;
  listarMovimentacoes(ctx: ContextoTransacao, usuarioId: Id): Promise<MovimentacaoDto[]>;
  /** Exige escopo ampliado `sessoes` na transação. */
  revogarSessoes(ctx: ContextoTransacao, usuarioId: Id, quando: Date, motivo: string): Promise<number>;
  criarAprovacao(ctx: ContextoTransacao, aprovacaoId: string, tipo: string, carga: ValorJson): Promise<void>;
  buscarAprovacao(ctx: ContextoTransacao, aprovacaoId: string, tipo: string): Promise<AprovacaoPendente | null>;
  concluirAprovacao(ctx: ContextoTransacao, aprovacaoId: string, tipo: string, quando: Date): Promise<void>;
}

/** RF-ADM-10: cada módulo que possui atividades atribuídas a uma pessoa registra um transferidor. */
export interface TransferidorAtividades {
  readonly tipo: string;
  transferir(ctx: ContextoTransacao, origemId: Id, destinoId: Id): Promise<number>;
}
