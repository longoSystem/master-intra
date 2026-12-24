import {
  AcaoPermissao,
  criarPublicacaoEntradaSchema,
  denunciarPublicacaoEntradaSchema,
  editarPublicacaoEntradaSchema,
  feedQuerySchema,
  feedSchema,
  fixarPublicacaoEntradaSchema,
  idSchema,
  listarModeracaoQuerySchema,
  moderarPublicacaoEntradaSchema,
  ModuloCodigo,
  publicacaoDenunciadaSchema,
  publicacaoSchema,
  respostaPaginadaSchema,
  resultadoDenunciaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoSocial } from './servico.js';

export interface DependenciasRotasSocial {
  servico: ServicoSocial;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

/** /api/v1/social — sessão + permissão SOC; publicação invisível → 404 (serviço). */
export function criarRotasSocial(deps: DependenciasRotasSocial): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.SOC, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.SOC, AcaoPermissao.CRIAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.SOC, AcaoPermissao.GERENCIAR);
    const tags = ['social'];

    app.get('/feed', { preHandler: ver, schema: { tags, querystring: feedQuerySchema, response: { 200: feedSchema } } }, (req) => servico.feed(atorDa(req), req.query));
    app.post('/publicacoes', { preHandler: criar, schema: { tags, body: criarPublicacaoEntradaSchema, response: { 201: publicacaoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/moderacao', { preHandler: gerenciar, schema: { tags, querystring: listarModeracaoQuerySchema, response: { 200: respostaPaginadaSchema(publicacaoDenunciadaSchema) } } }, (req) =>
      servico.denunciadas(atorDa(req), req.query),
    );
    app.get('/publicacoes/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: publicacaoSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/publicacoes/:id', { preHandler: criar, schema: { tags, params: paramId, body: editarPublicacaoEntradaSchema, response: { 200: publicacaoSchema } } }, (req) =>
      servico.editar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/publicacoes/:id', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/publicacoes/:id/denunciar', { preHandler: ver, schema: { tags, params: paramId, body: denunciarPublicacaoEntradaSchema, response: { 200: resultadoDenunciaSchema } } }, (req) =>
      servico.denunciar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/publicacoes/:id/moderar', { preHandler: gerenciar, schema: { tags, params: paramId, body: moderarPublicacaoEntradaSchema, response: { 200: publicacaoSchema } } }, (req) =>
      servico.moderar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/publicacoes/:id/fixar', { preHandler: gerenciar, schema: { tags, params: paramId, body: fixarPublicacaoEntradaSchema, response: { 200: publicacaoSchema } } }, (req) =>
      servico.fixar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/publicacoes/:id/fixar', { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: publicacaoSchema } } }, (req) =>
      servico.fixar(atorDa(req), req.params.id, null, metadadosDa(req, pepper)),
    );
  };
}
