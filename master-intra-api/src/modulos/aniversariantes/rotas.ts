import {
  AcaoPermissao,
  aniversarianteSchema,
  aniversarioContatoSchema,
  aniversarioEmpresaSchema,
  enviarMensagemAniversarioEntradaSchema,
  idSchema,
  listarAniversariantesQuerySchema,
  mensagemAniversarioSchema,
  ModuloCodigo,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoAniversariantes } from './servico.js';

export interface DependenciasRotasAniversariantes {
  servico: ServicoAniversariantes;
  guardas: Guardas;
  pepper: string;
}

/** /api/v1/aniversariantes — sessão + permissão ANI; ano/idade nunca serializados (RN-ANI-01). */
export function criarRotasAniversariantes(deps: DependenciasRotasAniversariantes): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.ANI, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.ANI, AcaoPermissao.CRIAR);
    const tags = ['aniversariantes'];
    const querystring = listarAniversariantesQuerySchema;

    app.get('/', { preHandler: ver, schema: { tags, querystring, response: { 200: z.array(aniversarianteSchema) } } }, (req) => servico.listar(atorDa(req), req.query));
    app.get('/tempo-de-casa', { preHandler: ver, schema: { tags, querystring, response: { 200: z.array(aniversarioEmpresaSchema) } } }, (req) =>
      servico.tempoDeCasa(atorDa(req), req.query),
    );
    app.get('/contatos', { preHandler: ver, schema: { tags, querystring, response: { 200: z.array(aniversarioContatoSchema) } } }, (req) =>
      servico.contatos(atorDa(req), req.query),
    );
    app.post(
      '/:usuarioId/mensagens',
      { preHandler: criar, schema: { tags, params: z.object({ usuarioId: idSchema }), body: enviarMensagemAniversarioEntradaSchema, response: { 201: mensagemAniversarioSchema } } },
      async (req, res) => res.status(201).send(await servico.enviarMensagem(atorDa(req), req.params.usuarioId, req.body, metadadosDa(req, pepper))),
    );
  };
}
