import {
  AcaoPermissao,
  classificadoSchema,
  comunidadeMembroSchema,
  comunidadeSchema,
  convidarMembroComunidadeEntradaSchema,
  criarReconhecimentoEntradaSchema,
  criarStoryEntradaSchema,
  idSchema,
  listarClassificadosQuerySchema,
  moderarEngajamentoEntradaSchema,
  ModeracaoPublicacao,
  ModuloCodigo,
  paginacaoEntradaSchema,
  reconhecimentoSchema,
  responderIngressoComunidadeEntradaSchema,
  respostaPaginadaSchema,
  salvarClassificadoEntradaSchema,
  salvarComunidadeEntradaSchema,
  seloPerfilSchema,
  storySchema,
  valoresEnum,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoEngajamento } from './servico.js';

export interface DependenciasRotasEngajamento {
  servico: ServicoEngajamento;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const paramUsuario = z.object({ usuarioId: idSchema });
const paramModeracao = z.object({
  tipo: z.enum(['STORY', 'RECONHECIMENTO', 'CLASSIFICADO', 'COMUNIDADE']),
  id: idSchema,
});

/** /api/v1/engajamento — stories, reconhecimentos/selos, classificados, comunidades e moderação. */
export function criarRotasEngajamento(deps: DependenciasRotasEngajamento): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.ENG, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.ENG, AcaoPermissao.CRIAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.ENG, AcaoPermissao.GERENCIAR);
    const tags = ['engajamento'];

    // Stories
    app.get('/stories', { preHandler: ver, schema: { tags, response: { 200: z.array(storySchema) } } }, (req) =>
      servico.listarStories(atorDa(req)),
    );
    app.post('/stories', { preHandler: criar, schema: { tags, body: criarStoryEntradaSchema, response: { 201: storySchema } } }, async (req, res) =>
      res.status(201).send(await servico.publicarStory(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.delete('/stories/:id', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirStory(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // Reconhecimentos e selos
    app.get(
      '/reconhecimentos',
      { preHandler: ver, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(reconhecimentoSchema) } } },
      (req) => servico.listarReconhecimentos(atorDa(req), req.query),
    );
    app.post(
      '/reconhecimentos',
      { preHandler: criar, schema: { tags, body: criarReconhecimentoEntradaSchema, response: { 201: reconhecimentoSchema } } },
      async (req, res) => res.status(201).send(await servico.criarReconhecimento(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/selos/:usuarioId', { preHandler: ver, schema: { tags, params: paramUsuario, response: { 200: z.array(seloPerfilSchema) } } }, (req) =>
      servico.listarSelosUsuario(atorDa(req), req.params.usuarioId),
    );

    // Classificados
    app.get(
      '/classificados',
      { preHandler: ver, schema: { tags, querystring: listarClassificadosQuerySchema, response: { 200: respostaPaginadaSchema(classificadoSchema) } } },
      (req) => servico.listarClassificados(atorDa(req), req.query),
    );
    app.post(
      '/classificados',
      { preHandler: criar, schema: { tags, body: salvarClassificadoEntradaSchema, response: { 201: classificadoSchema } } },
      async (req, res) => res.status(201).send(await servico.criarClassificado(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put(
      '/classificados/:id',
      { preHandler: criar, schema: { tags, params: paramId, body: salvarClassificadoEntradaSchema, response: { 200: classificadoSchema } } },
      (req) => servico.atualizarClassificado(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/classificados/:id', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirClassificado(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // Comunidades
    app.get(
      '/comunidades',
      { preHandler: ver, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(comunidadeSchema) } } },
      (req) => servico.listarComunidades(atorDa(req), req.query),
    );
    app.post(
      '/comunidades',
      { preHandler: criar, schema: { tags, body: salvarComunidadeEntradaSchema, response: { 201: comunidadeSchema } } },
      async (req, res) => res.status(201).send(await servico.criarComunidade(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.post('/comunidades/:id/ingressar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: comunidadeSchema } } }, (req) =>
      servico.ingressarComunidade(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post(
      '/comunidades/:id/convidar',
      { preHandler: ver, schema: { tags, params: paramId, body: convidarMembroComunidadeEntradaSchema, response: { 200: z.array(comunidadeMembroSchema) } } },
      (req) => servico.convidarMembro(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post(
      '/comunidades/:id/convite/responder',
      { preHandler: ver, schema: { tags, params: paramId, body: responderIngressoComunidadeEntradaSchema, response: { 200: comunidadeSchema } } },
      (req) => servico.responderConviteComunidade(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/comunidades/:id/sair', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.sairComunidade(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // Moderação unificada (RF-ENG-06)
    app.post(
      '/moderacao/:tipo/:id',
      {
        preHandler: gerenciar,
        schema: {
          tags,
          params: paramModeracao,
          body: moderarEngajamentoEntradaSchema,
          response: { 200: z.object({ id: idSchema, moderacao: z.enum(valoresEnum(ModeracaoPublicacao)) }) },
        },
      },
      (req) => servico.moderarRecurso(atorDa(req), req.params.tipo, req.params.id, req.body, metadadosDa(req, pepper)),
    );
  };
}
