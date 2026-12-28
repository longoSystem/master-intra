import {
  AcaoPermissao,
  avaliarUtilEntradaSchema,
  enviarNoticiaEmailEntradaSchema,
  exigeAprovacaoCategoriaEntradaSchema,
  idSchema,
  listarNoticiasQuerySchema,
  ModuloCodigo,
  noticiaDetalheSchema,
  noticiaResumoSchema,
  respostaPaginadaSchema,
  resultadoEnvioEmailSchema,
  salvarNoticiaEntradaSchema,
  versaoNoticiaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoNoticias } from './servico.js';

export interface DependenciasRotasNoticias {
  servico: ServicoNoticias;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const utilSchema = noticiaDetalheSchema.shape.util;

/** /api/v1/noticias — sessão + permissão NTC; notícia invisível → 404 (serviço). */
export function criarRotasNoticias(deps: DependenciasRotasNoticias): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.NTC, AcaoPermissao.VISUALIZAR);
    const tags = ['noticias'];
    const pagina = respostaPaginadaSchema(noticiaResumoSchema);

    app.get('/', { preHandler: ver, schema: { tags, querystring: listarNoticiasQuerySchema, response: { 200: pagina } } }, (req) => servico.listar(atorDa(req), req.query));
    app.get('/gestao', { preHandler: ver, schema: { tags, querystring: listarNoticiasQuerySchema, response: { 200: pagina } } }, (req) =>
      servico.gestao(atorDa(req), req.query),
    );
    app.post('/', { preHandler: ver, schema: { tags, body: salvarNoticiaEntradaSchema, response: { 201: noticiaDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put(
      '/categorias/:id/aprovacao',
      { preHandler: ver, schema: { tags, params: paramId, body: exigeAprovacaoCategoriaEntradaSchema } },
      async (req, res) => {
        await servico.definirExigeAprovacao(atorDa(req), req.params.id, req.body.exige_aprovacao, metadadosDa(req, pepper));
        return res.status(204).send();
      },
    );
    app.get('/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: noticiaDetalheSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler: ver, schema: { tags, params: paramId, body: salvarNoticiaEntradaSchema, response: { 200: noticiaDetalheSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/:id/despublicar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: noticiaDetalheSchema } } }, (req) =>
      servico.despublicar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post('/:id/aprovar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: noticiaDetalheSchema } } }, (req) =>
      servico.decidirAprovacao(atorDa(req), req.params.id, true, metadadosDa(req, pepper)),
    );
    app.post('/:id/reprovar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: noticiaDetalheSchema } } }, (req) =>
      servico.decidirAprovacao(atorDa(req), req.params.id, false, metadadosDa(req, pepper)),
    );
    app.get('/:id/sugestoes', { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(noticiaResumoSchema) } } }, (req) =>
      servico.sugestoes(atorDa(req), req.params.id),
    );
    app.get('/:id/versoes', { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(versaoNoticiaSchema) } } }, (req) =>
      servico.versoes(atorDa(req), req.params.id),
    );
    app.post('/:id/util', { preHandler: ver, schema: { tags, params: paramId, body: avaliarUtilEntradaSchema, response: { 200: utilSchema } } }, (req) =>
      servico.avaliar(atorDa(req), req.params.id, req.body.util),
    );
    app.post(
      '/:id/enviar-email',
      { preHandler: ver, schema: { tags, params: paramId, body: enviarNoticiaEmailEntradaSchema, response: { 200: resultadoEnvioEmailSchema } } },
      (req) => servico.enviarEmail(atorDa(req), req.params.id, req.body.usuario_ids, metadadosDa(req, pepper)),
    );
    app.post(
      '/:id/externa',
      {
        preHandler: ver,
        schema: {
          tags,
          params: paramId,
          body: z.object({ externa: z.boolean() }),
          response: { 200: z.object({ id: idSchema, externa: z.boolean() }) },
        },
      },
      (req) => servico.definirExterna(atorDa(req), req.params.id, req.body.externa, metadadosDa(req, pepper)),
    );
    app.get('/:id/imagem', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      const arquivo = await servico.imagem(atorDa(req), req.params.id);
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', contentDispositionSeguro(arquivo.nome))
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, max-age=300')
        .send(arquivo.conteudo);
    });
  };
}
