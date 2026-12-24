import {
  AcaoPermissao,
  atualizarPerfilColaboradorEntradaSchema,
  buscaOrganogramaQuerySchema,
  buscarTalentosQuerySchema,
  campanhaAtualizacaoEntradaSchema,
  campanhaAtualizacaoSchema,
  completudePerfilSchema,
  concessaoFichaSchema,
  criarConcessaoFichaEntradaSchema,
  fichaMedicaSchema,
  idSchema,
  itemCurriculoSchema,
  ModuloCodigo,
  noOrganogramaSchema,
  organogramaSchema,
  perfilColaboradorSchema,
  perfilProprioSchema,
  privacidadePerfilSchema,
  respostaPaginadaSchema,
  salvarEtiquetasEntradaSchema,
  salvarFichaMedicaEntradaSchema,
  salvarItemCurriculoEntradaSchema,
  solicitacaoLgpdSchema,
  solicitarRemocaoPerfilEntradaSchema,
  sugestaoEtiquetaSchema,
  sugestoesEtiquetaQuerySchema,
  talentoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoPerfil } from './servico.js';
import type { ServicoFichaMedica } from './servicoFichaMedica.js';

export interface DependenciasRotasPerfil {
  servico: ServicoPerfil;
  ficha: ServicoFichaMedica;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const paramUsuario = z.object({ usuarioId: idSchema });

/**
 * /api/v1/perfil — sessão + permissão PER. A ficha de terceiros exige apenas sessão:
 * o acesso depende exclusivamente de concessão vigente (serviço → 404 caso contrário).
 * Rotas estáticas são registradas antes de `/:usuarioId`.
 */
export function criarRotasPerfil(deps: DependenciasRotasPerfil): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, ficha, guardas, pepper } = deps;
    const proprios = guardas.exigirPermissao(ModuloCodigo.PER, AcaoPermissao.PROPRIOS);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.PER, AcaoPermissao.GERENCIAR);
    const tags = ['perfil'];

    app.get('/eu', { preHandler: proprios, schema: { tags, response: { 200: perfilProprioSchema } } }, (req) => servico.eu(atorDa(req)));
    app.patch('/eu', { preHandler: proprios, schema: { tags, body: atualizarPerfilColaboradorEntradaSchema, response: { 200: perfilProprioSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.get('/eu/completude', { preHandler: proprios, schema: { tags, response: { 200: completudePerfilSchema } } }, (req) => servico.completude(atorDa(req)));
    app.get('/eu/privacidade', { preHandler: proprios, schema: { tags, response: { 200: privacidadePerfilSchema } } }, (req) => servico.privacidade(atorDa(req)));
    app.put('/eu/privacidade', { preHandler: proprios, schema: { tags, body: privacidadePerfilSchema, response: { 200: privacidadePerfilSchema } } }, (req) =>
      servico.salvarPrivacidade(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.put('/eu/etiquetas', { preHandler: proprios, schema: { tags, body: salvarEtiquetasEntradaSchema, response: { 200: z.array(z.string()) } } }, (req) =>
      servico.salvarEtiquetas(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.get('/etiquetas/sugestoes', { preHandler: proprios, schema: { tags, querystring: sugestoesEtiquetaQuerySchema, response: { 200: z.array(sugestaoEtiquetaSchema) } } }, (req) =>
      servico.sugestoes(atorDa(req), req.query),
    );
    app.post('/eu/curriculo', { preHandler: proprios, schema: { tags, body: salvarItemCurriculoEntradaSchema, response: { 201: itemCurriculoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarItemCurriculo(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/eu/curriculo/:id', { preHandler: proprios, schema: { tags, params: paramId, body: salvarItemCurriculoEntradaSchema, response: { 200: itemCurriculoSchema } } }, (req) =>
      servico.atualizarItemCurriculo(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/eu/curriculo/:id', { preHandler: proprios, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirItemCurriculo(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/eu/remocao', { preHandler: proprios, schema: { tags, body: solicitarRemocaoPerfilEntradaSchema, response: { 201: solicitacaoLgpdSchema } } }, async (req, res) =>
      res.status(201).send(await servico.solicitarRemocao(atorDa(req), req.body, metadadosDa(req, pepper))),
    );

    // Organograma (RF-PER-07..09) — PDF gerado no frontend.
    app.get('/organograma/busca', { preHandler: proprios, schema: { tags, querystring: buscaOrganogramaQuerySchema, response: { 200: z.array(noOrganogramaSchema) } } }, (req) =>
      servico.buscarOrganograma(atorDa(req), req.query),
    );
    app.get('/organograma/:usuarioId', { preHandler: proprios, schema: { tags, params: paramUsuario, response: { 200: organogramaSchema } } }, (req) =>
      servico.organograma(atorDa(req), req.params.usuarioId),
    );

    // RH (RF-PER-12)
    app.get('/rh/talentos', { preHandler: gerenciar, schema: { tags, querystring: buscarTalentosQuerySchema, response: { 200: respostaPaginadaSchema(talentoSchema) } } }, (req) =>
      servico.buscarTalentos(atorDa(req), req.query),
    );
    app.post('/rh/campanha-atualizacao', { preHandler: gerenciar, schema: { tags, body: campanhaAtualizacaoEntradaSchema, response: { 200: campanhaAtualizacaoSchema } } }, (req) =>
      servico.campanhaAtualizacao(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    // Ficha médica (RN-PER-02 / 13.7) — sem break-glass.
    app.get('/ficha-medica', { preHandler: proprios, schema: { tags, response: { 200: fichaMedicaSchema } } }, (req) => ficha.minha(atorDa(req), metadadosDa(req, pepper)));
    app.put('/ficha-medica', { preHandler: proprios, schema: { tags, body: salvarFichaMedicaEntradaSchema, response: { 200: fichaMedicaSchema } } }, (req) =>
      ficha.salvar(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.get('/ficha-medica/concessoes', { preHandler: proprios, schema: { tags, response: { 200: z.array(concessaoFichaSchema) } } }, (req) => ficha.concessoes(atorDa(req)));
    app.post('/ficha-medica/concessoes', { preHandler: proprios, schema: { tags, body: criarConcessaoFichaEntradaSchema, response: { 201: concessaoFichaSchema } } }, async (req, res) =>
      res.status(201).send(await ficha.conceder(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.post('/ficha-medica/concessoes/:id/revogar', { preHandler: proprios, schema: { tags, params: paramId, response: { 200: concessaoFichaSchema } } }, (req) =>
      ficha.revogar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.get('/:usuarioId/ficha-medica', { preHandler: guardas.exigirAutenticacao, schema: { tags, params: paramUsuario, response: { 200: fichaMedicaSchema } } }, (req) =>
      ficha.deTitular(atorDa(req), req.params.usuarioId, metadadosDa(req, pepper)),
    );

    app.get('/:usuarioId', { preHandler: proprios, schema: { tags, params: paramUsuario, response: { 200: perfilColaboradorSchema } } }, (req) =>
      servico.perfil(atorDa(req), req.params.usuarioId),
    );
  };
}
