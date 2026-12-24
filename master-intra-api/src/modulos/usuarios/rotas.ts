import {
  AcaoPermissao,
  aplicarImportacaoEntradaSchema,
  atualizarUsuarioEntradaSchema,
  criarUsuarioEntradaSchema,
  idSchema,
  importacaoEntradaSchema,
  listarUsuariosQuerySchema,
  ModuloCodigo,
  movimentacaoSchema,
  respostaPaginadaSchema,
  resultadoImportacaoSchema,
  resultadoTransferenciaSchema,
  simulacaoImportacaoSchema,
  transferirAtividadesEntradaSchema,
  usuarioDetalheSchema,
  usuarioSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoUsuarios } from './servico.js';
import type { ServicoTransferenciaAtividades } from './transferirAtividades.js';

export interface DependenciasRotasUsuarios {
  servico: ServicoUsuarios;
  transferencia: ServicoTransferenciaAtividades;
  guardas: Guardas;
  pepper: string;
}

const RECURSO = 'USUARIOS';
const paramId = z.object({ id: idSchema });

/** /api/v1/usuarios — cadastro, inativação, histórico, importação CSV e transferência de atividades. */
export function criarRotasUsuarios(deps: DependenciasRotasUsuarios): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, transferencia, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.ADM, AcaoPermissao.VISUALIZAR, RECURSO);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.ADM, AcaoPermissao.GERENCIAR, RECURSO);
    const tags = ['usuarios'];

    app.get('/', { preHandler: ver, schema: { tags, querystring: listarUsuariosQuerySchema, response: { 200: respostaPaginadaSchema(usuarioSchema) } } }, (req) =>
      servico.listar(atorDa(req), req.query),
    );
    app.get('/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: usuarioDetalheSchema } } }, (req) =>
      servico.obter(atorDa(req), req.params.id),
    );
    app.get('/:id/movimentacoes', { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(movimentacaoSchema) } } }, (req) =>
      servico.movimentacoes(atorDa(req), req.params.id),
    );
    app.post('/', { preHandler: gerenciar, schema: { tags, body: criarUsuarioEntradaSchema, response: { 201: usuarioDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch('/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarUsuarioEntradaSchema, response: { 200: usuarioDetalheSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/inativar', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.inativar(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/:id/reativar', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.reativar(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post(
      '/:id/transferir-atividades',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: transferirAtividadesEntradaSchema, response: { 200: resultadoTransferenciaSchema } } },
      (req) => transferencia.transferir(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post(
      '/importacao/simular',
      { preHandler: gerenciar, bodyLimit: 6 * 1024 * 1024, schema: { tags, body: importacaoEntradaSchema, response: { 200: simulacaoImportacaoSchema } } },
      (req) => servico.simularImportacao(atorDa(req), req.body),
    );
    app.post(
      '/importacao/aplicar',
      { preHandler: gerenciar, bodyLimit: 6 * 1024 * 1024, schema: { tags, body: aplicarImportacaoEntradaSchema, response: { 200: resultadoImportacaoSchema } } },
      (req) => servico.aplicarImportacao(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
  };
}
