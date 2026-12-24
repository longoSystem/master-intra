import {
  AcaoPermissao,
  enqueteDetalheSchema,
  enqueteResumoSchema,
  exportarResultadoEnqueteQuerySchema,
  idSchema,
  listarEnquetesQuerySchema,
  ModuloCodigo,
  rankingQuizSchema,
  respostaPaginadaSchema,
  resultadoEnqueteSchema,
  salvarEnqueteEntradaSchema,
  votarEnqueteEntradaSchema,
  votoRegistradoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoEnquetes } from './servico.js';

export interface DependenciasRotasEnquetes {
  servico: ServicoEnquetes;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

/** /api/v1/enquetes — sessão + permissão ENQ; enquete invisível → 404 (serviço). */
export function criarRotasEnquetes(deps: DependenciasRotasEnquetes): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.ENQ, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.ENQ, AcaoPermissao.CRIAR);
    const tags = ['enquetes'];
    const pagina = respostaPaginadaSchema(enqueteResumoSchema);

    app.get('/', { preHandler: ver, schema: { tags, querystring: listarEnquetesQuerySchema, response: { 200: pagina } } }, (req) => servico.listar(atorDa(req), req.query));
    app.get('/gestao', { preHandler: criar, schema: { tags, querystring: listarEnquetesQuerySchema, response: { 200: pagina } } }, (req) =>
      servico.gestao(atorDa(req), req.query),
    );
    app.post('/', { preHandler: criar, schema: { tags, body: salvarEnqueteEntradaSchema, response: { 201: enqueteDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: enqueteDetalheSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler: ver, schema: { tags, params: paramId, body: salvarEnqueteEntradaSchema, response: { 200: enqueteDetalheSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/:id/encerrar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: enqueteDetalheSchema } } }, (req) =>
      servico.encerrar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post('/:id/votar', { preHandler: ver, schema: { tags, params: paramId, body: votarEnqueteEntradaSchema, response: { 201: votoRegistradoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.votar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id/resultado', { preHandler: ver, schema: { tags, params: paramId, response: { 200: resultadoEnqueteSchema } } }, (req) =>
      servico.resultado(atorDa(req), req.params.id),
    );
    app.get('/:id/ranking', { preHandler: ver, schema: { tags, params: paramId, response: { 200: rankingQuizSchema } } }, (req) => servico.ranking(atorDa(req), req.params.id));
    app.get('/:id/resultado/exportar', { preHandler: ver, schema: { tags, params: paramId, querystring: exportarResultadoEnqueteQuerySchema } }, async (req, res) => {
      const arquivo = await servico.exportar(atorDa(req), req.params.id, req.query.formato, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', `attachment; filename="enquete-${req.params.id}.${arquivo.extensao}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });
  };
}
