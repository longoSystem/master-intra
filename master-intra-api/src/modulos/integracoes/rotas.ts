import {
  AcaoPermissao,
  atualizarCargoEntradaSchema,
  atualizarDepartamentoEntradaSchema,
  atualizarUnidadeEntradaSchema,
  atualizarUsuarioIntegracaoEntradaSchema,
  cabecalhosIdempotenciaSchema,
  cargoDetalheSchema,
  cargoSchema,
  chamadaApiSchema,
  credencialApiSchema,
  credencialComSegredoSchema,
  criarCredencialEntradaSchema,
  departamentoSchema,
  entregaWebhookSchema,
  EscopoApi,
  idSchema,
  importacaoHoleriteSchema,
  importacaoIntegracaoEntradaSchema,
  importarHoleriteApiEntradaSchema,
  listarChamadasQuerySchema,
  listarEntregasQuerySchema,
  listarEstruturaQuerySchema,
  listarUsuariosQuerySchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  protocoloImportacaoSchema,
  renovarCredencialEntradaSchema,
  respostaPaginadaSchema,
  resultadoImportacaoApiSchema,
  salvarWebhookEntradaSchema,
  tokenIntegracaoEntradaSchema,
  tokenIntegracaoSchema,
  unidadeSchema,
  usuarioDetalheSchema,
  usuarioSchema,
  webhookComSegredoSchema,
  webhookSchema,
  type Id,
} from '@master-intra/contratos';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroDominio, ErroLimiteTaxa, ErroNaoAutenticado, ErroValidacao } from '../../compartilhado/erros/index.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoEstrutura } from '../estrutura/servico.js';
import type { ServicoHolerites } from '../holerites/servico.js';
import type { ServicoUsuarios } from '../usuarios/servico.js';
import type { AcessoIntegracao } from './ports.js';
import type { OrigemChamada, ServicoCredenciais } from './servicoCredenciais.js';
import { metadadosDaCredencial, TAMANHO_MAXIMO_FOTO, type PedidoIdempotente, type ServicoRecursosIntegracao } from './servicoRecursos.js';
import type { ServicoWebhooks } from './servicoWebhooks.js';

declare module 'fastify' {
  interface FastifyRequest {
    /** Preenchidos só nas rotas de integração. */
    acessoIntegracao: AcessoIntegracao | null;
    origemIntegracao: OrigemChamada | null;
    erroIntegracao: string | null;
  }
}

/** Esquemas de segurança do OpenAPI (RF-API-10). */
export const SEGURANCA_OPENAPI = {
  sessao: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Token de acesso da sessão do usuário.' },
  integracao: {
    type: 'oauth2',
    description: 'Credencial de integração (OAuth 2.0 client credentials).',
    flows: { clientCredentials: { tokenUrl: '/api/v1/integracoes/oauth/token', scopes: Object.fromEntries(Object.values(EscopoApi).map((e) => [e, e])) } },
  },
} as const;

export interface DependenciasRotasIntegracoes {
  credenciais: ServicoCredenciais;
  recursos: ServicoRecursosIntegracao;
  webhooks: ServicoWebhooks;
  usuarios: ServicoUsuarios;
  estrutura: ServicoEstrutura;
  holerites?: ServicoHolerites | undefined;
  guardas: Guardas;
  pepper: string;
}

const params = z.object({ id: idSchema });
const paramProtocolo = z.object({ protocolo: idSchema });
const headers = cabecalhosIdempotenciaSchema;
const fotoSchema = z.object({ usuario_id: idSchema });
const LIMITE_CORPO_IMPORTACAO = 6 * 1024 * 1024;

