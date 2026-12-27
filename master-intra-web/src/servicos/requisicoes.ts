import { z } from 'zod';
import {
  areaFluxoSchema,
  caixasRequisicaoSchema,
  catalogoFluxosSchema,
  delegacaoSchema,
  etiquetaRequisicaoSchema,
  fluxoAberturaSchema,
  fluxoGestaoSchema,
  indicadoresFluxoSchema,
  indicadoresRequisicoesSchema,
  linhaRelatorioFluxoSchema,
  meuFluxoSchema,
  produtividadeFluxoSchema,
  requisicaoDetalheSchema,
  requisicaoResumoSchema,
  respostaPaginadaSchema,
  simulacaoFluxoSchema,
  versaoFluxoResumoSchema,
  versaoFluxoSchema,
  type AbrirRequisicaoEntrada,
  type AreaFluxoDto,
  type CaixasRequisicaoDto,
  type CatalogoFluxosDto,
  type CriarDelegacaoEntrada,
  type DefinicaoFluxoEntrada,
  type DelegacaoDto,
  type EditarRequisicaoEntrada,
  type EtiquetaRequisicaoDto,
  type FluxoAberturaDto,
  type FluxoGestaoDto,
  type FormatoExportacao,
  type IndicadoresFluxoDto,
  type IndicadoresRequisicoesDto,
  type LinhaRelatorioFluxoDto,
  type ListarRequisicoesQuery,
  type MeuFluxoDto,
  type PeriodoFluxoQuery,
  type ProdutividadeFluxoDto,
  type RelatorioFluxoQuery,
  type RequisicaoDetalheDto,
  type RequisicaoResumoDto,
  type SalvarAreaFluxoEntrada,
  type SalvarEtiquetaRequisicaoEntrada,
  type SalvarFluxoEntrada,
  type SimulacaoFluxoDto,
  type SimularFluxoEntrada,
  type TramitarRequisicaoEntrada,
  type VersaoFluxoDto,
  type VersaoFluxoResumoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';
import type { Pagina } from '@/servicos/lgpd';

const paginaRequisicoes = respostaPaginadaSchema(requisicaoResumoSchema);
const paginaRelatorio = respostaPaginadaSchema(linhaRelatorioFluxoSchema);

// ------------------------------------------------------------------ Abertura e tramitação

export async function listarCatalogoFluxos(): Promise<CatalogoFluxosDto> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes/catalogo');
  return catalogoFluxosSchema.parse(data);
}

export async function buscarFluxoAbertura(fluxoId: number): Promise<FluxoAberturaDto> {
  const { data } = await clienteHttp.get<unknown>(`/requisicoes/fluxos/${fluxoId}`);
  return fluxoAberturaSchema.parse(data);
}

export async function listarRequisicoes(query: Partial<ListarRequisicoesQuery>): Promise<Pagina<RequisicaoResumoDto>> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes', { params: query });
  return paginaRequisicoes.parse(data);
}

export async function abrirRequisicao(entrada: AbrirRequisicaoEntrada): Promise<RequisicaoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>('/requisicoes', entrada);
  return requisicaoDetalheSchema.parse(data);
}

export async function buscarRequisicao(id: number): Promise<RequisicaoDetalheDto> {
  const { data } = await clienteHttp.get<unknown>(`/requisicoes/${id}`);
  return requisicaoDetalheSchema.parse(data);
}

export async function editarRequisicao(id: number, entrada: EditarRequisicaoEntrada): Promise<RequisicaoDetalheDto> {
  const { data } = await clienteHttp.put<unknown>(`/requisicoes/${id}`, entrada);
  return requisicaoDetalheSchema.parse(data);
}

export async function tramitarRequisicao(id: number, entrada: TramitarRequisicaoEntrada): Promise<RequisicaoDetalheDto> {
  const { data } = await clienteHttp.post<unknown>(`/requisicoes/${id}/tramites`, entrada);
  return requisicaoDetalheSchema.parse(data);
}

