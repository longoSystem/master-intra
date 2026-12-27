import {
  AcaoPermissao,
  areaConhecimentoSchema,
  assuntoConhecimentoSchema,
  comparacaoVersoesSchema,
  compararVersoesQuerySchema,
  configuracaoConhecimentoSchema,
  decidirConhecimentoEntradaSchema,
  idSchema,
  inicioConhecimentoSchema,
  itemConhecimentoDetalheSchema,
  itemConhecimentoResumoSchema,
  listarConhecimentoQuerySchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  parametroVersaoSchema,
  pendenciaSchema,
  pontuacaoConhecimentoSchema,
  responderConhecimentoEntradaSchema,
  respostaConhecimentoSchema,
  respostaPaginadaSchema,
  revisarConhecimentoEntradaSchema,
  salvarAreaConhecimentoEntradaSchema,
  salvarAssuntoConhecimentoEntradaSchema,
  salvarItemConhecimentoEntradaSchema,
  sugestoesConhecimentoQuerySchema,
  sugestoesConhecimentoSchema,
  versaoConhecimentoDetalheSchema,
  versaoConhecimentoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoConhecimento } from './servico.js';
import type { ServicoAreas } from './servicoAreas.js';

const tags = ['conhecimento'];
const paramId = z.object({ id: idSchema });
const paramArquivo = z.object({ id: idSchema, anexo_id: idSchema });
const paramResposta = z.object({ id: idSchema, resposta_id: idSchema });

