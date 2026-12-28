import {
  AcaoPermissao,
  atualizarStatusCandidaturaEntradaSchema,
  atualizarVagaEntradaSchema,
  avaliacaoCandidatoSchema,
  candidatoSchema,
  candidaturaExternaEntradaSchema,
  candidaturaSchema,
  criarAvaliacaoCandidatoEntradaSchema,
  criarCandidatoEntradaSchema,
  criarIndicacaoEntradaSchema,
  criarVagaEntradaSchema,
  idSchema,
  indicacaoSchema,
  listarCandidatosQuerySchema,
  listarCandidaturasQuerySchema,
  listarVagasQuerySchema,
  ModuloCodigo,
  moverEtapaCandidaturaEntradaSchema,
  quadroVagaSchema,
  respostaPaginadaSchema,
  vagaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoRecrutamento } from './servico.js';

export interface DependenciasRotasRecrutamento {
  servico: ServicoRecrutamento;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

export function criarRotasRecrutamento({ servico, guardas, pepper }: DependenciasRotasRecrutamento): FastifyPluginAsyncZod {
  return async (app) => {
    const tags = ['recrutamento'];
    const autenticado = guardas.exigirAutenticacao;
    const visualizar = guardas.exigirPermissao(ModuloCodigo.REC, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.REC, AcaoPermissao.CRIAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.REC, AcaoPermissao.GERENCIAR);

    // Vagas (RF-REC-01/02)
    app.get(
      '/vagas',
      { preHandler: autenticado, schema: { tags, querystring: listarVagasQuerySchema, response: { 200: respostaPaginadaSchema(vagaSchema) } } },
      (req) => servico.listarVagas(atorDa(req), req.query),
    );
    app.get('/vagas/:id', { preHandler: autenticado, schema: { tags, params: paramId, response: { 200: vagaSchema } } }, (req) =>
      servico.obterVaga(atorDa(req), req.params.id),
    );
    app.post(
      '/vagas',
      { preHandler: criar, schema: { tags, body: criarVagaEntradaSchema, response: { 201: vagaSchema } } },
      async (req, res) => res.status(201).send(await servico.criarVaga(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch(
      '/vagas/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarVagaEntradaSchema, response: { 200: vagaSchema } } },
      (req) => servico.atualizarVaga(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // Base de currículos (RF-REC-04, RN-REC-02)
    app.get(
      '/candidatos',
      { preHandler: gerenciar, schema: { tags, querystring: listarCandidatosQuerySchema, response: { 200: respostaPaginadaSchema(candidatoSchema) } } },
      (req) => servico.listarCandidatos(atorDa(req), req.query),
    );
    app.post(
      '/candidatos',
      { preHandler: criar, schema: { tags, body: criarCandidatoEntradaSchema, response: { 201: candidatoSchema } } },
      async (req, res) => res.status(201).send(await servico.cadastrarCandidatoExterno(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.post(
      '/candidatos/:id/renovar-privacidade',
      { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: candidatoSchema } } },
      (req) => servico.renovarPrivacidadeCandidato(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );

    // Candidaturas (RF-REC-03/05/08, RN-REC-01)
    app.post(
      '/vagas/:id/candidaturas/interna',
      { preHandler: autenticado, schema: { tags, params: paramId, response: { 201: candidaturaSchema } } },
      async (req, res) => res.status(201).send(await servico.candidatarInternamente(atorDa(req), req.params.id, metadadosDa(req, pepper))),
    );
    app.post(
      '/vagas/:id/candidaturas/externa',
      { preHandler: criar, schema: { tags, params: paramId, body: candidaturaExternaEntradaSchema, response: { 201: candidaturaSchema } } },
      async (req, res) => res.status(201).send(await servico.registrarCandidaturaExterna(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.get(
      '/minhas-candidaturas',
      { preHandler: autenticado, schema: { tags, response: { 200: z.array(candidaturaSchema) } } },
      (req) => servico.listarMinhasCandidaturas(atorDa(req)),
    );
    app.get(
      '/vagas/:id/candidaturas',
      { preHandler: visualizar, schema: { tags, params: paramId, querystring: listarCandidaturasQuerySchema, response: { 200: respostaPaginadaSchema(candidaturaSchema) } } },
      (req) => servico.listarCandidaturasDaVaga(atorDa(req), req.params.id, req.query),
    );
    app.get(
      '/vagas/:id/quadro',
      { preHandler: visualizar, schema: { tags, params: paramId, response: { 200: quadroVagaSchema } } },
      (req) => servico.obterQuadroVaga(atorDa(req), req.params.id),
    );
    app.patch(
      '/candidaturas/:id/etapa',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: moverEtapaCandidaturaEntradaSchema, response: { 200: candidaturaSchema } } },
      (req) => servico.moverEtapaCandidatura(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.patch(
      '/candidaturas/:id/status',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarStatusCandidaturaEntradaSchema, response: { 200: candidaturaSchema } } },
      (req) => servico.atualizarStatusCandidatura(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // Indicações (RF-REC-06)
    app.post(
      '/vagas/:id/indicacoes',
      { preHandler: autenticado, schema: { tags, params: paramId, body: criarIndicacaoEntradaSchema, response: { 201: indicacaoSchema } } },
      async (req, res) => res.status(201).send(await servico.criarIndicacao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.get(
      '/vagas/:id/indicacoes',
      { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: z.array(indicacaoSchema) } } },
      (req) => servico.listarIndicacoesDaVaga(atorDa(req), req.params.id),
    );

    // Avaliações e comentários (RF-REC-07)
    app.post(
      '/candidaturas/:id/avaliacoes',
      { preHandler: visualizar, schema: { tags, params: paramId, body: criarAvaliacaoCandidatoEntradaSchema, response: { 201: avaliacaoCandidatoSchema } } },
      async (req, res) => res.status(201).send(await servico.avaliarCandidatura(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.get(
      '/candidaturas/:id/avaliacoes',
      { preHandler: visualizar, schema: { tags, params: paramId, response: { 200: z.array(avaliacaoCandidatoSchema) } } },
      (req) => servico.listarAvaliacoes(atorDa(req), req.params.id),
    );
  };
}
