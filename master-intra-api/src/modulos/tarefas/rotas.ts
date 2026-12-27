import {
  AcaoPermissao,
  anexarTarefaEntradaSchema,
  areaTarefaSchema,
  atividadeAreaSchema,
  atribuirTarefaEntradaSchema,
  comentarioTarefaSchema,
  comentarTarefaEntradaSchema,
  criarTarefaEntradaSchema,
  editarTarefaEntradaSchema,
  exportarTarefasQuerySchema,
  idSchema,
  listarAreasTarefaQuerySchema,
  listarTarefasQuerySchema,
  ModuloCodigo,
  moverTarefaEntradaSchema,
  paginacaoEntradaSchema,
  quadroTarefasQuerySchema,
  quadroTarefasSchema,
  registrarHorasEntradaSchema,
  registroHorasSchema,
  respostaPaginadaSchema,
  resumoTarefasSchema,
  salvarAreaTarefaEntradaSchema,
  salvarChecklistEntradaSchema,
  salvarSubtarefaEntradaSchema,
  tarefaDetalheSchema,
  tarefaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoTarefas } from './servico.js';

const tags = ['tarefas'];
const paramId = z.object({ id: idSchema });
const paramItem = z.object({ id: idSchema, item_id: idSchema });

/** Toda rota exige TAR/PROPRIOS; participação, edição e execução são verificadas no serviço. */
export function criarRotasTarefas(deps: { servico: ServicoTarefas; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const preHandler = guardas.exigirPermissao(ModuloCodigo.TAR, AcaoPermissao.PROPRIOS);

    app.get('/areas', { preHandler, schema: { tags, querystring: listarAreasTarefaQuerySchema, response: { 200: respostaPaginadaSchema(areaTarefaSchema) } } }, (req) =>
      servico.listarAreas(atorDa(req), req.query),
    );
    app.post('/areas', { preHandler, schema: { tags, body: salvarAreaTarefaEntradaSchema, response: { 201: areaTarefaSchema } } }, async (req, res) =>
      res.status(201).send(await servico.salvarArea(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.get('/areas/:id', { preHandler, schema: { tags, params: paramId, response: { 200: areaTarefaSchema } } }, (req) => servico.area(atorDa(req), req.params.id));
    app.put('/areas/:id', { preHandler, schema: { tags, params: paramId, body: salvarAreaTarefaEntradaSchema, response: { 200: areaTarefaSchema } } }, (req) =>
      servico.salvarArea(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get('/areas/:id/atividades', { preHandler, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(atividadeAreaSchema) } } }, (req) =>
      servico.atividades(atorDa(req), req.params.id, req.query),
    );

    app.get('/resumo', { preHandler, schema: { tags, response: { 200: resumoTarefasSchema } } }, (req) => servico.resumo(atorDa(req)));
    app.get('/quadro', { preHandler, schema: { tags, querystring: quadroTarefasQuerySchema, response: { 200: quadroTarefasSchema } } }, (req) =>
      servico.quadro(atorDa(req), req.query.area_id ?? null),
    );
    app.get('/exportar', { preHandler, schema: { tags, querystring: exportarTarefasQuerySchema } }, async (req, res) => {
      const arquivo = await servico.exportar(atorDa(req), req.query, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', `attachment; filename="tarefas.${arquivo.extensao}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });

    app.get('/', { preHandler, schema: { tags, querystring: listarTarefasQuerySchema, response: { 200: respostaPaginadaSchema(tarefaSchema) } } }, (req) => servico.listar(atorDa(req), req.query));
    app.post('/', { preHandler, schema: { tags, body: criarTarefaEntradaSchema, response: { 201: tarefaDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler, schema: { tags, params: paramId, response: { 200: tarefaDetalheSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler, schema: { tags, params: paramId, body: editarTarefaEntradaSchema, response: { 200: tarefaDetalheSchema } } }, (req) =>
      servico.editar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/:id/situacao', { preHandler, schema: { tags, params: paramId, body: moverTarefaEntradaSchema, response: { 200: tarefaDetalheSchema } } }, (req) =>
      servico.mover(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/atribuir', { preHandler, schema: { tags, params: paramId, body: atribuirTarefaEntradaSchema, response: { 200: tarefaDetalheSchema } } }, (req) =>
      servico.atribuir(atorDa(req), req.params.id, req.body.responsavel_id, metadadosDa(req, pepper)),
    );
    app.post('/:id/assumir', { preHandler, schema: { tags, params: paramId, response: { 200: tarefaDetalheSchema } } }, (req) =>
      servico.assumir(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );

    app.post('/:id/subtarefas', { preHandler, schema: { tags, params: paramId, body: salvarSubtarefaEntradaSchema, response: { 201: tarefaDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.salvarSubtarefa(atorDa(req), req.params.id, null, req.body)),
    );
    app.put('/:id/subtarefas/:item_id', { preHandler, schema: { tags, params: paramItem, body: salvarSubtarefaEntradaSchema, response: { 200: tarefaDetalheSchema } } }, (req) =>
      servico.salvarSubtarefa(atorDa(req), req.params.id, req.params.item_id, req.body),
    );
    app.delete('/:id/subtarefas/:item_id', { preHandler, schema: { tags, params: paramItem } }, async (req, res) => {
      await servico.excluirSubtarefa(atorDa(req), req.params.id, req.params.item_id);
      return res.status(204).send();
    });
    app.post('/:id/checklists', { preHandler, schema: { tags, params: paramId, body: salvarChecklistEntradaSchema, response: { 201: tarefaDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.salvarChecklist(atorDa(req), req.params.id, null, req.body)),
    );
    app.put('/:id/checklists/:item_id', { preHandler, schema: { tags, params: paramItem, body: salvarChecklistEntradaSchema, response: { 200: tarefaDetalheSchema } } }, (req) =>
      servico.salvarChecklist(atorDa(req), req.params.id, req.params.item_id, req.body),
    );
    app.delete('/:id/checklists/:item_id', { preHandler, schema: { tags, params: paramItem } }, async (req, res) => {
      await servico.excluirChecklist(atorDa(req), req.params.id, req.params.item_id);
      return res.status(204).send();
    });

    app.get('/:id/comentarios', { preHandler, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(comentarioTarefaSchema) } } }, (req) =>
      servico.comentarios(atorDa(req), req.params.id, req.query),
    );
    app.post('/:id/comentarios', { preHandler, schema: { tags, params: paramId, body: comentarTarefaEntradaSchema, response: { 201: comentarioTarefaSchema } } }, async (req, res) =>
      res.status(201).send(await servico.comentar(atorDa(req), req.params.id, req.body.texto)),
    );
    app.get('/:id/horas', { preHandler, schema: { tags, params: paramId, response: { 200: z.array(registroHorasSchema) } } }, (req) => servico.horas(atorDa(req), req.params.id));
    app.post('/:id/horas', { preHandler, schema: { tags, params: paramId, body: registrarHorasEntradaSchema, response: { 201: registroHorasSchema } } }, async (req, res) =>
      res.status(201).send(await servico.registrarHoras(atorDa(req), req.params.id, req.body)),
    );
    app.delete('/:id/horas/:item_id', { preHandler, schema: { tags, params: paramItem } }, async (req, res) => {
      await servico.excluirHoras(atorDa(req), req.params.id, req.params.item_id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    app.post('/:id/anexos', { preHandler, schema: { tags, params: paramId, body: anexarTarefaEntradaSchema, response: { 201: tarefaDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.anexar(atorDa(req), req.params.id, req.body.anexos_ids, metadadosDa(req, pepper))),
    );
    app.get('/:id/anexos/:item_id', { preHandler, schema: { tags, params: paramItem } }, async (req, res) =>
      enviarArquivo(res, await servico.baixarAnexo(atorDa(req), req.params.id, req.params.item_id)),
    );
    app.delete('/:id/anexos/:item_id', { preHandler, schema: { tags, params: paramItem } }, async (req, res) => {
      await servico.removerAnexo(atorDa(req), req.params.id, req.params.item_id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
  };
}
