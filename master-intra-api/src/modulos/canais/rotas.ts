import { createHash } from 'node:crypto';
import {
  AcaoPermissao,
  blogSchema,
  cliqueNewsletterQuerySchema,
  criarPostBlogEntradaSchema,
  enviarNewsletterEntradaSchema,
  hotsiteSchema,
  idSchema,
  listarCanaisQuerySchema,
  ModuloCodigo,
  newsletterSchema,
  paginacaoEntradaSchema,
  postBlogSchema,
  respostaPaginadaSchema,
  salvarBlogEntradaSchema,
  salvarHotsiteEntradaSchema,
  salvarNewsletterEntradaSchema,
  salvarTvItemEntradaSchema,
  salvarTvLocalEntradaSchema,
  salvarTvProgramacaoEntradaSchema,
  tvItemSchema,
  tvLocalSchema,
  tvPlaylistRespostaSchema,
  tvProgramacaoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoCanais } from './servico.js';

export interface DependenciasRotasCanais {
  servico: ServicoCanais;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const paramSlug = z.object({ slug: z.string().min(2).max(100) });
const queryProgramacao = paginacaoEntradaSchema.extend({ tv_local_id: idSchema.optional() });
const tokenQuerySchema = z.object({ token: z.string().min(10).max(1024) });

// GIF transparente 1x1 para pixel de abertura
const PIXEL_GIF_1X1 = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

/** /api/v1/canais — blogs, hotsites, newsletters e TV corporativa. */
export function criarRotasCanais(deps: DependenciasRotasCanais): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.CAN, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.CAN, AcaoPermissao.GERENCIAR);
    const tags = ['canais'];

    // Blogs
    app.get('/blogs', { preHandler: ver, schema: { tags, querystring: listarCanaisQuerySchema, response: { 200: respostaPaginadaSchema(blogSchema) } } }, (req) =>
      servico.listarBlogs(atorDa(req), req.query),
    );
    app.post('/blogs', { preHandler: gerenciar, schema: { tags, body: salvarBlogEntradaSchema, response: { 201: blogSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarBlog(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/blogs/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarBlogEntradaSchema, response: { 200: blogSchema } } }, (req) =>
      servico.atualizarBlog(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get(
      '/blogs/:id/posts',
      { preHandler: ver, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(postBlogSchema) } } },
      (req) => servico.listarPostsBlog(atorDa(req), req.params.id, req.query),
    );
    app.post('/blogs/:id/posts', { preHandler: ver, schema: { tags, params: paramId, body: criarPostBlogEntradaSchema, response: { 201: postBlogSchema } } }, async (req, res) =>
      res.status(201).send(await servico.publicarPostBlog(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );

    // Hotsites
    app.get('/hotsites', { preHandler: ver, schema: { tags, querystring: listarCanaisQuerySchema, response: { 200: respostaPaginadaSchema(hotsiteSchema) } } }, (req) =>
      servico.listarHotsites(atorDa(req), req.query),
    );
    app.post('/hotsites', { preHandler: gerenciar, schema: { tags, body: salvarHotsiteEntradaSchema, response: { 201: hotsiteSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarHotsite(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/hotsites/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarHotsiteEntradaSchema, response: { 200: hotsiteSchema } } }, (req) =>
      servico.atualizarHotsite(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get('/hotsites/slug/:slug', { preHandler: ver, schema: { tags, params: paramSlug, response: { 200: hotsiteSchema } } }, (req) =>
      servico.detalharHotsitePorSlug(atorDa(req), req.params.slug),
    );

    // Newsletters
    app.get('/newsletters', { preHandler: gerenciar, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(newsletterSchema) } } }, (req) =>
      servico.listarNewsletters(atorDa(req), req.query),
    );
    app.post('/newsletters', { preHandler: gerenciar, schema: { tags, body: salvarNewsletterEntradaSchema, response: { 201: newsletterSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarNewsletter(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/newsletters/:id', { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: newsletterSchema } } }, (req) =>
      servico.detalharNewsletter(atorDa(req), req.params.id),
    );
    app.post(
      '/newsletters/:id/enviar',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: enviarNewsletterEntradaSchema, response: { 200: newsletterSchema } } },
      (req) => servico.enviarNewsletterAgora(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // TV Corporativa
    app.get('/tv/locais', { preHandler: gerenciar, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(tvLocalSchema) } } }, (req) =>
      servico.listarTvLocais(atorDa(req), req.query),
    );
    app.post('/tv/locais', { preHandler: gerenciar, schema: { tags, body: salvarTvLocalEntradaSchema, response: { 201: tvLocalSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarTvLocal(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.post(
      '/tv/locais/:id/token',
      { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: z.object({ token: z.string() }) } } },
      (req) => servico.emitirTokenDispositivoTv(atorDa(req), req.params.id),
    );
    app.get('/tv/programacoes', { preHandler: gerenciar, schema: { tags, querystring: queryProgramacao, response: { 200: respostaPaginadaSchema(tvProgramacaoSchema) } } }, (req) =>
      servico.listarTvProgramacoes(atorDa(req), req.query.tv_local_id, req.query),
    );
    app.post('/tv/programacoes', { preHandler: gerenciar, schema: { tags, body: salvarTvProgramacaoEntradaSchema, response: { 201: tvProgramacaoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarTvProgramacao(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.post('/tv/itens', { preHandler: gerenciar, schema: { tags, body: salvarTvItemEntradaSchema, response: { 201: tvItemSchema } } }, async (req, res) =>
      res.status(201).send(await servico.adicionarTvItem(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
  };
}

/** /api/v1/publico/canais — tracking assinado de newsletters e playlist offline de TV por token de dispositivo. */
export function criarRotasCanaisPublicos(deps: { servico: ServicoCanais }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico } = deps;
    const tags = ['canais-publico'];
    const limitePublico = { rateLimit: { max: 60, timeWindow: '1 minute' } };

    app.get('/newsletters/abertura', { config: limitePublico, schema: { tags, querystring: tokenQuerySchema } }, async (req, res) => {
      await servico.registrarAberturaPixel(req.query.token);
      return res
        .header('Content-Type', 'image/gif')
        .header('Cache-Control', 'no-store, max-age=0')
        .send(PIXEL_GIF_1X1);
    });

    app.get('/newsletters/clique', { config: limitePublico, schema: { tags, querystring: cliqueNewsletterQuerySchema } }, async (req, res) => {
      const destino = await servico.resolverRedirectClique(req.query.token, req.query.url);
      return res.redirect(destino, 302);
    });

    app.get('/tv/playlist', { config: limitePublico, schema: { tags, querystring: tokenQuerySchema, response: { 200: tvPlaylistRespostaSchema } } }, async (req, res) => {
      const playlist = await servico.obterPlaylistTvPorToken(req.query.token);
      const etag = `"${createHash('sha256').update(JSON.stringify(playlist.itens)).digest('hex').slice(0, 16)}"`;
      return res
        .header('Cache-Control', 'public, max-age=60, stale-while-revalidate=86400')
        .header('ETag', etag)
        .send(playlist);
    });
  };
}
