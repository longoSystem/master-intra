import {
  AcaoPermissao,
  atualizarCargoEntradaSchema,
  atualizarCompetenciaEntradaSchema,
  atualizarDepartamentoEntradaSchema,
  atualizarSegmentoEntradaSchema,
  atualizarUnidadeEntradaSchema,
  cargoDetalheSchema,
  cargoSchema,
  competenciaSchema,
  criarCargoEntradaSchema,
  criarCompetenciaEntradaSchema,
  criarDepartamentoEntradaSchema,
  criarSegmentoEntradaSchema,
  criarUnidadeEntradaSchema,
  definirCompetenciasCargoEntradaSchema,
  departamentoSchema,
  idSchema,
  listarEstruturaQuerySchema,
  meuCargoRespostaSchema,
  ModuloCodigo,
  previaSegmentoRespostaSchema,
  regraSegmentoSchema,
  respostaPaginadaSchema,
  segmentoSchema,
  unidadeSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { EntidadeEstrutura } from './ports.js';
import type { ServicoEstrutura } from './servico.js';

export interface DependenciasRotasEstrutura {
  servico: ServicoEstrutura;
  guardas: Guardas;
  pepper: string;
}

const RECURSO = 'GERAL';
const paramId = z.object({ id: idSchema });

/** /api/v1/estrutura — unidades, departamentos, cargos, competências, segmentos e "meu cargo". */
export function criarRotasEstrutura(deps: DependenciasRotasEstrutura): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.EST, AcaoPermissao.VISUALIZAR, RECURSO);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.EST, AcaoPermissao.GERENCIAR, RECURSO);
    const tags = ['estrutura'];

    /** inativar / reativar / excluir — comuns a todas as entidades. */
    const ciclo = (entidade: EntidadeEstrutura) => {
      app.post(`/${entidade}/:id/inativar`, { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
        await servico.definirAtivo(atorDa(req), entidade, req.params.id, false, metadadosDa(req, pepper));
        return res.status(204).send();
      });
      app.post(`/${entidade}/:id/reativar`, { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
        await servico.definirAtivo(atorDa(req), entidade, req.params.id, true, metadadosDa(req, pepper));
        return res.status(204).send();
      });
      app.delete(`/${entidade}/:id`, { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
        await servico.excluir(atorDa(req), entidade, req.params.id, metadadosDa(req, pepper));
        return res.status(204).send();
      });
    };

    // Unidades
    app.get('/unidades', { preHandler: ver, schema: { tags, querystring: listarEstruturaQuerySchema, response: { 200: respostaPaginadaSchema(unidadeSchema) } } }, (req) =>
      servico.listarUnidades(atorDa(req), req.query),
    );
    app.get('/unidades/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: unidadeSchema } } }, (req) =>
      servico.obterUnidade(atorDa(req), req.params.id),
    );
    app.post('/unidades', { preHandler: gerenciar, schema: { tags, body: criarUnidadeEntradaSchema, response: { 201: unidadeSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarUnidade(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch('/unidades/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarUnidadeEntradaSchema, response: { 200: unidadeSchema } } }, (req) =>
      servico.atualizarUnidade(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    ciclo('unidades');

    // Departamentos
    app.get('/departamentos', { preHandler: ver, schema: { tags, querystring: listarEstruturaQuerySchema, response: { 200: respostaPaginadaSchema(departamentoSchema) } } }, (req) =>
      servico.listarDepartamentos(atorDa(req), req.query),
    );
    app.get('/departamentos/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: departamentoSchema } } }, (req) =>
      servico.obterDepartamento(atorDa(req), req.params.id),
    );
    app.post('/departamentos', { preHandler: gerenciar, schema: { tags, body: criarDepartamentoEntradaSchema, response: { 201: departamentoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarDepartamento(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch(
      '/departamentos/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarDepartamentoEntradaSchema, response: { 200: departamentoSchema } } },
      (req) => servico.atualizarDepartamento(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    ciclo('departamentos');

    // Cargos
    app.get('/cargos', { preHandler: ver, schema: { tags, querystring: listarEstruturaQuerySchema, response: { 200: respostaPaginadaSchema(cargoSchema) } } }, (req) =>
      servico.listarCargos(atorDa(req), req.query),
    );
    app.get('/cargos/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: cargoDetalheSchema } } }, (req) =>
      servico.obterCargo(atorDa(req), req.params.id),
    );
    app.post('/cargos', { preHandler: gerenciar, schema: { tags, body: criarCargoEntradaSchema, response: { 201: cargoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarCargo(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch('/cargos/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarCargoEntradaSchema, response: { 200: cargoSchema } } }, (req) =>
      servico.atualizarCargo(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.put(
      '/cargos/:id/competencias',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: definirCompetenciasCargoEntradaSchema, response: { 200: cargoDetalheSchema } } },
      (req) => servico.definirCompetenciasCargo(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    ciclo('cargos');

    // Competências
    app.get('/competencias', { preHandler: ver, schema: { tags, querystring: listarEstruturaQuerySchema, response: { 200: respostaPaginadaSchema(competenciaSchema) } } }, (req) =>
      servico.listarCompetencias(atorDa(req), req.query),
    );
    app.get('/competencias/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: competenciaSchema } } }, (req) =>
      servico.obterCompetencia(atorDa(req), req.params.id),
    );
    app.post('/competencias', { preHandler: gerenciar, schema: { tags, body: criarCompetenciaEntradaSchema, response: { 201: competenciaSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarCompetencia(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch(
      '/competencias/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarCompetenciaEntradaSchema, response: { 200: competenciaSchema } } },
      (req) => servico.atualizarCompetencia(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    ciclo('competencias');

    // Segmentos
    app.get('/segmentos', { preHandler: ver, schema: { tags, querystring: listarEstruturaQuerySchema, response: { 200: respostaPaginadaSchema(segmentoSchema) } } }, (req) =>
      servico.listarSegmentos(atorDa(req), req.query),
    );
    app.get('/segmentos/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: segmentoSchema } } }, (req) =>
      servico.obterSegmento(atorDa(req), req.params.id),
    );
    app.post('/segmentos', { preHandler: gerenciar, schema: { tags, body: criarSegmentoEntradaSchema, response: { 201: segmentoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarSegmento(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch('/segmentos/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarSegmentoEntradaSchema, response: { 200: segmentoSchema } } }, (req) =>
      servico.atualizarSegmento(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get('/segmentos/:id/previa', { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: previaSegmentoRespostaSchema } } }, (req) =>
      servico.previaSegmento(atorDa(req), { segmentoId: req.params.id }),
    );
    app.post(
      '/segmentos/previa',
      { preHandler: gerenciar, schema: { tags, body: z.object({ regra: regraSegmentoSchema }).strict(), response: { 200: previaSegmentoRespostaSchema } } },
      (req) => servico.previaSegmento(atorDa(req), { regra: req.body.regra }),
    );
    ciclo('segmentos');

    // Meu cargo (RF-EST-08)
    app.get('/meu-cargo', { preHandler: ver, schema: { tags, response: { 200: meuCargoRespostaSchema } } }, (req) => servico.meuCargo(atorDa(req)));
  };
}
