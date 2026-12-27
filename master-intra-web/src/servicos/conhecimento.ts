import { z } from 'zod';
import {
  areaConhecimentoSchema,
  assuntoConhecimentoSchema,
  comparacaoVersoesSchema,
  configuracaoConhecimentoSchema,
  inicioConhecimentoSchema,
  itemConhecimentoDetalheSchema,
  itemConhecimentoResumoSchema,
  pendenciaSchema,
  pontuacaoConhecimentoSchema,
  respostaConhecimentoSchema,
  respostaPaginadaSchema,
  sugestoesConhecimentoSchema,
  versaoConhecimentoDetalheSchema,
  versaoConhecimentoSchema,
  type AreaConhecimentoDto,
  type AssuntoConhecimentoDto,
  type ComparacaoVersoesDto,
  type ConfiguracaoConhecimentoDto,
  type DecidirConhecimentoEntrada,
  type InicioConhecimentoDto,
  type ItemConhecimentoDetalheDto,
  type ItemConhecimentoResumoDto,
  type ListarConhecimentoQuery,
  type PaginacaoMeta,
  type PendenciaDto,
  type PontuacaoConhecimentoDto,
  type RespostaConhecimentoDto,
  type SalvarAreaConhecimentoEntrada,
  type SalvarAssuntoConhecimentoEntrada,
  type SalvarItemConhecimentoEntrada,
  type SugestoesConhecimentoDto,
  type VersaoConhecimentoDetalheDto,
  type VersaoConhecimentoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

export async function buscarInicioConhecimento(): Promise<InicioConhecimentoDto> {
  const { data } = await clienteHttp.get<unknown>('/conhecimento/inicio');
  return inicioConhecimentoSchema.parse(data);
}

export async function listarConhecimento(
  query: Partial<ListarConhecimentoQuery> = {},
): Promise<{ itens: ItemConhecimentoResumoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/conhecimento', { params: query });
  return respostaPaginadaSchema(itemConhecimentoResumoSchema).parse(data);
}

export async function sugerirConhecimento(termo: string): Promise<SugestoesConhecimentoDto> {
  const { data } = await clienteHttp.get<unknown>('/conhecimento/sugestoes', { params: { termo } });
  return sugestoesConhecimentoSchema.parse(data);
}

export async function detalharConhecimento(id: number): Promise<ItemConhecimentoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/conhecimento/${id}`);
  return itemConhecimentoDetalheSchema.parse(data);
}

export async function criarConhecimento(entrada: SalvarItemConhecimentoEntrada): Promise<ItemConhecimentoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>('/conhecimento', entrada);
  return itemConhecimentoDetalheSchema.parse(data);
}

export async function editarConhecimento(id: number, entrada: SalvarItemConhecimentoEntrada): Promise<ItemConhecimentoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/conhecimento/${id}`, entrada);
  return itemConhecimentoDetalheSchema.parse(data);
}

export async function excluirConhecimento(id: number): Promise<void> {
  await clienteHttp.delete(`/conhecimento/${id}`);
}

export async function decidirConhecimento(id: number, entrada: DecidirConhecimentoEntrada): Promise<ItemConhecimentoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/conhecimento/${id}/decisao`, entrada);
  return itemConhecimentoDetalheSchema.parse(data);
}

export async function revisarConhecimento(id: number, venceEm: string | null): Promise<ItemConhecimentoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/conhecimento/${id}/revisao`, { vence_em: venceEm });
  return itemConhecimentoDetalheSchema.parse(data);
}

export async function arquivarConhecimento(id: number, arquivar: boolean): Promise<void> {
  await clienteHttp.post(`/conhecimento/${id}/${arquivar ? 'arquivar' : 'desarquivar'}`);
}

export async function baixarCapaConhecimento(id: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/conhecimento/${id}/capa`, { responseType: 'blob' });
  return data;
}

export async function baixarAnexoConhecimento(id: number, anexoId: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/conhecimento/${id}/anexos/${anexoId}`, { responseType: 'blob' });
  return data;
}

