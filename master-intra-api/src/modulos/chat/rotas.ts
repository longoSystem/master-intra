import {
  AcaoPermissao,
  atualizarGrupoEntradaSchema,
  atualizarPresencaEntradaSchema,
  auditoriaConversaEntradaSchema,
  auditoriaConversaRespostaSchema,
  buscarMensagensQuerySchema,
  confirmarLeituraEntradaSchema,
  conversaResumoSchema,
  criarConversaEntradaSchema,
  criarReuniaoOnlineEntradaSchema,
  enviarMensagemEntradaSchema,
  gerenciarParticipanteEntradaSchema,
  idSchema,
  listarMensagensQuerySchema,
  mensagemChatSchema,
  ModuloCodigo,
  paginacaoEntradaSchema,
  presencaUsuarioSchema,
  respostaPaginadaSchema,
  reuniaoOnlineSchema,
} from '@master-intra/contratos';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ErroNaoAutenticado, ErroProibido } from '../../compartilhado/erros/index.js';
import { atorDa, metadadosDa, type AutenticadorRequisicao, type Guardas, type VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ServicoChat } from './servico.js';

export interface DependenciasRotasChat {
  servico: ServicoChat;
  guardas: Guardas;
  autenticador: AutenticadorRequisicao;
  verificador: VerificadorModulo;
  pepper: string;
}

const paramId = z.object({ id: idSchema });
const paramMensagem = z.object({ id: idSchema, mensagemId: idSchema });
const paramParticipante = z.object({ id: idSchema, usuarioId: idSchema });
const wsQuerySchema = z.object({ token: z.string().min(10).optional() });

