import { z } from 'zod';
import {
  armazenamentoModuloSchema,
  avisosObrigatoriosSchema,
  configuracaoSegurancaSchema,
  feriadosSchema,
  identidadeVisualSchema,
  logAuditoriaSchema,
  modelosMensagemSchema,
  moduloMenuAdminSchema,
  respostaPaginadaSchema,
  servidorEmailSchema,
  type ArmazenamentoModuloDto,
  type AvisosObrigatoriosDto,
  type ConfiguracaoSegurancaDto,
  type FeriadosDto,
  type IdentidadeVisualDto,
  type LogAuditoriaDto,
  type ModelosMensagemDto,
  type ModuloMenuAdminDto,
  type SalvarIdentidadeEntrada,
  type SalvarMenuEntrada,
  type SalvarServidorEmailEntrada,
  type ServidorEmailDto,
  type SlotImagemIdentidade,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

/** RF-ADM-05: módulos e menu (ordem, nome, ícone, grupo, cor). */
export async function buscarMenuAdmin(): Promise<ModuloMenuAdminDto[]> {
  const { data } = await clienteHttp.get<unknown>('/admin/menu');
  return z.array(moduloMenuAdminSchema).parse(data);
}

export async function salvarMenuAdmin(entrada: SalvarMenuEntrada): Promise<ModuloMenuAdminDto[]> {
  const { data } = await clienteHttp.put<unknown>('/admin/menu', entrada);
  return z.array(moduloMenuAdminSchema).parse(data);
}

/** RF-ADM-06: identidade visual. */
export async function buscarIdentidade(): Promise<IdentidadeVisualDto> {
  const { data } = await clienteHttp.get<unknown>('/admin/identidade');
  return identidadeVisualSchema.parse(data);
}

export async function salvarIdentidade(entrada: SalvarIdentidadeEntrada): Promise<IdentidadeVisualDto> {
  const { data } = await clienteHttp.put<unknown>('/admin/identidade', entrada);
  return identidadeVisualSchema.parse(data);
}

export async function enviarImagemIdentidade(slot: SlotImagemIdentidade, arquivo: File): Promise<IdentidadeVisualDto> {
  const corpo = new FormData();
  corpo.append('file', arquivo, arquivo.name);
  const { data } = await clienteHttp.put<unknown>(`/admin/identidade/imagens/${slot}`, corpo, { timeout: 120_000 });
  return identidadeVisualSchema.parse(data);
}

export async function baixarImagemIdentidade(slot: SlotImagemIdentidade): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/admin/identidade/imagens/${slot}`, { responseType: 'blob' });
  return data;
}

export async function removerImagemIdentidade(slot: SlotImagemIdentidade): Promise<IdentidadeVisualDto> {
  const { data } = await clienteHttp.delete<unknown>(`/admin/identidade/imagens/${slot}`);
  return identidadeVisualSchema.parse(data);
}

/** RF-ADM-08: segurança. */
export async function buscarSeguranca(): Promise<ConfiguracaoSegurancaDto> {
  const { data } = await clienteHttp.get<unknown>('/admin/seguranca');
  return configuracaoSegurancaSchema.parse(data);
}

export async function salvarSeguranca(entrada: ConfiguracaoSegurancaDto): Promise<ConfiguracaoSegurancaDto> {
  const { data } = await clienteHttp.put<unknown>('/admin/seguranca', entrada);
  return configuracaoSegurancaSchema.parse(data);
}

/** RF-ADM-10/11: e-mail, modelos de mensagem, feriados e avisos obrigatórios. */
export async function buscarServidorEmail(): Promise<ServidorEmailDto | null> {
  const { data } = await clienteHttp.get<unknown>('/admin/servidor-email');
  return servidorEmailSchema.nullable().parse(data);
}

export async function salvarServidorEmail(entrada: SalvarServidorEmailEntrada): Promise<ServidorEmailDto | null> {
  const { data } = await clienteHttp.put<unknown>('/admin/servidor-email', entrada);
  return servidorEmailSchema.nullable().parse(data);
}

export async function buscarModelosMensagem(): Promise<ModelosMensagemDto> {
  const { data } = await clienteHttp.get<unknown>('/admin/modelos-mensagem');
  return modelosMensagemSchema.parse(data);
}

export async function salvarModelosMensagem(entrada: ModelosMensagemDto): Promise<ModelosMensagemDto> {
  const { data } = await clienteHttp.put<unknown>('/admin/modelos-mensagem', entrada);
  return modelosMensagemSchema.parse(data);
}

export async function buscarFeriados(): Promise<FeriadosDto> {
  const { data } = await clienteHttp.get<unknown>('/admin/feriados');
  return feriadosSchema.parse(data);
}

export async function salvarFeriados(entrada: FeriadosDto): Promise<FeriadosDto> {
  const { data } = await clienteHttp.put<unknown>('/admin/feriados', entrada);
  return feriadosSchema.parse(data);
}

export async function buscarAvisosObrigatorios(): Promise<AvisosObrigatoriosDto> {
  const { data } = await clienteHttp.get<unknown>('/admin/avisos-obrigatorios');
  return avisosObrigatoriosSchema.parse(data);
}

export async function salvarAvisosObrigatorios(entrada: AvisosObrigatoriosDto): Promise<AvisosObrigatoriosDto> {
  const { data } = await clienteHttp.put<unknown>('/admin/avisos-obrigatorios', entrada);
  return avisosObrigatoriosSchema.parse(data);
}

/** RF-ADM-12: armazenamento por módulo. */
export async function buscarArmazenamento(): Promise<ArmazenamentoModuloDto[]> {
  const { data } = await clienteHttp.get<unknown>('/admin/armazenamento');
  return z.array(armazenamentoModuloSchema).parse(data);
}

/** RF-ADM-09: trilha de auditoria filtrável. */
export interface FiltroAuditoria {
  readonly pagina: number;
  readonly ator_id?: number;
  readonly acao?: string;
  readonly entidade?: string;
  readonly de?: string;
  readonly ate?: string;
  readonly direcao?: 'asc' | 'desc';
}

function paramsAuditoria(filtro: Omit<FiltroAuditoria, 'pagina'>): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  if (filtro.ator_id) params['ator_id'] = filtro.ator_id;
  if (filtro.acao) params['acao'] = filtro.acao;
  if (filtro.entidade) params['entidade'] = filtro.entidade;
  if (filtro.de) params['de'] = filtro.de;
  if (filtro.ate) params['ate'] = filtro.ate;
  if (filtro.direcao) params['direcao'] = filtro.direcao;
  return params;
}

export async function listarAuditoria(filtro: FiltroAuditoria): Promise<Pagina<LogAuditoriaDto>> {
  const { data } = await clienteHttp.get<unknown>('/admin/auditoria', {
    params: { ...paramsAuditoria(filtro), pagina: filtro.pagina, por_pagina: 20 },
  });
  return respostaPaginadaSchema(logAuditoriaSchema).parse(data);
}

export async function exportarAuditoria(filtro: Omit<FiltroAuditoria, 'pagina'>, formato: 'xlsx' | 'csv'): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>('/admin/auditoria/exportar', {
    params: { ...paramsAuditoria(filtro), formato },
    responseType: 'blob',
    timeout: 120_000,
  });
  return data;
}