export async function listarRespostasConhecimento(
  id: number,
  pagina = 1,
): Promise<{ itens: RespostaConhecimentoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>(`/conhecimento/${id}/respostas`, { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(respostaConhecimentoSchema).parse(data);
}

export async function responderConhecimento(id: number, corpoHtml: string): Promise<RespostaConhecimentoDto> {
  const { data } = await clienteHttp.post<unknown>(`/conhecimento/${id}/respostas`, { corpo_html: corpoHtml });
  return respostaConhecimentoSchema.parse(data);
}

export async function marcarMelhorResposta(id: number, respostaId: number): Promise<RespostaConhecimentoDto> {
  const { data } = await clienteHttp.post<unknown>(`/conhecimento/${id}/respostas/${respostaId}/melhor`);
  return respostaConhecimentoSchema.parse(data);
}

export async function excluirRespostaConhecimento(id: number, respostaId: number): Promise<void> {
  await clienteHttp.delete(`/conhecimento/${id}/respostas/${respostaId}`);
}

export async function listarVersoesConhecimento(
  id: number,
  pagina = 1,
): Promise<{ itens: VersaoConhecimentoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>(`/conhecimento/${id}/versoes`, { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(versaoConhecimentoSchema).parse(data);
}

export async function detalharVersaoConhecimento(id: number, numero: number): Promise<VersaoConhecimentoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/conhecimento/${id}/versoes/${numero}`);
  return versaoConhecimentoDetalheSchema.parse(data);
}

export async function compararVersoesConhecimento(id: number, de: number, ate: number): Promise<ComparacaoVersoesDto> {
  const { data } = await clienteHttp.get<unknown>(`/conhecimento/${id}/versoes/comparacao`, { params: { de, ate } });
  return comparacaoVersoesSchema.parse(data);
}

export async function listarPendenciasConhecimento(): Promise<PendenciaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/conhecimento/pendencias');
  return z.array(pendenciaSchema).parse(data);
}

export async function listarPontuacaoConhecimento(
  pagina = 1,
): Promise<{ itens: PontuacaoConhecimentoDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/conhecimento/pontuacao', { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(pontuacaoConhecimentoSchema).parse(data);
}

export async function listarAssuntosConhecimento(): Promise<AssuntoConhecimentoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/conhecimento/assuntos');
  return z.array(assuntoConhecimentoSchema).parse(data);
}

export async function salvarAssuntoConhecimento(id: number | null, entrada: SalvarAssuntoConhecimentoEntrada): Promise<AssuntoConhecimentoDto> {
  const { data } = id
    ? await clienteHttp.put<unknown>(`/conhecimento/assuntos/${id}`, entrada)
    : await clienteHttp.post<unknown>('/conhecimento/assuntos', entrada);
  return assuntoConhecimentoSchema.parse(data);
}

export async function excluirAssuntoConhecimento(id: number): Promise<void> {
  await clienteHttp.delete(`/conhecimento/assuntos/${id}`);
}

export async function listarAreasConhecimento(): Promise<AreaConhecimentoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/conhecimento/areas');
  return z.array(areaConhecimentoSchema).parse(data);
}

export async function salvarAreaConhecimento(id: number | null, entrada: SalvarAreaConhecimentoEntrada): Promise<AreaConhecimentoDto> {
  const { data } = id
    ? await clienteHttp.put<unknown>(`/conhecimento/areas/${id}`, entrada)
    : await clienteHttp.post<unknown>('/conhecimento/areas', entrada);
  return areaConhecimentoSchema.parse(data);
}

export async function excluirAreaConhecimento(id: number): Promise<void> {
  await clienteHttp.delete(`/conhecimento/areas/${id}`);
}

export async function buscarConfiguracaoConhecimento(): Promise<ConfiguracaoConhecimentoDto> {
  const { data } = await clienteHttp.get<unknown>('/conhecimento/configuracao');
  return configuracaoConhecimentoSchema.parse(data);
}

export async function salvarConfiguracaoConhecimento(entrada: ConfiguracaoConhecimentoDto): Promise<ConfiguracaoConhecimentoDto> {
  const { data } = await clienteHttp.put<unknown>('/conhecimento/configuracao', entrada);
  return configuracaoConhecimentoSchema.parse(data);
}
