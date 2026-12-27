import {
  AcaoPermissao,
  anotacaoSchema,
  compromissoDetalheSchema,
  disponibilidadeSchema,
  feriadoSchema,
  idSchema,
  intervaloAgendaQuerySchema,
  intervaloRelatorioAgendaQuerySchema,
  listarAnotacoesQuerySchema,
  ModuloCodigo,
  ocorrenciaSchema,
  relatorioAgendaSchema,
  responderConviteEntradaSchema,
  respostaPaginadaSchema,
  salvarAnotacaoEntradaSchema,
  salvarCompromissoEntradaSchema,
  salvarFeriadoEntradaSchema,
  situacaoSincronizacaoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoAgenda } from './servico.js';

const tags = ['agenda'];
const paramId = z.object({ id: idSchema });
const paramUsuario = z.object({ usuario_id: idSchema });

/** Agenda é sempre pessoal: toda rota exige AGE/PROPRIOS e o serviço restringe ao ator. */
export function criarRotasAgenda(deps: { servico: ServicoAgenda; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const preHandler = guardas.exigirPermissao(ModuloCodigo.AGE, AcaoPermissao.PROPRIOS);

    app.get('/', { preHandler, schema: { tags, querystring: intervaloAgendaQuerySchema, response: { 200: z.array(ocorrenciaSchema) } } }, (req) => servico.listar(atorDa(req), req.query));
    app.get('/proximos', { preHandler, schema: { tags, response: { 200: z.array(ocorrenciaSchema) } } }, (req) => servico.proximos(atorDa(req)));
    app.get('/convites', { preHandler, schema: { tags, response: { 200: z.array(compromissoDetalheSchema) } } }, (req) => servico.convites(atorDa(req)));
    app.get(
      '/disponibilidade/:usuario_id',
      { preHandler, schema: { tags, params: paramUsuario, querystring: intervaloAgendaQuerySchema, response: { 200: disponibilidadeSchema } } },
      (req) => servico.disponibilidade(atorDa(req), req.params.usuario_id, req.query),
    );
    app.get('/relatorio', { preHandler, schema: { tags, querystring: intervaloRelatorioAgendaQuerySchema, response: { 200: relatorioAgendaSchema } } }, (req) =>
      servico.relatorio(atorDa(req), req.query),
    );
    app.get('/sincronizacao', { preHandler, schema: { tags, response: { 200: situacaoSincronizacaoSchema } } }, async () => servico.situacaoSincronizacao());

    app.post('/eventos', { preHandler, schema: { tags, body: salvarCompromissoEntradaSchema, response: { 201: compromissoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/eventos/:id', { preHandler, schema: { tags, params: paramId, response: { 200: compromissoDetalheSchema } } }, (req) => servico.detalhar(atorDa(req), req.params.id));
    app.put('/eventos/:id', { preHandler, schema: { tags, params: paramId, body: salvarCompromissoEntradaSchema, response: { 200: compromissoDetalheSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/eventos/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/eventos/:id/resposta', { preHandler, schema: { tags, params: paramId, body: responderConviteEntradaSchema, response: { 200: compromissoDetalheSchema } } }, (req) =>
      servico.responder(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // Feriados: consulta para todos; cadastro exige GERENCIAR em ADM ou AGE (verificado no serviço).
    app.get('/feriados', { preHandler, schema: { tags, querystring: intervaloRelatorioAgendaQuerySchema, response: { 200: z.array(feriadoSchema) } } }, (req) =>
      servico.feriados(atorDa(req), req.query),
    );
    app.get('/feriados/cadastro', { preHandler, schema: { tags, response: { 200: z.array(feriadoSchema) } } }, (req) => servico.cadastroFeriados(atorDa(req)));
    app.post('/feriados', { preHandler, schema: { tags, body: salvarFeriadoEntradaSchema, response: { 201: feriadoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.salvarFeriado(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.put('/feriados/:id', { preHandler, schema: { tags, params: paramId, body: salvarFeriadoEntradaSchema, response: { 200: feriadoSchema } } }, (req) =>
      servico.salvarFeriado(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/feriados/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirFeriado(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    app.get('/anotacoes', { preHandler, schema: { tags, querystring: listarAnotacoesQuerySchema, response: { 200: respostaPaginadaSchema(anotacaoSchema) } } }, (req) =>
      servico.listarAnotacoes(atorDa(req), req.query),
    );
    app.post('/anotacoes', { preHandler, schema: { tags, body: salvarAnotacaoEntradaSchema, response: { 201: anotacaoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.salvarAnotacao(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.get('/anotacoes/:id', { preHandler, schema: { tags, params: paramId, response: { 200: anotacaoSchema } } }, (req) => servico.detalharAnotacao(atorDa(req), req.params.id));
    app.put('/anotacoes/:id', { preHandler, schema: { tags, params: paramId, body: salvarAnotacaoEntradaSchema, response: { 200: anotacaoSchema } } }, (req) =>
      servico.salvarAnotacao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/anotacoes/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirAnotacao(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
  };
}
