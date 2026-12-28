import {
  AcaoPermissao,
  avaliarObraEntradaSchema,
  criarEmprestimoEntradaSchema,
  criarExemplarEntradaSchema,
  emprestimoSchema,
  exemplarSchema,
  idSchema,
  listarEmprestimosQuerySchema,
  listarObrasQuerySchema,
  ModuloCodigo,
  obraAvaliacaoSchema,
  obraSchema,
  regrasBibliotecaSchema,
  reservaObraSchema,
  respostaPaginadaSchema,
  salvarObraEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoBiblioteca } from './servico.js';

export interface DependenciasRotasBiblioteca {
  servico: ServicoBiblioteca;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

export function criarRotasBiblioteca(deps: DependenciasRotasBiblioteca): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.BIB, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.BIB, AcaoPermissao.GERENCIAR);
    const tags = ['biblioteca'];

    app.get(
      '/obras',
      { preHandler: ver, schema: { tags, querystring: listarObrasQuerySchema, response: { 200: respostaPaginadaSchema(obraSchema) } } },
      (req) => servico.listarObras(atorDa(req), req.query),
    );
    app.post(
      '/obras',
      { preHandler: gerenciar, schema: { tags, body: salvarObraEntradaSchema, response: { 201: obraSchema } } },
      async (req, res) => res.status(201).send(await servico.salvarObra(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/obras/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: obraSchema } } }, (req) =>
      servico.detalharObra(atorDa(req), req.params.id),
    );
    app.put(
      '/obras/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarObraEntradaSchema, response: { 200: obraSchema } } },
      (req) => servico.salvarObra(atorDa(req), req.body, metadadosDa(req, pepper), req.params.id),
    );

    app.get(
      '/obras/:id/exemplares',
      { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(exemplarSchema) } } },
      (req) => servico.listarExemplares(atorDa(req), req.params.id),
    );
    app.post(
      '/obras/:id/exemplares',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: criarExemplarEntradaSchema, response: { 201: exemplarSchema } } },
      async (req, res) => res.status(201).send(await servico.criarExemplar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );

    app.get('/obras/:id/digital', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      const arquivo = await servico.baixarDigital(atorDa(req), req.params.id);
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', contentDispositionSeguro(arquivo.nome))
        .header('X-Content-Type-Options', 'nosniff')
        .send(arquivo.conteudo);
    });

    app.post('/obras/:id/reservar', { preHandler: ver, schema: { tags, params: paramId, response: { 201: reservaObraSchema } } }, async (req, res) =>
      res.status(201).send(await servico.reservar(atorDa(req), req.params.id, metadadosDa(req, pepper))),
    );
    app.get('/reservas', { preHandler: ver, schema: { tags, response: { 200: z.array(reservaObraSchema) } } }, (req) =>
      servico.minhasReservas(atorDa(req)),
    );

    app.get(
      '/obras/:id/avaliacoes',
      { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(obraAvaliacaoSchema) } } },
      (req) => servico.listarAvaliacoes(atorDa(req), req.params.id),
    );
    app.post(
      '/obras/:id/avaliacoes',
      { preHandler: ver, schema: { tags, params: paramId, body: avaliarObraEntradaSchema, response: { 201: obraAvaliacaoSchema } } },
      async (req, res) => res.status(201).send(await servico.avaliar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );

    app.get('/regras', { preHandler: ver, schema: { tags, response: { 200: regrasBibliotecaSchema } } }, (req) =>
      servico.obterRegras(atorDa(req)),
    );
    app.put('/regras', { preHandler: gerenciar, schema: { tags, body: regrasBibliotecaSchema, response: { 200: regrasBibliotecaSchema } } }, (req) =>
      servico.atualizarRegras(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    app.get(
      '/emprestimos',
      { preHandler: ver, schema: { tags, querystring: listarEmprestimosQuerySchema, response: { 200: respostaPaginadaSchema(emprestimoSchema) } } },
      (req) => servico.listarEmprestimos(atorDa(req), req.query),
    );
    app.post(
      '/emprestimos',
      { preHandler: ver, schema: { tags, body: criarEmprestimoEntradaSchema, response: { 201: emprestimoSchema } } },
      async (req, res) => res.status(201).send(await servico.emprestar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.post('/emprestimos/:id/renovar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: emprestimoSchema } } }, (req) =>
      servico.renovar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post('/emprestimos/:id/devolver', { preHandler: ver, schema: { tags, params: paramId, response: { 200: emprestimoSchema } } }, (req) =>
      servico.devolver(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
  };
}
