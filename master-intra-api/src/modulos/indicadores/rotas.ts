import {
  AcaoPermissao,
  exportarIndicadoresQuerySchema,
  filtroIndicadoresQuerySchema,
  idSchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  painelIndicadoresSchema,
  prazosRespostaSchema,
  perfilRespostaSchema,
  relatorioAgendadoSchema,
  respostaPaginadaSchema,
  salvarRelatorioEntradaSchema,
  acessosQuerySchema,
  acessosRespostaSchema,
  engajamentoRespostaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoIndicadores } from './servico.js';

const tags = ['indicadores'];
const params = z.object({ id: idSchema });

export function criarRotasIndicadores(deps: { servico: ServicoIndicadores; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.IND, AcaoPermissao.VISUALIZAR);
    const gerir = guardas.exigirPermissao(ModuloCodigo.IND, AcaoPermissao.GERENCIAR);

    app.get('/painel', { preHandler: ver, schema: { tags, querystring: filtroIndicadoresQuerySchema, response: { 200: painelIndicadoresSchema } } }, (req) =>
      servico.painel(atorDa(req), req.query),
    );
    app.get('/acessos', { preHandler: ver, schema: { tags, querystring: acessosQuerySchema, response: { 200: acessosRespostaSchema } } }, (req) =>
      servico.acessos(atorDa(req), req.query),
    );
    app.get('/engajamento', { preHandler: ver, schema: { tags, querystring: filtroIndicadoresQuerySchema, response: { 200: engajamentoRespostaSchema } } }, (req) =>
      servico.engajamento(atorDa(req), req.query),
    );
    app.get('/prazos', { preHandler: ver, schema: { tags, querystring: filtroIndicadoresQuerySchema, response: { 200: prazosRespostaSchema } } }, (req) =>
      servico.prazos(atorDa(req), req.query),
    );
    app.get('/perfil', { preHandler: ver, schema: { tags, response: { 200: perfilRespostaSchema } } }, (req) => servico.perfil(atorDa(req)));
    app.get('/exportar', { preHandler: ver, schema: { tags, querystring: exportarIndicadoresQuerySchema } }, async (req, res) =>
      enviarArquivo(res, await servico.exportar(atorDa(req), req.query, metadadosDa(req, pepper))),
    );

    // Relatórios agendados (RF-IND-08)
    app.get('/relatorios', { preHandler: gerir, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(relatorioAgendadoSchema) } } }, (req) =>
      servico.listarRelatorios(atorDa(req), req.query),
    );
    app.post('/relatorios', { preHandler: gerir, schema: { tags, body: salvarRelatorioEntradaSchema, response: { 201: relatorioAgendadoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarRelatorio(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/relatorios/:id', { preHandler: gerir, schema: { tags, params, body: salvarRelatorioEntradaSchema, response: { 200: relatorioAgendadoSchema } } }, (req) =>
      servico.atualizarRelatorio(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/relatorios/:id', { preHandler: gerir, schema: { tags, params } }, async (req, res) => {
      await servico.excluirRelatorio(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
  };
}
