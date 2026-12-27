import {
  AcaoPermissao,
  acompanhamentoIdeiaSchema,
  acompanharIdeiaEntradaSchema,
  avaliarIdeiaEntradaSchema,
  campanhaDetalheSchema,
  campanhaResumoSchema,
  comentarIdeiaEntradaSchema,
  comentarioIdeiaSchema,
  converterIdeiaEntradaSchema,
  decidirIdeiaEntradaSchema,
  enviarIdeiaEntradaSchema,
  ideiaDetalheSchema,
  ideiaEnviadaSchema,
  ideiaResumoSchema,
  idSchema,
  listarCampanhasQuerySchema,
  listarIdeiasQuerySchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  premiarIdeiaEntradaSchema,
  respostaPaginadaSchema,
  salvarCampanhaEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoIdeias } from './servico.js';

const tags = ['ideias'];
const paramId = z.object({ id: idSchema });
const paramComentario = z.object({ id: idSchema, comentario_id: idSchema });

export function criarRotasIdeias(deps: { ideias: ServicoIdeias; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { ideias, guardas, pepper } = deps;
    // Edição da campanha e avaliação são decididas por registro no serviço (gestor, autor ou responsável).
    const preHandler = guardas.exigirPermissao(ModuloCodigo.IDE, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.IDE, AcaoPermissao.CRIAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.IDE, AcaoPermissao.GERENCIAR);

    // ------------------------------------------------------------- campanhas
    app.get('/campanhas', { preHandler, schema: { tags, querystring: listarCampanhasQuerySchema, response: { 200: respostaPaginadaSchema(campanhaResumoSchema) } } }, (req) =>
      ideias.listarCampanhas(atorDa(req), req.query),
    );
    app.post('/campanhas', { preHandler: gerenciar, schema: { tags, body: salvarCampanhaEntradaSchema, response: { 201: campanhaDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await ideias.criarCampanha(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/campanhas/:id', { preHandler, schema: { tags, params: paramId, response: { 200: campanhaDetalheSchema } } }, (req) => ideias.detalharCampanha(atorDa(req), req.params.id));
    app.put('/campanhas/:id', { preHandler, schema: { tags, params: paramId, body: salvarCampanhaEntradaSchema, response: { 200: campanhaDetalheSchema } } }, (req) =>
      ideias.atualizarCampanha(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/campanhas/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await ideias.excluirCampanha(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/campanhas/:id/encerrar', { preHandler, schema: { tags, params: paramId, response: { 200: campanhaDetalheSchema } } }, (req) =>
      ideias.encerrarCampanha(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post('/campanhas/:id/ideias', { preHandler: criar, schema: { tags, params: paramId, body: enviarIdeiaEntradaSchema, response: { 201: ideiaEnviadaSchema } } }, async (req, res) =>
      res.status(201).send(await ideias.enviar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );

    // ------------------------------------------------------------- ideias
    app.get('/', { preHandler, schema: { tags, querystring: listarIdeiasQuerySchema, response: { 200: respostaPaginadaSchema(ideiaResumoSchema) } } }, (req) => ideias.listar(atorDa(req), req.query));
    // POST: o código é segredo e não pode ir para a URL nem para os logs de acesso.
    app.post('/acompanhamento', { preHandler, schema: { tags, body: acompanharIdeiaEntradaSchema, response: { 200: acompanhamentoIdeiaSchema } } }, (req) =>
      ideias.acompanhar(atorDa(req), req.body.codigo),
    );
    app.get('/:id', { preHandler, schema: { tags, params: paramId, response: { 200: ideiaDetalheSchema } } }, (req) => ideias.detalhar(atorDa(req), req.params.id));
    app.get('/:id/anexo', { preHandler, schema: { tags, params: paramId } }, async (req, res) => enviarArquivo(res, await ideias.anexo(atorDa(req), req.params.id)));
    app.post('/:id/voto', { preHandler, schema: { tags, params: paramId, response: { 200: ideiaDetalheSchema } } }, (req) => ideias.votar(atorDa(req), req.params.id, true));
    app.delete('/:id/voto', { preHandler, schema: { tags, params: paramId, response: { 200: ideiaDetalheSchema } } }, (req) => ideias.votar(atorDa(req), req.params.id, false));
    app.get('/:id/comentarios', { preHandler, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(comentarioIdeiaSchema) } } }, (req) =>
      ideias.comentarios(atorDa(req), req.params.id, req.query),
    );
    app.post('/:id/comentarios', { preHandler, schema: { tags, params: paramId, body: comentarIdeiaEntradaSchema, response: { 201: comentarioIdeiaSchema } } }, async (req, res) =>
      res.status(201).send(await ideias.comentar(atorDa(req), req.params.id, req.body.texto, metadadosDa(req, pepper))),
    );
    app.delete('/:id/comentarios/:comentario_id', { preHandler, schema: { tags, params: paramComentario } }, async (req, res) => {
      await ideias.excluirComentario(atorDa(req), req.params.id, req.params.comentario_id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // ------------------------------------------------------------- avaliação
    app.put('/:id/avaliacao', { preHandler, schema: { tags, params: paramId, body: avaliarIdeiaEntradaSchema, response: { 200: ideiaDetalheSchema } } }, (req) =>
      ideias.avaliar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/situacao', { preHandler, schema: { tags, params: paramId, body: decidirIdeiaEntradaSchema, response: { 200: ideiaDetalheSchema } } }, (req) =>
      ideias.decidir(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/premio', { preHandler, schema: { tags, params: paramId, body: premiarIdeiaEntradaSchema, response: { 200: ideiaDetalheSchema } } }, (req) =>
      ideias.premiar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/tarefa', { preHandler, schema: { tags, params: paramId, body: converterIdeiaEntradaSchema, response: { 200: ideiaDetalheSchema } } }, (req) =>
      ideias.converterEmTarefa(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
  };
}
