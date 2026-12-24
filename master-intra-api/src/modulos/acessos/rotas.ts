import {
  AcaoPermissao,
  atribuirPerfilEntradaSchema,
  atualizarPerfilEntradaSchema,
  criarPerfilEntradaSchema,
  idSchema,
  listarEstruturaQuerySchema,
  ModuloCodigo,
  perfilAcessoSchema,
  permissaoCatalogoSchema,
  respostaPaginadaSchema,
  usuarioPerfilSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoPerfis } from './servicoPerfis.js';

export interface DependenciasRotasAcessos {
  servico: ServicoPerfis;
  guardas: Guardas;
  pepper: string;
}

const RECURSO_ADMIN = 'GERAL';
const paramId = z.object({ id: idSchema });
const paramUsuario = z.object({ usuario_id: idSchema });
const paramAtribuicao = z.object({ usuario_id: idSchema, id: idSchema });

/** /api/v1/acessos — perfis de acesso e atribuições (somente administração). */
export function criarRotasAcessos(deps: DependenciasRotasAcessos): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.ADM, AcaoPermissao.GERENCIAR, RECURSO_ADMIN);
    const tags = ['acessos'];

    app.get('/permissoes', { preHandler: gerenciar, schema: { tags, response: { 200: z.array(permissaoCatalogoSchema) } } }, (req) =>
      servico.listarCatalogo(atorDa(req)),
    );

    app.get(
      '/perfis',
      { preHandler: gerenciar, schema: { tags, querystring: listarEstruturaQuerySchema, response: { 200: respostaPaginadaSchema(perfilAcessoSchema) } } },
      (req) => servico.listarPerfis(atorDa(req), req.query),
    );

    app.get('/perfis/:id', { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: perfilAcessoSchema } } }, (req) =>
      servico.obterPerfil(atorDa(req), req.params.id),
    );

    app.post(
      '/perfis',
      { preHandler: gerenciar, schema: { tags, body: criarPerfilEntradaSchema, response: { 201: perfilAcessoSchema } } },
      async (req, res) => res.status(201).send(await servico.criarPerfil(atorDa(req), req.body, metadadosDa(req, pepper))),
    );

    app.patch(
      '/perfis/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarPerfilEntradaSchema, response: { 200: perfilAcessoSchema } } },
      (req) => servico.atualizarPerfil(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    app.post('/perfis/:id/inativar', { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: perfilAcessoSchema } } }, (req) =>
      servico.definirAtivo(atorDa(req), req.params.id, false, metadadosDa(req, pepper)),
    );

    app.post('/perfis/:id/reativar', { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: perfilAcessoSchema } } }, (req) =>
      servico.definirAtivo(atorDa(req), req.params.id, true, metadadosDa(req, pepper)),
    );

    app.get(
      '/usuarios/:usuario_id/perfis',
      { preHandler: gerenciar, schema: { tags, params: paramUsuario, response: { 200: z.array(usuarioPerfilSchema) } } },
      (req) => servico.listarPerfisUsuario(atorDa(req), req.params.usuario_id),
    );

    app.post(
      '/usuarios/:usuario_id/perfis',
      { preHandler: gerenciar, schema: { tags, params: paramUsuario, body: atribuirPerfilEntradaSchema, response: { 201: usuarioPerfilSchema } } },
      async (req, res) =>
        res.status(201).send(await servico.atribuirPerfil(atorDa(req), req.params.usuario_id, req.body, metadadosDa(req, pepper))),
    );

    app.delete(
      '/usuarios/:usuario_id/perfis/:id',
      { preHandler: gerenciar, schema: { tags, params: paramAtribuicao } },
      async (req, res) => {
        await servico.removerPerfil(atorDa(req), req.params.usuario_id, req.params.id, metadadosDa(req, pepper));
        return res.status(204).send();
      },
    );
  };
}
