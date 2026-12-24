import {
  AcaoPermissao,
  alcanceComunicadoSchema,
  comunicadoDetalheSchema,
  comunicadoResumoSchema,
  destinatarioComunicadoSchema,
  eventoComunicadoSchema,
  finalidadeComunicadoSchema,
  idSchema,
  listarCaixaEntradaQuerySchema,
  listarComunicadosQuerySchema,
  ModuloCodigo,
  pendentesLoginSchema,
  posicionamentoSchema,
  posicionarEntradaSchema,
  respostaPaginadaSchema,
  resultadoPosicionamentoSchema,
  salvarComunicadoEntradaSchema,
  salvarFinalidadeEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { contentDispositionSeguro } from '../../compartilhado/arquivos/validarArquivo.js';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoComunicados } from './servico.js';

export interface DependenciasRotasComunicados {
  servico: ServicoComunicados;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const paramAnexo = z.object({ id: idSchema, anexoId: idSchema });
const arquivarSchema = z.object({ arquivado: z.boolean() }).strict();
const finalidadesQuery = z.object({ incluir_inativas: z.enum(['true', 'false']).transform((v) => v === 'true').prefault('false') });

/** /api/v1/comunicados — sessão + permissão COM; objeto sem acesso responde 404 (serviço). */
export function criarRotasComunicados(deps: DependenciasRotasComunicados): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.COM, AcaoPermissao.VISUALIZAR);
    const tags = ['comunicados'];
    const pagina = respostaPaginadaSchema(comunicadoResumoSchema);

    app.get('/caixa-entrada', { preHandler: ver, schema: { tags, querystring: listarCaixaEntradaQuerySchema, response: { 200: pagina } } }, (req) =>
      servico.caixaEntrada(atorDa(req), req.query),
    );
    app.get('/enviados', { preHandler: ver, schema: { tags, querystring: listarComunicadosQuerySchema, response: { 200: pagina } } }, (req) =>
      servico.enviados(atorDa(req), req.query, false),
    );
    app.get('/gestao', { preHandler: ver, schema: { tags, querystring: listarComunicadosQuerySchema, response: { 200: pagina } } }, (req) =>
      servico.enviados(atorDa(req), req.query, true),
    );
    app.get('/pendentes-login', { preHandler: ver, schema: { tags, response: { 200: pendentesLoginSchema } } }, (req) => servico.pendentesLogin(atorDa(req)));

    app.get('/finalidades', { preHandler: ver, schema: { tags, querystring: finalidadesQuery, response: { 200: z.array(finalidadeComunicadoSchema) } } }, (req) =>
      servico.finalidades(atorDa(req), req.query.incluir_inativas),
    );
    app.post('/finalidades', { preHandler: ver, schema: { tags, body: salvarFinalidadeEntradaSchema, response: { 201: finalidadeComunicadoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarFinalidade(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.put('/finalidades/:id', { preHandler: ver, schema: { tags, params: paramId, body: salvarFinalidadeEntradaSchema, response: { 200: finalidadeComunicadoSchema } } }, (req) =>
      servico.atualizarFinalidade(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    app.post('/', { preHandler: ver, schema: { tags, body: salvarComunicadoEntradaSchema, response: { 201: comunicadoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: comunicadoDetalheSchema } } }, (req) =>
      servico.detalhar(atorDa(req), req.params.id),
    );
    app.put('/:id', { preHandler: ver, schema: { tags, params: paramId, body: salvarComunicadoEntradaSchema, response: { 200: comunicadoDetalheSchema } } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/cancelar', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.cancelar(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.post('/:id/encerrar', { preHandler: ver, schema: { tags, params: paramId, response: { 200: comunicadoResumoSchema } } }, (req) =>
      servico.encerrar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post(
      '/:id/posicionamentos',
      { preHandler: ver, schema: { tags, params: paramId, body: posicionarEntradaSchema, response: { 200: resultadoPosicionamentoSchema } } },
      (req) => servico.posicionar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get('/:id/posicionamentos', { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(posicionamentoSchema) } } }, (req) =>
      servico.posicionamentos(atorDa(req), req.params.id),
    );
    app.get('/:id/destinatarios', { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(destinatarioComunicadoSchema) } } }, (req) =>
      servico.destinatarios(atorDa(req), req.params.id),
    );
    app.get('/:id/alcance', { preHandler: ver, schema: { tags, params: paramId, response: { 200: alcanceComunicadoSchema } } }, (req) =>
      servico.alcance(atorDa(req), req.params.id),
    );
    app.get('/:id/historico', { preHandler: ver, schema: { tags, params: paramId, response: { 200: z.array(eventoComunicadoSchema) } } }, (req) =>
      servico.historico(atorDa(req), req.params.id),
    );
    app.post('/:id/arquivar', { preHandler: ver, schema: { tags, params: paramId, body: arquivarSchema } }, async (req, res) => {
      await servico.arquivar(atorDa(req), req.params.id, req.body.arquivado, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/:id/pdf', { preHandler: ver, schema: { tags, params: paramId } }, async (req, res) => {
      const arquivo = await servico.pdf(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', contentDispositionSeguro(arquivo.nome))
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });
    app.get('/:id/anexos/:anexoId/download', { preHandler: ver, schema: { tags, params: paramAnexo } }, async (req, res) => {
      const arquivo = await servico.baixarAnexo(atorDa(req), req.params.id, req.params.anexoId);
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', contentDispositionSeguro(arquivo.nome))
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });
  };
}
