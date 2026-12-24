import {
  AcaoPermissao,
  acessoSoftwareSchema,
  categoriaSoftwareSchema,
  idSchema,
  listarSoftwaresQuerySchema,
  maisAcessadosQuerySchema,
  ModuloCodigo,
  respostaPaginadaSchema,
  salvarCategoriaSoftwareEntradaSchema,
  salvarSoftwareEntradaSchema,
  softwareSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoSoftwares } from './servico.js';

export interface DependenciasRotasSoftwares {
  servico: ServicoSoftwares;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

/** /api/v1/softwares — leitura SOF VISUALIZAR; cadastro SOF GERENCIAR; item invisível → 404. */
export function criarRotasSoftwares(deps: DependenciasRotasSoftwares): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.SOF, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.SOF, AcaoPermissao.GERENCIAR);
    const tags = ['softwares'];

    app.get('/categorias', { preHandler: ver, schema: { tags, response: { 200: z.array(categoriaSoftwareSchema) } } }, (req) => servico.categorias(atorDa(req)));
    app.post('/categorias', { preHandler: gerenciar, schema: { tags, body: salvarCategoriaSoftwareEntradaSchema, response: { 201: categoriaSoftwareSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarCategoria(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/categorias/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarCategoriaSoftwareEntradaSchema, response: { 200: categoriaSoftwareSchema } } }, (req) =>
      servico.atualizarCategoria(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/categorias/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirCategoria(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    app.get('/', { preHandler: ver, schema: { tags, querystring: listarSoftwaresQuerySchema, response: { 200: respostaPaginadaSchema(softwareSchema) } } }, (req) =>
      servico.listar(atorDa(req), req.query),
    );
    app.get('/mais-acessados', { preHandler: ver, schema: { tags, querystring: maisAcessadosQuerySchema, response: { 200: z.array(softwareSchema) } } }, (req) =>
      servico.maisAcessados(atorDa(req), req.query),
    );
    app.post('/', { preHandler: gerenciar, schema: { tags, body: salvarSoftwareEntradaSchema, response: { 201: softwareSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: softwareSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarSoftwareEntradaSchema, response: { 200: softwareSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.put('/:id/favorito', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.favoritar(atorDa(req), req.params.id);
      return res.status(204).send();
    });
    app.delete('/:id/favorito', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.desfavoritar(atorDa(req), req.params.id);
      return res.status(204).send();
    });
    app.post('/:id/acesso', { preHandler: ver, schema: { tags, params: paramId, response: { 200: acessoSoftwareSchema } } }, (req) => servico.acessar(atorDa(req), req.params.id));
  };
}
