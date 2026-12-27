import {
  AcaoPermissao,
  calendarioRecursoQuerySchema,
  cancelarReservaEntradaSchema,
  criarReservaEntradaSchema,
  decidirReservaEntradaSchema,
  diaRecursoSchema,
  exportarReservasQuerySchema,
  horarioRecursoSchema,
  horariosRecursoQuerySchema,
  idSchema,
  listarRecursosQuerySchema,
  listarReservasQuerySchema,
  ModuloCodigo,
  painelReservasQuerySchema,
  painelReservasSchema,
  recursoSchema,
  registrarRetiradaEntradaSchema,
  reservasCriadasSchema,
  reservaSchema,
  respostaPaginadaSchema,
  revisaoReservaSchema,
  salvarRecursoEntradaSchema,
  salvarTipoRecursoEntradaSchema,
  tipoRecursoSchema,
  totaisReservasSchema,
  verificarReservaEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoReservas } from './servico.js';

const tags = ['reservas'];
const paramId = z.object({ id: idSchema });

export function criarRotasReservas(deps: { servico: ServicoReservas; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const preHandler = guardas.exigirPermissao(ModuloCodigo.RES, AcaoPermissao.PROPRIOS);

    // Tipos e recursos: consulta para todos; cadastro exige GERENCIAR (verificado no serviço).
    app.get('/tipos', { preHandler, schema: { tags, response: { 200: z.array(tipoRecursoSchema) } } }, (req) => servico.tipos(atorDa(req)));
    app.post('/tipos', { preHandler, schema: { tags, body: salvarTipoRecursoEntradaSchema, response: { 201: tipoRecursoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.salvarTipo(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.put('/tipos/:id', { preHandler, schema: { tags, params: paramId, body: salvarTipoRecursoEntradaSchema, response: { 200: tipoRecursoSchema } } }, (req) =>
      servico.salvarTipo(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/tipos/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirTipo(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    app.get('/recursos', { preHandler, schema: { tags, querystring: listarRecursosQuerySchema, response: { 200: respostaPaginadaSchema(recursoSchema) } } }, (req) =>
      servico.listarRecursos(atorDa(req), req.query),
    );
    app.post('/recursos', { preHandler, schema: { tags, body: salvarRecursoEntradaSchema, response: { 201: recursoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.salvarRecurso(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.get('/recursos/:id', { preHandler, schema: { tags, params: paramId, response: { 200: recursoSchema } } }, (req) => servico.recurso(atorDa(req), req.params.id));
    app.put('/recursos/:id', { preHandler, schema: { tags, params: paramId, body: salvarRecursoEntradaSchema, response: { 200: recursoSchema } } }, (req) =>
      servico.salvarRecurso(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/recursos/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirRecurso(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/recursos/:id/foto', { preHandler, schema: { tags, params: paramId } }, async (req, res) => enviarArquivo(res, await servico.fotoRecurso(atorDa(req), req.params.id)));
    app.get('/recursos/:id/calendario', { preHandler, schema: { tags, params: paramId, querystring: calendarioRecursoQuerySchema, response: { 200: z.array(diaRecursoSchema) } } }, (req) =>
      servico.calendario(atorDa(req), req.params.id, req.query),
    );
    app.get('/recursos/:id/horarios', { preHandler, schema: { tags, params: paramId, querystring: horariosRecursoQuerySchema, response: { 200: z.array(horarioRecursoSchema) } } }, (req) =>
      servico.horarios(atorDa(req), req.params.id, req.query.data),
    );

    app.get('/totais', { preHandler, schema: { tags, response: { 200: totaisReservasSchema } } }, (req) => servico.totais(atorDa(req)));
    app.get('/painel', { preHandler, schema: { tags, querystring: painelReservasQuerySchema, response: { 200: painelReservasSchema } } }, (req) => servico.painel(atorDa(req), req.query));
    app.get('/painel/exportar', { preHandler, schema: { tags, querystring: exportarReservasQuerySchema } }, async (req, res) => {
      const { formato, ...filtro } = req.query;
      const arquivo = await servico.exportar(atorDa(req), filtro, formato, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', `attachment; filename="reservas.${arquivo.extensao}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });

    app.post('/verificar', { preHandler, schema: { tags, body: verificarReservaEntradaSchema, response: { 200: revisaoReservaSchema } } }, (req) => servico.verificar(atorDa(req), req.body));
    app.get('/', { preHandler, schema: { tags, querystring: listarReservasQuerySchema, response: { 200: respostaPaginadaSchema(reservaSchema) } } }, (req) => servico.listar(atorDa(req), req.query));
    app.post('/', { preHandler, schema: { tags, body: criarReservaEntradaSchema, response: { 201: reservasCriadasSchema } } }, async (req, res) =>
      res.status(201).send(await servico.reservar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler, schema: { tags, params: paramId, response: { 200: reservaSchema } } }, (req) => servico.obter(atorDa(req), req.params.id));
    app.get('/:id/anexo', { preHandler, schema: { tags, params: paramId } }, async (req, res) => enviarArquivo(res, await servico.baixarAnexo(atorDa(req), req.params.id)));
    app.post('/:id/decisao', { preHandler, schema: { tags, params: paramId, body: decidirReservaEntradaSchema, response: { 200: reservaSchema } } }, (req) =>
      servico.decidir(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/cancelar', { preHandler, schema: { tags, params: paramId, body: cancelarReservaEntradaSchema, response: { 200: reservaSchema } } }, (req) =>
      servico.cancelar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/retirada', { preHandler, schema: { tags, params: paramId, body: registrarRetiradaEntradaSchema, response: { 200: reservaSchema } } }, (req) =>
      servico.retirar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/devolucao', { preHandler, schema: { tags, params: paramId, body: registrarRetiradaEntradaSchema, response: { 200: reservaSchema } } }, (req) =>
      servico.devolver(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
  };
}
