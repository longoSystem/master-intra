import {
  AcaoPermissao,
  atualizarIncidenteLgpdEntradaSchema,
  atualizarSolicitacaoLgpdEntradaSchema,
  consentimentoSchema,
  criarIncidenteLgpdEntradaSchema,
  criarSolicitacaoLgpdEntradaSchema,
  eliminarTitularEntradaSchema,
  exportacaoDadosTitularSchema,
  idSchema,
  incidenteLgpdSchema,
  listarSolicitacoesLgpdQuerySchema,
  ModuloCodigo,
  operacaoTratamentoSchema,
  paginacaoEntradaSchema,
  politicaPrivacidadeSchema,
  prazosGuardaSchema,
  registrarConsentimentoEntradaSchema,
  respostaPaginadaSchema,
  resultadoEliminacaoSchema,
  salvarOperacaoTratamentoEntradaSchema,
  solicitacaoLgpdSchema,
  StatusIncidenteLgpd,
  valoresEnum,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoLgpd } from './servico.js';

export interface DependenciasRotasLgpd {
  servico: ServicoLgpd;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const listarIncidentesQuerySchema = paginacaoEntradaSchema.extend({ status: z.enum(valoresEnum(StatusIncidenteLgpd)).optional() });

/** /api/v1/lgpd — titular (próprios) e DPO (visualizar/gerenciar). */
export function criarRotasLgpd(deps: DependenciasRotasLgpd): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const titular = guardas.exigirPermissao(ModuloCodigo.LGP, AcaoPermissao.PROPRIOS);
    const dpoVer = guardas.exigirPermissao(ModuloCodigo.LGP, AcaoPermissao.VISUALIZAR);
    const dpo = guardas.exigirPermissao(ModuloCodigo.LGP, AcaoPermissao.GERENCIAR);
    const tags = ['lgpd'];

    // ---------------- Titular ----------------
    app.get('/politica', { preHandler: titular, schema: { tags, response: { 200: politicaPrivacidadeSchema } } }, (req) =>
      servico.politica(atorDa(req)),
    );
    app.post(
      '/solicitacoes',
      { preHandler: titular, schema: { tags, body: criarSolicitacaoLgpdEntradaSchema, response: { 201: solicitacaoLgpdSchema } } },
      async (req, res) => res.status(201).send(await servico.criarSolicitacao(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get(
      '/minhas-solicitacoes',
      { preHandler: titular, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(solicitacaoLgpdSchema) } } },
      (req) => servico.minhasSolicitacoes(atorDa(req), req.query),
    );
    app.get('/meus-dados/exportar', { preHandler: titular, schema: { tags, response: { 200: exportacaoDadosTitularSchema } } }, async (req, res) => {
      const dados = await servico.exportarMeusDados(atorDa(req), metadadosDa(req, pepper));
      res.header('Content-Disposition', 'attachment; filename="meus-dados.json"').header('Cache-Control', 'private, no-store');
      return dados;
    });
    app.get('/consentimentos', { preHandler: titular, schema: { tags, response: { 200: z.array(consentimentoSchema) } } }, (req) =>
      servico.consentimentos(atorDa(req)),
    );
    app.put(
      '/consentimentos',
      { preHandler: titular, schema: { tags, body: registrarConsentimentoEntradaSchema, response: { 200: z.array(consentimentoSchema) } } },
      (req) => servico.registrarConsentimento(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    // ---------------- DPO: solicitações ----------------
    app.get(
      '/solicitacoes',
      { preHandler: dpoVer, schema: { tags, querystring: listarSolicitacoesLgpdQuerySchema, response: { 200: respostaPaginadaSchema(solicitacaoLgpdSchema) } } },
      (req) => servico.listarSolicitacoes(atorDa(req), req.query),
    );
    app.get('/solicitacoes/:id', { preHandler: dpoVer, schema: { tags, params: paramId, response: { 200: solicitacaoLgpdSchema } } }, (req) =>
      servico.obterSolicitacao(atorDa(req), req.params.id),
    );
    app.patch(
      '/solicitacoes/:id',
      { preHandler: dpo, schema: { tags, params: paramId, body: atualizarSolicitacaoLgpdEntradaSchema, response: { 200: solicitacaoLgpdSchema } } },
      (req) => servico.atualizarSolicitacao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // ---------------- DPO: titulares ----------------
    app.get('/titulares/:id/dados', { preHandler: dpo, schema: { tags, params: paramId, response: { 200: exportacaoDadosTitularSchema } } }, async (req, res) => {
      res.header('Cache-Control', 'private, no-store');
      return servico.lerDadosTitular(atorDa(req), req.params.id, metadadosDa(req, pepper));
    });
    app.post(
      '/titulares/:id/eliminar',
      { preHandler: dpo, schema: { tags, params: paramId, body: eliminarTitularEntradaSchema, response: { 200: resultadoEliminacaoSchema } } },
      (req) => servico.eliminarTitular(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // ---------------- DPO: operações de tratamento ----------------
    app.get('/operacoes', { preHandler: dpoVer, schema: { tags, response: { 200: z.array(operacaoTratamentoSchema) } } }, (req) =>
      servico.listarOperacoes(atorDa(req)),
    );
    app.post(
      '/operacoes',
      { preHandler: dpo, schema: { tags, body: salvarOperacaoTratamentoEntradaSchema, response: { 201: operacaoTratamentoSchema } } },
      async (req, res) => res.status(201).send(await servico.criarOperacao(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put(
      '/operacoes/:id',
      { preHandler: dpo, schema: { tags, params: paramId, body: salvarOperacaoTratamentoEntradaSchema, response: { 200: operacaoTratamentoSchema } } },
      (req) => servico.atualizarOperacao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // ---------------- DPO: prazos de guarda ----------------
    app.get('/prazos-guarda', { preHandler: dpoVer, schema: { tags, response: { 200: prazosGuardaSchema } } }, (req) =>
      servico.prazosGuarda(atorDa(req)),
    );
    app.put('/prazos-guarda', { preHandler: dpo, schema: { tags, body: prazosGuardaSchema, response: { 200: prazosGuardaSchema } } }, (req) =>
      servico.salvarPrazosGuarda(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    // ---------------- DPO: incidentes ----------------
    app.get(
      '/incidentes',
      { preHandler: dpo, schema: { tags, querystring: listarIncidentesQuerySchema, response: { 200: respostaPaginadaSchema(incidenteLgpdSchema) } } },
      (req) => servico.listarIncidentes(atorDa(req), req.query),
    );
    app.post(
      '/incidentes',
      { preHandler: dpo, schema: { tags, body: criarIncidenteLgpdEntradaSchema, response: { 201: incidenteLgpdSchema } } },
      async (req, res) => res.status(201).send(await servico.criarIncidente(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch(
      '/incidentes/:id',
      { preHandler: dpo, schema: { tags, params: paramId, body: atualizarIncidenteLgpdEntradaSchema, response: { 200: incidenteLgpdSchema } } },
      (req) => servico.atualizarIncidente(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
  };
}
