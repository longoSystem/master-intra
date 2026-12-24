import {
  AcaoPermissao,
  atividadeRecenteSchema,
  atividadesQuerySchema,
  grupoMenuInicioSchema,
  linkAplicativoSchema,
  ModuloCodigo,
  paineisInicioSchema,
  pendenciaSchema,
  salvarLinksAplicativoEntradaSchema,
  salvarPaineisInicioEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoPaginaInicial } from './paginaInicial.js';

export interface DependenciasRotasPaginaInicial {
  servico: ServicoPaginaInicial;
  guardas: Guardas;
  pepper: string;
}

/** /api/v1/inicio — menu, painéis, atividades, pendências e links (INI VISUALIZAR; gestão: INI GERENCIAR). */
export function criarRotasPaginaInicial(deps: DependenciasRotasPaginaInicial): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.INI, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.INI, AcaoPermissao.GERENCIAR);
    const tags = ['inicio'];

    app.get('/menu', { preHandler: ver, schema: { tags, response: { 200: z.array(grupoMenuInicioSchema) } } }, (req) => servico.menu(atorDa(req)));
    app.get('/paineis', { preHandler: ver, schema: { tags, response: { 200: paineisInicioSchema } } }, (req) => servico.paineis(atorDa(req)));
    app.put('/paineis', { preHandler: gerenciar, schema: { tags, body: salvarPaineisInicioEntradaSchema, response: { 200: paineisInicioSchema } } }, (req) =>
      servico.salvarPaineis(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.get('/atividades', { preHandler: ver, schema: { tags, querystring: atividadesQuerySchema, response: { 200: z.array(atividadeRecenteSchema) } } }, (req) =>
      servico.atividades(atorDa(req), req.query),
    );
    app.get('/pendencias', { preHandler: ver, schema: { tags, response: { 200: z.array(pendenciaSchema) } } }, (req) => servico.pendencias(atorDa(req)));
    app.get('/aplicativos', { preHandler: ver, schema: { tags, response: { 200: z.array(linkAplicativoSchema) } } }, (req) => servico.links(atorDa(req)));
    app.put('/aplicativos', { preHandler: gerenciar, schema: { tags, body: salvarLinksAplicativoEntradaSchema, response: { 200: z.array(linkAplicativoSchema) } } }, (req) =>
      servico.salvarLinks(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
  };
}