export async function baixarAnexoRequisicao(requisicaoId: number, anexoId: number): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/requisicoes/${requisicaoId}/anexos/${anexoId}`, {
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

export async function etiquetarRequisicao(requisicaoId: number, etiquetaIds: readonly number[]): Promise<EtiquetaRequisicaoDto[]> {
  const { data } = await clienteHttp.put<unknown>(`/requisicoes/${requisicaoId}/etiquetas`, { etiqueta_ids: etiquetaIds });
  return z.array(etiquetaRequisicaoSchema).parse(data);
}

// ------------------------------------------------------------------ Caixas, indicadores e organização pessoal

export async function obterCaixasRequisicao(): Promise<CaixasRequisicaoDto> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes/caixas');
  return caixasRequisicaoSchema.parse(data);
}

export async function listarMeusFluxos(): Promise<MeuFluxoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes/meus-fluxos');
  return z.array(meuFluxoSchema).parse(data);
}

export async function obterIndicadoresRequisicoes(): Promise<IndicadoresRequisicoesDto> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes/indicadores');
  return indicadoresRequisicoesSchema.parse(data);
}

export async function listarEtiquetasRequisicao(): Promise<EtiquetaRequisicaoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes/etiquetas');
  return z.array(etiquetaRequisicaoSchema).parse(data);
}

export async function salvarEtiquetaRequisicao(id: number | null, entrada: SalvarEtiquetaRequisicaoEntrada): Promise<EtiquetaRequisicaoDto> {
  const { data } =
    id === null
      ? await clienteHttp.post<unknown>('/requisicoes/etiquetas', entrada)
      : await clienteHttp.put<unknown>(`/requisicoes/etiquetas/${id}`, entrada);
  return etiquetaRequisicaoSchema.parse(data);
}

export async function excluirEtiquetaRequisicao(id: number): Promise<void> {
  await clienteHttp.delete(`/requisicoes/etiquetas/${id}`);
}

export async function listarDelegacoes(): Promise<DelegacaoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes/delegacoes');
  return z.array(delegacaoSchema).parse(data);
}

export async function criarDelegacao(entrada: CriarDelegacaoEntrada): Promise<DelegacaoDto> {
  const { data } = await clienteHttp.post<unknown>('/requisicoes/delegacoes', entrada);
  return delegacaoSchema.parse(data);
}

export async function revogarDelegacao(id: number): Promise<void> {
  await clienteHttp.delete(`/requisicoes/delegacoes/${id}`);
}

// ------------------------------------------------------------------ Relatórios por fluxo

export async function listarRelatorioFluxo(fluxoId: number, query: Partial<RelatorioFluxoQuery>): Promise<Pagina<LinhaRelatorioFluxoDto>> {
  const { data } = await clienteHttp.get<unknown>(`/requisicoes/fluxos/${fluxoId}/relatorio`, { params: query });
  return paginaRelatorio.parse(data);
}

export async function obterIndicadoresFluxo(fluxoId: number, query: PeriodoFluxoQuery): Promise<IndicadoresFluxoDto> {
  const { data } = await clienteHttp.get<unknown>(`/requisicoes/fluxos/${fluxoId}/indicadores`, { params: query });
  return indicadoresFluxoSchema.parse(data);
}

export async function obterProdutividadeFluxo(fluxoId: number, query: PeriodoFluxoQuery): Promise<ProdutividadeFluxoDto> {
  const { data } = await clienteHttp.get<unknown>(`/requisicoes/fluxos/${fluxoId}/produtividade`, { params: query });
  return produtividadeFluxoSchema.parse(data);
}

export async function exportarFluxo(fluxoId: number, query: PeriodoFluxoQuery & { formato: FormatoExportacao }): Promise<Blob> {
  const { data } = await clienteHttp.get<Blob>(`/requisicoes/fluxos/${fluxoId}/exportar`, {
    params: query,
    responseType: 'blob',
    timeout: 60_000,
  });
  return data;
}

// ------------------------------------------------------------------ Construtor de fluxos e gestão

export async function listarAreasFluxo(): Promise<AreaFluxoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes/gestao/areas');
  return z.array(areaFluxoSchema).parse(data);
}

export async function salvarAreaFluxo(id: number | null, entrada: SalvarAreaFluxoEntrada): Promise<AreaFluxoDto> {
  const { data } =
    id === null
      ? await clienteHttp.post<unknown>('/requisicoes/gestao/areas', entrada)
      : await clienteHttp.put<unknown>(`/requisicoes/gestao/areas/${id}`, entrada);
  return areaFluxoSchema.parse(data);
}

export async function excluirAreaFluxo(id: number): Promise<void> {
  await clienteHttp.delete(`/requisicoes/gestao/areas/${id}`);
}

export async function listarFluxosGestao(): Promise<FluxoGestaoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/requisicoes/gestao/fluxos');
  return z.array(fluxoGestaoSchema).parse(data);
}

export async function detalharFluxoGestao(id: number): Promise<FluxoGestaoDto> {
  const { data } = await clienteHttp.get<unknown>(`/requisicoes/gestao/fluxos/${id}`);
  return fluxoGestaoSchema.parse(data);
}

export async function salvarFluxoGestao(id: number | null, entrada: SalvarFluxoEntrada): Promise<FluxoGestaoDto> {
  const { data } =
    id === null
      ? await clienteHttp.post<unknown>('/requisicoes/gestao/fluxos', entrada)
      : await clienteHttp.put<unknown>(`/requisicoes/gestao/fluxos/${id}`, entrada);
  return fluxoGestaoSchema.parse(data);
}

export async function excluirFluxoGestao(id: number): Promise<void> {
  await clienteHttp.delete(`/requisicoes/gestao/fluxos/${id}`);
}

export async function listarVersoesFluxo(fluxoId: number): Promise<VersaoFluxoResumoDto[]> {
  const { data } = await clienteHttp.get<unknown>(`/requisicoes/gestao/fluxos/${fluxoId}/versoes`);
  return z.array(versaoFluxoResumoSchema).parse(data);
}

export async function detalharVersaoFluxo(fluxoId: number, versaoId: number): Promise<VersaoFluxoDto> {
  const { data } = await clienteHttp.get<unknown>(`/requisicoes/gestao/fluxos/${fluxoId}/versoes/${versaoId}`);
  return versaoFluxoSchema.parse(data);
}

export async function salvarRascunhoFluxo(fluxoId: number, definicao: DefinicaoFluxoEntrada): Promise<VersaoFluxoDto> {
  const { data } = await clienteHttp.put<unknown>(`/requisicoes/gestao/fluxos/${fluxoId}/rascunho`, definicao);
  return versaoFluxoSchema.parse(data);
}

export async function publicarVersaoFluxo(fluxoId: number): Promise<VersaoFluxoDto> {
  const { data } = await clienteHttp.post<unknown>(`/requisicoes/gestao/fluxos/${fluxoId}/publicar`);
  return versaoFluxoSchema.parse(data);
}

export async function simularFluxo(fluxoId: number, entrada: SimularFluxoEntrada): Promise<SimulacaoFluxoDto> {
  const { data } = await clienteHttp.post<unknown>(`/requisicoes/gestao/fluxos/${fluxoId}/simular`, entrada);
  return simulacaoFluxoSchema.parse(data);
}
