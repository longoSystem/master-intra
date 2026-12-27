import {
  AcaoPermissao,
  adiarPrevistaEntradaSchema,
  adotarCampanhasEntradaSchema,
  ativacaoEntradaSchema,
  automacaoSchema,
  campanhaCalendarioSchema,
  campanhaProntaSchema,
  execucaoAutomacaoSchema,
  idSchema,
  listarExecucoesQuerySchema,
  listarPrevistasQuerySchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  previaAutomacaoEntradaSchema,
  previaAutomacaoSchema,
  publicacaoPrevistaSchema,
  respostaPaginadaSchema,
  salvarAutomacaoEntradaSchema,
  salvarCampanhaCalendarioEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoCampanhas } from './servico.js';

const tags = ['campanhas'];
const params = z.object({ id: idSchema });

export function criarRotasCampanhas(deps: { servico: ServicoCampanhas; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.CPA, AcaoPermissao.VISUALIZAR);
    const gerir = guardas.exigirPermissao(ModuloCodigo.CPA, AcaoPermissao.GERENCIAR);
    const automacao = { 200: automacaoSchema };
    const campanha = { 200: campanhaCalendarioSchema };
    const prevista = { 200: publicacaoPrevistaSchema };

    // Automações (RF-CPA-01/02/05/06)
    app.get('/automacoes', { preHandler: ver, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(automacaoSchema) } } }, (req) => servico.listarAutomacoes(atorDa(req), req.query));
    app.post('/automacoes', { preHandler: gerir, schema: { tags, body: salvarAutomacaoEntradaSchema, response: { 201: automacaoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarAutomacao(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/automacoes/:id', { preHandler: ver, schema: { tags, params, response: automacao } }, (req) => servico.obterAutomacao(atorDa(req), req.params.id));
    app.put('/automacoes/:id', { preHandler: gerir, schema: { tags, params, body: salvarAutomacaoEntradaSchema, response: automacao } }, (req) =>
      servico.atualizarAutomacao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.put('/automacoes/:id/ativacao', { preHandler: gerir, schema: { tags, params, body: ativacaoEntradaSchema, response: automacao } }, (req) =>
      servico.ativarAutomacao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/automacoes/:id', { preHandler: gerir, schema: { tags, params } }, async (req, res) => {
      await servico.excluirAutomacao(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/automacoes/:id/previa', { preHandler: ver, schema: { tags, params, body: previaAutomacaoEntradaSchema, response: { 200: previaAutomacaoSchema } } }, (req) => servico.previa(atorDa(req), req.params.id, req.body));

    // Calendário anual e campanhas prontas (RF-CPA-03/04)
    app.get('/calendario', { preHandler: ver, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(campanhaCalendarioSchema) } } }, (req) => servico.listarCampanhas(atorDa(req), req.query));
    app.post('/calendario', { preHandler: gerir, schema: { tags, body: salvarCampanhaCalendarioEntradaSchema, response: { 201: campanhaCalendarioSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarCampanha(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/calendario/:id', { preHandler: gerir, schema: { tags, params, body: salvarCampanhaCalendarioEntradaSchema, response: campanha } }, (req) =>
      servico.atualizarCampanha(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/calendario/:id', { preHandler: gerir, schema: { tags, params } }, async (req, res) => {
      await servico.excluirCampanha(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/prontas', { preHandler: ver, schema: { tags, response: { 200: z.array(campanhaProntaSchema) } } }, (req) => servico.prontas(atorDa(req)));
    app.post('/prontas/adotar', { preHandler: gerir, schema: { tags, body: adotarCampanhasEntradaSchema, response: { 200: z.array(campanhaProntaSchema) } } }, (req) =>
      servico.adotar(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    // Previstas e histórico (RF-CPA-07)
    app.get('/previstas', { preHandler: ver, schema: { tags, querystring: listarPrevistasQuerySchema, response: { 200: respostaPaginadaSchema(publicacaoPrevistaSchema) } } }, (req) => servico.listarPrevistas(atorDa(req), req.query));
    app.post('/previstas/:id/adiar', { preHandler: gerir, schema: { tags, params, body: adiarPrevistaEntradaSchema, response: prevista } }, (req) =>
      servico.adiar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/previstas/:id/cancelar', { preHandler: gerir, schema: { tags, params, response: prevista } }, (req) => servico.cancelar(atorDa(req), req.params.id, metadadosDa(req, pepper)));
    app.get('/execucoes', { preHandler: ver, schema: { tags, querystring: listarExecucoesQuerySchema, response: { 200: respostaPaginadaSchema(execucaoAutomacaoSchema) } } }, (req) => servico.listarExecucoes(atorDa(req), req.query));
  };
}
