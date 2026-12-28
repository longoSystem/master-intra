import {
  categoriaChamadoSchema,
  chamadoAvaliacaoSchema,
  chamadoInteracaoSchema,
  chamadoSchema,
  grupoAtendimentoSchema,
  painelHelpDeskSchema,
  respostaPaginadaSchema,
  sugestaoArtigoHelpDeskSchema,
  type AcaoChamadoMotivoEntrada,
  type AvaliarChamadoEntrada,
  type CategoriaChamadoDto,
  type ChamadoAvaliacaoDto,
  type ChamadoDto,
  type ChamadoInteracaoDto,
  type CriarChamadoEntrada,
  type CriarChamadoInteracaoEntrada,
  type GrupoAtendimentoDto,
  type ListarChamadosQuery,
  type PaginacaoMeta,
  type PainelHelpDeskDto,
  type SalvarCategoriaChamadoEntrada,
  type SalvarGrupoAtendimentoEntrada,
  type SugestaoArtigoHelpDeskDto,
  type TransferirChamadoEntrada,
} from '@master-intra/contratos';
import { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';

export async function sugerirArtigosConhecimento(termo: string): Promise<SugestaoArtigoHelpDeskDto[]> {
  const { data } = await clienteHttp.get<unknown>('/helpdesk/sugestoes-conhecimento', { params: { termo } });
  return z.array(sugestaoArtigoHelpDeskSchema).parse(data);
}

export async function listarGruposHelpDesk(): Promise<GrupoAtendimentoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/helpdesk/grupos');
  return z.array(grupoAtendimentoSchema).parse(data);
}

export async function salvarGrupoHelpDesk(
  entrada: SalvarGrupoAtendimentoEntrada,
  id?: number,
): Promise<GrupoAtendimentoDto> {
  const { data } = id
    ? await clienteHttp.put<unknown>(`/helpdesk/grupos/${id}`, entrada)
    : await clienteHttp.post<unknown>('/helpdesk/grupos', entrada);
  return grupoAtendimentoSchema.parse(data);
}

export async function listarCategoriasHelpDesk(grupoId?: number): Promise<CategoriaChamadoDto[]> {
  const params = grupoId ? { grupo_id: grupoId } : undefined;
  const { data } = await clienteHttp.get<unknown>('/helpdesk/categorias', { params });
  return z.array(categoriaChamadoSchema).parse(data);
}

export async function salvarCategoriaHelpDesk(
  entrada: SalvarCategoriaChamadoEntrada,
  id?: number,
): Promise<CategoriaChamadoDto> {
  const { data } = id
    ? await clienteHttp.put<unknown>(`/helpdesk/categorias/${id}`, entrada)
    : await clienteHttp.post<unknown>('/helpdesk/categorias', entrada);
  return categoriaChamadoSchema.parse(data);
}

export async function listarChamados(
  query: Partial<ListarChamadosQuery> = {},
): Promise<{ itens: ChamadoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/helpdesk/chamados', { params: { pagina: 1, por_pagina: 20, ...query } });
  return respostaPaginadaSchema(chamadoSchema).parse(data);
}

export async function criarChamado(entrada: CriarChamadoEntrada): Promise<ChamadoDto> {
  const { data } = await clienteHttp.post<unknown>('/helpdesk/chamados', entrada);
  return chamadoSchema.parse(data);
}

export async function detalharChamado(id: number): Promise<ChamadoDto> {
  const { data } = await clienteHttp.get<unknown>(`/helpdesk/chamados/${id}`);
  return chamadoSchema.parse(data);
}

export async function assumirChamado(id: number): Promise<ChamadoDto> {
  const { data } = await clienteHttp.post<unknown>(`/helpdesk/chamados/${id}/assumir`);
  return chamadoSchema.parse(data);
}

export async function transferirChamado(id: number, entrada: TransferirChamadoEntrada): Promise<ChamadoDto> {
  const { data } = await clienteHttp.post<unknown>(`/helpdesk/chamados/${id}/transferir`, entrada);
  return chamadoSchema.parse(data);
}

export async function pausarChamado(id: number, entrada: AcaoChamadoMotivoEntrada = {}): Promise<ChamadoDto> {
  const { data } = await clienteHttp.post<unknown>(`/helpdesk/chamados/${id}/pausar`, entrada);
  return chamadoSchema.parse(data);
}

export async function retomarChamado(id: number): Promise<ChamadoDto> {
  const { data } = await clienteHttp.post<unknown>(`/helpdesk/chamados/${id}/retomar`);
  return chamadoSchema.parse(data);
}

export async function resolverChamado(id: number, entrada: AcaoChamadoMotivoEntrada = {}): Promise<ChamadoDto> {
  const { data } = await clienteHttp.post<unknown>(`/helpdesk/chamados/${id}/resolver`, entrada);
  return chamadoSchema.parse(data);
}

export async function reabrirChamado(id: number, entrada: AcaoChamadoMotivoEntrada = {}): Promise<ChamadoDto> {
  const { data } = await clienteHttp.post<unknown>(`/helpdesk/chamados/${id}/reabrir`, entrada);
  return chamadoSchema.parse(data);
}

export async function listarInteracoesChamado(id: number): Promise<ChamadoInteracaoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/helpdesk/chamados/${id}/interacoes`);
  return z.array(chamadoInteracaoSchema).parse(data);
}

export async function interagirChamado(
  id: number,
  entrada: CriarChamadoInteracaoEntrada,
): Promise<ChamadoInteracaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/helpdesk/chamados/${id}/interacoes`, entrada);
  return chamadoInteracaoSchema.parse(data);
}

export async function avaliarChamado(id: number, entrada: AvaliarChamadoEntrada): Promise<ChamadoAvaliacaoDto> {
  const { data } = await clienteHttp.post<unknown>(`/helpdesk/chamados/${id}/avaliacao`, entrada);
  return chamadoAvaliacaoSchema.parse(data);
}

export async function obterPainelHelpDesk(): Promise<PainelHelpDeskDto> {
  const { data } = await clienteHttp.get<unknown>('/helpdesk/painel');
  return painelHelpDeskSchema.parse(data);
}
