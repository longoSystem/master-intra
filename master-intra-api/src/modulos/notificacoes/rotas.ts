import {
  AcaoPermissao,
  idSchema,
  listaNotificacoesSchema,
  listarNotificacoesQuerySchema,
  marcarTodasEntradaSchema,
  marcarTodasRespostaSchema,
  ModuloCodigo,
  preferenciaNotificacaoSchema,
  salvarPreferenciasEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoNotificacoes } from './servico.js';

export interface DependenciasRotasNotificacoes {
  servico: ServicoNotificacoes;
  guardas: Guardas;
}

const paramId = z.object({ id: idSchema });

/** /api/v1/notificacoes — sempre do próprio usuário (NOT · PROPRIOS). */
export function criarRotasNotificacoes(deps: DependenciasRotasNotificacoes): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas } = deps;
    const proprios = guardas.exigirPermissao(ModuloCodigo.NOT, AcaoPermissao.PROPRIOS);
    const tags = ['notificacoes'];

    app.get('/', { preHandler: proprios, schema: { tags, querystring: listarNotificacoesQuerySchema, response: { 200: listaNotificacoesSchema } } }, (req) =>
      servico.listar(atorDa(req), req.query),
    );
    app.post('/:id/lida', { preHandler: proprios, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.marcarLida(atorDa(req), req.params.id);
      return res.status(204).send();
    });
    app.post(
      '/marcar-todas',
      { preHandler: proprios, schema: { tags, body: marcarTodasEntradaSchema, response: { 200: marcarTodasRespostaSchema } } },
      (req) => servico.marcarTodas(atorDa(req), req.body.modulo),
    );
    app.get('/preferencias', { preHandler: proprios, schema: { tags, response: { 200: z.array(preferenciaNotificacaoSchema) } } }, (req) =>
      servico.listarPreferencias(atorDa(req)),
    );
    app.put(
      '/preferencias',
      { preHandler: proprios, schema: { tags, body: salvarPreferenciasEntradaSchema, response: { 200: z.array(preferenciaNotificacaoSchema) } } },
      (req) => servico.salvarPreferencias(atorDa(req), req.body),
    );
  };
}
