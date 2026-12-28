import {
  conversaResumoSchema,
  mensagemChatSchema,
  presencaUsuarioSchema,
  respostaPaginadaSchema,
  reuniaoOnlineSchema,
  type AtualizarGrupoEntrada,
  type AtualizarPresencaEntrada,
  type ConfirmarLeituraEntrada,
  type ConversaResumoDto,
  type CriarConversaEntrada,
  type CriarReuniaoOnlineEntrada,
  type EnviarMensagemEntrada,
  type GerenciarParticipanteEntrada,
  type MensagemChatDto,
  type PaginacaoMeta,
  type PresencaUsuarioDto,
  type ReuniaoOnlineDto,
} from '@master-intra/contratos';
import { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';
import { obterToken } from '@/servicos/sessaoToken';
import { configuracao } from '@/utils/configuracao';

const respostaLeituraSchema = z.object({ atualizadas: z.number().int() });

export async function listarConversas(pagina = 1, porPagina = 30): Promise<{ itens: ConversaResumoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/chat/conversas', { params: { pagina, por_pagina: porPagina } });
  return respostaPaginadaSchema(conversaResumoSchema).parse(data);
}

export async function criarConversa(entrada: CriarConversaEntrada): Promise<ConversaResumoDto> {
  const { data } = await clienteHttp.post<unknown>('/chat/conversas', entrada);
  return conversaResumoSchema.parse(data);
}

export async function detalharConversa(id: number): Promise<ConversaResumoDto> {
  const { data } = await clienteHttp.get<unknown>(`/chat/conversas/${id}`);
  return conversaResumoSchema.parse(data);
}

export async function atualizarGrupo(id: number, entrada: AtualizarGrupoEntrada): Promise<ConversaResumoDto> {
  const { data } = await clienteHttp.put<unknown>(`/chat/conversas/${id}`, entrada);
  return conversaResumoSchema.parse(data);
}

export async function adicionarParticipante(id: number, entrada: GerenciarParticipanteEntrada): Promise<ConversaResumoDto> {
  const { data } = await clienteHttp.post<unknown>(`/chat/conversas/${id}/participantes`, entrada);
  return conversaResumoSchema.parse(data);
}

export async function alterarAdminParticipante(id: number, entrada: GerenciarParticipanteEntrada): Promise<ConversaResumoDto> {
  const { data } = await clienteHttp.patch<unknown>(`/chat/conversas/${id}/participantes/admin`, entrada);
  return conversaResumoSchema.parse(data);
}

export async function removerOuSairParticipante(conversaId: number, usuarioId: number): Promise<void> {
  await clienteHttp.delete(`/chat/conversas/${conversaId}/participantes/${usuarioId}`);
}

export async function listarMensagens(
  conversaId: number,
  opcoes: { pagina?: number; porPagina?: number; aposId?: number } = {},
): Promise<{ itens: MensagemChatDto[]; paginacao: PaginacaoMeta }> {
  const params: Record<string, number> = {
    pagina: opcoes.pagina ?? 1,
    por_pagina: opcoes.porPagina ?? 50,
  };
  if (opcoes.aposId !== undefined) params['apos_id'] = opcoes.aposId;
  const { data } = await clienteHttp.get<unknown>(`/chat/conversas/${conversaId}/mensagens`, { params });
  return respostaPaginadaSchema(mensagemChatSchema).parse(data);
}

export async function enviarMensagem(conversaId: number, entrada: EnviarMensagemEntrada): Promise<MensagemChatDto> {
  const { data } = await clienteHttp.post<unknown>(`/chat/conversas/${conversaId}/mensagens`, entrada);
  return mensagemChatSchema.parse(data);
}

export async function apagarMensagem(conversaId: number, mensagemId: number): Promise<MensagemChatDto> {
  const { data } = await clienteHttp.delete<unknown>(`/chat/conversas/${conversaId}/mensagens/${mensagemId}`);
  return mensagemChatSchema.parse(data);
}

export async function confirmarEntrega(conversaId: number, mensagemId: number): Promise<void> {
  await clienteHttp.post(`/chat/conversas/${conversaId}/mensagens/${mensagemId}/entregue`);
}

export async function confirmarLeitura(conversaId: number, entrada: ConfirmarLeituraEntrada): Promise<number> {
  const { data } = await clienteHttp.post<unknown>(`/chat/conversas/${conversaId}/leitura`, entrada);
  return respostaLeituraSchema.parse(data).atualizadas;
}

export async function buscarMensagens(
  termo: string,
  conversaId?: number,
  pagina = 1,
): Promise<{ itens: MensagemChatDto[]; paginacao: PaginacaoMeta }> {
  const params: Record<string, string | number> = { termo, pagina, por_pagina: 20 };
  if (conversaId !== undefined) params['conversa_id'] = conversaId;
  const { data } = await clienteHttp.get<unknown>('/chat/mensagens/busca', { params });
  return respostaPaginadaSchema(mensagemChatSchema).parse(data);
}

export async function atualizarPresenca(entrada: AtualizarPresencaEntrada): Promise<PresencaUsuarioDto> {
  const { data } = await clienteHttp.put<unknown>('/chat/presenca', entrada);
  return presencaUsuarioSchema.parse(data);
}

export async function listarReunioes(pagina = 1): Promise<{ itens: ReuniaoOnlineDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/chat/reunioes', { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(reuniaoOnlineSchema).parse(data);
}

export async function criarReuniao(entrada: CriarReuniaoOnlineEntrada): Promise<ReuniaoOnlineDto> {
  const { data } = await clienteHttp.post<unknown>('/chat/reunioes', entrada);
  return reuniaoOnlineSchema.parse(data);
}

/** Constrói URL WebSocket autenticada pelo access token em memória (RF-CHT-01/04). */
export function urlWebSocketChat(): string | null {
  const token = obterToken();
  if (!token || typeof window === 'undefined') return null;
  const base = configuracao.apiBaseUrl.startsWith('http')
    ? configuracao.apiBaseUrl
    : `${window.location.origin}${configuracao.apiBaseUrl}`;
  const wsBase = base.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
  return `${wsBase}/chat/ws?token=${encodeURIComponent(token)}`;
}
