import type { Id, ModuloCodigo, SituacaoUsuario, TipoTermo } from '@master-intra/contratos';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';

/** Hash de senha (Argon2id). */
export interface HasherSenha {
  gerar(senha: string): Promise<string>;
  verificar(hash: string, senha: string): Promise<boolean>;
}

/** TOTP de 6 dígitos (RFC 6238). */
export interface ServicoTotp {
  gerarSegredo(): string;
  uri(conta: string, emissor: string, segredo: string): string;
  verificar(codigo: string, segredo: string): boolean;
}

/** Resolve o tenant pelo slug público (`empresa_identificadores`, sem contexto RLS). */
export interface ResolvedorEmpresa {
  resolverSlug(slug: string): Promise<Id | null>;
}

export interface UsuarioAuth {
  id: Id;
  nome: string;
  email: string;
  situacao: SituacaoUsuario;
  desligadoEm: Date | null;
  anonimizadoEm: Date | null;
}

export interface CredencialAuth {
  usuarioId: Id;
  senhaHash: string | null;
  exigeTrocaSenha: boolean;
  /** `null`: a senha inicial nunca foi trocada pelo usuário. */
  senhaAlteradaEm: Date | null;
  mfaSegredoCifrado: string | null;
  mfaAtivo: boolean;
  tentativasFalhas: number;
  bloqueadoAte: Date | null;
}

export type AtualizacaoCredencial = Partial<{
  senhaHash: string;
  exigeTrocaSenha: boolean;
  senhaAlteradaEm: Date;
  mfaSegredoCifrado: string | null;
  mfaAtivo: boolean;
  tentativasFalhas: number;
  bloqueadoAte: Date | null;
  ultimoLoginEm: Date;
}>;

export interface SessaoAuth {
  id: Id;
  usuarioId: Id;
  familiaId: string;
  dispositivo: string | null;
  criadoEm: Date;
  ultimoUsoEm: Date;
  expiraEm: Date;
  revogadaEm: Date | null;
}

export interface NovaSessao {
  usuarioId: Id;
  refreshHash: string;
  familiaId: string;
  dispositivo: string | null;
  ipHash: string | null;
  expiraEm: Date;
}

export interface TokenRecuperacao {
  id: Id;
  usuarioId: Id;
  expiraEm: Date;
  usadoEm: Date | null;
}

export interface TermoVigente {
  id: Id;
  tipo: TipoTermo;
  versao: number;
  titulo: string;
  conteudoHtml: string;
  vigenteDesde: Date;
}

export interface ModuloAtivo {
  codigo: ModuloCodigo;
  rotulo: string;
  icone: string;
  cor: string;
  ordem: number;
}

export interface ConfiguracaoLogin {
  nomeExibicao: string;
  logoChave: string | null;
  corPrimaria: string;
  corDestaque: string;
  banners: { id: Id; titulo: string; imagemChave: string; link: string | null; ordem: number }[];
}

/** Persistência de autenticação; toda chamada ocorre dentro do contexto RLS da empresa. */
export interface RepositorioAuth {
  empresaAtiva(contexto: ContextoTransacao): Promise<boolean>;
  buscarUsuarioPorEmail(contexto: ContextoTransacao, email: string): Promise<UsuarioAuth | null>;
  buscarUsuario(contexto: ContextoTransacao, id: Id): Promise<UsuarioAuth | null>;
  buscarCredencial(contexto: ContextoTransacao, usuarioId: Id): Promise<CredencialAuth | null>;
  atualizarCredencial(contexto: ContextoTransacao, usuarioId: Id, dados: AtualizacaoCredencial): Promise<void>;
  concluirPrimeiroAcesso(contexto: ContextoTransacao, usuarioId: Id): Promise<void>;

  criarSessao(contexto: ContextoTransacao, dados: NovaSessao): Promise<SessaoAuth>;
  buscarSessaoPorHash(contexto: ContextoTransacao, refreshHash: string): Promise<SessaoAuth | null>;
  buscarSessao(contexto: ContextoTransacao, id: Id): Promise<SessaoAuth | null>;
  tocarSessao(contexto: ContextoTransacao, id: Id, ultimoUsoEm: Date, expiraEm: Date): Promise<void>;
  revogarSessao(contexto: ContextoTransacao, id: Id, quando: Date, motivo: string): Promise<void>;
  revogarFamilia(contexto: ContextoTransacao, familiaId: string, quando: Date, motivo: string): Promise<void>;
  revogarSessoesUsuario(contexto: ContextoTransacao, usuarioId: Id, quando: Date, motivo: string, excetoSessaoId?: Id): Promise<number>;
  listarSessoesAtivas(contexto: ContextoTransacao, usuarioId: Id, agora: Date): Promise<SessaoAuth[]>;

  criarTokenRecuperacao(contexto: ContextoTransacao, usuarioId: Id, tokenHash: string, expiraEm: Date): Promise<void>;
  invalidarTokensRecuperacao(contexto: ContextoTransacao, usuarioId: Id, quando: Date): Promise<void>;
  buscarTokenRecuperacao(contexto: ContextoTransacao, tokenHash: string): Promise<TokenRecuperacao | null>;
  marcarTokenUsado(contexto: ContextoTransacao, id: Id, quando: Date): Promise<void>;

  listarTermosPendentes(contexto: ContextoTransacao, usuarioId: Id, agora: Date): Promise<TermoVigente[]>;
  registrarAceites(contexto: ContextoTransacao, usuarioId: Id, termoIds: readonly Id[], ipHash: string | null, quando: Date): Promise<void>;
  listarModulosAtivos(contexto: ContextoTransacao): Promise<ModuloAtivo[]>;
  buscarConfiguracaoLogin(contexto: ContextoTransacao, agora: Date): Promise<ConfiguracaoLogin | null>;
}

/** Port do provedor OIDC (adapter registrado apenas quando OIDC_ENABLED=true). */
export interface ProvedorOidc {
  urlAutorizacao(estado: string, nonce: string): Promise<string>;
  trocarCodigo(codigo: string, nonce: string): Promise<{ email: string; emailVerificado: boolean }>;
}
