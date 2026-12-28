import {
  AcaoPermissao,
  atualizarTipoHoleriteEntradaSchema,
  criarDivergenciaEntradaSchema,
  criarTipoHoleriteEntradaSchema,
  divergenciaHoleriteSchema,
  FormatoExportacao,
  holeriteDetalheSchema,
  holeriteResumoSchema,
  idSchema,
  importacaoHoleriteSchema,
  importarHoleriteEntradaSchema,
  listarDivergenciasQuerySchema,
  listarHoleritesQuerySchema,
  listarImportacoesQuerySchema,
  ModuloCodigo,
  reautenticarHoleriteEntradaSchema,
  reautenticarHoleriteRespostaSchema,
  responderDivergenciaEntradaSchema,
  respostaPaginadaSchema,
  tipoHoleriteSchema,
  valoresEnum,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoHolerites } from './servico.js';

export interface DependenciasRotasHolerites {
  servico: ServicoHolerites;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const cabecalhoReauth = z.object({
  'x-reautenticacao-holerite': z.string().optional(),
});
const queryExportar = z.object({ formato: z.enum(valoresEnum(FormatoExportacao)).default('csv') });

export function criarRotasHolerites({ servico, guardas, pepper }: DependenciasRotasHolerites): FastifyPluginAsyncZod {
  return async (app) => {
    const tags = ['holerites'];
    const autenticado = guardas.exigirAutenticacao;
    const proprios = guardas.exigirPermissao(ModuloCodigo.HOL, AcaoPermissao.PROPRIOS);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.HOL, AcaoPermissao.GERENCIAR);

    // Tipos de holerite (RF-HOL-05)
    app.get('/tipos', { preHandler: autenticado, schema: { tags, response: { 200: z.array(tipoHoleriteSchema) } } }, (req) =>
      servico.listarTipos(atorDa(req)),
    );
    app.post(
      '/tipos',
      { preHandler: gerenciar, schema: { tags, body: criarTipoHoleriteEntradaSchema, response: { 201: tipoHoleriteSchema } } },
      async (req, res) => res.status(201).send(await servico.criarTipo(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.patch(
      '/tipos/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: atualizarTipoHoleriteEntradaSchema, response: { 200: tipoHoleriteSchema } } },
      (req) => servico.atualizarTipo(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // Importações em lote & conferência (RF-HOL-03/04/06)
    app.post(
      '/importacoes',
      { preHandler: gerenciar, schema: { tags, body: importarHoleriteEntradaSchema, response: { 201: importacaoHoleriteSchema } } },
      async (req, res) => res.status(201).send(await servico.importar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get(
      '/importacoes',
      { preHandler: gerenciar, schema: { tags, querystring: listarImportacoesQuerySchema, response: { 200: respostaPaginadaSchema(importacaoHoleriteSchema) } } },
      (req) => servico.listarImportacoes(atorDa(req), req.query),
    );
    app.get(
      '/importacoes/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: importacaoHoleriteSchema } } },
      (req) => servico.obterImportacao(atorDa(req), req.params.id),
    );
    app.post(
      '/importacoes/:id/publicar',
      { preHandler: gerenciar, schema: { tags, params: paramId, response: { 200: importacaoHoleriteSchema } } },
      (req) => servico.publicarImportacao(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.get(
      '/importacoes/:id/exportar',
      { preHandler: gerenciar, schema: { tags, params: paramId, querystring: queryExportar } },
      async (req, res) => {
        const arq = await servico.exportarConferencia(atorDa(req), req.params.id, req.query.formato);
        return res
          .header('Content-Type', arq.tipoMime)
          .header('Content-Disposition', `attachment; filename="conferencia-holerites.${arq.extensao}"`)
          .send(arq.conteudo);
      },
    );

    // Reautenticação (RN-HOL-02)
    app.post(
      '/reautenticar',
      { preHandler: autenticado, schema: { tags, body: reautenticarHoleriteEntradaSchema, response: { 200: reautenticarHoleriteRespostaSchema } } },
      (req) => servico.reautenticar(atorDa(req), req.body.senha, metadadosDa(req, pepper)),
    );

    // Divergências (RH)
    app.get(
      '/divergencias',
      { preHandler: gerenciar, schema: { tags, querystring: listarDivergenciasQuerySchema, response: { 200: respostaPaginadaSchema(divergenciaHoleriteSchema) } } },
      (req) => servico.listarDivergencias(atorDa(req), req.query),
    );
    app.patch(
      '/divergencias/:id',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: responderDivergenciaEntradaSchema, response: { 200: divergenciaHoleriteSchema } } },
      (req) => servico.responderDivergencia(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // Consulta individual e PDF (RF-HOL-01/02/07, CA-07)
    app.get(
      '/',
      { preHandler: proprios, schema: { tags, querystring: listarHoleritesQuerySchema, response: { 200: respostaPaginadaSchema(holeriteResumoSchema) } } },
      (req) => servico.listarHolerites(atorDa(req), req.query),
    );
    app.get(
      '/:id',
      { preHandler: proprios, schema: { tags, params: paramId, headers: cabecalhoReauth, response: { 200: holeriteDetalheSchema } } },
      (req) => servico.obterHolerite(atorDa(req), req.params.id, req.headers['x-reautenticacao-holerite'], metadadosDa(req, pepper)),
    );
    app.get(
      '/:id/pdf',
      { preHandler: proprios, schema: { tags, params: paramId, headers: cabecalhoReauth } },
      async (req, res) => {
        const pdf = await servico.baixarPdf(atorDa(req), req.params.id, req.headers['x-reautenticacao-holerite'], metadadosDa(req, pepper));
        return res
          .header('Content-Type', 'application/pdf')
          .header('Content-Disposition', `attachment; filename="${pdf.nomeArquivo}"`)
          .send(pdf.conteudo);
      },
    );
    app.post(
      '/:id/ciencia',
      { preHandler: proprios, schema: { tags, params: paramId } },
      async (req, res) => {
        await servico.registrarCiencia(atorDa(req), req.params.id, metadadosDa(req, pepper));
        return res.status(204).send();
      },
    );
    app.post(
      '/:id/divergencias',
      { preHandler: proprios, schema: { tags, params: paramId, body: criarDivergenciaEntradaSchema, response: { 201: divergenciaHoleriteSchema } } },
      async (req, res) => res.status(201).send(await servico.apontarDivergencia(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
  };
}
