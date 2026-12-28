import {
  aceitarConviteExternoEntradaSchema,
  AcaoPermissao,
  atualizarDenunciaEntradaSchema,
  candidaturaPublicaEntradaSchema,
  compartilhamentoExternoSchema,
  conviteExternoSchema,
  criarCompartilhamentoExternoEntradaSchema,
  criarConviteExternoEntradaSchema,
  criarDenunciaEntradaSchema,
  denunciaGestaoSchema,
  denunciaPublicaSchema,
  enviarFormularioPublicoEntradaSchema,
  formularioPublicoSchema,
  idSchema,
  listarDenunciasQuerySchema,
  ModuloCodigo,
  noticiaResumoSchema,
  respostaPaginadaSchema,
  salvarFormularioPublicoEntradaSchema,
  vagaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { hmacComPepper } from '../../compartilhado/utilitarios/hash.js';
import type { ServicoExtranet } from './servico.js';

export interface DependenciasRotasExtranet {
  servico: ServicoExtranet;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const paramSlug = z.object({ slug: z.string().trim().min(2).max(100) });
const paramSlugForm = z.object({ slug: z.string().trim().min(2).max(100), formSlug: z.string().trim().min(2).max(100) });
const paramSlugId = z.object({ slug: z.string().trim().min(2).max(100), id: idSchema });
const paramSlugProtocolo = z.object({ slug: z.string().trim().min(2).max(100), protocolo: z.string().trim().min(4).max(32) });

/** /api/v1/extranet — rotas autenticadas (usuário externo ou gestor da extranet). */
export function criarRotasExtranet(deps: DependenciasRotasExtranet): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.EXT, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.EXT, AcaoPermissao.GERENCIAR);
    const tags = ['extranet'];

    app.post(
      '/convites',
      { preHandler: gerenciar, schema: { tags, body: criarConviteExternoEntradaSchema, response: { 201: conviteExternoSchema } } },
      async (req, res) => res.status(201).send(await servico.convidarUsuarioExterno(atorDa(req), req.body, metadadosDa(req, pepper))),
    );

    app.get(
      '/compartilhamentos',
      { preHandler: ver, schema: { tags, response: { 200: z.array(compartilhamentoExternoSchema) } } },
      (req) => servico.listarCompartilhamentos(atorDa(req)),
    );
    app.post(
      '/compartilhamentos',
      { preHandler: gerenciar, schema: { tags, body: criarCompartilhamentoExternoEntradaSchema, response: { 201: compartilhamentoExternoSchema } } },
      async (req, res) => res.status(201).send(await servico.criarCompartilhamento(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/compartilhamentos/:id/download', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      const arquivo = await servico.baixarCompartilhamento(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', contentDispositionSeguro(arquivo.nome))
        .header('X-Content-Type-Options', 'nosniff')
        .send(arquivo.conteudo);
    });

    app.get('/noticias', { preHandler: ver, schema: { tags, response: { 200: z.array(noticiaResumoSchema) } } }, (req) =>
      servico.listarNoticiasExternas(atorDa(req)),
    );

    app.get('/formularios', { preHandler: gerenciar, schema: { tags, response: { 200: z.array(formularioPublicoSchema) } } }, (req) =>
      servico.listarFormularios(atorDa(req)),
    );
    app.post(
      '/formularios',
      { preHandler: gerenciar, schema: { tags, body: salvarFormularioPublicoEntradaSchema, response: { 201: formularioPublicoSchema } } },
      async (req, res) => res.status(201).send(await servico.criarFormulario(atorDa(req), req.body, metadadosDa(req, pepper))),
    );

    app.get(
      '/denuncias',
      { preHandler: gerenciar, schema: { tags, querystring: listarDenunciasQuerySchema, response: { 200: respostaPaginadaSchema(denunciaGestaoSchema) } } },
      (req) => servico.listarDenuncias(atorDa(req), req.query),
    );
    app.patch(
      '/denuncias/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarDenunciaEntradaSchema, response: { 200: denunciaGestaoSchema } } },
      (req) => servico.atualizarDenuncia(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
  };
}

/** /api/v1/publico — rotas públicas (sem autenticação; empresa resolvida por slug + RLS). */
export function criarRotasExtranetPublicas(deps: { servico: ServicoExtranet; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, pepper } = deps;
    const tags = ['publico'];
    const limitePublico = { rateLimit: { max: 20, timeWindow: '1 minute' } };

    app.post(
      '/:slug/extranet/convites/aceitar',
      { config: limitePublico, schema: { tags, params: paramSlug, body: aceitarConviteExternoEntradaSchema, response: { 201: z.object({ usuario_id: idSchema }) } } },
      async (req, res) => res.status(201).send(await servico.aceitarConvite(req.params.slug, req.body)),
    );

    app.get(
      '/:slug/formularios/:formSlug',
      { config: limitePublico, schema: { tags, params: paramSlugForm, response: { 200: formularioPublicoSchema } } },
      (req) => servico.obterFormularioPublico(req.params.slug, req.params.formSlug),
    );
    app.post(
      '/:slug/formularios/:formSlug/responder',
      { config: limitePublico, schema: { tags, params: paramSlugForm, body: enviarFormularioPublicoEntradaSchema, response: { 201: z.object({ id: idSchema }) } } },
      async (req, res) => {
        const ipHash = req.ip ? hmacComPepper(req.ip, pepper) : null;
        return res.status(201).send(await servico.responderFormularioPublico(req.params.slug, req.params.formSlug, req.body, ipHash, req.ip));
      },
    );

    app.get(
      '/:slug/vagas',
      { config: limitePublico, schema: { tags, params: paramSlug, response: { 200: z.array(vagaSchema) } } },
      (req) => servico.listarVagasPublicas(req.params.slug),
    );
    app.post(
      '/:slug/vagas/:id/candidaturas',
      { config: limitePublico, schema: { tags, params: paramSlugId, body: candidaturaPublicaEntradaSchema, response: { 201: z.object({ id: idSchema }) } } },
      async (req, res) => res.status(201).send(await servico.candidatarVagaPublica(req.params.slug, req.params.id, req.body, req.ip)),
    );

    // RN-EXT-04: canal de denúncias sem sessão e sem registro de IP.
    app.post(
      '/:slug/denuncias',
      { config: limitePublico, schema: { tags, params: paramSlug, body: criarDenunciaEntradaSchema, response: { 201: denunciaPublicaSchema } } },
      async (req, res) => res.status(201).send(await servico.registrarDenunciaPublica(req.params.slug, req.body)),
    );
    app.get(
      '/:slug/denuncias/:protocolo',
      { config: limitePublico, schema: { tags, params: paramSlugProtocolo, response: { 200: denunciaPublicaSchema } } },
      (req) => servico.consultarDenunciaPublica(req.params.slug, req.params.protocolo),
    );
  };
}