export function criarRotasConhecimento(deps: { conhecimento: ServicoConhecimento; areas: ServicoAreas; guardas: Guardas; pepper: string }): FastifyPluginAsyncZod {
  return async (app) => {
    const { conhecimento, areas, guardas, pepper } = deps;
    // Edição é decidida por registro no serviço (autor ou gestor).
    const preHandler = guardas.exigirPermissao(ModuloCodigo.BAS, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.BAS, AcaoPermissao.CRIAR);
    const aprovar = guardas.exigirPermissao(ModuloCodigo.BAS, AcaoPermissao.APROVAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.BAS, AcaoPermissao.GERENCIAR);
    const detalhe = { 200: itemConhecimentoDetalheSchema };

    // ------------------------------------------------------------- catálogos e configuração
    app.get('/assuntos', { preHandler, schema: { tags, response: { 200: z.array(assuntoConhecimentoSchema) } } }, (req) => conhecimento.assuntos(atorDa(req)));
    app.post('/assuntos', { preHandler: gerenciar, schema: { tags, body: salvarAssuntoConhecimentoEntradaSchema, response: { 201: assuntoConhecimentoSchema } } }, async (req, res) =>
      res.status(201).send(await conhecimento.salvarAssunto(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.put('/assuntos/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarAssuntoConhecimentoEntradaSchema, response: { 200: assuntoConhecimentoSchema } } }, (req) =>
      conhecimento.salvarAssunto(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/assuntos/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await conhecimento.excluirAssunto(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/areas', { preHandler, schema: { tags, response: { 200: z.array(areaConhecimentoSchema) } } }, (req) => areas.listar(atorDa(req)));
    app.post('/areas', { preHandler: gerenciar, schema: { tags, body: salvarAreaConhecimentoEntradaSchema, response: { 201: areaConhecimentoSchema } } }, async (req, res) =>
      res.status(201).send(await areas.salvar(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.put('/areas/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarAreaConhecimentoEntradaSchema, response: { 200: areaConhecimentoSchema } } }, (req) =>
      areas.salvar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/areas/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await areas.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/configuracao', { preHandler, schema: { tags, response: { 200: configuracaoConhecimentoSchema } } }, (req) => conhecimento.configuracao(atorDa(req)));
    app.put('/configuracao', { preHandler: gerenciar, schema: { tags, body: configuracaoConhecimentoSchema, response: { 200: configuracaoConhecimentoSchema } } }, (req) =>
      conhecimento.salvarConfiguracao(atorDa(req), req.body, metadadosDa(req, pepper)),
    );

    // ------------------------------------------------------------- consulta
    app.get('/inicio', { preHandler, schema: { tags, response: { 200: inicioConhecimentoSchema } } }, (req) => conhecimento.inicio(atorDa(req)));
    app.get('/sugestoes', { preHandler, schema: { tags, querystring: sugestoesConhecimentoQuerySchema, response: { 200: sugestoesConhecimentoSchema } } }, (req) =>
      conhecimento.sugerir(atorDa(req), req.query.termo),
    );
    app.get('/pendencias', { preHandler, schema: { tags, response: { 200: z.array(pendenciaSchema) } } }, (req) => conhecimento.pendencias(atorDa(req)));
    app.get('/pontuacao', { preHandler, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(pontuacaoConhecimentoSchema) } } }, (req) =>
      conhecimento.ranking(atorDa(req), req.query),
    );
    app.get('/', { preHandler, schema: { tags, querystring: listarConhecimentoQuerySchema, response: { 200: respostaPaginadaSchema(itemConhecimentoResumoSchema) } } }, (req) =>
      conhecimento.listar(atorDa(req), req.query),
    );

    // ------------------------------------------------------------- itens
    app.post('/', { preHandler: criar, schema: { tags, body: salvarItemConhecimentoEntradaSchema, response: { 201: itemConhecimentoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await conhecimento.criar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler, schema: { tags, params: paramId, response: detalhe } }, (req) => conhecimento.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler, schema: { tags, params: paramId, body: salvarItemConhecimentoEntradaSchema, response: detalhe } }, (req) =>
      conhecimento.editar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await conhecimento.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/:id/capa', { preHandler, schema: { tags, params: paramId } }, async (req, res) => enviarArquivo(res, await conhecimento.capa(atorDa(req), req.params.id)));
    app.get('/:id/anexos/:anexo_id', { preHandler, schema: { tags, params: paramArquivo } }, async (req, res) =>
      enviarArquivo(res, await conhecimento.arquivo(atorDa(req), req.params.id, req.params.anexo_id)),
    );
    app.post('/:id/decisao', { preHandler: aprovar, schema: { tags, params: paramId, body: decidirConhecimentoEntradaSchema, response: detalhe } }, (req) =>
      conhecimento.decidir(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/revisao', { preHandler, schema: { tags, params: paramId, body: revisarConhecimentoEntradaSchema, response: detalhe } }, (req) =>
      conhecimento.revisar(atorDa(req), req.params.id, req.body.vence_em, metadadosDa(req, pepper)),
    );
    for (const [caminho, arquivar] of [['/:id/arquivar', true], ['/:id/desarquivar', false]] as const) {
      app.post(caminho, { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
        await conhecimento.arquivar(atorDa(req), req.params.id, arquivar, metadadosDa(req, pepper));
        return res.status(204).send();
      });
    }

    // ------------------------------------------------------------- versões
    app.get('/:id/versoes', { preHandler, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(versaoConhecimentoSchema) } } }, (req) =>
      conhecimento.versoes(atorDa(req), req.params.id, req.query),
    );
    app.get('/:id/versoes/comparacao', { preHandler, schema: { tags, params: paramId, querystring: compararVersoesQuerySchema, response: { 200: comparacaoVersoesSchema } } }, (req) =>
      conhecimento.compararVersoes(atorDa(req), req.params.id, req.query.de, req.query.ate),
    );
    app.get('/:id/versoes/:numero', { preHandler, schema: { tags, params: parametroVersaoSchema, response: { 200: versaoConhecimentoDetalheSchema } } }, (req) =>
      conhecimento.versao(atorDa(req), req.params.id, req.params.numero),
    );

    // ------------------------------------------------------------- respostas
    app.get('/:id/respostas', { preHandler, schema: { tags, params: paramId, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(respostaConhecimentoSchema) } } }, (req) =>
      conhecimento.respostas(atorDa(req), req.params.id, req.query),
    );
    app.post('/:id/respostas', { preHandler: criar, schema: { tags, params: paramId, body: responderConhecimentoEntradaSchema, response: { 201: respostaConhecimentoSchema } } }, async (req, res) =>
      res.status(201).send(await conhecimento.responder(atorDa(req), req.params.id, req.body.corpo_html, metadadosDa(req, pepper))),
    );
    app.post('/:id/respostas/:resposta_id/melhor', { preHandler, schema: { tags, params: paramResposta, response: { 200: respostaConhecimentoSchema } } }, (req) =>
      conhecimento.marcarMelhor(atorDa(req), req.params.id, req.params.resposta_id, metadadosDa(req, pepper)),
    );
    app.delete('/:id/respostas/:resposta_id', { preHandler, schema: { tags, params: paramResposta } }, async (req, res) => {
      await conhecimento.excluirResposta(atorDa(req), req.params.id, req.params.resposta_id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
  };
}
