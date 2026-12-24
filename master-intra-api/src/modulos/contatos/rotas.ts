import {
  AcaoPermissao,
  colaboradorPainelSchema,
  contatoExternoSalvoSchema,
  contatoExternoSchema,
  exportarContatosQuerySchema,
  idSchema,
  importarContatosEntradaSchema,
  listaColaboradoresSchema,
  listarColaboradoresQuerySchema,
  listarContatosExternosQuerySchema,
  ModuloCodigo,
  respostaPaginadaSchema,
  resultadoImportacaoContatosSchema,
  salvarContatoExternoEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import type { ServicoContatos } from './servico.js';

export interface DependenciasRotasContatos {
  servico: ServicoContatos;
  guardas: Guardas;
  pepper: string;
}

const paramId = z.object({ id: idSchema });

/** /api/v1/contatos — guia de colaboradores (CTT VISUALIZAR) e agenda externa (escrita CTT GERENCIAR). */
export function criarRotasContatos(deps: DependenciasRotasContatos): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.CTT, AcaoPermissao.VISUALIZAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.CTT, AcaoPermissao.GERENCIAR);
    const tags = ['contatos'];

    app.get('/colaboradores', { preHandler: ver, schema: { tags, querystring: listarColaboradoresQuerySchema, response: { 200: listaColaboradoresSchema } } }, (req) =>
      servico.listarColaboradores(atorDa(req), req.query),
    );
    app.get('/colaboradores/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: colaboradorPainelSchema } } }, (req) =>
      servico.painel(atorDa(req), req.params.id),
    );

    app.get('/externos', { preHandler: ver, schema: { tags, querystring: listarContatosExternosQuerySchema, response: { 200: respostaPaginadaSchema(contatoExternoSchema) } } }, (req) =>
      servico.listarAgenda(atorDa(req), req.query),
    );
    app.get('/externos/exportar', { preHandler: gerenciar, schema: { tags, querystring: exportarContatosQuerySchema } }, async (req, res) => {
      const arquivo = await servico.exportar(atorDa(req), req.query, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', `attachment; filename="contatos.${arquivo.extensao}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });
    app.post(
      '/externos/importar',
      { preHandler: gerenciar, bodyLimit: 6 * 1024 * 1024, schema: { tags, body: importarContatosEntradaSchema, response: { 200: resultadoImportacaoContatosSchema } } },
      (req) => servico.importar(atorDa(req), req.body, metadadosDa(req, pepper)),
    );
    app.post('/externos', { preHandler: gerenciar, schema: { tags, body: salvarContatoExternoEntradaSchema, response: { 201: contatoExternoSalvoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarContato(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/externos/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: contatoExternoSchema } } }, (req) =>
      servico.detalharContato(atorDa(req), req.params.id),
    );
    app.put('/externos/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarContatoExternoEntradaSchema, response: { 200: contatoExternoSalvoSchema } } }, (req) =>
      servico.atualizarContato(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/externos/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await servico.excluirContato(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
  };
}