/** RFC 6749 §2.3.1: `client_id` e segredo no cabeçalho Basic, codificados como formulário. */
function lerBasic(req: FastifyRequest): { id: string; segredo: string } | null {
  const codificado = /^Basic ([A-Za-z0-9+/=]+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (codificado === undefined) return null;
  const [id, ...resto] = Buffer.from(codificado, 'base64').toString('utf8').split(':');
  try {
    return { id: decodeURIComponent(id ?? ''), segredo: decodeURIComponent(resto.join(':')) };
  } catch {
    return null;
  }
}

function acessoDa(req: FastifyRequest): AcessoIntegracao {
  if (!req.acessoIntegracao) throw new ErroNaoAutenticado();
  return req.acessoIntegracao;
}

const pedido = (req: FastifyRequest, chave: string, corpo: object): PedidoIdempotente => ({ chave, metodo: req.method, rota: req.url.split('?')[0] ?? req.url, corpo });

export function criarRotasIntegracoes(deps: DependenciasRotasIntegracoes): FastifyPluginAsyncZod {
  return async (app) => {
    app.decorateRequest('acessoIntegracao', null);
    app.decorateRequest('origemIntegracao', null);
    app.decorateRequest('erroIntegracao', null);
    await app.register(rotasPublicas(deps));
    await app.register(rotasAdministracao(deps));
  };
}

// ==================================================================== API pública
function rotasPublicas({ credenciais, recursos, usuarios, estrutura, holerites, pepper }: DependenciasRotasIntegracoes): FastifyPluginAsyncZod {
  return async (app) => {
    const tags = ['integracoes'];

    app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, corpo, pronto) => {
      pronto(null, Object.fromEntries(new URLSearchParams(corpo.toString())));
    });

    // RF-API-08: toda chamada de credencial conhecida fica registrada, inclusive as recusadas.
    app.addHook('onError', async (req, _res, erro) => {
      req.erroIntegracao = erro instanceof ErroDominio ? erro.codigo : (erro.code ?? 'ERRO_INTERNO').slice(0, 60);
    });
    app.addHook('onResponse', async (req, res) => {
      const origem = req.origemIntegracao;
      if (!origem) return;
      const meta = metadadosDa(req, pepper);
      try {
        await recursos.registrarChamada(origem.empresaId, {
          credencialId: origem.credencialId,
          metodo: req.method,
          rota: req.routeOptions.url ?? '',
          statusHttp: res.statusCode,
          duracaoMs: Math.round(res.elapsedTime),
          erroCodigo: req.erroIntegracao,
          ipHash: meta.ipHash,
          idRequisicao: meta.idRequisicao,
        });
      } catch (erro) {
        req.log.error({ err: erro }, 'Falha ao registrar chamada de integração');
      }
    });

    app.post(
      '/oauth/token',
      {
        config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
        schema: { tags, security: [], description: 'Troca a credencial por um token curto. Aceita JSON ou formulário, com a credencial no corpo ou em Basic.', body: tokenIntegracaoEntradaSchema, response: { 200: tokenIntegracaoSchema } },
      },
      async (req, res) => {
        const basic = lerBasic(req);
        const token = await credenciais.emitirToken(basic?.id ?? req.body.client_id ?? '', basic?.segredo ?? req.body.client_secret ?? '', req.body.scope, (origem) => {
          req.origemIntegracao = origem;
        });
        return res.header('Cache-Control', 'no-store').send(token);
      },
    );

    const exigir = (escopo: EscopoApi) => ({
      preHandler: async (req: FastifyRequest, res: FastifyReply): Promise<void> => {
        const token = /^Bearer ([A-Za-z0-9._-]+)$/.exec(req.headers.authorization ?? '')?.[1];
        if (token === undefined) throw new ErroNaoAutenticado('Informe o token de integração.');
        const { acesso, aguardarS } = await credenciais.autenticar(token);
        req.acessoIntegracao = acesso;
        req.origemIntegracao = { empresaId: acesso.ator.empresaId, credencialId: acesso.credencialId };
        if (aguardarS !== null) {
          res.header('Retry-After', String(aguardarS));
          throw new ErroLimiteTaxa('Limite de chamadas por minuto da credencial atingido.');
        }
        credenciais.exigirEscopo(acesso, escopo);
      },
      // O limite que vale é o da credencial (RN-API-04); o global por IP só barra abuso.
      config: { rateLimit: { max: 1200, timeWindow: '1 minute' } },
    });
    const seg = (escopo: EscopoApi) => ({ tags, security: [{ integracao: [escopo] }] });
    const metaDa = (req: FastifyRequest) => metadadosDaCredencial(metadadosDa(req, pepper), acessoDa(req));

    // Importação em lote (RF-API-02)
    app.post(
      '/importacoes',
      { ...exigir(EscopoApi.IMPORTACOES_ESCREVER), bodyLimit: LIMITE_CORPO_IMPORTACAO, schema: { ...seg(EscopoApi.IMPORTACOES_ESCREVER), headers, body: importacaoIntegracaoEntradaSchema, response: { 202: protocoloImportacaoSchema } } },
      async (req, res) => res.status(202).send(await recursos.importar(acessoDa(req), req.body, pedido(req, req.headers['idempotency-key'], req.body), metaDa(req))),
    );
    app.get(
      '/importacoes/:protocolo',
      { ...exigir(EscopoApi.IMPORTACOES_ESCREVER), schema: { ...seg(EscopoApi.IMPORTACOES_ESCREVER), params: paramProtocolo, response: { 200: resultadoImportacaoApiSchema } } },
      (req) => recursos.importacao(acessoDa(req), req.params.protocolo),
    );

    // Usuários (RF-API-03/05)
    const lerU = exigir(EscopoApi.USUARIOS_LER);
    const escreverU = exigir(EscopoApi.USUARIOS_ESCREVER);
    app.get('/usuarios', { ...lerU, schema: { ...seg(EscopoApi.USUARIOS_LER), querystring: listarUsuariosQuerySchema, response: { 200: respostaPaginadaSchema(usuarioSchema) } } }, (req) =>
      usuarios.listar(acessoDa(req).ator, req.query),
    );
    app.get('/usuarios/:id', { ...lerU, schema: { ...seg(EscopoApi.USUARIOS_LER), params, response: { 200: usuarioDetalheSchema } } }, (req) => usuarios.obter(acessoDa(req).ator, req.params.id));
    app.patch(
      '/usuarios/:id',
      { ...escreverU, schema: { ...seg(EscopoApi.USUARIOS_ESCREVER), headers, params, body: atualizarUsuarioIntegracaoEntradaSchema, response: { 200: usuarioDetalheSchema } } },
      (req) => {
        const acesso = acessoDa(req);
        return recursos.comIdempotencia(acesso, pedido(req, req.headers['idempotency-key'], req.body), (v) => usuarioDetalheSchema.parse(v), () =>
          usuarios.atualizar(acesso.ator, req.params.id, req.body, metaDa(req)),
        );
      },
    );
    app.put(
      '/usuarios/:id/foto',
      { ...escreverU, schema: { ...seg(EscopoApi.USUARIOS_ESCREVER), description: 'multipart/form-data com uma imagem PNG ou JPEG de até 5 MB.', headers, params, response: { 200: fotoSchema } } },
      async (req) => {
        const acesso = acessoDa(req);
        const arquivo = await req.file({ limits: { fileSize: TAMANHO_MAXIMO_FOTO } });
        if (!arquivo) throw new ErroValidacao('Envie um arquivo no campo multipart.');
        const conteudo = await arquivo.toBuffer();
        return recursos.comIdempotencia(acesso, pedido(req, req.headers['idempotency-key'], conteudo), (v) => fotoSchema.parse(v), () =>
          recursos.definirFoto(acesso, req.params.id, conteudo, metaDa(req)),
        );
      },
    );

    // Holerites em lote (RF-API-04) — reutiliza ServicoHolerites com escopo de importação.
    if (holerites) {
      const escreverH = exigir(EscopoApi.IMPORTACOES_ESCREVER);
      app.post(
        '/holerites/importacoes',
        {
          ...escreverH,
          bodyLimit: LIMITE_CORPO_IMPORTACAO,
          schema: {
            ...seg(EscopoApi.IMPORTACOES_ESCREVER),
            headers,
            body: importarHoleriteApiEntradaSchema,
            response: { 201: importacaoHoleriteSchema },
          },
        },
        async (req, res) => {
          const acesso = acessoDa(req);
          const resultado = await recursos.comIdempotencia(
            acesso,
            pedido(req, req.headers['idempotency-key'], req.body),
            (v) => importacaoHoleriteSchema.parse(v),
            () => holerites.importarPorCodigoApi(acesso.ator, req.body, metaDa(req)),
          );
          return res.status(201).send(resultado);
        },
      );
    }

    // Estrutura (RF-API-05)
    const lerE = exigir(EscopoApi.ESTRUTURA_LER);
    const escreverE = exigir(EscopoApi.ESTRUTURA_ESCREVER);
    const consulta = { ...seg(EscopoApi.ESTRUTURA_LER), querystring: listarEstruturaQuerySchema };
    const leitura = { ...seg(EscopoApi.ESTRUTURA_LER), params };
    const escrita = { ...seg(EscopoApi.ESTRUTURA_ESCREVER), headers, params };
    const idempotente = <T extends object>(req: FastifyRequest & { params: { id: Id } }, chave: string, corpo: object, ler: (v: unknown) => T, op: (acesso: AcessoIntegracao) => Promise<T>): Promise<T> => {
      const acesso = acessoDa(req);
      return recursos.comIdempotencia(acesso, pedido(req, chave, corpo), ler, () => op(acesso));
    };

    app.get('/unidades', { ...lerE, schema: { ...consulta, response: { 200: respostaPaginadaSchema(unidadeSchema) } } }, (req) => estrutura.listarUnidades(acessoDa(req).ator, req.query));
    app.get('/unidades/:id', { ...lerE, schema: { ...leitura, response: { 200: unidadeSchema } } }, (req) => estrutura.obterUnidade(acessoDa(req).ator, req.params.id));
    app.patch('/unidades/:id', { ...escreverE, schema: { ...escrita, body: atualizarUnidadeEntradaSchema, response: { 200: unidadeSchema } } }, (req) =>
      idempotente(req, req.headers['idempotency-key'], req.body, (v) => unidadeSchema.parse(v), (a) => estrutura.atualizarUnidade(a.ator, req.params.id, req.body, metaDa(req))),
    );
    app.get('/departamentos', { ...lerE, schema: { ...consulta, response: { 200: respostaPaginadaSchema(departamentoSchema) } } }, (req) => estrutura.listarDepartamentos(acessoDa(req).ator, req.query));
    app.get('/departamentos/:id', { ...lerE, schema: { ...leitura, response: { 200: departamentoSchema } } }, (req) => estrutura.obterDepartamento(acessoDa(req).ator, req.params.id));
    app.patch('/departamentos/:id', { ...escreverE, schema: { ...escrita, body: atualizarDepartamentoEntradaSchema, response: { 200: departamentoSchema } } }, (req) =>
      idempotente(req, req.headers['idempotency-key'], req.body, (v) => departamentoSchema.parse(v), (a) => estrutura.atualizarDepartamento(a.ator, req.params.id, req.body, metaDa(req))),
    );
    app.get('/cargos', { ...lerE, schema: { ...consulta, response: { 200: respostaPaginadaSchema(cargoSchema) } } }, (req) => estrutura.listarCargos(acessoDa(req).ator, req.query));
    app.get('/cargos/:id', { ...lerE, schema: { ...leitura, response: { 200: cargoDetalheSchema } } }, (req) => estrutura.obterCargo(acessoDa(req).ator, req.params.id));
    app.patch('/cargos/:id', { ...escreverE, schema: { ...escrita, body: atualizarCargoEntradaSchema, response: { 200: cargoSchema } } }, (req) =>
      idempotente(req, req.headers['idempotency-key'], req.body, (v) => cargoSchema.parse(v), (a) => estrutura.atualizarCargo(a.ator, req.params.id, req.body, metaDa(req))),
    );
  };
}

