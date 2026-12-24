import {
  anexoSchema,
  buscaQuerySchema,
  camposEnvioAnexoSchema,
  categoriaSchema,
  comentarioSchema,
  confirmacaoExclusaoQuerySchema,
  criarComentarioEntradaSchema,
  idSchema,
  listarCategoriasQuerySchema,
  listarRascunhosQuerySchema,
  paginacaoEntradaSchema,
  rascunhoSchema,
  reagirEntradaSchema,
  respostaPaginadaSchema,
  resultadoBuscaSchema,
  resumoReacoesSchema,
  salvarCategoriaEntradaSchema,
  salvarRascunhoEntradaSchema,
  visualizacaoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import { ErroValidacao } from '../../compartilhado/erros/index.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoComum } from './servico.js';
import type { ServicoAnexos } from './servicoAnexos.js';

export interface DependenciasRotasComum {
  servico: ServicoComum;
  anexos: ServicoAnexos;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

/**
 * /api/v1 — serviços transversais (busca, comentários, reações, "quem viu", arquivar/excluir,
 * categorias, rascunhos e anexos). Sessão obrigatória; a permissão é verificada por objeto no
 * serviço (módulo do conteúdo + visibilidade) e recurso privado sem acesso responde 404.
 */
export function criarRotasComum(deps: DependenciasRotasComum): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, anexos, guardas, pepper } = deps;
    const sessao = guardas.exigirAutenticacao;
    const tags = ['comum'];

    // Busca global
    app.get('/busca', { preHandler: sessao, schema: { tags, querystring: buscaQuerySchema, response: { 200: respostaPaginadaSchema(resultadoBuscaSchema) } } }, (req) =>
      servico.buscar(atorDa(req), req.query),
    );

    // Comentários
    app.get(
      '/conteudos/:id/comentarios',
      { preHandler: sessao, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(comentarioSchema) } } },
      (req) => servico.listarComentarios(atorDa(req), req.params.id, req.query),
    );
    app.post(
      '/conteudos/:id/comentarios',
      { preHandler: sessao, schema: { tags, params: paramId, body: criarComentarioEntradaSchema, response: { 201: comentarioSchema } } },
      async (req, res) => res.status(201).send(await servico.comentar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.delete('/comentarios/:id', { preHandler: sessao, schema: { tags, params: paramId, querystring: confirmacaoExclusaoQuerySchema } }, async (req, res) => {
      await servico.excluirComentario(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // Reações (conteúdo e comentário)
    app.get('/conteudos/:id/reacoes', { preHandler: sessao, schema: { tags, params: paramId, response: { 200: resumoReacoesSchema } } }, (req) =>
      servico.resumoReacoes(atorDa(req), 'CONTEUDO', req.params.id),
    );
    app.put(
      '/conteudos/:id/reacao',
      { preHandler: sessao, schema: { tags, params: paramId, body: reagirEntradaSchema, response: { 200: resumoReacoesSchema } } },
      (req) => servico.reagir(atorDa(req), 'CONTEUDO', req.params.id, req.body.tipo),
    );
    app.delete('/conteudos/:id/reacao', { preHandler: sessao, schema: { tags, params: paramId, response: { 200: resumoReacoesSchema } } }, (req) =>
      servico.removerReacao(atorDa(req), 'CONTEUDO', req.params.id),
    );
    app.put(
      '/comentarios/:id/reacao',
      { preHandler: sessao, schema: { tags, params: paramId, body: reagirEntradaSchema, response: { 200: resumoReacoesSchema } } },
      (req) => servico.reagir(atorDa(req), 'COMENTARIO', req.params.id, req.body.tipo),
    );
    app.delete('/comentarios/:id/reacao', { preHandler: sessao, schema: { tags, params: paramId, response: { 200: resumoReacoesSchema } } }, (req) =>
      servico.removerReacao(atorDa(req), 'COMENTARIO', req.params.id),
    );

    // Visualizações ("quem viu")
    app.post('/conteudos/:id/visualizacao', { preHandler: sessao, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.registrarVisualizacao(atorDa(req), req.params.id);
      return res.status(204).send();
    });
    app.get(
      '/conteudos/:id/visualizacoes',
      { preHandler: sessao, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(visualizacaoSchema) } } },
      (req) => servico.listarVisualizacoes(atorDa(req), req.params.id, req.query),
    );

    // Arquivar / excluir
    app.post('/conteudos/:id/arquivar', { preHandler: sessao, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.definirArquivado(atorDa(req), req.params.id, true, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/conteudos/:id/desarquivar', { preHandler: sessao, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.definirArquivado(atorDa(req), req.params.id, false, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.delete('/conteudos/:id', { preHandler: sessao, schema: { tags, params: paramId, querystring: confirmacaoExclusaoQuerySchema } }, async (req, res) => {
      await servico.excluirConteudo(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // Categorias
    app.get('/categorias', { preHandler: sessao, schema: { tags, querystring: listarCategoriasQuerySchema, response: { 200: z.array(categoriaSchema) } } }, (req) =>
      servico.listarCategorias(atorDa(req), req.query.modulo),
    );
    app.post('/categorias', { preHandler: sessao, schema: { tags, body: salvarCategoriaEntradaSchema, response: { 201: categoriaSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarCategoria(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put(
      '/categorias/:id',
      { preHandler: sessao, schema: { tags, params: paramId, body: salvarCategoriaEntradaSchema, response: { 200: categoriaSchema } } },
      (req) => servico.atualizarCategoria(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/categorias/:id', { preHandler: sessao, schema: { tags, params: paramId, querystring: confirmacaoExclusaoQuerySchema } }, async (req, res) => {
      await servico.excluirCategoria(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // Rascunhos (salvamento automático)
    app.get('/rascunhos', { preHandler: sessao, schema: { tags, querystring: listarRascunhosQuerySchema, response: { 200: z.array(rascunhoSchema) } } }, (req) =>
      servico.listarRascunhos(atorDa(req), req.query),
    );
    app.put('/rascunhos', { preHandler: sessao, schema: { tags, body: salvarRascunhoEntradaSchema, response: { 200: rascunhoSchema } } }, (req) =>
      servico.salvarRascunho(atorDa(req), req.body),
    );
    app.delete('/rascunhos/:id', { preHandler: sessao, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirRascunho(atorDa(req), req.params.id);
      return res.status(204).send();
    });

    // Anexos (multipart; recurso_tipo/recurso_id na querystring)
    app.post('/anexos', { preHandler: sessao, schema: { tags, querystring: camposEnvioAnexoSchema, response: { 201: anexoSchema } } }, async (req, res) => {
      const arquivo = await req.file();
      if (!arquivo) throw new ErroValidacao('Envie um arquivo no campo multipart.');
      const conteudo = await arquivo.toBuffer();
      const anexo = await anexos.enviar(atorDa(req), { nome: arquivo.filename, conteudo }, req.query, metadadosDa(req, pepper));
      return res.status(201).send(anexo);
    });
    app.get('/anexos/:id', { preHandler: sessao, schema: { tags, params: paramId, response: { 200: anexoSchema } } }, (req) =>
      anexos.obter(atorDa(req), req.params.id),
    );
    app.get('/anexos/:id/download', { preHandler: sessao, schema: { tags, params: paramId } }, async (req, res) => {
      const arquivo = await anexos.baixar(atorDa(req), req.params.id);
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', contentDispositionSeguro(arquivo.nome))
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });
    app.delete('/anexos/:id', { preHandler: sessao, schema: { tags, params: paramId, querystring: confirmacaoExclusaoQuerySchema } }, async (req, res) => {
      await anexos.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
  };
}
