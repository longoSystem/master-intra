import { randomBytes } from 'node:crypto';
import {
  aceitarTermosEntradaSchema,
  esqueciSenhaEntradaSchema,
  euRespostaSchema,
  idSchema,
  loginConfigRespostaSchema,
  loginEntradaSchema,
  loginMfaEntradaSchema,
  loginRespostaSchema,
  mensagemRespostaSchema,
  mfaAtivarRespostaSchema,
  mfaConfirmarEntradaSchema,
  redefinirSenhaEntradaSchema,
  sessaoRespostaSchema,
  slugEmpresaSchema,
  termoPendenteSchema,
  tokenAcessoSchema,
  trocarSenhaEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroNaoAutenticado } from '../../compartilhado/erros/index.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { assinarJwt, verificarJwt } from '../../compartilhado/seguranca/jwt.js';
import type { ProvedorOidc, ResolvedorEmpresa } from './ports.js';
import type { ClienteRequisicao, ResultadoSessao, ServicoAuth } from './servicoAuth.js';

export const COOKIE_REFRESH = 'mi_refresh';
const COOKIE_OIDC = 'mi_oidc';
const CAMINHO_COOKIE = '/api/v1/auth';
/** Limite próprio das rotas de autenticação (além do global de 300/min). */
const LIMITE_AUTH = { rateLimit: { max: 10, timeWindow: '1 minute' } };
/** Renovação: ocorre a cada recarga da página e o IP costuma ser o do escritório; o token opaco não é adivinhável. */
const LIMITE_REFRESH = { rateLimit: { max: 120, timeWindow: '1 minute' } };

export interface DependenciasRotasAuth {
  servico: ServicoAuth;
  guardas: Guardas;
  pepper: string;
  /** Presente apenas com OIDC_ENABLED=true. */
  oidc?: { provedor: ProvedorOidc; resolvedor: ResolvedorEmpresa; segredoEstado: string; urlWeb: string | undefined };
}

function clienteDa(req: FastifyRequest, pepper: string): ClienteRequisicao {
  const agente = req.headers['user-agent'];
  return { ...metadadosDa(req, pepper), dispositivo: typeof agente === 'string' ? agente.slice(0, 255) : null };
}

function gravarRefresh(resposta: FastifyReply, sessao: ResultadoSessao): void {
  resposta.setCookie(COOKIE_REFRESH, sessao.refreshToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
    path: CAMINHO_COOKIE,
    expires: sessao.refreshExpiraEm,
  });
}

function limparRefresh(resposta: FastifyReply): void {
  resposta.clearCookie(COOKIE_REFRESH, { httpOnly: true, secure: true, sameSite: 'strict', path: CAMINHO_COOKIE });
}

const mensagem = { 200: mensagemRespostaSchema };

/** /api/v1/auth — login, sessão, senha, MFA, termos e "eu". */
export function criarRotasAuth(deps: DependenciasRotasAuth): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const autenticado = guardas.exigirAutenticacao;
    const tags = ['auth'];

    app.post(
      '/login',
      { config: LIMITE_AUTH, schema: { tags, body: loginEntradaSchema, response: { 200: loginRespostaSchema } } },
      async (req, res) => {
        const resultado = await servico.login(req.body, clienteDa(req, pepper));
        if (resultado.etapa === 'MFA_REQUERIDO') return resultado.resposta;
        gravarRefresh(res, resultado);
        return { etapa: resultado.etapa, ...resultado.resposta };
      },
    );

    app.post(
      '/login/mfa',
      { config: LIMITE_AUTH, schema: { tags, body: loginMfaEntradaSchema, response: { 200: tokenAcessoSchema } } },
      async (req, res) => {
        const sessao = await servico.loginMfa(req.body, clienteDa(req, pepper));
        gravarRefresh(res, sessao);
        return sessao.resposta;
      },
    );

    app.post('/refresh', { config: LIMITE_REFRESH, schema: { tags, response: { 200: tokenAcessoSchema } } }, async (req, res) => {
      try {
        const sessao = await servico.renovar(req.cookies[COOKIE_REFRESH], clienteDa(req, pepper));
        gravarRefresh(res, sessao);
        return sessao.resposta;
      } catch (erro) {
        limparRefresh(res);
        throw erro;
      }
    });

    app.post('/logout', { preHandler: autenticado, schema: { tags } }, async (req, res) => {
      await servico.sair(atorDa(req), metadadosDa(req, pepper));
      limparRefresh(res);
      return res.status(204).send();
    });

    app.get('/sessoes', { preHandler: autenticado, schema: { tags, response: { 200: z.array(sessaoRespostaSchema) } } }, (req) =>
      servico.listarSessoes(atorDa(req)),
    );

    app.delete(
      '/sessoes/:id',
      { preHandler: autenticado, schema: { tags, params: z.object({ id: idSchema }) } },
      async (req, res) => {
        await servico.encerrarSessao(atorDa(req), req.params.id, metadadosDa(req, pepper));
        return res.status(204).send();
      },
    );

    app.post(
      '/esqueci-senha',
      { config: LIMITE_AUTH, schema: { tags, body: esqueciSenhaEntradaSchema, response: mensagem } },
      async (req) => ({ mensagem: await servico.esqueciSenha(req.body, metadadosDa(req, pepper)) }),
    );

    app.post(
      '/redefinir-senha',
      { config: LIMITE_AUTH, schema: { tags, body: redefinirSenhaEntradaSchema, response: mensagem } },
      async (req) => {
        await servico.redefinirSenha(req.body, metadadosDa(req, pepper));
        return { mensagem: 'Senha redefinida. Entre novamente com a nova senha.' };
      },
    );

    app.post(
      '/trocar-senha',
      { preHandler: autenticado, config: LIMITE_AUTH, schema: { tags, body: trocarSenhaEntradaSchema, response: mensagem } },
      async (req) => {
        await servico.trocarSenha(atorDa(req), req.body, metadadosDa(req, pepper));
        return { mensagem: 'Senha alterada com sucesso.' };
      },
    );

    app.post('/mfa/ativar', { preHandler: autenticado, schema: { tags, response: { 200: mfaAtivarRespostaSchema } } }, (req) =>
      servico.ativarMfa(atorDa(req), metadadosDa(req, pepper)),
    );

    app.post(
      '/mfa/confirmar',
      { preHandler: autenticado, config: LIMITE_AUTH, schema: { tags, body: mfaConfirmarEntradaSchema, response: mensagem } },
      async (req) => {
        await servico.confirmarMfa(atorDa(req), req.body.codigo, metadadosDa(req, pepper));
        return { mensagem: 'Verificação em duas etapas ativada.' };
      },
    );

    app.get('/eu', { preHandler: autenticado, schema: { tags, response: { 200: euRespostaSchema } } }, (req) => servico.eu(atorDa(req)));

    app.get('/termos-pendentes', { preHandler: autenticado, schema: { tags, response: { 200: z.array(termoPendenteSchema) } } }, (req) =>
      servico.termosPendentes(atorDa(req)),
    );

    app.post(
      '/aceitar-termos',
      { preHandler: autenticado, schema: { tags, body: aceitarTermosEntradaSchema, response: mensagem } },
      async (req) => {
        await servico.aceitarTermos(atorDa(req), req.body, metadadosDa(req, pepper));
        return { mensagem: 'Termos aceitos.' };
      },
    );

    if (deps.oidc) registrarOidc(app, servico, pepper, deps.oidc);
  };
}

