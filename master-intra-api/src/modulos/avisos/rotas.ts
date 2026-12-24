import {
  AcaoPermissao,
  alcanceAvisoSchema,
  avisoDetalheSchema,
  avisoResumoSchema,
  idSchema,
  listarAvisosQuerySchema,
  ModuloCodigo,
  respostaPaginadaSchema,
  salvarAvisoEntradaSchema,
  vistoAvisoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoAvisos } from './servico.js';

export interface DependenciasRotasAvisos {
  servico: ServicoAvisos;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

/** /api/v1/avisos — sessão + permissão AVI; aviso invisível → 404 (serviço). */
export function criarRotasAvisos(deps: DependenciasRotasAvisos): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.AVI, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.AVI, AcaoPermissao.CRIAR);
    const tags = ['avisos'];
    const pagina = respostaPaginadaSchema(avisoResumoSchema);

    app.get('/', { preHandler: ver, schema: { tags, querystring: listarAvisosQuerySchema, response: { 200: pagina } } }, (req) => servico.listar(atorDa(req), req.query));
    app.get('/gestao', { preHandler: criar, schema: { tags, querystring: listarAvisosQuerySchema, response: { 200: pagina } } }, (req) =>
      servico.gestao(atorDa(req), req.query),
    );
    app.post('/', { preHandler: criar, schema: { tags, body: salvarAvisoEntradaSchema, response: { 201: avisoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: avisoDetalheSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler: ver, schema: { tags, params: paramId, body: salvarAvisoEntradaSchema, response: { 200: avisoDetalheSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/:id/encerrar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: avisoDetalheSchema } } }, (req) =>
      servico.encerrar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post('/:id/vistar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: vistoAvisoSchema } } }, (req) => servico.vistar(atorDa(req), req.params.id));
    app.get('/:id/alcance', { preHandler: ver, schema: { tags, params: paramId, response: { 200: alcanceAvisoSchema } } }, (req) =>
      servico.alcance(atorDa(req), req.params.id),
    );
  };
}
