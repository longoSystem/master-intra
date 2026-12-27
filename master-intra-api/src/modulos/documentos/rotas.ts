import {
  AcaoPermissao,
  assinarDocumentoEntradaSchema,
  assinaturaSchema,
  atualizarDocumentoEntradaSchema,
  codigoVerificacaoSchema,
  conteudoDocumentoSchema,
  criarDocumentoEntradaSchema,
  documentoDetalheSchema,
  documentoSchema,
  exportarAssinaturasQuerySchema,
  idSchema,
  linhaAssinaturaSchema,
  listarDocumentosQuerySchema,
  listarMeusDocumentosQuerySchema,
  meuDocumentoSchema,
  ModuloCodigo,
  relatorioAssinaturasQuerySchema,
  respostaPaginadaSchema,
  versaoDocumentoEntradaSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoDocumentos } from './servico.js';

const tags = ['documentos'];
const params = z.object({ id: idSchema });
const paramCodigo = z.object({ codigo: codigoVerificacaoSchema });

export function criarRotasDocumentos(deps: { servico: ServicoDocumentos; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, pepper } = deps;
    const colaborador = guardas.exigirPermissao(ModuloCodigo.DOC, AcaoPermissao.PROPRIOS);
    const acompanhar = guardas.exigirPermissao(ModuloCodigo.DOC, AcaoPermissao.VISUALIZAR);
    const gerir = guardas.exigirPermissao(ModuloCodigo.DOC, AcaoPermissao.GERENCIAR);
    const detalhe = { 200: documentoDetalheSchema };

    // Colaborador
    app.get('/meus', { preHandler: colaborador, schema: { tags, querystring: listarMeusDocumentosQuerySchema, response: { 200: respostaPaginadaSchema(meuDocumentoSchema) } } }, (req) =>
      servico.meus(atorDa(req), req.query),
    );
    app.get('/comprovantes/:codigo', { preHandler: colaborador, schema: { tags, params: paramCodigo, response: { 200: assinaturaSchema } } }, (req) => servico.verificar(atorDa(req), req.params.codigo));
    app.get('/comprovantes/:codigo/arquivo', { preHandler: colaborador, schema: { tags, params: paramCodigo } }, async (req, res) =>
      enviarArquivo(res, await servico.comprovante(atorDa(req), req.params.codigo)),
    );
    app.get('/:id/conteudo', { preHandler: colaborador, schema: { tags, params, response: { 200: conteudoDocumentoSchema } } }, (req) => servico.abrir(atorDa(req), req.params.id));
    app.get('/:id/arquivo', { preHandler: colaborador, schema: { tags, params } }, async (req, res) => enviarArquivo(res, await servico.arquivo(atorDa(req), req.params.id)));
    app.post('/:id/assinar', { preHandler: colaborador, schema: { tags, params, body: assinarDocumentoEntradaSchema, response: { 201: assinaturaSchema } } }, async (req, res) =>
      res.status(201).send(await servico.assinar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );

    // Acompanhamento (RF-DOC-06)
    app.get('/:id/assinaturas', { preHandler: acompanhar, schema: { tags, params, querystring: relatorioAssinaturasQuerySchema, response: { 200: respostaPaginadaSchema(linhaAssinaturaSchema) } } }, (req) =>
      servico.relatorio(atorDa(req), req.params.id, req.query),
    );
    app.get('/:id/assinaturas/exportar', { preHandler: acompanhar, schema: { tags, params, querystring: exportarAssinaturasQuerySchema } }, async (req, res) => {
      const arquivo = await servico.exportar(atorDa(req), req.params.id, req.query, metadadosDa(req, pepper));
      return enviarArquivo(res, { nome: `assinaturas.${arquivo.extensao}`, tipoMime: arquivo.tipoMime, conteudo: arquivo.conteudo });
    });

    // Gestão
    app.get('/', { preHandler: gerir, schema: { tags, querystring: listarDocumentosQuerySchema, response: { 200: respostaPaginadaSchema(documentoSchema) } } }, (req) => servico.listar(atorDa(req), req.query));
    app.post('/', { preHandler: gerir, schema: { tags, body: criarDocumentoEntradaSchema, response: { 201: documentoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler: gerir, schema: { tags, params, response: detalhe } }, (req) => servico.obter(atorDa(req), req.params.id));
    app.get('/:id/gestao/arquivo', { preHandler: gerir, schema: { tags, params } }, async (req, res) => enviarArquivo(res, await servico.arquivoGestao(atorDa(req), req.params.id)));
    app.put('/:id', { preHandler: gerir, schema: { tags, params, body: atualizarDocumentoEntradaSchema, response: detalhe } }, (req) =>
      servico.atualizar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/publicar', { preHandler: gerir, schema: { tags, params, response: detalhe } }, (req) => servico.publicar(atorDa(req), req.params.id, metadadosDa(req, pepper)));
    app.post('/:id/versoes', { preHandler: gerir, schema: { tags, params, body: versaoDocumentoEntradaSchema, response: { 201: documentoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await servico.novaVersao(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.post('/:id/arquivar', { preHandler: gerir, schema: { tags, params, response: detalhe } }, (req) => servico.arquivar(atorDa(req), req.params.id, metadadosDa(req, pepper)));
    app.delete('/:id', { preHandler: gerir, schema: { tags, params } }, async (req, res) => {
      await servico.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
  };
}
