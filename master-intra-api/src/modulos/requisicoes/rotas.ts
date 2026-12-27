import {
  abrirRequisicaoEntradaSchema,
  AcaoPermissao,
  areaFluxoSchema,
  caixasRequisicaoSchema,
  catalogoFluxosSchema,
  criarDelegacaoEntradaSchema,
  definicaoFluxoEntradaSchema,
  delegacaoSchema,
  editarRequisicaoEntradaSchema,
  etiquetaRequisicaoSchema,
  etiquetarRequisicaoEntradaSchema,
  exportarFluxoQuerySchema,
  fluxoAberturaSchema,
  fluxoGestaoSchema,
  idSchema,
  indicadoresFluxoSchema,
  indicadoresRequisicoesSchema,
  linhaRelatorioFluxoSchema,
  listarRequisicoesQuerySchema,
  meuFluxoSchema,
  ModuloCodigo,
  periodoFluxoQuerySchema,
  produtividadeFluxoSchema,
  relatorioFluxoQuerySchema,
  requisicaoDetalheSchema,
  requisicaoResumoSchema,
  respostaPaginadaSchema,
  salvarAreaFluxoEntradaSchema,
  salvarEtiquetaRequisicaoEntradaSchema,
  salvarFluxoEntradaSchema,
  simulacaoFluxoSchema,
  simularFluxoEntradaSchema,
  tramitarRequisicaoEntradaSchema,
  versaoFluxoResumoSchema,
  versaoFluxoSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { atorDa, metadadosDa, type Guardas } from '../../compartilhado/http/guardas.js';
import { enviarArquivo } from '../comum/enviarArquivo.js';
import type { ServicoConsultasRequisicoes } from './consultas.js';
import type { ServicoFluxos } from './fluxos/servico.js';
import type { ServicoRelatoriosFluxo } from './relatorios.js';
import type { ServicoRequisicoes } from './servico.js';

const tags = ['requisicoes'];
const paramId = z.object({ id: idSchema });
const paramAnexo = z.object({ id: idSchema, anexo_id: idSchema });
const paramVersao = z.object({ id: idSchema, versao_id: idSchema });

export interface DependenciasRotasRequisicoes {
  requisicoes: ServicoRequisicoes;
  consultas: ServicoConsultasRequisicoes;
  fluxos: ServicoFluxos;
  relatorios: ServicoRelatoriosFluxo;
  guardas: Guardas;
  pepper: string;
}

export function criarRotasRequisicoes(deps: DependenciasRotasRequisicoes): FastifyPluginAsyncZod {
  return async (app) => {
    const { requisicoes, consultas, fluxos, relatorios, guardas, pepper } = deps;
    // Quem participa precisa só de CRIAR; o acesso a cada requisição ou fluxo é decidido no serviço.
    const preHandler = guardas.exigirPermissao(ModuloCodigo.REQ, AcaoPermissao.CRIAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.REQ, AcaoPermissao.GERENCIAR);
    const detalhe = { 200: requisicaoDetalheSchema };

    // ------------------------------------------------------------- abertura e tramitação
    app.get('/catalogo', { preHandler, schema: { tags, response: { 200: catalogoFluxosSchema } } }, (req) => fluxos.catalogo(atorDa(req)));
    app.get('/fluxos/:id', { preHandler, schema: { tags, params: paramId, response: { 200: fluxoAberturaSchema } } }, (req) => fluxos.abertura(atorDa(req), req.params.id));
    app.get('/', { preHandler, schema: { tags, querystring: listarRequisicoesQuerySchema, response: { 200: respostaPaginadaSchema(requisicaoResumoSchema) } } }, (req) =>
      consultas.listar(atorDa(req), req.query),
    );
    app.post('/', { preHandler, schema: { tags, body: abrirRequisicaoEntradaSchema, response: { 201: requisicaoDetalheSchema } } }, async (req, res) =>
      res.status(201).send(await requisicoes.abrir(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/:id', { preHandler, schema: { tags, params: paramId, response: detalhe } }, (req) => requisicoes.detalhar(atorDa(req), req.params.id));
    app.put('/:id', { preHandler, schema: { tags, params: paramId, body: editarRequisicaoEntradaSchema, response: detalhe } }, (req) =>
      requisicoes.editar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/:id/tramites', { preHandler, schema: { tags, params: paramId, body: tramitarRequisicaoEntradaSchema, response: detalhe } }, (req) =>
      requisicoes.tramitar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.get('/:id/anexos/:anexo_id', { preHandler, schema: { tags, params: paramAnexo } }, async (req, res) =>
      enviarArquivo(res, await requisicoes.baixarAnexo(atorDa(req), req.params.id, req.params.anexo_id)),
    );
    app.put('/:id/etiquetas', { preHandler, schema: { tags, params: paramId, body: etiquetarRequisicaoEntradaSchema, response: { 200: z.array(etiquetaRequisicaoSchema) } } }, (req) =>
      consultas.etiquetar(atorDa(req), req.params.id, req.body.etiqueta_ids),
    );

    // ------------------------------------------------------------- caixas e organização pessoal
    app.get('/caixas', { preHandler, schema: { tags, response: { 200: caixasRequisicaoSchema } } }, (req) => consultas.caixas(atorDa(req)));
    app.get('/meus-fluxos', { preHandler, schema: { tags, response: { 200: z.array(meuFluxoSchema) } } }, (req) => consultas.meusFluxos(atorDa(req)));
    app.get('/indicadores', { preHandler, schema: { tags, response: { 200: indicadoresRequisicoesSchema } } }, (req) => consultas.indicadores(atorDa(req)));

    app.get('/etiquetas', { preHandler, schema: { tags, response: { 200: z.array(etiquetaRequisicaoSchema) } } }, (req) => consultas.listarEtiquetas(atorDa(req)));
    app.post('/etiquetas', { preHandler, schema: { tags, body: salvarEtiquetaRequisicaoEntradaSchema, response: { 201: etiquetaRequisicaoSchema } } }, async (req, res) =>
      res.status(201).send(await consultas.salvarEtiqueta(atorDa(req), null, req.body)),
    );
    app.put('/etiquetas/:id', { preHandler, schema: { tags, params: paramId, body: salvarEtiquetaRequisicaoEntradaSchema, response: { 200: etiquetaRequisicaoSchema } } }, (req) =>
      consultas.salvarEtiqueta(atorDa(req), req.params.id, req.body),
    );
    app.delete('/etiquetas/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await consultas.excluirEtiqueta(atorDa(req), req.params.id);
      return res.status(204).send();
    });

    app.get('/delegacoes', { preHandler, schema: { tags, response: { 200: z.array(delegacaoSchema) } } }, (req) => consultas.listarDelegacoes(atorDa(req)));
    app.post('/delegacoes', { preHandler, schema: { tags, body: criarDelegacaoEntradaSchema, response: { 201: delegacaoSchema } } }, async (req, res) =>
      res.status(201).send(await consultas.delegar(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.delete('/delegacoes/:id', { preHandler, schema: { tags, params: paramId } }, async (req, res) => {
      await consultas.revogarDelegacao(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    // ------------------------------------------------------------- relatórios do fluxo (gestor do fluxo ou do módulo)
    app.get('/fluxos/:id/relatorio', { preHandler, schema: { tags, params: paramId, querystring: relatorioFluxoQuerySchema, response: { 200: respostaPaginadaSchema(linhaRelatorioFluxoSchema) } } }, (req) =>
      relatorios.relatorio(atorDa(req), req.params.id, req.query),
    );
    app.get('/fluxos/:id/indicadores', { preHandler, schema: { tags, params: paramId, querystring: periodoFluxoQuerySchema, response: { 200: indicadoresFluxoSchema } } }, (req) =>
      relatorios.indicadores(atorDa(req), req.params.id, req.query),
    );
    app.get('/fluxos/:id/produtividade', { preHandler, schema: { tags, params: paramId, querystring: periodoFluxoQuerySchema, response: { 200: produtividadeFluxoSchema } } }, (req) =>
      relatorios.produtividade(atorDa(req), req.params.id, req.query),
    );
    app.get('/fluxos/:id/exportar', { preHandler, schema: { tags, params: paramId, querystring: exportarFluxoQuerySchema } }, async (req, res) => {
      const arquivo = await relatorios.exportar(atorDa(req), req.params.id, req.query, metadadosDa(req, pepper));
      return res
        .header('Content-Type', arquivo.tipoMime)
        .header('Content-Disposition', `attachment; filename="requisicoes-fluxo.${arquivo.extensao}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .header('Cache-Control', 'private, no-store')
        .send(arquivo.conteudo);
    });

    // ------------------------------------------------------------- construtor de fluxos
    app.get('/gestao/areas', { preHandler, schema: { tags, response: { 200: z.array(areaFluxoSchema) } } }, (req) => fluxos.listarAreas(atorDa(req)));
    app.post('/gestao/areas', { preHandler: gerenciar, schema: { tags, body: salvarAreaFluxoEntradaSchema, response: { 201: areaFluxoSchema } } }, async (req, res) =>
      res.status(201).send(await fluxos.salvarArea(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.put('/gestao/areas/:id', { preHandler: gerenciar, schema: { tags, params: paramId, body: salvarAreaFluxoEntradaSchema, response: { 200: areaFluxoSchema } } }, (req) =>
      fluxos.salvarArea(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/gestao/areas/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await fluxos.excluirArea(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    app.get('/gestao/fluxos', { preHandler, schema: { tags, response: { 200: z.array(fluxoGestaoSchema) } } }, (req) => fluxos.listar(atorDa(req)));
    app.post('/gestao/fluxos', { preHandler: gerenciar, schema: { tags, body: salvarFluxoEntradaSchema, response: { 201: fluxoGestaoSchema } } }, async (req, res) =>
      res.status(201).send(await fluxos.salvar(atorDa(req), null, req.body, metadadosDa(req, pepper))),
    );
    app.get('/gestao/fluxos/:id', { preHandler, schema: { tags, params: paramId, response: { 200: fluxoGestaoSchema } } }, (req) => fluxos.detalhar(atorDa(req), req.params.id));
    app.put('/gestao/fluxos/:id', { preHandler, schema: { tags, params: paramId, body: salvarFluxoEntradaSchema, response: { 200: fluxoGestaoSchema } } }, (req) =>
      fluxos.salvar(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/gestao/fluxos/:id', { preHandler: gerenciar, schema: { tags, params: paramId } }, async (req, res) => {
      await fluxos.excluir(atorDa(req), req.params.id, metadadosDa(req, pepper));
      return res.status(204).send();
    });
    app.get('/gestao/fluxos/:id/versoes', { preHandler, schema: { tags, params: paramId, response: { 200: z.array(versaoFluxoResumoSchema) } } }, (req) =>
      fluxos.listarVersoes(atorDa(req), req.params.id),
    );
    app.get('/gestao/fluxos/:id/versoes/:versao_id', { preHandler, schema: { tags, params: paramVersao, response: { 200: versaoFluxoSchema } } }, (req) =>
      fluxos.detalharVersao(atorDa(req), req.params.id, req.params.versao_id),
    );
    app.put('/gestao/fluxos/:id/rascunho', { preHandler, schema: { tags, params: paramId, body: definicaoFluxoEntradaSchema, response: { 200: versaoFluxoSchema } } }, (req) =>
      fluxos.salvarRascunho(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post('/gestao/fluxos/:id/publicar', { preHandler, schema: { tags, params: paramId, response: { 200: versaoFluxoSchema } } }, (req) =>
      fluxos.publicar(atorDa(req), req.params.id, metadadosDa(req, pepper)),
    );
    app.post('/gestao/fluxos/:id/simular', { preHandler, schema: { tags, params: paramId, body: simularFluxoEntradaSchema, response: { 200: simulacaoFluxoSchema } } }, (req) =>
      fluxos.simular(atorDa(req), req.params.id, req.body),
    );
  };
}
