import {
  AcaoPermissao,
  acaoCorretivaSchema,
  auditoriaSchema,
  concluirAcaoCorretivaEntradaSchema,
  criarAcaoCorretivaEntradaSchema,
  criarAuditoriaEntradaSchema,
  criarNaoConformidadeEntradaSchema,
  criarPlanoAuditoriaEntradaSchema,
  executarAuditoriaEntradaSchema,
  idSchema,
  listarAuditoriasQuerySchema,
  modeloChecklistSchema,
  ModuloCodigo,
  naoConformidadeSchema,
  planoAuditoriaSchema,
  relatorioAuditoriaComparativoSchema,
  respostaPaginadaSchema,
  salvarModeloChecklistEntradaSchema,
  verificarEficaciaEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoAuditoriaInterna } from './servico.js';

export interface DependenciasRotasAuditoriaInterna {
  servico: ServicoAuditoriaInterna;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

export function criarRotasAuditoriaInterna(deps: DependenciasRotasAuditoriaInterna): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.AUD, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.AUD, AcaoPermissao.GERENCIAR);
    const tags = ['auditoria-interna'];

    app.get('/planos', { preHandler: ver, schema: { tags, response: { 200: z.array(planoAuditoriaSchema) } } }, (req) =>
      servico.listarPlanos(atorDa(req)),
    );
    app.post(
      '/planos',
      { preHandler: gerenciar, schema: { tags, body: criarPlanoAuditoriaEntradaSchema, response: { 201: planoAuditoriaSchema } } },
      async (req, res) => res.status(201).send(await servico.criarPlano(atorDa(req), req.body, metadadosDa(req, pepper))),
    );

    app.get('/modelos', { preHandler: ver, schema: { tags, response: { 200: z.array(modeloChecklistSchema) } } }, (req) =>
      servico.listarModelos(atorDa(req)),
    );
    app.post(
      '/modelos',
      { preHandler: gerenciar, schema: { tags, body: salvarModeloChecklistEntradaSchema, response: { 201: modeloChecklistSchema } } },
      async (req, res) => res.status(201).send(await servico.criarModelo(atorDa(req), req.body, metadadosDa(req, pepper))),
    );

    app.get(
      '/auditorias',
      { preHandler: ver, schema: { tags, querystring: listarAuditoriasQuerySchema, response: { 200: respostaPaginadaSchema(auditoriaSchema) } } },
      (req) => servico.listarAuditorias(atorDa(req), req.query),
    );
    app.post(
      '/auditorias',
      { preHandler: gerenciar, schema: { tags, body: criarAuditoriaEntradaSchema, response: { 201: auditoriaSchema } } },
      async (req, res) => res.status(201).send(await servico.criarAuditoria(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/auditorias/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: auditoriaSchema } } }, (req) =>
      servico.detalharAuditoria(atorDa(req), req.params.id),
    );
    app.post(
      '/auditorias/:id/executar',
      { preHandler: ver, schema: { tags, params: paramId, body: executarAuditoriaEntradaSchema, response: { 200: auditoriaSchema } } },
      (req) => servico.executarAuditoria(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get(
      '/auditorias/:id/relatorio',
      { preHandler: ver, schema: { tags, params: paramId, response: { 200: relatorioAuditoriaComparativoSchema } } },
      (req) => servico.relatorioComparativo(atorDa(req), req.params.id),
    );

    app.get(
      '/auditorias/:id/nao-conformidades',
      { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(naoConformidadeSchema) } } },
      (req) => servico.listarNaoConformidades(atorDa(req), req.params.id),
    );
    app.post(
      '/auditorias/:id/nao-conformidades',
      { preHandler: ver, schema: { tags, params: paramId, body: criarNaoConformidadeEntradaSchema, response: { 201: naoConformidadeSchema } } },
      async (req, res) => res.status(201).send(await servico.criarNaoConformidade(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );

    app.get(
      '/nao-conformidades/:id/acoes',
      { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(acaoCorretivaSchema) } } },
      (req) => servico.listarAcoes(atorDa(req), req.params.id),
    );
    app.post(
      '/nao-conformidades/:id/acoes',
      { preHandler: ver, schema: { tags, params: paramId, body: criarAcaoCorretivaEntradaSchema, response: { 201: acaoCorretivaSchema } } },
      async (req, res) => res.status(201).send(await servico.criarAcao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.post(
      '/acoes/:id/concluir',
      { preHandler: ver, schema: { tags, params: paramId, body: concluirAcaoCorretivaEntradaSchema, response: { 200: acaoCorretivaSchema } } },
      (req) => servico.concluirAcao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post(
      '/nao-conformidades/:id/verificar-eficacia',
      { preHandler: ver, schema: { tags, params: paramId, body: verificarEficaciaEntradaSchema, response: { 200: naoConformidadeSchema } } },
      (req) => servico.verificarEficacia(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
  };
}
