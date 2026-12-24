import { AcaoPermissao, contadoresInicioSchema, ModuloCodigo } from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { atorDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoInicio } from './servico.js';

export interface DependenciasRotasInicio {
  servico: ServicoInicio;
  guardas: Guardas;
}

/** /api/v1/inicio */
export function criarRotasInicio(deps: DependenciasRotasInicio): FastifyPluginAsyncZod {
  return async (app) => {
    const ver = deps.guardas.exigirPermissao(ModuloCodigo.INI, AcaoPermissao.VISUALIZAR);
    app.get('/contadores', { preHandler: ver, schema: { tags: ['inicio'], response: { 200: contadoresInicioSchema } } }, (req) =>
      deps.servico.contadores(atorDa(req)),
    );
  };
}