// ==================================================================== administração
function rotasAdministracao({ credenciais, recursos, webhooks, guardas, pepper }: DependenciasRotasIntegracoes): FastifyPluginAsyncZod {
  return async (app) => {
    const base = { tags: ['integracoes-administracao'], security: [{ sessao: [] }] };
    const preHandler = guardas.exigirPermissao(ModuloCodigo.API, AcaoPermissao.GERENCIAR);
    const meta = (req: FastifyRequest) => metadadosDa(req, pepper);
    const semCache = (res: FastifyReply) => res.header('Cache-Control', 'no-store');

    app.get('/credenciais', { preHandler, schema: { ...base, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(credencialApiSchema) } } }, (req) => credenciais.listar(atorDa(req), req.query));
    app.post('/credenciais', { preHandler, schema: { ...base, body: criarCredencialEntradaSchema, response: { 201: credencialComSegredoSchema } } }, async (req, res) =>
      semCache(res).status(201).send(await credenciais.criar(atorDa(req), req.body, meta(req))),
    );
    app.post('/credenciais/:id/renovar', { preHandler, schema: { ...base, params, body: renovarCredencialEntradaSchema, response: { 200: credencialComSegredoSchema } } }, async (req, res) =>
      semCache(res).send(await credenciais.renovar(atorDa(req), req.params.id, req.body, meta(req))),
    );
    app.post('/credenciais/:id/revogar', { preHandler, schema: { ...base, params, response: { 200: credencialApiSchema } } }, (req) => credenciais.revogar(atorDa(req), req.params.id, meta(req)));

    app.get('/webhooks', { preHandler, schema: { ...base, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(webhookSchema) } } }, (req) => webhooks.listar(atorDa(req), req.query));
    app.post('/webhooks', { preHandler, schema: { ...base, body: salvarWebhookEntradaSchema, response: { 201: webhookComSegredoSchema } } }, async (req, res) =>
      semCache(res).status(201).send(await webhooks.criar(atorDa(req), req.body, meta(req))),
    );
    app.put('/webhooks/:id', { preHandler, schema: { ...base, params, body: salvarWebhookEntradaSchema, response: { 200: webhookSchema } } }, (req) => webhooks.atualizar(atorDa(req), req.params.id, req.body, meta(req)));
    app.delete('/webhooks/:id', { preHandler, schema: { ...base, params } }, async (req, res) => {
      await webhooks.excluir(atorDa(req), req.params.id, meta(req));
      return res.status(204).send();
    });
    app.get('/entregas', { preHandler, schema: { ...base, querystring: listarEntregasQuerySchema, response: { 200: respostaPaginadaSchema(entregaWebhookSchema) } } }, (req) => webhooks.listarEntregas(atorDa(req), req.query));
    app.post('/entregas/:id/reenviar', { preHandler, schema: { ...base, params, response: { 200: entregaWebhookSchema } } }, (req) => webhooks.reenviar(atorDa(req), req.params.id, meta(req)));
    app.get('/chamadas', { preHandler, schema: { ...base, querystring: listarChamadasQuerySchema, response: { 200: respostaPaginadaSchema(chamadaApiSchema) } } }, (req) => recursos.listarChamadas(atorDa(req), req.query));
  };
}