type AppZod = Parameters<FastifyPluginAsyncZod>[0];

/** SSO OIDC (Authorization Code + state/nonce em cookie assinado, 10 min). */
function registrarOidc(app: AppZod, servico: ServicoAuth, pepper: string, oidc: NonNullable<DependenciasRotasAuth['oidc']>): void {
  const tags = ['auth'];
  app.get(
    '/oidc/iniciar',
    { config: LIMITE_AUTH, schema: { tags, querystring: z.object({ empresa: slugEmpresaSchema }) } },
    async (req, res) => {
      const empresaId = await oidc.resolvedor.resolverSlug(req.query.empresa);
      if (empresaId === null) throw new ErroNaoAutenticado();
      const estado = randomBytes(16).toString('base64url');
      const nonce = randomBytes(16).toString('base64url');
      const cookie = assinarJwt({ tipo: 'oidc', empresa_id: empresaId, estado, nonce }, oidc.segredoEstado, 600, new Date());
      res.setCookie(COOKIE_OIDC, cookie, { httpOnly: true, secure: true, sameSite: 'lax', path: CAMINHO_COOKIE, maxAge: 600 });
      return res.redirect(await oidc.provedor.urlAutorizacao(estado, nonce));
    },
  );

  app.get(
    '/oidc/retorno',
    { config: LIMITE_AUTH, schema: { tags, querystring: z.object({ code: z.string().min(1).max(2048), state: z.string().min(1).max(256) }) } },
    async (req, res) => {
      const claims = verificarJwt(req.cookies[COOKIE_OIDC] ?? '', oidc.segredoEstado, new Date());
      res.clearCookie(COOKIE_OIDC, { path: CAMINHO_COOKIE });
      const empresaId = claims?.['empresa_id'];
      const nonce = claims?.['nonce'];
      if (claims?.['tipo'] !== 'oidc' || claims['estado'] !== req.query.state || typeof empresaId !== 'number' || typeof nonce !== 'string') {
        throw new ErroNaoAutenticado();
      }
      const identidade = await oidc.provedor.trocarCodigo(req.query.code, nonce);
      if (!identidade.emailVerificado) throw new ErroNaoAutenticado();
      const sessao = await servico.loginExterno(empresaId, identidade.email, clienteDa(req, pepper));
      gravarRefresh(res, sessao);
      // O access token não vai na URL: o frontend chama /auth/refresh com o cookie recém-gravado.
      return res.redirect(`${oidc.urlWeb ?? ''}/entrar/sso`);
    },
  );
}

export interface DependenciasRotasPublicas {
  servico: ServicoAuth;
}

/** /api/v1/publico — dados exibidos antes do login (RF-AUT-09). */
export function criarRotasPublicas(deps: DependenciasRotasPublicas): FastifyPluginAsyncZod {
  return async (app) => {
    app.get(
      '/empresas/:slug/login-config',
      {
        config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
        schema: { tags: ['publico'], params: z.object({ slug: slugEmpresaSchema }), response: { 200: loginConfigRespostaSchema } },
      },
      (req) => deps.servico.configuracaoLogin(req.params.slug),
    );
  };
}
