import {
  AcaoPermissao,
  adicionarFotosEntradaSchema,
  albumDetalheSchema,
  albumResumoSchema,
  analisarRemocaoEntradaSchema,
  atualizarAlbumEntradaSchema,
  atualizarFotoEntradaSchema,
  categoriaGaleriaSchema,
  fotoSchema,
  idSchema,
  listarCategoriasGaleriaQuerySchema,
  listarGaleriaQuerySchema,
  listarPedidosRemocaoQuerySchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  pedidoRemocaoSchema,
  pedirRemocaoEntradaSchema,
  progressoFotosSchema,
  respostaPaginadaSchema,
  salvarAlbumEntradaSchema,
  salvarCategoriaGaleriaEntradaSchema,
  salvarVideoEntradaSchema,
  videoDetalheSchema,
  videoResumoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoGalerias } from './servico.js';
import type { ServicoRemocaoImagem } from './servicoRemocao.js';

const tags = ['galerias'];
const paramId = z.object({ id: idSchema });
const paramFoto = z.object({ id: idSchema, foto_id: idSchema });

export function criarRotasGalerias(deps: { galerias: ServicoGalerias; remocao: ServicoRemocaoImagem; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { galerias, remocao, guardas, pepper } = deps;
    // Edição é decidida por registro no serviço (autor ou gestor do módulo).
    const preHandler = guardas.exigirPermissao(ModuloCodigo.GAL, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.GAL, AcaoPermissao.CRIAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.GAL, AcaoPermissao.GERENCIAR);

    // ------------------------------------------------------------- categorias
    app.get('/categorias', { preHandler, schema: { tags, querystring: listarCategoriasGaleriaQuerySchema, response: { 200: z.array(categoriaGaleriaSchema) } } }, (req) =>
      galerias.listarCategorias(atorDa(req), req.query.tipo),
    );
    app.post('/categorias', { preHandler: gerenciar, schema: { tags, body: salvarCategoriaGaleriaEntradaSchema, response: { 201: categoriaGaleriaSchema } } }, async (req, res) =>
      res.status(201).send(await galerias.criarCategoria(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/categorias/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarCategoriaGaleriaEntradaSchema, response: { 200: categoriaGaleriaSchema } } }, (req) =>
      galerias.atualizarCategoria(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/categorias/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await galerias.excluirCategoria(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // ------------------------------------------------------------- álbuns
    app.get('/albuns', { preHandler, schema: { tags, querystring: listarGaleriaQuerySchema, response: { 200: respostaPaginadaSchema(albumResumoSchema) } } }, (req) =>
      galerias.listarAlbuns(atorDa(req), req.query),
    );
    app.post('/albuns', { preHandler: criar, schema: { tags, body: salvarAlbumEntradaSchema, response: { 201: albumDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await galerias.criarAlbum(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/albuns/:id', { preHandler, schema: { tags, params: paramId, response: { 200: albumDetalheSchema } } }, (req) => galerias.detalharAlbum(atorDa(req), req.params.id));
    app.put('/albuns/:id', { preHandler, schema: { tags, params: paramId, body: atualizarAlbumEntradaSchema, response: { 200: albumDetalheSchema } } }, (req) =>
      galerias.atualizarAlbum(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/albuns/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await galerias.excluirAlbum(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/albuns/:id/fotos', { preHandler, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(fotoSchema) } } }, (req) =>
      galerias.listarFotos(atorDa(req), req.params.id, req.query),
    );
    app.post('/albuns/:id/fotos', { preHandler, schema: { tags, params: paramId, body: adicionarFotosEntradaSchema, response: { 202: progressoFotosSchema } } }, async (req, res) =>
      res.status(202).send(await galerias.adicionarFotos(atorDa(req), req.params.id, req.body.anexo_ids, metadadosDa(req, pepper))),
    );
    app.get('/albuns/:id/fotos/progresso', { preHandler, schema: { tags, params: paramId, response: { 200: progressoFotosSchema } } }, (req) =>
      galerias.progressoFotos(atorDa(req), req.params.id),
    );
    app.post('/albuns/:id/fotos/reprocessar', { preHandler, schema: { tags, params: paramId, response: { 202: progressoFotosSchema } } }, async (req, res) =>
      res.status(202).send(await galerias.reprocessarFotos(atorDa(req), req.params.id)),
    );
    app.patch('/albuns/:id/fotos/:foto_id', { preHandler, schema: { tags, params: paramFoto, body: atualizarFotoEntradaSchema, response: { 200: fotoSchema } } }, (req) =>
      galerias.legendarFoto(atorDa(req), req.params.id, req.params.foto_id, req.body.legenda, metadadosDa(req, pepper)),
    );
    app.delete('/albuns/:id/fotos/:foto_id', { preHandler, schema: { tags, params: paramFoto } }, async (req, res) => {
      await galerias.excluirFoto(atorDa(req), req.params.id, req.params.foto_id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/albuns/:id/fotos/:foto_id/arquivo', { preHandler, schema: { tags, params: paramFoto } }, async (req, res) =>
      enviarArquivo(res, await galerias.lerFoto(atorDa(req), req.params.id, req.params.foto_id, false)),
    );
    app.get('/albuns/:id/fotos/:foto_id/miniatura', { preHandler, schema: { tags, params: paramFoto } }, async (req, res) =>
      enviarArquivo(res, await galerias.lerFoto(atorDa(req), req.params.id, req.params.foto_id, true)),
    );

    // ------------------------------------------------------------- vídeos
    app.get('/videos', { preHandler, schema: { tags, querystring: listarGaleriaQuerySchema, response: { 200: respostaPaginadaSchema(videoResumoSchema) } } }, (req) =>
      galerias.listarVideos(atorDa(req), req.query),
    );
    app.post('/videos', { preHandler: criar, schema: { tags, body: salvarVideoEntradaSchema, response: { 201: videoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await galerias.criarVideo(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/videos/:id', { preHandler, schema: { tags, params: paramId, response: { 200: videoDetalheSchema } } }, (req) => galerias.detalharVideo(atorDa(req), req.params.id));
    app.put('/videos/:id', { preHandler, schema: { tags, params: paramId, body: salvarVideoEntradaSchema, response: { 200: videoDetalheSchema } } }, (req) =>
      galerias.atualizarVideo(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/videos/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await galerias.excluirVideo(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/videos/:id/arquivo', { preHandler, schema: { tags, params: paramId } }, async (req, res) => enviarArquivo(res, await galerias.lerVideo(atorDa(req), req.params.id)));

    // ------------------------------------------------------------- pedidos de remoção
    // Só autenticação: a foto pode ser de evento, e o serviço checa o módulo dono do conteúdo (404).
    app.post('/pedidos-remocao', { preHandler: guardas.exigirAutenticacao, schema: { tags, body: pedirRemocaoEntradaSchema, response: { 201: pedidoRemocaoSchema } } }, async (req, res) =>
      res.status(201).send(await remocao.pedir(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/pedidos-remocao', { preHandler: gerenciar, schema: { tags, querystring: listarPedidosRemocaoQuerySchema, response: { 200: respostaPaginadaSchema(pedidoRemocaoSchema) } } }, (req) =>
      remocao.listar(atorDa(req), req.query),
    );
    app.post(
      '/pedidos-remocao/:id/analise',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: analisarRemocaoEntradaSchema, response: { 200: pedidoRemocaoSchema } } },
      (req) => remocao.analisar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
  };
}