/** /api/v1/chat — conversas, mensagens, presença, auditoria restrita, WebSocket e reuniões online. */
export function criarRotasChat(deps: DependenciasRotasChat): FastifyPluginAsyncZod {
  return async (app) => {
    const { servico, guardas, autenticador, verificador, pepper } = deps;
    const ver = guardas.exigirPermissao(ModuloCodigo.CHT, AcaoPermissao.VISUALIZAR);
    const criar = guardas.exigirPermissao(ModuloCodigo.CHT, AcaoPermissao.CRIAR);
    const gerenciar = guardas.exigirPermissao(ModuloCodigo.CHT, AcaoPermissao.GERENCIAR);
    const tags = ['chat'];

    // WebSocket em tempo real autenticado pelo access token (header Bearer ou ?token=)
    app.get(
      '/ws',
      {
        websocket: true,
        preHandler: async (req) => {
          const authHeader = req.headers.authorization;
          const bearer = typeof authHeader === 'string' ? /^Bearer ([A-Za-z0-9._-]+)$/.exec(authHeader)?.[1] : undefined;
          const query = wsQuerySchema.safeParse(req.query);
          const token = bearer ?? (query.success ? query.data.token : undefined);
          if (!token) throw new ErroNaoAutenticado();
          const ator = await autenticador.autenticar(token);
          if (ator.exigeTrocaSenha) throw new ErroProibido('Altere sua senha para continuar.');
          if (!verificador.podeNoModulo(ator, ModuloCodigo.CHT, AcaoPermissao.VISUALIZAR)) {
            throw new ErroProibido();
          }
          req.usuarioAutenticado = ator;
        },
        schema: { tags, querystring: wsQuerySchema },
      },
      (socket, req) => {
        const ator = atorDa(req);
        const desconectar = servico.registrarConexaoSocket(ator, socket);
        socket.on('close', () => desconectar());
      },
    );

    app.get('/conversas', { preHandler: ver, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(conversaResumoSchema) } } }, (req) =>
      servico.listarConversas(atorDa(req), req.query),
    );
    app.post('/conversas', { preHandler: criar, schema: { tags, body: criarConversaEntradaSchema, response: { 201: conversaResumoSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarConversa(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
    app.get('/conversas/:id', { preHandler: ver, schema: { tags, params: paramId, response: { 200: conversaResumoSchema } } }, (req) =>
      servico.detalharConversa(atorDa(req), req.params.id),
    );
    app.put('/conversas/:id', { preHandler: criar, schema: { tags, params: paramId, body: atualizarGrupoEntradaSchema, response: { 200: conversaResumoSchema } } }, (req) =>
      servico.atualizarGrupo(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.post(
      '/conversas/:id/participantes',
      { preHandler: criar, schema: { tags, params: paramId, body: gerenciarParticipanteEntradaSchema, response: { 200: conversaResumoSchema } } },
      (req) => servico.adicionarParticipante(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.patch(
      '/conversas/:id/participantes/admin',
      { preHandler: criar, schema: { tags, params: paramId, body: gerenciarParticipanteEntradaSchema, response: { 200: conversaResumoSchema } } },
      (req) => servico.alterarAdminParticipante(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );
    app.delete('/conversas/:id/participantes/:usuarioId', { preHandler: ver, schema: { tags, params: paramParticipante } }, async (req, res) => {
      await servico.removerOuSairParticipante(atorDa(req), req.params.id, req.params.usuarioId, metadadosDa(req, pepper));
      return res.status(204).send();
    });

    app.get(
      '/conversas/:id/mensagens',
      { preHandler: ver, schema: { tags, params: paramId, querystring: listarMensagensQuerySchema, response: { 200: respostaPaginadaSchema(mensagemChatSchema) } } },
      (req) => servico.listarMensagens(atorDa(req), req.params.id, req.query),
    );
    app.post(
      '/conversas/:id/mensagens',
      { preHandler: criar, schema: { tags, params: paramId, body: enviarMensagemEntradaSchema, response: { 201: mensagemChatSchema } } },
      async (req, res) => res.status(201).send(await servico.enviarMensagem(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper))),
    );
    app.delete(
      '/conversas/:id/mensagens/:mensagemId',
      { preHandler: ver, schema: { tags, params: paramMensagem, response: { 200: mensagemChatSchema } } },
      (req) => servico.apagarMensagem(atorDa(req), req.params.id, req.params.mensagemId, metadadosDa(req, pepper)),
    );
    app.post('/conversas/:id/mensagens/:mensagemId/entregue', { preHandler: ver, schema: { tags, params: paramMensagem } }, async (req, res) => {
      await servico.confirmarEntrega(atorDa(req), req.params.id, req.params.mensagemId);
      return res.status(204).send();
    });
    app.post(
      '/conversas/:id/leitura',
      { preHandler: ver, schema: { tags, params: paramId, body: confirmarLeituraEntradaSchema, response: { 200: z.object({ atualizadas: z.number().int() }) } } },
      (req) => servico.confirmarLeitura(atorDa(req), req.params.id, req.body),
    );
    app.get('/mensagens/busca', { preHandler: ver, schema: { tags, querystring: buscarMensagensQuerySchema, response: { 200: respostaPaginadaSchema(mensagemChatSchema) } } }, (req) =>
      servico.buscarMensagens(atorDa(req), req.query),
    );
    app.put('/presenca', { preHandler: ver, schema: { tags, body: atualizarPresencaEntradaSchema, response: { 200: presencaUsuarioSchema } } }, (req) =>
      servico.atualizarPresenca(atorDa(req), req.body),
    );
    app.post(
      '/conversas/:id/auditoria',
      { preHandler: gerenciar, schema: { tags, params: paramId, body: auditoriaConversaEntradaSchema, response: { 200: auditoriaConversaRespostaSchema } } },
      (req) => servico.auditarConversa(atorDa(req), req.params.id, req.body, metadadosDa(req, pepper)),
    );

    // Reuniões online
    app.get('/reunioes', { preHandler: ver, schema: { tags, querystring: paginacaoEntradaSchema, response: { 200: respostaPaginadaSchema(reuniaoOnlineSchema) } } }, (req) =>
      servico.listarReunioes(atorDa(req), req.query),
    );
    app.post('/reunioes', { preHandler: criar, schema: { tags, body: criarReuniaoOnlineEntradaSchema, response: { 201: reuniaoOnlineSchema } } }, async (req, res) =>
      res.status(201).send(await servico.criarReuniao(atorDa(req), req.body, metadadosDa(req, pepper))),
    );
  };
}
