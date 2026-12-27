import {
  chamadaApiSchema,
  credencialApiSchema,
  credencialComSegredoSchema,
  entregaWebhookSchema,
  respostaPaginadaSchema,
  webhookComSegredoSchema,
  webhookSchema,
  type ChamadaApiDto,
  type CredencialApiDto,
  type CredencialComSegredoDto,
  type CriarCredencialEntrada,
  type EntregaWebhookDto,
  type ListarChamadasQuery,
  type ListarEntregasQuery,
  type RenovarCredencialEntrada,
  type SalvarWebhookEntrada,
  type WebhookComSegredoDto,
  type WebhookDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaCredenciais = respostaPaginadaSchema(credencialApiSchema);
const paginaWebhooks = respostaPaginadaSchema(webhookSchema);
const paginaEntregas = respostaPaginadaSchema(entregaWebhookSchema);
const paginaChamadas = respostaPaginadaSchema(chamadaApiSchema);

export async function listarCredenciaisApi(pagina = 1, porPagina = 20): Promise<Pagina<CredencialApiDto>> {
  const { data } = await clienteHttp.get<unknown>('/integracoes/credenciais', { params: { pagina, por_pagina: porPagina } });
  return paginaCredenciais.parse(data);
}

export async function criarCredencialApi(entrada: CriarCredencialEntrada): Promise<CredencialComSegredoDto> {
  const { data } = await clienteHttp.post<unknown>('/integracoes/credenciais', entrada);
  return credencialComSegredoSchema.parse(data);
}

export async function renovarCredencialApi(id: number, entrada: RenovarCredencialEntrada): Promise<CredencialComSegredoDto> {
  const { data } = await clienteHttp.post<unknown>(`/integracoes/credenciais/${id}/renovar`, entrada);
  return credencialComSegredoSchema.parse(data);
}

export async function revogarCredencialApi(id: number): Promise<CredencialApiDto> {
  const { data } = await clienteHttp.post<unknown>(`/integracoes/credenciais/${id}/revogar`);
  return credencialApiSchema.parse(data);
}

export async function listarWebhooks(pagina = 1, porPagina = 20): Promise<Pagina<WebhookDto>> {
  const { data } = await clienteHttp.get<unknown>('/integracoes/webhooks', { params: { pagina, por_pagina: porPagina } });
  return paginaWebhooks.parse(data);
}

export async function criarWebhook(entrada: SalvarWebhookEntrada): Promise<WebhookComSegredoDto> {
  const { data } = await clienteHttp.post<unknown>('/integracoes/webhooks', entrada);
  return webhookComSegredoSchema.parse(data);
}

export async function atualizarWebhook(id: number, entrada: SalvarWebhookEntrada): Promise<WebhookDto> {
  const { data } = await clienteHttp.put<unknown>(`/integracoes/webhooks/${id}`, entrada);
  return webhookSchema.parse(data);
}

export async function excluirWebhook(id: number): Promise<void> {
  await clienteHttp.delete(`/integracoes/webhooks/${id}`);
}

export async function listarEntregasWebhook(query: Partial<ListarEntregasQuery>): Promise<Pagina<EntregaWebhookDto>> {
  const { data } = await clienteHttp.get<unknown>('/integracoes/entregas', { params: query });
  return paginaEntregas.parse(data);
}

export async function reenviarEntregaWebhook(id: number): Promise<EntregaWebhookDto> {
  const { data } = await clienteHttp.post<unknown>(`/integracoes/entregas/${id}/reenviar`);
  return entregaWebhookSchema.parse(data);
}

export async function listarChamadasApi(query: Partial<ListarChamadasQuery>): Promise<Pagina<ChamadaApiDto>> {
  const { data } = await clienteHttp.get<unknown>('/integracoes/chamadas', { params: query });
  return paginaChamadas.parse(data);
}
