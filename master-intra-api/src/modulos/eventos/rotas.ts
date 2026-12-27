import {
  AcaoPermissao,
  adicionarFotosEntradaSchema,
  auditoriaSorteioSchema,
  eventoDetalheSchema,
  eventoResumoSchema,
  fotoSchema,
  idSchema,
  listarEventosQuerySchema,
  listarParticipantesQuerySchema,
  listarSorteiosQuerySchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  participanteEventoSchema,
  progressoFotosSchema,
  responderEventoEntradaSchema,
  respostaPaginadaSchema,
  salvarEventoEntradaSchema,
  salvarSorteioEntradaSchema,
  sorteioDetalheSchema,
  sorteioResumoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoEventos } from './servico.js';
import type { ServicoSorteios } from './servicoSorteios.js';

const tags = ['eventos'];
const tagsSorteios = ['sorteios'];
const paramId = z.object({ id: idSchema });
const paramFoto = z.object({ id: idSchema, foto_id: idSchema });

export function criarRotasEventos(deps: { eventos: ServicoEventos; sorteios: ServicoSorteios; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { eventos, sorteios, guardas, pepper } = deps;
    // Edição e gestão são decididas por registro no serviço (autor ou gestor do módulo).
    const preHandler = guardas.exigirPermissao(ModuloCodigo.EVE, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.EVE, AcaoPermissao.CRIAR);

    // ------------------------------------------------------------- sorteios
    app.get('/sorteios', { preHandler, schema: { tags: tagsSorteios, querystring: listarSorteiosQuerySchema, response: { 200: respostaPaginadaSchema(sorteioResumoSchema) } } }, (req) =>
      sorteios.listar(atorDa(req), req.query),
    );
    app.get(
      '/sorteios/minhas-participacoes',
      { preHandler, schema: { tags: tagsSorteios, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(sorteioResumoSchema) } } },
      (req) => sorteios.minhasParticipacoes(atorDa(req), req.query),
    );
    app.post('/sorteios', { preHandler: criar, schema: { tags: tagsSorteios, body: salvarSorteioEntradaSchema, response: { 201: sorteioDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await sorteios.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/sorteios/:id', { preHandler, schema: { tags: tagsSorteios, params: paramId, response: { 200: sorteioDetalheSchema } } }, (req) => sorteios.detalhar(atorDa(req), req.params.id));
    app.put('/sorteios/:id', { preHandler, schema: { tags: tagsSorteios, params: paramId, body: salvarSorteioEntradaSchema, response: { 200: sorteioDetalheSchema } } }, (req) =>
      sorteios.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get('/sorteios/:id/capa', { preHandler, schema: { tags: tagsSorteios, params: paramId } }, async (req, res) => enviarArquivo(res, await sorteios.capa(atorDa(req), req.params.id)));
    app.get('/sorteios/:id/auditoria', { preHandler, schema: { tags: tagsSorteios, params: paramId, response: { 200: auditoriaSorteioSchema } } }, (req) =>
      sorteios.auditoria(atorDa(req), req.params.id),
    );
    app.post('/sorteios/:id/inscricao', { preHandler, schema: { tags: tagsSorteios, params: paramId, response: { 200: sorteioDetalheSchema } } }, (req) =>
      sorteios.inscrever(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.delete('/sorteios/:id/inscricao', { preHandler, schema: { tags: tagsSorteios, params: paramId, response: { 200: sorteioDetalheSchema } } }, (req) =>
      sorteios.cancelarInscricao(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post('/sorteios/:id/executar', { preHandler, schema: { tags: tagsSorteios, params: paramId, response: { 200: sorteioDetalheSchema } } }, (req) =>
      sorteios.executarSorteio(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post('/sorteios/:id/cancelar', { preHandler, schema: { tags: tagsSorteios, params: paramId, response: { 200: sorteioDetalheSchema } } }, (req) =>
      sorteios.cancelar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );

    // ------------------------------------------------------------- eventos
    app.get('/', { preHandler, schema: { tags, querystring: listarEventosQuerySchema, response: { 200: respostaPaginadaSchema(eventoResumoSchema) } } }, (req) =>
      eventos.listar(atorDa(req), req.query),
    );
    app.get('/minhas-participacoes', { preHandler, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(eventoResumoSchema) } } }, (req) =>
      eventos.minhasParticipacoes(atorDa(req), req.query),
    );
    app.post('/', { preHandler: criar, schema: { tags, body: salvarEventoEntradaSchema, response: { 201: eventoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await eventos.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler, schema: { tags, params: paramId, response: { 200: eventoDetalheSchema } } }, (req) => eventos.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler, schema: { tags, params: paramId, body: salvarEventoEntradaSchema, response: { 200: eventoDetalheSchema } } }, (req) =>
      eventos.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await eventos.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/:id/capa', { preHandler, schema: { tags, params: paramId } }, async (req, res) => enviarArquivo(res, await eventos.capa(atorDa(req), req.params.id)));
    app.post('/:id/participacao', { preHandler, schema: { tags, params: paramId, body: responderEventoEntradaSchema, response: { 200: eventoDetalheSchema } } }, (req) =>
      eventos.responder(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get(
      '/:id/participantes',
      { preHandler, schema: { tags, params: paramId, querystring: listarParticipantesQuerySchema, response: { 200: respostaPaginadaSchema(participanteEventoSchema) } } },
      (req) => eventos.participantes(atorDa(req), req.params.id, req.query),
    );

    // ------------------------------------------------------------- fotos do evento
    app.get('/:id/fotos', { preHandler, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(fotoSchema) } } }, (req) =>
      eventos.listarFotos(atorDa(req), req.params.id, req.query),
    );
    app.post('/:id/fotos', { preHandler, schema: { tags, params: paramId, body: adicionarFotosEntradaSchema, response: { 202: progressoFotosSchema } } }, async (req, res) =>
      res.status(202).send(await eventos.adicionarFotos(atorDa(req), req.params.id, req.body.anexo_ids, metadadosDa(req, pepper))),
    );
    app.post('/:id/fotos/reprocessar', { preHandler, schema: { tags, params: paramId, response: { 202: progressoFotosSchema } } }, async (req, res) =>
      res.status(202).send(await eventos.reprocessarFotos(atorDa(req), req.params.id)),
    );
    app.get('/:id/fotos/:foto_id/arquivo', { preHandler, schema: { tags, params: paramFoto } }, async (req, res) =>
      enviarArquivo(res, await eventos.lerFoto(atorDa(req), req.params.id, req.params.foto_id, false)),
    );
    app.get('/:id/fotos/:foto_id/miniatura', { preHandler, schema: { tags, params: paramFoto } }, async (req, res) =>
      enviarArquivo(res, await eventos.lerFoto(atorDa(req), req.params.id, req.params.foto_id, true)),
    );
    app.delete('/:id/fotos/:foto_id', { preHandler, schema: { tags, params: paramFoto } }, async (req, res) => {
      await eventos.excluirFoto(atorDa(req), req.params.id, req.params.foto_id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
  };
}
