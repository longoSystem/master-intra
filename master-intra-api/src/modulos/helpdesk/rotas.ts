import {
  AcaoPermissao,
  acaoChamadoMotivoEntradaSchema,
  avaliarChamadoEntradaSchema,
  categoriaChamadoSchema,
  chamadoAvaliacaoSchema,
  chamadoInteracaoSchema,
  chamadoSchema,
  criarChamadoEntradaSchema,
  criarChamadoInteracaoEntradaSchema,
  grupoAtendimentoSchema,
  idSchema,
  listarChamadosQuerySchema,
  ModuloCodigo,
  painelHelpDeskSchema,
  respostaPaginadaSchema,
  salvarCategoriaChamadoEntradaSchema,
  salvarGrupoAtendimentoEntradaSchema,
  sugestaoArtigoHelpDeskSchema,
  sugestaoConhecimentoChamadoQuerySchema,
  transferirChamadoEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoHelpDesk } from './servico.js';

export interface DependenciasRotasHelpDesk {
  servico: ServicoHelpDesk;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const queryGrupoOpcional = z.object({ grupo_id: idSchema.optional() });

/** /api/v1/helpdesk — fail-closed (404 se feature flag desligada/ausente). */
export function criarRotasHelpDesk(deps: DependenciasRotasHelpDesk): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ativo: typeof guardas.exigirAutenticacao = async (req, res) => {
      await guardas.exigirAutenticacao(req, res);
      await servico.exigirAtivo(atorDa(req));
    };
    const ver = [ativo, guardas.exigirPermissao(ModuloCodigo.HLP, AcaoPermissao.VISUALIZAR)];
    const criar = [ativo, guardas.exigirPermissao(ModuloCodigo.HLP, AcaoPermissao.CRIAR)];
    const gerenciar = [ativo, guardas.exigirPermissao(ModuloCodigo.HLP, AcaoPermissao.GERENCIAR)];
    const tags = ['helpdesk'];

    app.get(
      '/sugestoes-conhecimento',
      { preHandler: ver, schema: { tags, querystring: sugestaoConhecimentoChamadoQuerySchema, response: { 200: z.array(sugestaoArtigoHelpDeskSchema) } } },
      (req) => servico.sugerirArtigos(atorDa(req), req.query.termo),
    );

    app.get('/grupos', { preHandler: ver, schema: { tags, response: { 200: z.array(grupoAtendimentoSchema) } } }, (req) =>
      servico.listarGrupos(atorDa(req)),
    );
    app.post(
      '/grupos',
      { preHandler: gerenciar, schema: { tags, body: salvarGrupoAtendimentoEntradaSchema, response: { 201: grupoAtendimentoSchema } } },
      async (req, res) => res.status(201).send(await servico.salvarGrupo(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put(
      '/grupos/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarGrupoAtendimentoEntradaSchema, response: { 200: grupoAtendimentoSchema } } },
      (req) => servico.salvarGrupo(atorDa(req), req.body, metadadosDa(req, pepper), req.params.id),
    );

    app.get(
      '/categorias',
      { preHandler: ver, schema: { tags, querystring: queryGrupoOpcional, response: { 200: z.array(categoriaChamadoSchema) } } },
      (req) => servico.listarCategorias(atorDa(req), req.query.grupo_id),
    );
    app.post(
      '/categorias',
      { preHandler: gerenciar, schema: { tags, body: salvarCategoriaChamadoEntradaSchema, response: { 201: categoriaChamadoSchema } } },
      async (req, res) => res.status(201).send(await servico.salvarCategoria(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put(
      '/categorias/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarCategoriaChamadoEntradaSchema, response: { 200: categoriaChamadoSchema } } },
      (req) => servico.salvarCategoria(atorDa(req), req.body, metadadosDa(req, pepper), req.params.id),
    );

    app.get(
      '/chamados',
      { preHandler: ver, schema: { tags, querystring: listarChamadosQuerySchema, response: { 200: respostaPaginadaSchema(chamadoSchema) } } },
      (req) => servico.listarChamados(atorDa(req), req.query),
    );
    app.post(
      '/chamados',
      { preHandler: criar, schema: { tags, body: criarChamadoEntradaSchema, response: { 201: chamadoSchema } } },
      async (req, res) => res.status(201).send(await servico.criarChamado(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/chamados/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: chamadoSchema } } }, (req) =>
      servico.detalharChamado(atorDa(req), req.params.id),
    );
    app.post('/chamados/:id/assumir', { preHandler: ver, schema: { tags, params: paramId, response: { 200: chamadoSchema } } }, (req) =>
      servico.assumir(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post(
      '/chamados/:id/transferir',
      { preHandler: ver, schema: { tags, params: paramId, body: transferirChamadoEntradaSchema, response: { 200: chamadoSchema } } },
      (req) => servico.transferir(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post(
      '/chamados/:id/pausar',
      { preHandler: ver, schema: { tags, params: paramId, body: acaoChamadoMotivoEntradaSchema, response: { 200: chamadoSchema } } },
      (req) => servico.pausar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/chamados/:id/retomar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: chamadoSchema } } }, (req) =>
      servico.retomar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post(
      '/chamados/:id/resolver',
      { preHandler: ver, schema: { tags, params: paramId, body: acaoChamadoMotivoEntradaSchema, response: { 200: chamadoSchema } } },
      (req) => servico.resolver(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post(
      '/chamados/:id/reabrir',
      { preHandler: ver, schema: { tags, params: paramId, body: acaoChamadoMotivoEntradaSchema, response: { 200: chamadoSchema } } },
      (req) => servico.reabrir(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    app.get(
      '/chamados/:id/interacoes',
      { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(chamadoInteracaoSchema) } } },
      (req) => servico.listarInteracoes(atorDa(req), req.params.id),
    );
    app.post(
      '/chamados/:id/interacoes',
      { preHandler: ver, schema: { tags, params: paramId, body: criarChamadoInteracaoEntradaSchema, response: { 201: chamadoInteracaoSchema } } },
      async (req, res) => res.status(201).send(await servico.interagir(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.post(
      '/chamados/:id/avaliacao',
      { preHandler: ver, schema: { tags, params: paramId, body: avaliarChamadoEntradaSchema, response: { 201: chamadoAvaliacaoSchema } } },
      async (req, res) => res.status(201).send(await servico.avaliar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );

    app.get('/painel', { preHandler: gerenciar, schema: { tags, response: { 200: painelHelpDeskSchema } } }, (req) =>
      servico.painel(atorDa(req)),
    );
  };
}
