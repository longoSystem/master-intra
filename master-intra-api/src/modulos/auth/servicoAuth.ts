import { randomUUID, randomBytes } from 'node:crypto';
import {
  ChaveParametro,
  configuracaoSegurancaSchema,
  EtapaLogin,
  SituacaoUsuario,
  type AceitarTermosEntrada,
  type ConfiguracaoSegurancaDto,
  type EsqueciSenhaEntrada,
  type EuResposta,
  type Id,
  type LoginConfigResposta,
  type LoginEntrada,
  type LoginMfaEntrada,
  type LoginResposta,
  type MfaAtivarResposta,
  type RedefinirSenhaEntrada,
  type SessaoResposta,
  type TermoPendente,
  type TokenAcesso,
  type TrocarSenhaEntrada,
} from '@master-intra/contratos';
import { ehAdministrador, type MetadadosRequisicao, type UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoAutenticado, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { AutenticadorRequisicao } from '../../compartilhado/http/guardas.js';
import { lerParametro, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type {
  CifraCampos,
  ContextoTransacao,
  RegistradorAuditoria,
  Relogio,
  ServicoEmail,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { assinarJwt, verificarJwt } from '../../compartilhado/seguranca/jwt.js';
import { empresaDoTokenOpaco, gerarTokenOpaco, hashTokenOpaco } from '../../compartilhado/seguranca/tokenOpaco.js';
import { hmacComPepper } from '../../compartilhado/utilitarios/hash.js';
import type { RepositorioAcessos } from '../acessos/ports.js';
import { validarPoliticaSenha } from './politicaSenha.js';
import type { CredencialAuth, HasherSenha, ResolvedorEmpresa, RepositorioAuth, ServicoTotp, UsuarioAuth } from './ports.js';

/** Mensagem única para qualquer falha de login (não revela se e-mail/empresa existem). */
export const MENSAGEM_LOGIN_INVALIDO = 'E-mail, senha ou empresa inválidos.';
const MENSAGEM_ESQUECI_SENHA = 'Se o e-mail estiver cadastrado, você receberá as instruções para redefinir a senha.';
const MENSAGEM_TOKEN_INVALIDO = 'O link de redefinição é inválido ou expirou. Solicite um novo.';
const VALIDADE_DESAFIO_MFA_SEGUNDOS = 300;
const INTERVALO_TOQUE_SESSAO_MS = 60_000;
const ESCOPO_AUTH = ['credenciais_usuario', 'sessoes'] as const;

/** Conta com senha local vence no prazo da empresa; senha inicial nunca trocada conta como vencida. */
function senhaVencida(
  credencial: Pick<CredencialAuth, 'senhaHash' | 'senhaAlteradaEm'>,
  seguranca: ConfiguracaoSegurancaDto | null,
  agora: Date,
): boolean {
  const dias = seguranca?.senha_expira_dias ?? null;
  if (dias === null || credencial.senhaHash === null) return false;
  return credencial.senhaAlteradaEm === null || agora.getTime() - credencial.senhaAlteradaEm.getTime() > dias * 86_400_000;
}

export interface ConfiguracaoAuth {
  segredoAcesso: string;
  segredoRefresh: string;
  validadeAcessoSegundos: number;
  ociosidadeAdminMinutos: number;
  ociosidadePadraoMinutos: number;
  maxTentativas: number;
  bloqueioMinutos: number;
  recuperacaoMinutos: number;
  emissorMfa: string;
  pepper: string;
  urlWeb: string | undefined;
  ssoHabilitado: boolean;
}

export interface DependenciasServicoAuth {
  uow: UnidadeTrabalho;
  repositorio: RepositorioAuth;
  acessos: Pick<RepositorioAcessos, 'carregarAutorizacao'>;
  parametros: RepositorioParametros;
  hasher: HasherSenha;
  totp: ServicoTotp;
  cifra: CifraCampos;
  resolvedor: ResolvedorEmpresa;
  email: ServicoEmail;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  config: ConfiguracaoAuth;
}

/** Resultado com refresh token opaco (vai somente para o cookie HttpOnly). */
export interface ResultadoSessao {
  resposta: TokenAcesso;
  refreshToken: string;
  refreshExpiraEm: Date;
}

export type ResultadoLogin =
  | { etapa: typeof EtapaLogin.MFA_REQUERIDO; resposta: LoginResposta }
  | ({ etapa: typeof EtapaLogin.AUTENTICADO } & ResultadoSessao);

/** Contexto de cliente para a sessão (rótulo do dispositivo + metadados). */
export interface ClienteRequisicao extends MetadadosRequisicao {
  dispositivo: string | null;
}

type Desfecho<T> = { ok: true; valor: T } | { ok: false; notificarBloqueio?: UsuarioAuth };

function usuarioAtivo(u: UsuarioAuth): boolean {
  return (
    (u.situacao === SituacaoUsuario.ATIVO || u.situacao === SituacaoUsuario.PRIMEIRO_ACESSO) &&
    u.desligadoEm === null &&
    u.anonimizadoEm === null
  );
}

function adicionarMinutos(data: Date, minutos: number): Date {
  return new Date(data.getTime() + minutos * 60_000);
}

function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** Casos de uso de autenticação (RF-AUT) + autenticador de requisições (guards). */
export class ServicoAuth implements AutenticadorRequisicao {
  private hashFicticio: Promise<string> | null = null;

  constructor(private readonly d: DependenciasServicoAuth) {}

  /** Verificação fictícia para igualar o tempo de resposta quando o usuário não existe. */
  private async verificarFicticio(senha: string): Promise<void> {
    this.hashFicticio ??= this.d.hasher.gerar(randomBytes(24).toString('base64url'));
    await this.d.hasher.verificar(await this.hashFicticio, senha);
  }

  private falhaGenerica(): ErroNaoAutenticado {
    return new ErroNaoAutenticado(MENSAGEM_LOGIN_INVALIDO);
  }

  // ---------------------------------------------------------------- login

  async login(entrada: LoginEntrada, cliente: ClienteRequisicao): Promise<ResultadoLogin> {
    const empresaId = await this.d.resolvedor.resolverSlug(entrada.empresa);
    if (empresaId === null) {
      await this.verificarFicticio(entrada.senha);
      throw this.falhaGenerica();
    }
    const desfecho = await this.d.uow.executar(
      empresaId,
      async (ctx): Promise<Desfecho<ResultadoLogin>> => {
        const agora = this.d.relogio.agora();
        const usuario = (await this.d.repositorio.empresaAtiva(ctx))
          ? await this.d.repositorio.buscarUsuarioPorEmail(ctx, entrada.email)
          : null;
        const credencial = usuario ? await this.d.repositorio.buscarCredencial(ctx, usuario.id) : null;
        if (!usuario || !credencial?.senhaHash) {
          await this.verificarFicticio(entrada.senha);
          return { ok: false };
        }
        if (credencial.bloqueadoAte && credencial.bloqueadoAte > agora) {
          await this.verificarFicticio(entrada.senha);
          await this.auditar(ctx, cliente, usuario.id, 'LOGIN_BLOQUEADO');
          return { ok: false };
        }
        if (!(await this.d.hasher.verificar(credencial.senhaHash, entrada.senha))) {
          return this.registrarFalha(ctx, usuario, credencial, agora, cliente);
        }
        if (!usuarioAtivo(usuario)) {
          await this.auditar(ctx, cliente, usuario.id, 'LOGIN_USUARIO_INATIVO');
          return { ok: false };
        }
        await this.d.repositorio.atualizarCredencial(ctx, usuario.id, { tentativasFalhas: 0, bloqueadoAte: null });
        if (credencial.mfaAtivo) {
          const desafio = assinarJwt(
            { tipo: 'mfa', sub: usuario.id, empresa_id: empresaId },
            this.d.config.segredoAcesso,
            VALIDADE_DESAFIO_MFA_SEGUNDOS,
            agora,
          );
          await this.auditar(ctx, cliente, usuario.id, 'LOGIN_MFA_DESAFIO');
          return { ok: true, valor: { etapa: EtapaLogin.MFA_REQUERIDO, resposta: { etapa: EtapaLogin.MFA_REQUERIDO, desafio_mfa: desafio } } };
        }
        const sessao = await this.iniciarSessao(ctx, usuario, credencial, cliente, randomUUID(), agora);
        await this.auditar(ctx, cliente, usuario.id, 'LOGIN_SUCESSO');
        return { ok: true, valor: { etapa: EtapaLogin.AUTENTICADO, ...sessao } };
      },
      { escopoAmpliado: ESCOPO_AUTH },
    );
    return this.concluir(desfecho);
  }

  async loginMfa(entrada: LoginMfaEntrada, cliente: ClienteRequisicao): Promise<ResultadoSessao> {
    const agora = this.d.relogio.agora();
    const claims = verificarJwt(entrada.desafio_mfa, this.d.config.segredoAcesso, agora);
    const usuarioId = claims?.['sub'];
    const empresaId = claims?.['empresa_id'];
    if (claims?.['tipo'] !== 'mfa' || typeof usuarioId !== 'number' || typeof empresaId !== 'number') {
      throw this.falhaGenerica();
    }
    const desfecho = await this.d.uow.executar(
      empresaId,
      async (ctx): Promise<Desfecho<ResultadoSessao>> => {
        const usuario = await this.d.repositorio.buscarUsuario(ctx, usuarioId);
        const credencial = usuario ? await this.d.repositorio.buscarCredencial(ctx, usuarioId) : null;
        if (!usuario || !credencial?.mfaAtivo || !credencial.mfaSegredoCifrado || !usuarioAtivo(usuario)) return { ok: false };
        if (credencial.bloqueadoAte && credencial.bloqueadoAte > agora) return { ok: false };
        const segredo = this.d.cifra.decifrar(credencial.mfaSegredoCifrado);
        if (!this.d.totp.verificar(entrada.codigo, segredo)) {
          return this.registrarFalha(ctx, usuario, credencial, agora, cliente);
        }
        await this.d.repositorio.atualizarCredencial(ctx, usuarioId, { tentativasFalhas: 0 });
        const sessao = await this.iniciarSessao(ctx, usuario, credencial, cliente, randomUUID(), agora);
        await this.auditar(ctx, cliente, usuarioId, 'LOGIN_SUCESSO_MFA');
        return { ok: true, valor: sessao };
      },
      { usuarioId, escopoAmpliado: ESCOPO_AUTH },
    );
    return this.concluir(desfecho);
  }

  /** Login federado (OIDC): o IdP já autenticou; aplica as mesmas regras de usuário ativo/bloqueio. */
  async loginExterno(empresaId: Id, email: string, cliente: ClienteRequisicao): Promise<ResultadoSessao> {
    const desfecho = await this.d.uow.executar(
      empresaId,
      async (ctx): Promise<Desfecho<ResultadoSessao>> => {
        const agora = this.d.relogio.agora();
        if (!(await this.d.repositorio.empresaAtiva(ctx))) return { ok: false };
        const usuario = await this.d.repositorio.buscarUsuarioPorEmail(ctx, email);
        const credencial = usuario ? await this.d.repositorio.buscarCredencial(ctx, usuario.id) : null;
        if (!usuario || !credencial || !usuarioAtivo(usuario)) return { ok: false };
        if (credencial.bloqueadoAte && credencial.bloqueadoAte > agora) return { ok: false };
        const sessao = await this.iniciarSessao(ctx, usuario, { exigeTrocaSenha: false, senhaHash: null, senhaAlteradaEm: null }, cliente, randomUUID(), agora);
        await this.auditar(ctx, cliente, usuario.id, 'LOGIN_SUCESSO_OIDC');
        return { ok: true, valor: sessao };
      },
      { escopoAmpliado: ESCOPO_AUTH },
    );
    return this.concluir(desfecho);
  }

  /** Falhas são gravadas (contador/bloqueio/auditoria) e só depois do commit viram 401. */
  private async concluir<T>(desfecho: Desfecho<T>): Promise<T> {
    if (desfecho.ok) return desfecho.valor;
    if (desfecho.notificarBloqueio) await this.notificarBloqueio(desfecho.notificarBloqueio);
    throw this.falhaGenerica();
  }

  private async registrarFalha(
    ctx: ContextoTransacao,
    usuario: UsuarioAuth,
    credencial: CredencialAuth,
    agora: Date,
    cliente: ClienteRequisicao,
  ): Promise<{ ok: false; notificarBloqueio?: UsuarioAuth }> {
    const tentativas = credencial.tentativasFalhas + 1;
    const limite = (await this.seguranca(ctx))?.tentativas_bloqueio ?? this.d.config.maxTentativas;
    if (tentativas >= limite) {
      await this.d.repositorio.atualizarCredencial(ctx, usuario.id, {
        tentativasFalhas: 0,
        bloqueadoAte: adicionarMinutos(agora, this.d.config.bloqueioMinutos),
      });
      await this.auditar(ctx, cliente, usuario.id, 'LOGIN_CONTA_BLOQUEADA');
      return { ok: false, notificarBloqueio: usuario };
    }
    await this.d.repositorio.atualizarCredencial(ctx, usuario.id, { tentativasFalhas: tentativas });
    await this.auditar(ctx, cliente, usuario.id, 'LOGIN_FALHA');
    return { ok: false };
  }

  private async notificarBloqueio(usuario: UsuarioAuth): Promise<void> {
    const minutos = this.d.config.bloqueioMinutos;
    await this.enviarSemFalhar({
      para: [usuario.email],
      assunto: 'Acesso bloqueado temporariamente',
      texto: `Olá, ${usuario.nome}. Detectamos várias tentativas de acesso sem sucesso e bloqueamos sua conta por ${minutos} minutos. Se não foi você, redefina sua senha.`,
      html: `<p>Olá, ${escaparHtml(usuario.nome)}.</p><p>Detectamos várias tentativas de acesso sem sucesso e bloqueamos sua conta por ${minutos} minutos.</p><p>Se não foi você, redefina sua senha.</p>`,
    });
  }

  /** E-mail é best-effort: falha de SMTP não pode alterar a resposta (neutralidade/bloqueio já gravado). */
  private async enviarSemFalhar(mensagem: Parameters<ServicoEmail['enviar']>[0]): Promise<void> {
    try {
      await this.d.email.enviar(mensagem);
    } catch {
      // Intencional: a tarefa de e-mail não interfere no fluxo de autenticação.
    }
  }

  private async iniciarSessao(
    ctx: ContextoTransacao,
    usuario: UsuarioAuth,
    credencial: Pick<CredencialAuth, 'exigeTrocaSenha' | 'senhaHash' | 'senhaAlteradaEm'>,
    cliente: ClienteRequisicao,
    familiaId: string,
    agora: Date,
  ): Promise<ResultadoSessao> {
    const autorizacao = await this.d.acessos.carregarAutorizacao(ctx, usuario.id);
    const seguranca = await this.seguranca(ctx);
    const expiraEm = adicionarMinutos(agora, this.minutosOciosidade(ehAdministrador(autorizacao.perfis), seguranca));
    const exigeTroca = credencial.exigeTrocaSenha || senhaVencida(credencial, seguranca, agora);
    const refreshToken = gerarTokenOpaco(ctx.empresaId);
    const sessao = await this.d.repositorio.criarSessao(ctx, {
      usuarioId: usuario.id,
      refreshHash: hashTokenOpaco(refreshToken, this.d.config.segredoRefresh),
      familiaId,
      dispositivo: cliente.dispositivo,
      ipHash: cliente.ipHash,
      expiraEm,
    });
    await this.d.repositorio.atualizarCredencial(ctx, usuario.id, {
      ultimoLoginEm: agora,
      // Gravado na credencial para que o guard exija a troca em toda a API, não só na resposta do login.
      ...(exigeTroca && { exigeTrocaSenha: true }),
    });
    const validade = this.d.config.validadeAcessoSegundos;
    const accessToken = assinarJwt(
      { tipo: 'acesso', sub: usuario.id, empresa_id: ctx.empresaId, sid: sessao.id },
      this.d.config.segredoAcesso,
      validade,
      agora,
    );
    const termos = await this.d.repositorio.listarTermosPendentes(ctx, usuario.id, agora);
    return {
      resposta: {
        access_token: accessToken,
        tipo_token: 'Bearer',
        expira_em: new Date(agora.getTime() + validade * 1000).toISOString(),
        exige_troca_senha: exigeTroca || usuario.situacao === SituacaoUsuario.PRIMEIRO_ACESSO,
        termos_pendentes: termos.length > 0,
      },
      refreshToken,
      refreshExpiraEm: expiraEm,
    };
  }

  /** Parâmetros do painel de segurança; `null` quando a empresa não configurou (valem os do ambiente). */
  private seguranca(ctx: ContextoTransacao): Promise<ConfiguracaoSegurancaDto | null> {
    return lerParametro(this.d.parametros, ctx, ChaveParametro.SEGURANCA, configuracaoSegurancaSchema.nullable(), null);
  }

  /** A empresa pode encurtar a sessão, nunca passar do teto do ambiente. */
  private minutosOciosidade(administrador: boolean, seguranca: ConfiguracaoSegurancaDto | null): number {
    const teto = administrador ? this.d.config.ociosidadeAdminMinutos : this.d.config.ociosidadePadraoMinutos;
    return Math.min(teto, seguranca?.sessao_inatividade_minutos ?? teto);
  }

  // ---------------------------------------------------------------- refresh / logout / sessões

  async renovar(refreshToken: string | undefined, cliente: ClienteRequisicao): Promise<ResultadoSessao> {
    const empresaId = refreshToken ? empresaDoTokenOpaco(refreshToken) : null;
    if (!refreshToken || empresaId === null) throw new ErroNaoAutenticado();
    const hash = hashTokenOpaco(refreshToken, this.d.config.segredoRefresh);
    const desfecho = await this.d.uow.executar(
      empresaId,
      async (ctx): Promise<Desfecho<ResultadoSessao>> => {
        const agora = this.d.relogio.agora();
        const sessao = await this.d.repositorio.buscarSessaoPorHash(ctx, hash);
        if (!sessao) return { ok: false };
        if (sessao.revogadaEm) {
          // Reuso de refresh já rotacionado/revogado: compromete a família inteira.
          await this.d.repositorio.revogarFamilia(ctx, sessao.familiaId, agora, 'REUSO_DETECTADO');
          await this.auditar(ctx, cliente, sessao.usuarioId, 'SESSAO_REUSO_DETECTADO', sessao.id);
          return { ok: false };
        }
        const usuario = await this.d.repositorio.buscarUsuario(ctx, sessao.usuarioId);
        const credencial = usuario ? await this.d.repositorio.buscarCredencial(ctx, sessao.usuarioId) : null;
        if (sessao.expiraEm <= agora || !usuario || !credencial || !usuarioAtivo(usuario)) {
          await this.d.repositorio.revogarSessao(ctx, sessao.id, agora, sessao.expiraEm <= agora ? 'EXPIRADA' : 'USUARIO_INATIVO');
          return { ok: false };
        }
        await this.d.repositorio.revogarSessao(ctx, sessao.id, agora, 'ROTACIONADA');
        const nova = await this.iniciarSessao(ctx, usuario, credencial, cliente, sessao.familiaId, agora);
        return { ok: true, valor: nova };
      },
      { escopoAmpliado: ESCOPO_AUTH },
    );
    if (!desfecho.ok) throw new ErroNaoAutenticado();
    return desfecho.valor;
  }

  async sair(ator: UsuarioAutenticado, meta: MetadadosRequisicao): Promise<void> {
    await this.executarComo(ator, async (ctx) => {
      await this.d.repositorio.revogarSessao(ctx, ator.sessaoId, this.d.relogio.agora(), 'LOGOUT');
      await this.auditar(ctx, meta, ator.usuarioId, 'LOGOUT', ator.sessaoId);
    });
  }

  listarSessoes(ator: UsuarioAutenticado): Promise<SessaoResposta[]> {
    return this.executarComo(ator, async (ctx) => {
      const sessoes = await this.d.repositorio.listarSessoesAtivas(ctx, ator.usuarioId, this.d.relogio.agora());
      return sessoes.map((s) => ({
        id: s.id,
        dispositivo: s.dispositivo,
        criado_em: s.criadoEm.toISOString(),
        ultimo_uso_em: s.ultimoUsoEm.toISOString(),
        expira_em: s.expiraEm.toISOString(),
        atual: s.id === ator.sessaoId,
      }));
    });
  }

  async encerrarSessao(ator: UsuarioAutenticado, sessaoId: Id, meta: MetadadosRequisicao): Promise<void> {
    await this.executarComo(ator, async (ctx) => {
      const sessao = await this.d.repositorio.buscarSessao(ctx, sessaoId);
      if (!sessao || sessao.usuarioId !== ator.usuarioId || sessao.revogadaEm) throw new ErroNaoEncontrado();
      await this.d.repositorio.revogarSessao(ctx, sessaoId, this.d.relogio.agora(), 'ENCERRADA_PELO_USUARIO');
      await this.auditar(ctx, meta, ator.usuarioId, 'SESSAO_ENCERRADA', sessaoId);
    });
  }

  // ---------------------------------------------------------------- senha

  async esqueciSenha(entrada: EsqueciSenhaEntrada, meta: MetadadosRequisicao): Promise<string> {
    const empresaId = await this.d.resolvedor.resolverSlug(entrada.empresa);
    if (empresaId === null) return MENSAGEM_ESQUECI_SENHA;
    const envio = await this.d.uow.executar(empresaId, async (ctx) => {
      if (!(await this.d.repositorio.empresaAtiva(ctx))) return null;
      const usuario = await this.d.repositorio.buscarUsuarioPorEmail(ctx, entrada.email);
      if (!usuario || !usuarioAtivo(usuario)) return null;
      const agora = this.d.relogio.agora();
      const token = gerarTokenOpaco(empresaId);
      await this.d.repositorio.invalidarTokensRecuperacao(ctx, usuario.id, agora);
      await this.d.repositorio.criarTokenRecuperacao(
        ctx,
        usuario.id,
        hmacComPepper(token, this.d.config.pepper),
        adicionarMinutos(agora, this.d.config.recuperacaoMinutos),
      );
      await this.auditar(ctx, meta, usuario.id, 'SENHA_RECUPERACAO_SOLICITADA');
      return { usuario, token };
    });
    if (envio) {
      const link = `${this.d.config.urlWeb ?? ''}/redefinir-senha?token=${encodeURIComponent(envio.token)}`;
      const minutos = this.d.config.recuperacaoMinutos;
      await this.enviarSemFalhar({
        para: [envio.usuario.email],
        assunto: 'Redefinição de senha',
        texto: `Olá, ${envio.usuario.nome}. Para redefinir sua senha, acesse ${link} (válido por ${minutos} minutos e de uso único).`,
        html: `<p>Olá, ${escaparHtml(envio.usuario.nome)}.</p><p><a href="${escaparHtml(link)}">Redefinir minha senha</a></p><p>O link vale por ${minutos} minutos e só pode ser usado uma vez.</p>`,
      });
    }
    return MENSAGEM_ESQUECI_SENHA;
  }

  async redefinirSenha(entrada: RedefinirSenhaEntrada, meta: MetadadosRequisicao): Promise<void> {
    const empresaId = empresaDoTokenOpaco(entrada.token);
    if (empresaId === null) throw new ErroValidacao(MENSAGEM_TOKEN_INVALIDO);
    await this.d.uow.executar(
      empresaId,
      async (ctx) => {
        const agora = this.d.relogio.agora();
        const token = await this.d.repositorio.buscarTokenRecuperacao(ctx, hmacComPepper(entrada.token, this.d.config.pepper));
        const usuario = token ? await this.d.repositorio.buscarUsuario(ctx, token.usuarioId) : null;
        if (!token || token.usadoEm || token.expiraEm <= agora || !usuario || !usuarioAtivo(usuario)) {
          throw new ErroValidacao(MENSAGEM_TOKEN_INVALIDO);
        }
        validarPoliticaSenha(entrada.nova_senha, usuario, (await this.seguranca(ctx))?.senha_tamanho_minimo);
        await this.d.repositorio.atualizarCredencial(ctx, usuario.id, {
          senhaHash: await this.d.hasher.gerar(entrada.nova_senha),
          senhaAlteradaEm: agora,
          exigeTrocaSenha: false,
          tentativasFalhas: 0,
          bloqueadoAte: null,
        });
        await this.d.repositorio.marcarTokenUsado(ctx, token.id, agora);
        await this.d.repositorio.revogarSessoesUsuario(ctx, usuario.id, agora, 'SENHA_REDEFINIDA');
        await this.d.repositorio.concluirPrimeiroAcesso(ctx, usuario.id);
        await this.auditar(ctx, meta, usuario.id, 'SENHA_REDEFINIDA');
      },
      { escopoAmpliado: ESCOPO_AUTH },
    );
  }

  async trocarSenha(ator: UsuarioAutenticado, entrada: TrocarSenhaEntrada, meta: MetadadosRequisicao): Promise<void> {
    await this.executarComo(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const usuario = await this.d.repositorio.buscarUsuario(ctx, ator.usuarioId);
      const credencial = await this.d.repositorio.buscarCredencial(ctx, ator.usuarioId);
      if (!usuario || !credencial?.senhaHash) throw new ErroNaoAutenticado();
      if (!(await this.d.hasher.verificar(credencial.senhaHash, entrada.senha_atual))) {
        throw new ErroValidacao('A senha atual não confere.', { senha_atual: ['A senha atual não confere.'] });
      }
      if (entrada.senha_atual === entrada.nova_senha) {
        throw new ErroValidacao('A nova senha deve ser diferente da atual.', { nova_senha: ['Escolha uma senha diferente da atual.'] });
      }
      validarPoliticaSenha(entrada.nova_senha, usuario, (await this.seguranca(ctx))?.senha_tamanho_minimo);
      await this.d.repositorio.atualizarCredencial(ctx, ator.usuarioId, {
        senhaHash: await this.d.hasher.gerar(entrada.nova_senha),
        senhaAlteradaEm: agora,
        exigeTrocaSenha: false,
      });
      await this.d.repositorio.revogarSessoesUsuario(ctx, ator.usuarioId, agora, 'SENHA_ALTERADA', ator.sessaoId);
      await this.d.repositorio.concluirPrimeiroAcesso(ctx, ator.usuarioId);
      await this.auditar(ctx, meta, ator.usuarioId, 'SENHA_ALTERADA');
    });
  }

  // ---------------------------------------------------------------- MFA

  ativarMfa(ator: UsuarioAutenticado, meta: MetadadosRequisicao): Promise<MfaAtivarResposta> {
    return this.executarComo(ator, async (ctx) => {
      const usuario = await this.d.repositorio.buscarUsuario(ctx, ator.usuarioId);
      const credencial = await this.d.repositorio.buscarCredencial(ctx, ator.usuarioId);
      if (!usuario || !credencial) throw new ErroNaoAutenticado();
      if (credencial.mfaAtivo) throw new ErroConflito('A verificação em duas etapas já está ativa.');
      const segredo = this.d.totp.gerarSegredo();
      await this.d.repositorio.atualizarCredencial(ctx, ator.usuarioId, { mfaSegredoCifrado: this.d.cifra.cifrar(segredo), mfaAtivo: false });
      await this.auditar(ctx, meta, ator.usuarioId, 'MFA_INICIADO');
      return { segredo, uri_otpauth: this.d.totp.uri(usuario.email, this.d.config.emissorMfa, segredo) };
    });
  }

  async confirmarMfa(ator: UsuarioAutenticado, codigo: string, meta: MetadadosRequisicao): Promise<void> {
    await this.executarComo(ator, async (ctx) => {
      const credencial = await this.d.repositorio.buscarCredencial(ctx, ator.usuarioId);
      if (!credencial) throw new ErroNaoAutenticado();
      if (credencial.mfaAtivo) throw new ErroConflito('A verificação em duas etapas já está ativa.');
      if (!credencial.mfaSegredoCifrado) throw new ErroValidacao('Inicie a ativação da verificação em duas etapas antes de confirmar.');
      if (!this.d.totp.verificar(codigo, this.d.cifra.decifrar(credencial.mfaSegredoCifrado))) {
        throw new ErroValidacao('Código inválido.', { codigo: ['Código inválido ou expirado.'] });
      }
      await this.d.repositorio.atualizarCredencial(ctx, ator.usuarioId, { mfaAtivo: true });
      await this.auditar(ctx, meta, ator.usuarioId, 'MFA_ATIVADO');
    });
  }

  // ---------------------------------------------------------------- eu / termos / login-config

  eu(ator: UsuarioAutenticado): Promise<EuResposta> {
    return this.executarComo(ator, async (ctx) => {
      const usuario = await this.d.repositorio.buscarUsuario(ctx, ator.usuarioId);
      const credencial = await this.d.repositorio.buscarCredencial(ctx, ator.usuarioId);
      if (!usuario || !credencial) throw new ErroNaoAutenticado();
      const modulos = await this.d.repositorio.listarModulosAtivos(ctx);
      return {
        usuario: {
          id: usuario.id,
          empresa_id: ator.empresaId,
          nome: usuario.nome,
          email: usuario.email,
          situacao: usuario.situacao,
          mfa_ativo: credencial.mfaAtivo,
          exige_troca_senha: ator.exigeTrocaSenha,
        },
        perfis: ator.perfis.map((p) => ({ perfil_id: p.perfilId, codigo: p.codigo, nome: p.nome, modulo: p.modulo })),
        permissoes: ator.permissoes.map((p) => ({ modulo: p.modulo, recurso: p.recurso, acao: p.acao, escopo: p.escopo })),
        modulos: modulos.map((m) => ({ codigo: m.codigo, rotulo: m.rotulo, icone: m.icone, cor: m.cor, ordem: m.ordem })),
      };
    });
  }

  termosPendentes(ator: UsuarioAutenticado): Promise<TermoPendente[]> {
    return this.executarComo(ator, async (ctx) => {
      const termos = await this.d.repositorio.listarTermosPendentes(ctx, ator.usuarioId, this.d.relogio.agora());
      return termos.map((t) => ({
        id: t.id,
        tipo: t.tipo,
        versao: t.versao,
        titulo: t.titulo,
        conteudo_html: t.conteudoHtml,
        vigente_desde: t.vigenteDesde.toISOString(),
      }));
    });
  }

  async aceitarTermos(ator: UsuarioAutenticado, entrada: AceitarTermosEntrada, meta: MetadadosRequisicao): Promise<void> {
    await this.executarComo(ator, async (ctx) => {
      const agora = this.d.relogio.agora();
      const pendentes = new Set((await this.d.repositorio.listarTermosPendentes(ctx, ator.usuarioId, agora)).map((t) => t.id));
      const ids = [...new Set(entrada.termo_versao_ids)];
      if (ids.some((id) => !pendentes.has(id))) {
        throw new ErroValidacao('Termo inválido ou já aceito.', { termo_versao_ids: ['Informe apenas termos vigentes pendentes de aceite.'] });
      }
      await this.d.repositorio.registrarAceites(ctx, ator.usuarioId, ids, meta.ipHash, agora);
      await this.d.auditoria.registrar(ctx, {
        acao: 'TERMOS_ACEITOS',
        entidade: 'aceites_termos',
        entidadeId: ator.usuarioId,
        antesDepois: { termo_versao_ids: ids },
        idRequisicao: meta.idRequisicao,
        ipHash: meta.ipHash,
      });
    });
  }

  async configuracaoLogin(slug: string): Promise<LoginConfigResposta> {
    const empresaId = await this.d.resolvedor.resolverSlug(slug);
    if (empresaId === null) throw new ErroNaoEncontrado();
    const config = await this.d.uow.executar(empresaId, async (ctx) =>
      (await this.d.repositorio.empresaAtiva(ctx)) ? this.d.repositorio.buscarConfiguracaoLogin(ctx, this.d.relogio.agora()) : undefined,
    );
    if (config === undefined) throw new ErroNaoEncontrado();
    return {
      empresa: {
        nome_exibicao: config?.nomeExibicao ?? 'MasterIntra',
        logo_chave: config?.logoChave ?? null,
        cor_primaria: config?.corPrimaria ?? '#1F4E79',
        cor_destaque: config?.corDestaque ?? '#F2A541',
      },
      banners: (config?.banners ?? []).map((b) => ({ id: b.id, titulo: b.titulo, imagem_chave: b.imagemChave, link: b.link, ordem: b.ordem })),
      sso_habilitado: this.d.config.ssoHabilitado,
    };
  }

  // ---------------------------------------------------------------- autenticador (guards)

  async autenticar(tokenAcesso: string): Promise<UsuarioAutenticado> {
    const agora = this.d.relogio.agora();
    const claims = verificarJwt(tokenAcesso, this.d.config.segredoAcesso, agora);
    const usuarioId = claims?.['sub'];
    const empresaId = claims?.['empresa_id'];
    const sessaoId = claims?.['sid'];
    if (claims?.['tipo'] !== 'acesso' || typeof usuarioId !== 'number' || typeof empresaId !== 'number' || typeof sessaoId !== 'number') {
      throw new ErroNaoAutenticado();
    }
    const ator = await this.d.uow.executar(
      empresaId,
      async (ctx) => {
        const sessao = await this.d.repositorio.buscarSessao(ctx, sessaoId);
        if (!sessao || sessao.usuarioId !== usuarioId || sessao.revogadaEm || sessao.expiraEm <= agora) return null;
        const usuario = await this.d.repositorio.buscarUsuario(ctx, usuarioId);
        const credencial = await this.d.repositorio.buscarCredencial(ctx, usuarioId);
        if (!usuario || !credencial || !usuarioAtivo(usuario)) return null;
        const autorizacao = await this.d.acessos.carregarAutorizacao(ctx, usuarioId);
        if (agora.getTime() - sessao.ultimoUsoEm.getTime() > INTERVALO_TOQUE_SESSAO_MS) {
          const expiraEm = adicionarMinutos(agora, this.minutosOciosidade(ehAdministrador(autorizacao.perfis), await this.seguranca(ctx)));
          await this.d.repositorio.tocarSessao(ctx, sessaoId, agora, expiraEm);
        }
        const resultado: UsuarioAutenticado = {
          usuarioId,
          empresaId,
          sessaoId,
          perfis: autorizacao.perfis,
          permissoes: autorizacao.permissoes,
          exigeTrocaSenha: credencial.exigeTrocaSenha || usuario.situacao === SituacaoUsuario.PRIMEIRO_ACESSO,
        };
        return resultado;
      },
      { usuarioId },
    );
    if (!ator) throw new ErroNaoAutenticado();
    return ator;
  }

  // ---------------------------------------------------------------- utilitários

  private executarComo<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId, escopoAmpliado: ESCOPO_AUTH });
  }

  private auditar(
    ctx: ContextoTransacao,
    meta: MetadadosRequisicao,
    usuarioId: Id,
    acao: string,
    entidadeId: Id = usuarioId,
  ): Promise<void> {
    return this.d.auditoria.registrar(ctx, {
      acao,
      entidade: acao.startsWith('SESSAO') || acao === 'LOGOUT' ? 'sessoes' : 'credenciais_usuario',
      entidadeId,
      atorId: usuarioId,
      idRequisicao: meta.idRequisicao,
      ipHash: meta.ipHash,
    });
  }
}
